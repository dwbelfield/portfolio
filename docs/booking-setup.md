# Booking: one-time Google setup

The `/book` page books meetings straight onto your Google calendar. The code is in `worker/booking.mjs`; the rules
(meeting lengths, hours, buffers, limits) are in `worker/booking-rules.mjs`.

Until the three secrets below exist, `/api/book/*` answers `503 {"error":"unavailable"}` and `/book` shows the email
link instead of the picker. Nothing else on the site depends on them.

Only you can do these steps: they need your Google sign-in and your Cloudflare sign-in. Allow about fifteen minutes.

## What the site is allowed to do

It asks Google for two permissions, the narrowest that cover the job:

| Scope | What Google calls it | Used for |
| --- | --- | --- |
| `https://www.googleapis.com/auth/calendar.freebusy` | View your availability in your calendars | Finding open times. It sees when you are busy, not what the events are. |
| `https://www.googleapis.com/auth/calendar.events.owned` | See, create, change, and delete events on Google calendars you own | Creating a booked meeting, and deleting it when someone cancels. |

It does not ask for Gmail, contacts, or calendars other people share with you.

## 1. Create a Google Cloud project

1. Go to <https://console.cloud.google.com/> signed in as `dwbelfield@gmail.com`.
2. Project picker (top bar) → **New project**. Name it something like `derekbelfield-booking`. No organisation, no billing account needed.
3. Make sure the new project is the one selected in the top bar for every step below.

## 2. Enable the Calendar API

**APIs & Services → Library**, search for **Google Calendar API**, open it, **Enable**.

## 3. Set up the consent screen, and publish it

Google now calls this **Google Auth Platform** (left menu, or search for it). The first visit walks you through it.

1. **Branding**: app name `derekbelfield.com booking`, support email and developer contact `dwbelfield@gmail.com`. No logo, no domains needed.
2. **Audience**: user type **External**.
3. **Audience → Publishing status → Publish app**, so the status reads **In production**.

Step 3 matters. Google's OAuth documentation says a project "with an OAuth consent screen configured for an
external user type and a publishing status of 'Testing' is issued a refresh token expiring in 7 days". Left in
Testing, booking would work for a week and then stop. In production, the token does not expire on a timer.

Publishing does not mean Google reviews anything or that anyone else can use it. Because the app asks for calendar
permissions and is not verified, Google shows a "Google hasn't verified this app" warning when someone approves it.
You are the only person who ever will, so that warning is expected and verification is not needed. (Unverified apps
are capped at 100 users over the life of the project; you use one.)

Publish **before** step 5. A token issued while the app was still in Testing keeps its seven-day life.

4. **Data Access → Add or remove scopes**: add the two scopes in the table above (paste them into "Manually add scopes" if they are not in the list), then **Save**.

## 4. Create the OAuth client

**Google Auth Platform → Clients → Create client**.

- Application type: **Web application**
- Name: `booking worker`
- Authorized redirect URIs: `https://developers.google.com/oauthplayground`
- Leave "Authorized JavaScript origins" empty.

Create it, then copy the **Client ID** and **Client secret**. Keep the tab open; you need both twice.

## 5. Approve it once and get the refresh token

Google's OAuth Playground does the one-time approval, using your own client so the token belongs to your project.

1. Open <https://developers.google.com/oauthplayground>.
2. Gear icon (top right) → tick **Use your own OAuth credentials** → paste the Client ID and Client secret. Leave "Access type" on **Offline**. Close the panel.
3. Step 1, "Input your own scopes": paste both scopes with a space between them, then **Authorize APIs**:

   ```
   https://www.googleapis.com/auth/calendar.freebusy https://www.googleapis.com/auth/calendar.events.owned
   ```

4. Choose `dwbelfield@gmail.com`. On the "Google hasn't verified this app" screen choose **Advanced → Go to derekbelfield.com booking**, tick both permissions, **Continue**.
5. Step 2: **Exchange authorization code for tokens**. Copy the **Refresh token** (it starts `1//`).

The Playground says it revokes refresh tokens after 24 hours; that applies to its own built-in credentials, not to a
token made with yours ("You can avoid this by specifying your own application OAuth credentials").

## 6. Store the three secrets

From the repository folder, signed in to Cloudflare with wrangler (`npx wrangler login` if it asks). Each command
prompts for the value; paste it there, so it never lands in your shell history or in a file.

```powershell
npx wrangler secret put GOOGLE_CLIENT_ID
```

```powershell
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

```powershell
npx wrangler secret put GOOGLE_REFRESH_TOKEN
```

The secrets are stored encrypted on the Worker and survive every later deploy. They must never go in
`wrangler.jsonc`, `.dev.vars` or anywhere else in the repository.

Optional, a fourth: `BOOKING_SECRET`, any long random string. It signs the cancel links. Without it the Worker
derives the signing key from `GOOGLE_CLIENT_SECRET`, which is fine, but replacing the Google client would then break
cancel links already sent. Set it if you want them to survive that.

Setting a secret takes effect at once on whatever version of the site is live. It is safe to set them before the
booking code is merged: the old code ignores them.

## 7. Check it

1. <https://derekbelfield.com/api/book/slots?type=intro> should answer `{"ok":true,…,"slots":[…]}`. A `503` means a secret is missing or Google refused; the next step says which.
2. <https://derekbelfield.com/admin>. No notice under the heading means Google is connected. Otherwise it names the problem.
3. Book a call on <https://derekbelfield.com/book/> with a second email address of yours. Check that the event is on your calendar with a Meet link, that the invitation arrived at the other address, and that the booking is under Calls on the admin's Leads screen. Then cancel it with the link in the invitation and check that it leaves the calendar.

This last check is the first time the code meets the real Google API: everything before it was tested against a
stand-in. If step 1 fails with the secrets set, see below.

## If booking stops working

The admin's Leads screen says why (and Health, in the footer), and `/book` falls back to the email link in the meantime.

- **"Google no longer accepts the refresh token"** (`invalid_grant`). The token was revoked or has expired. Check
  **Audience** still says In production, then repeat steps 5 and 6 for `GOOGLE_REFRESH_TOKEN` only. Besides the
  seven-day Testing rule, Google ends a refresh token when you remove the app's access in your Google account
  (<https://myaccount.google.com/connections>) or when it goes unused for six months. The site uses it every time
  someone opens `/book`, so the second is unlikely.
- **"Google could not be reached"** with the secrets set, from the first day. Most likely a permission: confirm the
  Calendar API is enabled (step 2) and that both scopes were ticked on the approval screen (step 5.4). If free/busy
  is still refused, add `https://www.googleapis.com/auth/calendar.events.freebusy` to the scopes in steps 3.4 and
  5.3 and approve again. Run `npx wrangler tail` while loading `/api/book/slots?type=intro` to see the line
  `booking <kind> <status>`.

## Living with it

- **Blocking time.** Anything on your main calendar marked **Busy** blocks its slot, with fifteen minutes either
  side. All-day events are **Free** by default in Google Calendar: set a holiday or a day off to Busy or it will not
  block anything.
- **Other calendars.** Only the main calendar is checked. To have another one block time too, add its id to
  `busyCalendars` in `worker/booking-rules.mjs` (the id is under that calendar's Settings → Integrate calendar).
- **Cancelling.** The guest's invitation carries a cancel link, and each upcoming call on the admin's Leads screen has a Cancel button. Both delete
  the event and have Google email the other side. If you delete a meeting in Google Calendar directly, press Cancel
  on the Leads screen as well: the site keeps its own record and would otherwise go on treating that time as taken.
- **Changing the rules.** Meeting types and lengths, hours, buffer, notice, how far ahead, the daily cap and the
  abuse limits are all in `worker/booking-rules.mjs`. The page reads the same file.
- **What is stored.** Name, email, note, the time, and where the visitor came from, in the `site_bookings` table of
  the analytics database, deleted 180 days after the meeting by the daily cron.
- **Who booked, among your visitors.** When the person booking is a visitor the analytics already follow, the booking
  keeps that visitor's returning-visitor key, and the admin shows the name they typed on their visits: on the Leads
  screen ("booked a call"), and under **Visits** when you open a booking. It never happens for a visit from the EU, EEA,
  UK or Switzerland, a browser that sends Global Privacy Control or Do Not Track, or one that blocks the page beacon;
  those bookings show "None matched". The match is by connection and browser, so a colleague on the same office
  network with the same kind of browser can show under the name too. The privacy page says all of this.

## Running it locally without Google

Add two lines to `.dev.vars` (git-ignored, never deployed), then start the `worker` preview:

```
DEV_ADMIN=1
BOOKING_STUB=1
```

`BOOKING_STUB=1` replaces Google with a stand-in on `localhost` only: every time is free, bookings are stored in the
local D1 database, and nothing is sent to anyone. `BOOKING_STUB_BUSY` may hold a JSON list such as
`[{"start":"2026-12-08T16:00:00Z","end":"2026-12-08T17:00:00Z"}]` to pretend something is on the calendar. Run
`npm run build` first (and stop the preview while it runs), since the Worker serves `./out`.

Tests: `node --test worker/booking.test.mjs`.
