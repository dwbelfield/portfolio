// node --test worker/identify.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { browserOf, channelOf, parseRdap, hostHint, nameCompany, cacheRange, ipHex } from "./identify.mjs";
import { parseIp } from "./gtm/visitors/net.mjs";
import { rollUp } from "./report.mjs";

const card = (fn, kind = "org", label = "1 Main St\nDallas\nTX\n75201\nUnited States") => ["vcard", [["version", {}, "text", "4.0"], ["fn", {}, "text", fn], ["adr", { label }, "text", []], ["kind", {}, "text", kind]]];
const rdap = (over = {}) => ({ name: "ACME-NET", type: "REASSIGNMENT", startAddress: "50.200.10.8", endAddress: "50.200.10.15", cidr0_cidrs: [{ v4prefix: "50.200.10.8", length: 29 }],
  entities: [{ roles: ["abuse"], vcardArray: card("Jane Admin", "individual") }, { roles: ["registrant"], vcardArray: card("ACME DENTAL LLC") }], ...over });

test("browser, system and device", () => {
  assert.deepEqual(browserOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0"), { device: "Desktop", browser: "Edge", os: "Windows", app: null });
  assert.equal(browserOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1").browser, "Safari");
  const li = browserOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 [LinkedInApp]/9.30");
  assert.deepEqual([li.device, li.os, li.app], ["Phone", "iOS", "LinkedIn app"]);
  assert.equal(browserOf("Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131 Safari/537.36").device, "Tablet");
});

test("channels", () => {
  assert.equal(channelOf({}), "Direct");
  assert.equal(channelOf({ referrer: "google.com" }), "Search");
  assert.equal(channelOf({ referrer: "google.co.uk" }), "Search");
  assert.equal(channelOf({ referrer: "gemini.google.com" }), "AI assistant");
  assert.equal(channelOf({ source: "chatgpt.com" }), "AI assistant");
  assert.equal(channelOf({ referrer: "linkedin.com" }), "Social");
  assert.equal(channelOf({ source: "linkedin" }), "Social");
  assert.equal(channelOf({ referrer: "app.greenhouse.io" }), "Hiring tool");
  assert.equal(channelOf({ referrer: "acme.wd5.myworkdayjobs.com" }), "Hiring tool");
  assert.equal(channelOf({ referrer: "mail.google.com" }), "Email");
  assert.equal(channelOf({ source: "resume", medium: "email" }), "Email");
  assert.equal(channelOf({ source: "resume" }), "Campaign");
  assert.equal(channelOf({ referrer: "someblog.dev" }), "Referral");
  assert.equal(channelOf({ app: "LinkedIn app" }), "Social");
});

test("registry record: the registrant organisation, never a contact or a private customer", () => {
  const r = parseRdap(rdap());
  assert.deepEqual([r.org, r.place, r.type, r.range], ["ACME DENTAL LLC", "Dallas, TX", "REASSIGNMENT", "50.200.10.8/29"]);
  assert.equal(parseRdap(rdap({ entities: [{ roles: ["registrant"], vcardArray: card("Private Customer") }] })).org, null);
  assert.equal(parseRdap(rdap({ entities: [{ roles: ["registrant"], vcardArray: card("John Smith", "individual") }] })).org, null);
  assert.equal(parseRdap(rdap({ entities: [{ roles: ["administrative"], vcardArray: card("Some Person", "") }] })).org, null);
});

test("reverse DNS: a company's domain, not a provider's numbered name", () => {
  assert.deepEqual(hostHint("gw1.dal.acmedental.com.", "Comcast Cable Communications, LLC"), { domain: "acmedental.com", line: null, generic: false });
  assert.equal(hostHint("c-73-12-34-56.hsd1.tx.comcast.net", "Comcast Cable Communications, LLC").domain, null);
  assert.equal(hostHint("c-73-12-34-56.hsd1.tx.comcast.net").line, "residential");
  assert.equal(hostHint("50-200-10-9-static.hfc.comcastbusiness.net").line, "business");
  assert.equal(hostHint("ec2-3-80-1-2.compute-1.amazonaws.com").domain, null);
  assert.equal(hostHint("mail.example.co.uk").domain, "example.co.uk");
  assert.equal(hostHint("host.spectrum.com", "Charter Communications").domain, null);
});

test("naming a company", () => {
  const registry = parseRdap(rdap());
  // A business customer of an ISP, named by the registry.
  assert.deepEqual(nameCompany({ asn: 7922, asOrganization: "Comcast Cable Communications, LLC", registry, rdns: null }),
    { company: "ACME DENTAL LLC", domain: null, source: "registry", kind: "business", netClass: "isp" });
  // A company's own network.
  assert.equal(nameCompany({ asn: 714, asOrganization: "Apple Inc.", registry: null, rdns: null }).source, "network");
  // Home internet with nothing on record: unnamed.
  assert.equal(nameCompany({ asn: 7922, asOrganization: "Comcast Cable Communications, LLC", registry: parseRdap(rdap({ type: "DIRECT ALLOCATION", entities: [{ roles: ["registrant"], vcardArray: card("Comcast Cable Communications, LLC") }] })), rdns: hostHint("c-73-1-2-3.hsd1.tx.comcast.net") }).company, null);
  // The registry repeating the ISP's own name is not a customer.
  assert.equal(nameCompany({ asn: 7922, asOrganization: "COMCAST-7922", registry: parseRdap(rdap({ entities: [{ roles: ["registrant"], vcardArray: card("Comcast") }] })), rdns: null }).company, null);
  // A block handed on to a smaller provider names that provider, so it is not used.
  assert.equal(nameCompany({ asn: 7922, asOrganization: "Comcast", registry: parseRdap(rdap({ type: "REALLOCATION" })), rdns: null }).company, null);
  // Cloud, VPN and phone networks are never named.
  assert.equal(nameCompany({ asn: 16509, asOrganization: "Amazon.com, Inc.", registry, rdns: null }).company, null);
  // Reverse DNS alone is a probable name.
  assert.deepEqual(nameCompany({ asn: 7018, asOrganization: "AT&T Enterprises, LLC", registry: null, rdns: hostHint("vpn.acmedental.com") }).source, "rdns");
  // A university.
  assert.equal(nameCompany({ asn: 1, asOrganization: "University of Texas at Dallas", registry: null, rdns: null }).kind, "education");
});

test("what a registry answer is remembered for", () => {
  const ip = parseIp("50.200.10.9");
  assert.deepEqual(cacheRange(ip, parseRdap(rdap())), [ipHex(parseIp("50.200.10.8")), ipHex(parseIp("50.200.10.15"))]);
  assert.deepEqual(cacheRange(ip, parseRdap(rdap({ startAddress: "50.128.0.0", endAddress: "50.255.255.255" }))), ["32c80a00", "32c80aff"]);
});

// ── Rolling sessions up into visitors (report.mjs) ──

test("rollUp groups sessions that share a returning-visitor key, newest visitor first", () => {
  const out = rollUp([
    { id: "a", at: "2026-12-01T10:00:00Z", last: "2026-12-01T10:05:00Z", views: 2, secs: 30, vkey: "k1" },
    { id: "b", at: "2026-12-03T09:00:00Z", last: "2026-12-03T09:01:00Z", views: 1, secs: 5, vkey: "k2" },
    { id: "c", at: "2026-12-04T08:00:00Z", last: "2026-12-04T08:20:00Z", views: 3, secs: 60, vkey: "k1" },
  ]);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0].sessions.map((s) => s.id), ["c", "a"]);
  assert.deepEqual({ visits: out[0].visits, days: out[0].days, views: out[0].views, secs: out[0].secs, first: out[0].first, last: out[0].last, key: out[0].key },
    { visits: 2, days: 2, views: 5, secs: 90, first: "2026-12-01T10:00:00Z", last: "2026-12-04T08:20:00Z", key: "a" });
  assert.equal(out[1].visits, 1);
});

test("rollUp joins different devices that opened the same personal link, and whatever else those devices did", () => {
  const out = rollUp([
    { id: "laptop-link", at: "2026-12-01T10:00:00Z", vkey: "laptop", link: "jane" },
    { id: "phone-link", at: "2026-12-02T10:00:00Z", vkey: "phone", link: "jane" },
    { id: "phone-later", at: "2026-12-03T10:00:00Z", vkey: "phone" },
    { id: "stranger", at: "2026-12-03T11:00:00Z", vkey: "other" },
  ]);
  assert.equal(out.length, 2);
  assert.deepEqual(out.find((g) => g.visits === 3).sessions.map((s) => s.id), ["phone-later", "phone-link", "laptop-link"]);
});

test("rollUp joins two devices whose bookings were made under one email address", () => {
  const out = rollUp([
    { id: "laptop", at: "2026-12-01T10:00:00Z", vkey: "laptop", booker: "Ada", bookerEmail: "Ada@Example.com" },
    { id: "phone", at: "2026-12-02T10:00:00Z", vkey: "phone", booker: "Ada L.", bookerEmail: "ada@example.com" },
    { id: "someone-else", at: "2026-12-03T10:00:00Z", vkey: "other", booker: "Bob", bookerEmail: "bob@example.com" },
  ]);
  assert.deepEqual(out.map((g) => g.sessions.map((s) => s.id)), [["someone-else"], ["phone", "laptop"]]);
});

test("rollUp leaves a session with no key on its own", () => {
  const out = rollUp([{ id: "x", at: "2026-12-01T10:00:00Z" }, { id: "y", at: "2026-12-01T11:00:00Z" }]);
  assert.deepEqual(out.map((g) => g.visits), [1, 1]);
});
