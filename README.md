# Family Hub template

A standalone family dashboard you can copy onto a free Cloudflare account. It is the Family Hub layout — slim header, compact calendar, reading and learning, clubs, trips, homework, payments, challenges, spellings, and pinned post-its — with the bot removed.

Parents sign in with Cloudflare Access (email one-time PIN, free). They add dates, clubs, homework, and notes by hand. A parent chat wall stores messages in D1. An optional book-photo button uses Workers AI on the free tier and stays hidden when that binding is off. A separate Worker emails a short daily digest.

The sample family in this folder is fictional: **The Parker Family**, children **Leo** and **Maya**, parents **Sam** and **Alex**, school **Oakwood Primary**, site name `family.example`.

## Try it with no account

`demo/` is a static preview. It runs entirely in the browser: no Pages Functions, no Access login, and no D1 database. The Parker sample is loaded into `localStorage`, so a visitor can open every section and add, edit, or delete events, clubs, homework, payments, post-its, reading, challenges, and chat messages. A bar at the top says the changes stay in that browser, and **Reset demo** puts the Parker sample back. Book photos and file uploads explain that they need the full hub, and they do not call a server.

```bash
npm run build:demo
npx wrangler pages dev demo
```

Publish that folder on its own Pages project (do not deploy it as the private hub):

```bash
npx wrangler pages deploy demo --project-name family-hub-demo
```

`npm run build:demo` rebuilds `demo/` from `public/` plus the in-browser API. The steps below are the real hub, with Access and D1, for a family that wants to keep the data.

Plan on about one to two hours the first time for that full setup. Most of that is Access, Email Routing verification, and the first deploy.

## What you edit

`family.config.json` is the only family file. It holds the hub title, children (name, initial, emoji, colours), school, timezone, parent names and emails, and two switches:

- `features.parentChatWall` — parent-to-parent chat. `false` hides the button and the API.
- `features.bookPhotoAI` — book-cover fill-in. `false`, or no `AI` binding, hides the photo button. Typing a title still works.

After every edit:

```bash
node scripts/sync-config.mjs
```

That rewrites `public/family-config.js` (what the browser loads), `digest-worker/family.config.json`, and the digest Worker's send allow-list. Pages Functions read `family.config.json` directly.

## What you need

- A free Cloudflare account
- Node.js 20 or newer
- Two parent email addresses that can receive a one-time PIN
- A hostname for the site. `something.pages.dev` is enough for the pages. The **digest** needs a domain on this Cloudflare account so Email Routing can send mail (a `pages.dev` hostname cannot be the From address)

## 1. Configure the family

```bash
cd templates/family-hub   # or copy this folder into its own repository
# edit family.config.json
node scripts/sync-config.mjs
```

Copy the same `database_id` into both Wrangler files after step 2. Set `PUBLIC_BASE_URL` in `wrangler.toml` to the hostname you will actually use.

## 2. Create the database

```bash
npx wrangler login
npx wrangler d1 create family-hub
```

Paste the printed id into `database_id` in `wrangler.toml` and `digest-worker/wrangler.toml`.

```bash
npx wrangler d1 migrations apply family-hub --remote
```

Optional sample rows (new database only — skip this if you are about to enter a real family):

```bash
npx wrangler d1 execute family-hub --remote --file=seed-sample.sql
```

Check the schema locally if you want a dry run first:

```bash
npx wrangler d1 migrations apply family-hub --local
npx wrangler d1 execute family-hub --local --file=seed-sample.sql
```

## 3. Deploy the site

```bash
npx wrangler pages project create family-hub
npx wrangler pages deploy public --project-name family-hub
```

The deploy publishes `public/` and the Pages Functions in `functions/`. You get a `https://family-hub.pages.dev` URL (the exact host is shown in the command output). Put that URL in `PUBLIC_BASE_URL` and deploy once more if you want absolute file links to match.

Until Access is in place, the Functions fail closed: the placeholder team domain does not verify a JWT, so the page answers 401.

## 4. Cloudflare Access

In the Cloudflare dashboard, open **Zero Trust → Access → Applications → Add an application → Self-hosted**.

1. Application name: `Family hub`.
2. Domain: the `pages.dev` hostname, and your custom domain too if you add one later.
3. Identity provider: **One-time PIN**.
4. Policy action **Allow**. Include an **Emails** selector and add each parent address from `family.config.json`.
5. Open the application, find the **Application Audience (AUD)** tag, and copy the team domain (`your-team.cloudflareaccess.com`).

Put those into `wrangler.toml`:

```toml
ACCESS_TEAM_DOMAIN = "your-team.cloudflareaccess.com"
ACCESS_AUD = "the-aud-tag"
```

Deploy the site again. Visit the hostname, request a PIN for a parent address, and the hub should open. The chat wall shows that parent's name from `family.config.json` (matched to the Access email). Each parent can delete only their own messages.

A parent who is not listed in the config is signed in by Access and then refused by the Functions.

Local preview, without Access:

```bash
cp .dev.vars.example .dev.vars
npx wrangler pages dev public --port 8788
```

`DEV_AUTH_BYPASS` works only on localhost. Leave it out of `wrangler.toml`.

## 5. Book photos (optional)

Workers AI is on the free tier and has a daily limit. The photo is sent to the model and is not stored.

1. Keep `features.bookPhotoAI` set to `true`.
2. In `wrangler.toml`, uncomment:

```toml
[ai]
binding = "AI"
```

3. Run `node scripts/sync-config.mjs` if you changed the JSON, then deploy Pages again.

The **Take photo of book** button appears only when both the switch and the binding are on. Otherwise parents type the title. An ISBN in a JSON request to `POST /api/family/reading/scan` still looks the book up on Open Library.

## 6. Daily email digest

The Worker in `digest-worker/` uses the **same** D1 database. Once a day it collects calendar events, weekly clubs that fall in the window, homework and payments that are due or overdue, challenge due dates, and pinned shared notes. It emails each parent in `family.config.json`. It does not email anyone else: the send binding's allow-list is rewritten by `sync-config`.

Email Routing has to be on for the From domain.

1. Add the family's domain to this Cloudflare account (DNS can stay where it is only if you move the domain; Email Routing needs Cloudflare to host the DNS).
2. Prefer a **subdomain** such as `mail.example.com` when the apex already receives mail somewhere else. Enable Email Routing on that subdomain only, so the apex MX records stay as they are.
3. Destination addresses: verify each parent email (**Email Routing → Destination addresses**). They each click the link Cloudflare sends.
4. The From address (`digest.fromEmail` in the config, default `digest@` plus `siteName`) must be an address on the Email Routing domain. `sync-config` writes it into `allowed_sender_addresses` and `FROM_ADDRESS`.
5. Create a test token and deploy:

```bash
openssl rand -hex 24
cd digest-worker
npx wrangler secret put DIGEST_TEST_TOKEN
npx wrangler deploy
```

The cron is `0 7 * * *`, which is 07:00 **UTC**. For `Europe/London` that is 07:00 in winter and 08:00 in summer. Edit `crons` in `digest-worker/wrangler.toml` and deploy again to pick another hour. Set `DIGEST_DRY_RUN = "1"` if you want the cron to build the message and not send it.

HTTP checks (replace the host with the `workers.dev` URL from the deploy output):

```bash
# no family data
curl -sS https://family-hub-digest.<account>.workers.dev/health

# dry-run: returns subject, text, and html, does not send
curl -sS https://family-hub-digest.<account>.workers.dev/digest \
  -H "Authorization: Bearer $DIGEST_TEST_TOKEN"

# send one digest now
curl -sS -X POST https://family-hub-digest.<account>.workers.dev/digest \
  -H "Authorization: Bearer $DIGEST_TEST_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"send":true}'
```

A second send the same local day is skipped. Add `?force=1` or `{"send":true,"force":true}` to send again. An empty day is logged and not mailed.

You can also run it on your machine:

```bash
cd digest-worker
cp .dev.vars.example .dev.vars   # put a real DIGEST_TEST_TOKEN in it
npx wrangler dev
```

## 7. Custom domain (optional)

In the Pages project, add the custom domain. Add that hostname to the same Access application. Point `PUBLIC_BASE_URL` and `publicBaseUrl` at it, sync, and deploy both projects again.

## Manual entry

The **+ Add** menu creates a club, trip, homework (including a spelling list), payment, event, or pinned note. Press and hold a calendar entry to edit it. Reading, challenges, school contacts, and weekly routines have their own add buttons. Nothing is filled in by a bot.

## Checks

```bash
node scripts/sync-config.mjs
npm test
```

`npm test` checks the config, the digest text (including HTML escaping), that every script parses, and that this folder contains none of the original family's names, places, or addresses.

## Folder map

```
family.config.json     the file you edit
public/                the hub (HTML, CSS, JS, generated family-config.js)
demo/                  static preview (`npm run build:demo`), no login and no database
functions/             Pages Functions: Access check, D1 API, chat wall, book scan
migrations/            D1 schema
seed-sample.sql        optional fictional rows
digest-worker/         daily email Worker (own wrangler.toml, same D1 id)
shared/config.mjs      validation shared by the Functions and the tests
scripts/sync-config.mjs
```

File uploads need a free Workers KV namespace bound as `FAMILY_FILES`. Leave it unbound and the rest of the hub still works; uploads answer 503.

## API (parents only)

All routes are under `/api/family/` and require the Access JWT. `GET /api/family/me` returns the signed-in parent.

| Method | Path | Purpose |
| --- | --- | --- |
| GET, POST | `items`, `events`, `notes`, `reading`, `kids`, `contacts`, `routines`, `info`, `links`, `blocks` | Manual records. `PUT`, `PATCH`, and `DELETE` take an id. |
| GET, POST, DELETE | `wall`, `wall/:id` | Parent chat. Delete is limited to the sender. |
| GET, POST, PATCH | `challenges`, `challenges/:id`, `challenges/:id/progress` | Shared challenges. |
| POST | `reading/scan` | ISBN lookup, or a book photo when Workers AI is on. |
| GET, PATCH | `config` | Shared pins and renamed sections. The first parent in the config can rename the page. |
| GET | `words`, `layout`, `upcoming`, `version` | Word list, section order, the next window, deploy sha. |
