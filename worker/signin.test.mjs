// node --test worker/signin.test.mjs
// Sign-in with Mochlos, against a stand-in for Mochlos: a real RSA key, a token endpoint that hands each code out once
// and checks the PKCE verifier, and the published keys. Nothing here reaches the network.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { register } from "node:module";
import { handleSignIn, signedIn, signInOn, toSignIn, safeNext, readIdToken, returnAddress, signInScheduled, isSignInPath } from "./signin.mjs";

const SITE = "https://derekbelfield.com", ISSUER = "https://mochlos.test", CLIENT = "app-0123456789abcdef", OWNER = "owner@example.com";
const encoder = new TextEncoder();
const b64url = (bytes) => Buffer.from(bytes).toString("base64url");
const s256 = async (text) => b64url(await crypto.subtle.digest("SHA-256", encoder.encode(text)));
const RSA = { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
const mochlosKey = await crypto.subtle.generateKey(RSA, true, ["sign", "verify"]);
const strangerKey = await crypto.subtle.generateKey(RSA, true, ["sign", "verify"]);
const published = { ...(await crypto.subtle.exportKey("jwk", mochlosKey.publicKey)), kid: "k1", use: "sig", alg: "RS256" };
async function jwt(claims, { key = mochlosKey, header = { alg: "RS256", typ: "JWT", kid: "k1" } } = {}) {
  const body = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}`;
  return `${body}.${b64url(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key.privateKey, encoder.encode(body)))}`;
}

function d1() {
  const sqlite = new DatabaseSync(":memory:");
  const statement = (sql, args = []) => ({
    bind: (...next) => statement(sql, next),
    run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    go() { return /^\s*(SELECT|WITH)\b/i.test(sql) ? this.all() : this.run(); },
  });
  return { prepare: (sql) => statement(sql), batch: async (list) => Promise.all(list.map((s) => s.go())), sqlite };
}
const envOf = (over = {}) => ({ ANALYTICS_DB: d1(), ADMIN_SIGN_IN: "mochlos", MOCHLOS_ISSUER: ISSUER, MOCHLOS_CLIENT_ID: CLIENT, OWNER_EMAIL: OWNER, ...over });
const sessions = (env) => env.ANALYTICS_DB.sqlite.prepare("SELECT * FROM site_signin").all();
const count = (env, table) => { try { return env.ANALYTICS_DB.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n; } catch { return 0; } };

/**
 * Mochlos, as far as a product's server sees it. `sign(person)` is what the browser would come back with after
 * signing in there: it reads the authorize address the site sent the browser to, and makes a one-time code for it.
 */
function mochlos() {
  const codes = new Map(), calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    calls.push({ url, init });
    if (url === `${ISSUER}/oauth/jwks`) return Response.json({ keys: [published] });
    if (url === `${ISSUER}/oauth/token`) {
      const form = new URLSearchParams(init.body), held = codes.get(form.get("code"));
      codes.delete(form.get("code")); // a code works once
      const good = held && form.get("grant_type") === "authorization_code" && form.get("client_id") === held.client && form.get("redirect_uri") === held.back
        && (await s256(form.get("code_verifier") ?? "")) === held.challenge && init.headers["content-type"] === "application/x-www-form-urlencoded";
      if (!good) return Response.json({ error: "invalid_grant" }, { status: 400 });
      return Response.json({ access_token: "at", token_type: "Bearer", expires_in: 300, id_token: await held.idToken(), scope: "openid email profile" });
    }
    return new Response("unexpected", { status: 500 });
  };
  return {
    calls,
    stop: () => { globalThis.fetch = real; },
    /** The address Mochlos sends the browser back to. `claims` overrides what the id_token says; `token` replaces it whole. */
    back(authorize, person = { sub: "user-1", email: OWNER, name: "Derek" }, { claims = {}, token, key } = {}) {
      const ask = new URL(authorize).searchParams, code = b64url(crypto.getRandomValues(new Uint8Array(32)));
      const now = Math.floor(Date.now() / 1000);
      codes.set(code, {
        client: ask.get("client_id"), back: ask.get("redirect_uri"), challenge: ask.get("code_challenge"),
        idToken: async () => token ?? jwt({ iss: ISSUER, aud: ask.get("client_id"), sub: person.sub, email: person.email, email_verified: true, ...(person.name ? { name: person.name } : {}), nonce: ask.get("nonce"), iat: now, exp: now + 300, ...claims }, { key }),
      });
      const to = new URL(ask.get("redirect_uri"));
      to.searchParams.set("code", code); to.searchParams.set("state", ask.get("state")); to.searchParams.set("iss", ISSUER);
      return to.href;
    },
  };
}

/** A browser: keeps the cookies the site sets, sends them back, and does not follow redirects by itself. */
function browser(env, origin = SITE) {
  const jar = new Map();
  return {
    jar,
    async go(path, { method = "GET", headers = {}, now } = {}) {
      const url = path.startsWith("http") ? path : origin + path;
      const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
      const request = new Request(url, { method, headers: { ...(cookie ? { cookie } : {}), ...headers } });
      const res = await handleSignIn(request, env, {}, now);
      for (const line of res.headers.getSetCookie()) {
        const [pair] = line.split(";"), at = pair.indexOf("="), name = pair.slice(0, at), value = pair.slice(at + 1);
        if (/Max-Age=0\b/.test(line)) jar.delete(name); else jar.set(name, value);
      }
      return res;
    },
    request: (path) => new Request(origin + path, { headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } }),
  };
}
/** Start a sign-in, sign in at the stand-in, and come back. */
async function signIn(env, idp, { next, person, options, who = browser(env) } = {}) {
  const started = await who.go("/auth/login" + (next ? `?next=${encodeURIComponent(next)}` : ""));
  const returned = await who.go(idp.back(started.headers.get("location"), person, options));
  return { who, started, returned };
}

test("off unless ADMIN_SIGN_IN is mochlos: every route is a 404 and no cookie is set", async () => {
  for (const env of [envOf({ ADMIN_SIGN_IN: "access" }), envOf({ ADMIN_SIGN_IN: undefined }), envOf({ MOCHLOS_CLIENT_ID: "" }), envOf({ MOCHLOS_ISSUER: "http://mochlos.test" }), envOf({ ANALYTICS_DB: undefined })]) {
    assert.equal(signInOn(env), false);
    for (const path of ["/auth/login", "/auth/callback?code=x&state=y", "/auth/signed-out"]) {
      const res = await handleSignIn(new Request(SITE + path), env, {});
      assert.equal(res.status, 404);
      assert.deepEqual(res.headers.getSetCookie(), []);
    }
    assert.equal(await signedIn(new Request(SITE + "/admin", { headers: { cookie: "__Host-session=" + "a".repeat(43) } }), env), null);
  }
  assert.equal(signInOn(envOf()), true);
  assert.ok(isSignInPath("/auth/login") && isSignInPath("/auth/callback") && !isSignInPath("/authors") && !isSignInPath("/admin"));
});

test("the start route: state, nonce and a PKCE challenge in the address, and all three in a ten-minute cookie", async () => {
  const env = envOf(), who = browser(env);
  const res = await who.go("/auth/login");
  assert.equal(res.status, 302);
  const to = new URL(res.headers.get("location")), ask = to.searchParams;
  assert.equal(to.origin + to.pathname, `${ISSUER}/oauth/authorize`);
  assert.deepEqual([...ask.keys()].sort(), ["client_id", "code_challenge", "code_challenge_method", "nonce", "redirect_uri", "response_type", "scope", "state"]);
  assert.deepEqual([ask.get("client_id"), ask.get("redirect_uri"), ask.get("response_type"), ask.get("scope"), ask.get("code_challenge_method")],
    [CLIENT, "https://derekbelfield.com/auth/callback", "code", "openid email profile", "S256"]);
  const [line] = res.headers.getSetCookie();
  assert.match(line, /^__Host-signin=[A-Za-z0-9_.-]+; Max-Age=600; Path=\/; HttpOnly; Secure; SameSite=Lax$/);
  const [state, nonce, verifier] = who.jar.get("__Host-signin").split(".");
  assert.deepEqual([ask.get("state"), ask.get("nonce"), ask.get("code_challenge")], [state, nonce, await s256(verifier)]);
  for (const value of [state, nonce, verifier]) assert.match(value, /^[A-Za-z0-9_-]{43}$/); // 32 random bytes; a verifier of 43 allowed characters
  assert.notEqual(state, nonce);
  // A second start is a different sign-in.
  assert.notEqual(new URL((await browser(env).go("/auth/login")).headers.get("location")).searchParams.get("state"), state);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(count(env, "site_signin"), 0); // starting writes nothing
});

test("the return address is this site's own, and on this machine the cookies drop the __Host- prefix", async () => {
  assert.equal(returnAddress(new URL(SITE + "/anything?x=1")), "https://derekbelfield.com/auth/callback");
  const env = envOf(), who = browser(env, "http://localhost:8787");
  const res = await who.go("/auth/login");
  assert.equal(new URL(res.headers.get("location")).searchParams.get("redirect_uri"), "http://localhost:8787/auth/callback");
  assert.match(res.headers.getSetCookie()[0], /^signin=.*; HttpOnly; Secure; SameSite=Lax$/);
  // Plain http anywhere else could never finish (the cookies are Secure): it is sent to https, with no cookie.
  const plain = await handleSignIn(new Request("http://derekbelfield.com/auth/login?next=/admin/content"), env, {});
  assert.deepEqual([plain.status, plain.headers.get("location"), plain.headers.getSetCookie().length], [308, "https://derekbelfield.com/auth/login?next=/admin/content", 0]);
});

test("a signed-out visit to a page leads to sign-in and comes back to that page, signed in", async () => {
  const env = envOf(), idp = mochlos();
  try {
    const visit = toSignIn(new Request(SITE + "/admin/outreach?days=7"));
    assert.deepEqual([visit.status, visit.headers.get("location")], [302, "/auth/login?next=%2Fadmin%2Foutreach%3Fdays%3D7"]);
    assert.equal(toSignIn(new Request(SITE + "/admin")).headers.get("location"), "/auth/login");

    const who = browser(env);
    const started = await who.go(visit.headers.get("location"));
    const returned = await who.go(idp.back(started.headers.get("location")));
    assert.deepEqual([returned.status, returned.headers.get("location")], [302, "/admin/outreach?days=7"]);

    // What went to Mochlos's token endpoint, from the server.
    const call = idp.calls.find((c) => c.url === `${ISSUER}/oauth/token`), form = new URLSearchParams(call.init.body);
    assert.equal(call.init.method, "POST");
    assert.deepEqual([...form.keys()].sort(), ["client_id", "code", "code_verifier", "grant_type", "redirect_uri"]);
    assert.deepEqual([form.get("grant_type"), form.get("client_id"), form.get("redirect_uri")], ["authorization_code", CLIENT, "https://derekbelfield.com/auth/callback"]);

    // The session cookie, the sign-in cookie gone, and the session as the database holds it: a digest, not the cookie's value.
    const lines = returned.headers.getSetCookie();
    assert.ok(lines.includes("__Host-signin=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax"));
    const session = lines.find((l) => l.startsWith("__Host-session="));
    assert.match(session, /^__Host-session=[A-Za-z0-9_-]{43}; Max-Age=2592000; Path=\/; HttpOnly; Secure; SameSite=Lax$/);
    assert.deepEqual([...who.jar.keys()], ["__Host-session"]);
    const [row] = sessions(env);
    assert.deepEqual([row.sub, row.email, row.name], ["user-1", OWNER, "Derek"]);
    assert.equal(row.id, Buffer.from(await crypto.subtle.digest("SHA-256", encoder.encode(who.jar.get("__Host-session")))).toString("hex"));
    assert.ok(Date.parse(row.expires_at) - Date.parse(row.created_at) <= 30 * 86400_000);

    assert.deepEqual(await signedIn(who.request("/admin/outreach"), env), { sub: "user-1", email: OWNER });
    assert.equal(await signedIn(new Request(SITE + "/admin"), env), null);
    assert.equal(await signedIn(new Request(SITE + "/admin", { headers: { cookie: "__Host-session=" + "A".repeat(43) } }), env), null);
    // The cookie under the name this machine uses is not accepted on the real site.
    assert.equal(await signedIn(new Request(SITE + "/admin", { headers: { cookie: "session=" + who.jar.get("__Host-session") } }), env), null);
  } finally {
    idp.stop();
  }
});

test("the page to come back to is only ever a path on this site", () => {
  const origin = SITE;
  for (const ok of ["/admin", "/admin/content", "/admin/outreach?days=7", "/blog/some-essay/"]) assert.equal(safeNext(ok, origin), ok);
  for (const bad of ["//evil.example", "/\\evil.example", "\\\\evil.example", "https://evil.example/admin", "evil.example", "/a/..//evil.example", "/\t/evil.example", "/\n/evil.example",
    "/admin\\..\\x", "javascript:alert(1)", "", null, undefined, 7, "/" + "a".repeat(400), "/auth/login", "/auth/callback?code=x", "/auth"]) {
    assert.equal(safeNext(bad, origin), "/admin", String(bad));
  }
});
test("an address from a link never becomes the page to come back to", async () => {
  const env = envOf(), idp = mochlos();
  try {
    for (const next of ["https://evil.example/", "//evil.example/", "/\\evil.example", "/a/..//evil.example"]) {
      const { returned } = await signIn(env, idp, { next });
      assert.deepEqual([returned.status, returned.headers.get("location")], [302, "/admin"], next);
    }
  } finally {
    idp.stop();
  }
});

test("a wrong state, a missing or wrong iss, and no cookie are each refused, and the cookie is spent", async () => {
  const env = envOf(), idp = mochlos();
  try {
    const attempt = async (change) => {
      const who = browser(env), started = await who.go("/auth/login");
      const back = new URL(idp.back(started.headers.get("location")));
      change(back.searchParams, who);
      const res = await who.go(back.href);
      assert.equal(res.status, 400);
      assert.ok(!who.jar.has("__Host-signin") && !who.jar.has("__Host-session"));
      assert.ok(!res.headers.getSetCookie().some((l) => l.startsWith("__Host-session=")));
      return res.text();
    };
    assert.match(await attempt((q) => q.set("state", "A".repeat(43))), /did not finish/);
    assert.match(await attempt((q) => q.delete("state")), /did not finish/);
    assert.match(await attempt((q) => q.delete("iss")), /did not finish/);
    assert.match(await attempt((q) => q.set("iss", "https://elsewhere.example")), /did not finish/);
    assert.match(await attempt((q) => q.delete("code")), /did not finish/);
    assert.match(await attempt((q, who) => who.jar.clear()), /ran out/);
    assert.match(await attempt((q, who) => who.jar.set("__Host-signin", "not.a.cookie")), /ran out/);
    // Another browser's state: someone else's start, this browser's cookie.
    const other = new URL((await browser(env).go("/auth/login")).headers.get("location")).searchParams.get("state");
    assert.match(await attempt((q) => q.set("state", other)), /did not finish/);
    // None of these got as far as Mochlos's token endpoint, and none started a session.
    assert.equal(idp.calls.filter((c) => c.url.endsWith("/oauth/token")).length, 0);
    assert.equal(count(env, "site_signin"), 0);
  } finally {
    idp.stop();
  }
});

test("a reused code is refused", async () => {
  const env = envOf(), idp = mochlos();
  try {
    const who = browser(env), started = await who.go("/auth/login");
    const flow = who.jar.get("__Host-signin"), back = idp.back(started.headers.get("location"));
    assert.equal((await who.go(back)).status, 302);
    assert.equal(count(env, "site_signin"), 1);
    // The same address again, in the same browser: its sign-in cookie is gone.
    assert.match(await (await who.go(back)).text(), /ran out/);
    // And with the cookie put back, as a copy of the whole exchange would have it: Mochlos refuses the code.
    const copy = browser(env);
    copy.jar.set("__Host-signin", flow);
    const again = await copy.go(back);
    assert.equal(again.status, 400);
    assert.match(await again.text(), /used already/);
    assert.ok(!copy.jar.has("__Host-session"));
    assert.equal(count(env, "site_signin"), 1);
  } finally {
    idp.stop();
  }
});

test("a tampered id_token is refused, whatever was changed", async () => {
  const env = envOf(), idp = mochlos();
  try {
    const now = Math.floor(Date.now() / 1000);
    const refused = async (options, label) => {
      const { who, returned } = await signIn(env, idp, { options });
      assert.equal(returned.status, 400, label);
      assert.match(await returned.text(), /could not be confirmed/, label);
      assert.ok(!who.jar.has("__Host-session"), label);
    };
    // A good token with its claims rewritten and the old signature kept.
    const good = await jwt({ iss: ISSUER, aud: CLIENT, sub: "user-1", email: "someone@example.com", nonce: "n", exp: now + 300 });
    const [h, , s] = good.split(".");
    await refused({ token: `${h}.${b64url(JSON.stringify({ iss: ISSUER, aud: CLIENT, sub: "user-1", email: OWNER, nonce: "n", exp: now + 300 }))}.${s}` }, "rewritten claims");
    await refused({ key: strangerKey }, "signed by another key under the same key name");
    await refused({ claims: { aud: "app-ffffffffffffffff" } }, "for another product");
    await refused({ claims: { aud: [CLIENT, "app-ffffffffffffffff"] } }, "for several products");
    await refused({ claims: { iss: "https://elsewhere.example" } }, "from another issuer");
    await refused({ claims: { exp: now - 1 } }, "run out");
    await refused({ claims: { exp: undefined } }, "no expiry");
    await refused({ claims: { nonce: "A".repeat(43) } }, "another sign-in's nonce");
    await refused({ claims: { nonce: undefined } }, "no nonce");
    await refused({ claims: { sub: "" } }, "no sub");
    await refused({ claims: { email: undefined } }, "no email");
    await refused({ claims: { email_verified: false } }, "an unverified email");
    await refused({ token: "" }, "no token");
    await refused({ token: "a.b" }, "not a token");
    const body = { iss: ISSUER, aud: CLIENT, sub: "user-1", email: OWNER, exp: now + 300 };
    await refused({ token: `${b64url(JSON.stringify({ alg: "none", kid: "k1" }))}.${b64url(JSON.stringify(body))}.` }, "unsigned");
    await refused({ token: await jwt(body, { header: { alg: "RS256", kid: "k2" } }) }, "a key Mochlos does not publish");
    await refused({ token: await jwt(body, { header: { alg: "RS256" } }) }, "no key name");
    assert.equal(count(env, "site_signin"), 0);
    assert.equal(count(env, "site_owner"), 0);

    // readIdToken on its own: the same token passes with the right nonce and fails a moment after it runs out.
    const token = await jwt({ ...body, nonce: "n" });
    assert.equal((await readIdToken(token, { issuer: ISSUER, clientId: CLIENT, nonce: "n" })).sub, "user-1");
    assert.equal(await readIdToken(token, { issuer: ISSUER, clientId: CLIENT, nonce: "n", now: (now + 300) * 1000 }), null);
    assert.equal(await readIdToken(token, { issuer: ISSUER, clientId: CLIENT, nonce: "" }), null);
  } finally {
    idp.stop();
  }
});

test("an error from Mochlos is shown plainly, with a way to try again", async () => {
  const env = envOf(), who = browser(env);
  const started = await who.go("/auth/login?next=/admin/content");
  const state = new URL(started.headers.get("location")).searchParams.get("state");
  const res = await who.go(`/auth/callback?error=access_denied&error_description=${encodeURIComponent('<b>Not "invited"</b>')}&state=${state}&iss=${encodeURIComponent(ISSUER)}`);
  const html = await res.text();
  assert.equal(res.status, 400);
  assert.match(html, /&lt;b&gt;Not &quot;invited&quot;&lt;\/b&gt;/);
  assert.ok(!html.includes("<b>"));
  assert.match(html, /<a class="go" href="\/auth\/login\?next=%2Fadmin%2Fcontent">Try again<\/a>/);
  assert.match(res.headers.get("content-security-policy"), /default-src 'none'/);
  assert.match(res.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.ok(!who.jar.has("__Host-signin"));
  // The same error with a state that is not this browser's says nothing of it.
  await who.go("/auth/login");
  assert.ok(!(await (await who.go(`/auth/callback?error=access_denied&error_description=hello&state=${"B".repeat(43)}&iss=${encodeURIComponent(ISSUER)}`)).text()).includes("hello"));
});

test("only the owner gets a session, and the owner is a person at Mochlos, not an address", async () => {
  const env = envOf(), idp = mochlos();
  try {
    // Someone else, before the owner has ever signed in: turned away, and the admin is still unclaimed.
    const stranger = await signIn(env, idp, { person: { sub: "user-9", email: "someone@example.com" } });
    assert.equal(stranger.returned.status, 403);
    assert.match(await stranger.returned.text(), /someone@example\.com/);
    assert.ok(!stranger.who.jar.has("__Host-session"));
    assert.deepEqual([count(env, "site_owner"), count(env, "site_signin")], [0, 0]);

    // The first sign-in from OWNER_EMAIL claims it.
    const owner = await signIn(env, idp, { person: { sub: "user-1", email: OWNER.toUpperCase() } });
    assert.equal(owner.returned.status, 302);
    assert.deepEqual(env.ANALYTICS_DB.sqlite.prepare("SELECT sub, email FROM site_owner").all().map((r) => [r.sub, r.email]), [["user-1", OWNER]]);

    // The same address on a different account does not open it; the same account with a new address does.
    const lookalike = await signIn(env, idp, { person: { sub: "user-2", email: OWNER } });
    assert.equal(lookalike.returned.status, 403);
    assert.match(await lookalike.returned.text(), /different Mochlos account/);
    const moved = await signIn(env, idp, { person: { sub: "user-1", email: "new-address@example.com" } });
    assert.equal(moved.returned.status, 302);
    assert.equal((await signedIn(moved.who.request("/admin"), env)).sub, "user-1");
    assert.equal(count(env, "site_owner"), 1);
    assert.equal(count(env, "site_signin"), 2);

    // A session row for anyone who is not the owner opens nothing, should one ever exist.
    env.ANALYTICS_DB.sqlite.prepare("UPDATE site_owner SET sub = 'user-7'").run();
    assert.equal(await signedIn(owner.who.request("/admin"), env), null);
  } finally {
    idp.stop();
  }
});

test("with no OWNER_EMAIL nobody can claim the admin", async () => {
  const env = envOf({ OWNER_EMAIL: "" }), idp = mochlos();
  try {
    assert.equal((await signIn(env, idp, { person: { sub: "user-1", email: OWNER } })).returned.status, 403);
    assert.equal(count(env, "site_owner"), 0);
  } finally {
    idp.stop();
  }
});

test("signing out ends the session, and only this site can ask for it", async () => {
  const env = envOf(), idp = mochlos();
  try {
    const { who } = await signIn(env, idp);
    const elsewhere = await signIn(env, idp); // the owner's other browser
    assert.ok(await signedIn(who.request("/admin"), env));
    const kept = who.jar.get("__Host-session");

    // Another site's form, a request with no origin, and a GET: none signs the owner out.
    assert.equal((await who.go("/auth/logout", { method: "POST", headers: { origin: "https://evil.example" } })).status, 403);
    assert.equal((await who.go("/auth/logout", { method: "POST" })).status, 403);
    assert.equal((await who.go("/auth/logout")).status, 404);
    assert.ok(await signedIn(who.request("/admin"), env));

    const out = await who.go("/auth/logout", { method: "POST", headers: { origin: SITE } });
    assert.deepEqual([out.status, out.headers.get("location")], [303, "/auth/signed-out"]);
    assert.ok(out.headers.getSetCookie().includes("__Host-session=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax"));
    assert.equal(await signedIn(who.request("/admin"), env), null);
    // The cookie's old value is worth nothing: the session is gone from the database, not only from the browser.
    assert.equal(await signedIn(new Request(SITE + "/admin", { headers: { cookie: `__Host-session=${kept}` } }), env), null);
    assert.ok(await signedIn(elsewhere.who.request("/admin"), env)); // the other browser's session is its own

    // The signed-out page carries the sign-in control.
    const page = await who.go("/auth/signed-out");
    assert.equal(page.status, 200);
    assert.match(await page.text(), /<a class="go" href="\/auth\/login">Sign in<\/a>/);
  } finally {
    idp.stop();
  }
});

test("a session lasts thirty days and is swept once it has run out", async () => {
  const env = envOf(), idp = mochlos();
  try {
    const { who } = await signIn(env, idp);
    const day = 86400_000, now = Date.now();
    assert.ok(await signedIn(who.request("/admin"), env, now + 29 * day));
    assert.equal(await signedIn(who.request("/admin"), env, now + 30 * day + 60_000), null);
    await signInScheduled(env, now + 29 * day);
    assert.equal(count(env, "site_signin"), 1);
    await signInScheduled(env, now + 31 * day);
    assert.equal(count(env, "site_signin"), 0);
    await signInScheduled(envOf()); // a database nobody has signed in to: nothing to sweep, no error
  } finally {
    idp.stop();
  }
});

// ── The admin's gate (analytics.mjs), which imports the admin's .html files as text the way the Worker's bundler does. ──
register(`data:text/javascript,${encodeURIComponent(`
import { readFile } from "node:fs/promises";
export async function load(url, context, next) {
  if (!url.endsWith(".html")) return next(url, context);
  return { format: "module", shortCircuit: true, source: "export default " + JSON.stringify(await readFile(new URL(url), "utf8")) };
}`)}`);
const { handleAnalytics } = await import("./analytics.mjs");
const assets = { fetch: async (request) => (new URL(request.url).pathname === "/__not_found__" ? new Response("the site's 404", { status: 404 }) : new Response("<html></html>")) };
const admin = (env, request) => handleAnalytics(request, env, { waitUntil() {} });

test("/admin with Mochlos sign-in: signed out goes to sign in, its data answers 404, signed in opens it", async () => {
  const env = envOf({ ASSETS: assets }), idp = mochlos();
  try {
    const out = await admin(env, new Request(SITE + "/admin/content?days=7"));
    assert.deepEqual([out.status, out.headers.get("location")], [302, "/auth/login?next=%2Fadmin%2Fcontent%3Fdays%3D7"]);
    for (const request of [new Request(SITE + "/admin/api/leads"), new Request(SITE + "/admin/api/links", { method: "POST", headers: { origin: SITE }, body: "{}" }), new Request(SITE + "/admin", { method: "POST" })]) {
      const res = await admin(env, request);
      assert.deepEqual([res.status, await res.text()], [404, "the site's 404"]);
    }
    // A Cloudflare Access cookie is not what opens it any more, well-formed or not.
    assert.equal((await admin(env, new Request(SITE + "/admin", { headers: { cookie: "CF_Authorization=a.b.c" } }))).status, 302);

    const { who, returned } = await signIn(env, idp, { next: "/admin/content?days=7" });
    assert.equal(returned.headers.get("location"), "/admin/content?days=7");
    const page = await admin(env, who.request("/admin/content?days=7"));
    assert.equal(page.status, 200);
    assert.match(await page.text(), /<form method="post" action="\/auth\/logout"><button>Sign out<\/button><\/form>/);
    assert.notEqual((await admin(env, who.request("/admin/api/outreach"))).status, 404);

    // Someone who signed in and was turned away has no session, so nothing opens.
    const stranger = await signIn(env, idp, { person: { sub: "user-9", email: "someone@example.com" } });
    assert.equal((await admin(env, stranger.who.request("/admin"))).status, 302);

    // Signed out again, the same browser is sent back to sign in.
    await who.go("/auth/logout", { method: "POST", headers: { origin: SITE } });
    assert.equal((await admin(env, who.request("/admin/content"))).status, 302);
  } finally {
    idp.stop();
  }
});

test("/admin on Cloudflare Access, as before: a Mochlos session opens nothing and nobody is sent to sign in", async () => {
  const env = envOf({ ASSETS: assets }), idp = mochlos();
  try {
    const { who } = await signIn(env, idp);
    const access = { ...env, ADMIN_SIGN_IN: "access", ACCESS_TEAM_DOMAIN: "team.example", ACCESS_AUD: "aud" };
    for (const path of ["/admin", "/admin/content", "/admin/api/leads"]) assert.equal((await admin(access, who.request(path))).status, 404);
    assert.equal((await handleSignIn(who.request("/auth/login"), access, {})).status, 404);
    // This machine's own switch still opens it, with no way out in the footer because there is nothing to sign out of.
    const dev = await admin({ ...access, DEV_ADMIN: "1" }, new Request("http://localhost:8787/admin"));
    assert.equal(dev.status, 200);
    assert.ok(!(await dev.text()).includes("/auth/logout"));
  } finally {
    idp.stop();
  }
});
