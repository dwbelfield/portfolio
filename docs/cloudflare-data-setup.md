# Cloudflare's numbers in the admin: one-time setup

The admin's **Health** screen (the link at the foot of every admin page) shows what the site's own counting cannot see: AI assistants and crawlers, search engines,
the previews apps draw when someone pastes a link, and how many pages went to browsers that never reported in. Those
numbers come from Cloudflare, which serves the site and sees every request. The code is in `worker/edge.mjs`.

Until the secret below exists the page says so and shows nothing from Cloudflare. Nothing else on the site depends on it.

Only you can do this: it needs your Cloudflare sign-in. Allow five minutes.

## What the site is allowed to do

One API token with one permission: read the analytics of the `derekbelfield.com` zone. It cannot change anything, and
it cannot read anything else in the account. The Worker uses it to ask one question a day per day of traffic: how many
requests each user agent made for each page. The answer has no addresses in it.

## 1. Create the token

1. Go to <https://dash.cloudflare.com/profile/api-tokens> and choose **Create Token**.
2. At the bottom, **Custom token → Get started**.
3. Token name: `derekbelfield.com analytics (read)`.
4. Permissions: **Zone** · **Analytics** · **Read**. One row, nothing else.
5. Zone Resources: **Include** · **Specific zone** · `derekbelfield.com`.
6. Leave Client IP Address Filtering and TTL empty.
7. **Continue to summary → Create Token**, and copy the token. Cloudflare shows it once.

## 2. Give it to the Worker

From the project folder:

```powershell
npx wrangler secret put CF_ANALYTICS_TOKEN
```

Paste the token when asked. It is stored as a Worker secret, never in `wrangler.jsonc` or the repository, and takes
effect at once without a deploy.

## 3. Check it

Open <https://derekbelfield.com/admin/health>. The first time, it reads the last 30 days from Cloudflare a few days
at a time (a line at the top counts them down), then draws. After that the day's numbers are read once a day, and
again when you open the page.

## What is stored

A summary per day in the `site_edge` table of the analytics database, kept 180 days:

- requests by named software (for example "OpenAI GPTBot") and the pages it asked for;
- two totals for browsers: pages served and files served. Browsers are never listed by name or by user agent;
- for each download, how often it was served to a browser.

Nothing from Cloudflare is added to the visitor numbers. A browser's page loads are only set against what the site
counted itself, to show how many it missed. Each day is stored by replacing it, so reading a day twice cannot double it.

## If it stops working

The page shows Cloudflare's reason at the top, and keeps the last numbers that came through.

- **"Authentication error" or "not authorized"**: the token was deleted, rolled, or lacks the permission. Make a new
  one (step 1) and run step 2 again.
- **"The token can read more than one zone"**: the token was made for all zones. Either make it again for the one
  zone, or name the zone: `npx wrangler secret put CF_ZONE_ID` with the Zone ID from the domain's Overview page.

To turn it off: `npx wrangler secret delete CF_ANALYTICS_TOKEN`, and delete the token on the API Tokens page.

## Running it locally

`EDGE_STUB=1` in `.dev.vars` (never deployed) makes up a few days of numbers so the page can be opened with
`npx wrangler dev` without a token.
