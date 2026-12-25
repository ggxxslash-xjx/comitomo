# コミとも

**[Try the browser demo](https://ggxxslash-xjx.github.io/comitomo-try/?event=C109)**

The hosted trial supports live X imports, cloud menu analysis and stock checks. These share 10 daily uses per browser and a site-wide limit. Samples and on-device recognition use no quota.

Explore routes and settlement with a sample group of four. Each edition has 36 fictional circles and 72 items. No sign-in required.

[日本語](README.md) · [中文](README.zh-CN.md) · [English](README.en.md)

An unofficial Comic Market web app for circle favorites, group purchasing, venue routing, and expense settlement. Maps cover **C109 (December 29–31, 2026)** and **C108 (August 15–16, 2026)** at Tokyo Big Sight.

## A private shopping list, with AI to track menus and stock

[![Where private shopping plans are stored, how AI reads a menu, and how a sellout changes the route](docs/images/en/00-privacy-ai.png)](docs/images/en/00-privacy-ai.png)

## Feature guide

Open any image to view it at full size. Circles, merchandise, posts, purchases, and balances are fictional.

[![Feature overview](docs/images/en/04-feature-guide.png)](docs/images/en/04-feature-guide.png)

[![Original menu and individual item crops](docs/images/en/01-preparation.png)](docs/images/en/01-preparation.png)

[![Event-day map and stock updates](docs/images/en/02-event-day.png)](docs/images/en/02-event-day.png)

[![Group purchases, handoffs and net settlement](docs/images/en/03-group-settlement.png)](docs/images/en/03-group-settlement.png)

[![Booth pickups, cash help and backups](docs/images/en/05-field-tools.png)](docs/images/en/05-field-tools.png)

## Using the app

<details>
<summary>Show usage details</summary>

1. Import a Web Catalog CSV/TSV, paste a list, add a circle by hand or X handle/post, carry over an edition, or restore a ZIP. All dates and unplaced circles in the open edition enter a device-local artwork queue. While online, the app uses one public handle or circle name per lookup. If the account remains unknown, it tries the lead creator’s public pen name once in a separate query. It displays current covers, menus and identifiable item crops in the circle list. Missing announcements are checked again and lookups resume after quota resets.
2. Select items on their cards, choose quantities, add a local note, enlarge a crop or open the original poster. The site processes one public identity per lookup. The favorites file, private shopping choices and notes stay on the device. Sharing a circle or item with a group is explicit.
3. Multiple people can join or rejoin with the same code or link until the owner replaces it, revokes it or disbands the group. Only the issuing browser saves a readable copy of the code. Share it privately with people you trust. Each account can belong to one group at a time, and group information is visible to its members. Members choose attendance dates, starting halls, and the circles they wish to share. Shared lists are merged and buyers can be assigned automatically or selected manually. On restricted deployments, invitees also need access to the website.
4. Event-day mode shows each member’s numbered stops and suggested walking paths across eight halls, based on official booth locations. Switch halls, zoom in, and select a stop to see its shopping list. The venue overview shows transfer corridors and the hall sequence. Follow event staff instructions for passage and queues. Use “Record and allocate purchases” to enter the quantity bought and allocate it manually or in proportion to demand. Report a shortfall to notify the group. Sold-out items leave the shopping route, and other members can claim outstanding items that are still available.
5. Request emergency cash from nearby group members. The app ranks helpers using manual location reports, GPS estimates calculated on the device, recent completions at shared booths, and remaining shared routes. Cash enters settlement once both sides confirm the handover.
6. Estimate spending in preparation mode. After shopping, see net balances and item handover lists. Both sides can check off items they gave or received.

When sharing a circle, review the selection and uncheck anything you want to keep private. For an existing shared circle, choose “Share selected items” to add requests. When sharing through the individual item editor, the app shows a review if the same public post has a different price or image. Previously purchased private quantities stay in on-device history, and only the remaining quantity enters the group. The コミとも backend stores and syncs group lists, purchases, and settlement data. Groups reuse the analysis and public cover reference for the same X post. Images uploaded from a device stay on that device.

Open a circle’s booth visit notes to record gifts, letters, reservations, booth hours, or queue status. Gift and pickup visits can stay on your route after a sellout. Members can opt in to share public booth queue reports, arrange meetups, and open the handoff checklist. Save sold-out items to your device’s post-event shopping list. Export the day’s itinerary and reminders as a tall PNG, or use Print to save a PDF. Pickup credentials stay on the device and are omitted from exports.

Use ZIP backup to save your personal lists, purchase records, reminders, and local images across editions. On another device, preview the archive before merging it. If a record ID already exists, the current device wins. Store the archive securely because it contains personal data.

A fresh self-hosted installation starts with an empty circle list. Choose an edition and add circles to see its booth map, menus and shopping list. When a public X post is analyzed, the preview shows token usage and an estimated cost.

The language menu lists 日本語, 简体中文, 繁體中文, English, and 한국어, in that order. On the first visit the app matches the browser’s preferred languages and falls back to Japanese. A manual choice is saved on the device. Artist, circle and product names retain their original spelling.

</details>

## Privacy and offline use

- Private circles, notes, original CSV files, and uploaded covers and product images are stored in the current browser. Shared circles sync group fields, public X references, and resized previews of the cover and shared items. Existing shares backfill missing previews when online. The first shared version takes precedence, with join order used for older records. Private items and full menu files stay out of group storage. The server stores hashes of membership tokens and invitations. Once a sharing change syncs, the server stops serving the circle to the group. Members retain any copies they saved.
- GPS coordinates are processed on the device. Group members see only the confirmed area, and location reports stop displaying after 20 minutes.
- After the first online visit has cached the app, saved lists and booth maps open offline. Purchase changes are saved on the device, and group changes sync automatically when the connection returns. Private purchases, booth positions, and completion times stay on the device. Sharing a circle later does not publish earlier purchases or location clues. Location reports and cash meeting points are sent after you confirm them. New X images and stock monitoring require a connection.
- The published Circle.ms developer API excludes web apps. Covers use an official directory link and a local upload. [Circle.ms developer guide](https://docs.circle.ms/webcatalog/ctn/developer/003.html)

## Development and deployment

For each release, prepend its version, date and notes to [web/releases.js](web/releases.js) and add the UI translations. The first entry supplies the version shown on the page. When updating offline assets, also bump the cache version in [web/sw.js](web/sw.js).

Use Node.js 24 or later. No npm install is required.

```sh
node scripts/dev.mjs
node --test
node scripts/build.mjs
```

Run `node scripts/build-demo.mjs` to build the static demo in `dist/demo/`. Publish the contents of that directory at the root of the publishing branch in a dedicated GitHub Pages demo repository. X search, AI menu analysis, live stock updates and group sync across devices require a self-hosted server.

The development server defaults to `http://127.0.0.1:4173`. Set `COMIKE_PORT` to use a different port. Local SQLite data is stored in the ignored `.data/` directory. The build produces `dist/server/index.js`. Production requires HTTPS, a D1 binding named `DB`, a private R2 bucket named by the `BUCKET` binding, and the migrations in `drizzle/`. For Sites, the build generates `dist/.openai/hosting.json`. To supply a project ID, optionally create a local `.openai/hosting.json` with `d1` set to `DB`, `r2` set to `BUCKET`, and your `project_id`.

### Local API settings

Run `node scripts/dev.mjs` from the source directory. On the same computer, open `http://127.0.0.1:4173` and select **API settings**.

1. Select your app in the X Developer Console and generate its app-only Bearer Token under keys and tokens. Enable access to public post reads and, for historical searches, full-archive search.
2. Create an OpenAI project key with access to the Responses API and `gpt-6.2-sol`. Enter the credentials you need and select **Use entered keys**. “Configured” means a credential is present. Use **Add from X** to look up the attendance day, then confirm and save the circle for menu lookup. Use bulk lookup or swipe left to update covers and menus. Repeat searches use a timestamp stored on this device to check for new posts. Manual lookups and event-day stock monitoring can incur charges.

**Where are the keys saved?** By default the page holds keys in memory until you lock, reload or close it. Optional encrypted storage uses a separate passphrase to encrypt a copy in localStorage for this origin. Reopen the same address and port to unlock it. If you forget the passphrase, delete the copy and enter fresh keys. Deletion also locks this page. Revoke a suspected exposed key in its provider console.

**Who can read them?** The local Node proxy receives plaintext credentials for the relevant request. Over HTTPS it uses the X token for account or post lookups and the OpenAI key for analysis of post text, image references and any descriptions or item names needed for the operation. The passphrase stays in the browser. Encryption protects the saved copy. A privileged extension or compromised page can read keys during entry or use.

**What gets cleared?** Clearing only the HTTP cache normally preserves saved keys and shopping data. Clearing this origin’s site storage removes the encrypted copy and private lists from localStorage and device images from IndexedDB. Export a shopping ZIP first. ZIP backups exclude API keys. Clearing browser data leaves server files and provider credentials intact.

For regular use, keep keys on the server. Copy `.env.example` to `.env.local`, set your values and run `node --env-file=.env.local scripts/dev.mjs`. Restrict access to this plaintext, Git-ignored file. Use server-side secrets for hosted deployments. Use the wizard on a trusted personal computer and keep the development port on loopback.

[OpenAI](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety) · [X](https://docs.x.com/fundamentals/security) · [MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Clear-Site-Data) · [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)

| Variable | Purpose |
| --- | --- |
| `X_BEARER_TOKEN` | Reads and searches public X posts. The X developer project needs read access and available usage. |
| `OPENAI_API_KEY` | Used only for X post analysis. The Responses API runs `gpt-6.2-sol` with reasoning effort set to `low`. |
| `COMITOMO_UNLIMITED_MENU_ANALYSIS` | Defaults to `0`. Set to `1` to lift per-account, group and site-wide item analysis limits for all accounts with analysis access. Manual lookups can incur charges. X read limits, stock monitoring limits and provider limits still apply. |
| `COMITOMO_UNLIMITED_X_LOOKUPS` | Defaults to `0`. Set to `1` only on trusted deployments to remove daily X lookup limits for authorized accounts, including manual artwork and booth searches. Reads may incur charges. Stock monitoring, hourly photo limits and provider restrictions still apply. |

The email beta uses Brevo for verification codes. Verify a sender email address and configure `BREVO_API_KEY`, `COMITOMO_EMAIL_FROM`, and a random `COMITOMO_EMAIL_OTP_SECRET` on the server. The Sites owner identified by `COMITOMO_LEGACY_OWNER_EMAIL` can manage email invitations and grant live API access separately. For visitors without ChatGPT accounts, the hosting platform must allow access to the sign-in page. コミとも verifies each invitation on its server.

All accounts with live X access receive the same daily allowance. Regular lookups allow 300 calls per account and 900 site-wide. Event-day monitoring allows 600 per account and 1,800 site-wide. When X reports depleted credits or an exhausted usage allowance, the app records an alert, notifies devices with browser notifications enabled, and emails the site owner through Brevo at most once per UTC day.

Routing, budgets, settlements, and list merging use deterministic code. To regenerate the venue data, download the official PDF and run `python scripts/extract-venue-map.py C109 C109AppealEnclosure.pdf` with PyMuPDF and Pillow installed. Run `node --test` and `node scripts/build.mjs` before submitting changes. [Official C109 venue and booth maps](https://www.comiket.co.jp/info-c/C109/C109AppealEnclosure.pdf)

## Author and license

XJX. The original code is available under the [MIT License](LICENSE). Official venue material, circle cuts, and X product images remain the property of their respective rights holders.

### Disclaimer

ComiTomo is an unofficial tool independent of the Comic Market organizers and participating circles. It is provided under the warranty and liability terms of the MIT License. AI may misread an item or its price, and stock announcements may arrive late. Confirm purchases with the circle and follow event staff instructions. Users are responsible for their provider credentials, API usage and charges, and backups of data they wish to keep. A browser extension with sufficient permissions or compromised page code can access unlocked keys even when the saved copy is encrypted.

## Event-day regression tests

Install Node.js 24, Playwright with Chromium and WebKit, and openssl on PATH. The suite starts a loopback server and temporary database.

The browser tests use fictional circles, participants and merchandise. They exercise purchasing, assignment and settlement with isolated email, X and model responses.

```sh
npm install --no-save playwright
npx playwright install chromium webkit
node --test
node scripts/browser-suite.mjs
```

## Acknowledgments and sources

An existing Comiket route planner was the starting point for this project’s brief. [コミケ巡回ルートメーカー（試作）](https://comiket-route.web.app/)

Venue and booth data use public materials from the Comic Market Committee. Catalog import follows the public Circle.ms format. Third-party venue materials and circle artwork appearing in the guide belong to their respective rights holders and are outside the source code’s MIT license. [C108](https://www.comiket.co.jp/info-c/C108/C108AppealEnclosure.pdf) · [C109](https://www.comiket.co.jp/info-c/C109/C109AppealEnclosure.pdf) · [Circle.ms](https://docs.circle.ms/webcatalog/ctn/developer/003.html)

Venue extraction uses PyMuPDF and Pillow. Browser tests use Playwright. [PyMuPDF](https://pymupdf.readthedocs.io/) · [Pillow](https://python-pillow.org/) · [Playwright](https://playwright.dev/)

GPS area estimates use exhibition building locations from OpenStreetMap. [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
