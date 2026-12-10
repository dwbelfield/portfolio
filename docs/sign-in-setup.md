# Signing in to the admin with Mochlos: setup

`/admin` is guarded by the site's own sign-in, through Mochlos (<https://mochlos.dev/connect.md>), in place of
Cloudflare Access. The code is in `worker/signin.mjs`. It is on because `ADMIN_SIGN_IN` in `wrangler.jsonc` is
`"mochlos"`: set to `"access"`, nothing below is live, `/auth/*` is the site's 404 and no cookie is set.

There is no client secret and nothing to paste: sign-in is a public client with PKCE. The issuer
(`https://mochlos.dev`) and the client id (`app-92cff41d204d768a`) are in `wrangler.jsonc`.

## 1. Enter the return address in Mochlos

In Mochlos, open your company, then Sign-in. Under Settings, put this in Return addresses and press Save:

```
https://derekbelfield.com/auth/callback
```

For work on this machine (`npx wrangler dev --port 8787`), add this on a second line there as well:

```
http://localhost:8787/auth/callback
```

Mochlos refuses any return address that is not there character for character.

## 2. Sign in to Mochlos as the owner

The admin opens for one person. The first sign-in whose address is `OWNER_EMAIL` in `wrangler.jsonc`
(`dwbelfield@gmail.com`) claims it; from then on it opens only for that Mochlos account, by its permanent id, whatever
address the account carries later. So the first time, sign in at Mochlos with that address.

Who can sign in can stay on **Invited only**: Mochlos lets a company's own administrators through, and the site turns
away everyone but the owner in any case.

## 3. It is on

One line in `wrangler.jsonc` decides:

```jsonc
"ADMIN_SIGN_IN": "mochlos",
```

Open <https://derekbelfield.com/admin>. Signed out, it goes to Mochlos and comes back to the page you asked for.
**Sign out** is at the foot of every admin page.

Once that works, the Cloudflare Access application "derekbelfield.com admin" (Zero Trust → Access → Applications) can
be deleted. Until it is, Access still asks first and the site's sign-in second. To go back, set `ADMIN_SIGN_IN` to
`"access"` and merge; the Access values are still in `wrangler.jsonc`, and going back needs the Access application to
still exist.

## What it sets

Two cookies, only on a sign-in. Both are HttpOnly, Secure, SameSite=Lax, for `derekbelfield.com` alone (no
subdomains), path `/`.

| Cookie | Set when | Lasts | Holds |
|---|---|---|---|
| `__Host-signin` | a sign-in starts: `/auth/login`, or a signed-out visit to `/admin` | 10 minutes, cleared on return | the three one-time values the exchange is checked against, and the page to come back to |
| `__Host-session` | Mochlos has confirmed the owner | 30 days, or until Sign out | a random id; the database keeps only its SHA-256 |

A page of the public site never sets either. On `localhost` the names are `signin` and `session`.

## Routes

| Route | Does |
|---|---|
| `GET /auth/login?next=/admin/…` | starts a sign-in and sends the browser to Mochlos |
| `GET /auth/callback` | the return address: checks the answer, starts the session, goes on to `next` |
| `POST /auth/logout` | ends the session |
| `GET /auth/signed-out` | says so, with a Sign in button |

## Testing on this machine

`.dev.vars` (never deployed) decides: `DEV_ADMIN=1` opens `/admin` with no sign-in at all, so take it out to go
through Mochlos. Sessions then live in wrangler's local database, not the real one.

```powershell
node --test worker/signin.test.mjs
```

## Handing the admin to another Mochlos account

The owner is kept in the table `site_owner`. If the Mochlos account is ever deleted and made again, it gets a new id
and the admin will say "Not the owner's account". Clear the claim and the old sessions, then sign in again:

```powershell
npx wrangler d1 execute portfolio-analytics --remote --command "DELETE FROM site_owner; DELETE FROM site_signin;"
```
