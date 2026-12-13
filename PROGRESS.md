# Build progress: where we stopped

*Last updated 17 November 2026 (evening). The plan is in [Autonomi_Site_Loader_SPEC.md](Autonomi_Site_Loader_SPEC.md).*

## M1 (offline pipeline): done

- **Unit tests:** 57 passing (`npm test`): base32, host, tar, site settings and headers, `resolvePath`, ranges, `inspectArchive`.
- **Playwright:** 27 passing in Chromium (`npm run test:e2e`). They cover every M1 item in spec 11.4, plus some M2 and M4 extras:
  - "not a tar" and missing-address errors;
  - pointer chains;
  - landing page, path forms and go-links.
- **Type-check:** clean (`npm run typecheck`).
- **Builds:** `npm run build` (SDK source → `dist/`) and `npm run build:fixture` (→ `dist-fixture/`) both work.
- **Dev server:** smoke-tested (`npm run dev`, fixture source).

### What was added this session

- `src/main.ts`: boot, install, update check (5 s budget), guarded reload, info page, landing page with fixture list, `?open=`.
- `index.html`, `src/ui/style.css` (light and dark), `src/vite-env.d.ts`.
- `vite.config.ts`:
  - a worker plugin that bundles `src/sw.ts` to one IIFE with Vite's `build()` in lib mode;
  - no-cache headers;
  - shell CSP in the build only;
  - `allowedHosts`.
- `tools/`:
  - `tar-writer.mjs`, the shared deterministic ustar writer (plus a `.d.mts`);
  - `pack.mjs` (with `--nonce`, stored as a pax `comment`);
  - `link.mjs`, which imports `src/base32.ts` through Node's type stripping;
  - `build-fixtures.mjs`.
- `fixtures/`:
  - `plain`: CSP, a disallowed header, reserved-path files, a site `sw.js` registration;
  - `spa`;
  - `video`: a 6 s VP9 `clip.webm` made with ffmpeg.
- `tests/unit/*.test.ts`, `tests/e2e/{helpers.ts,m1.spec.ts}`, `playwright.config.ts` (preview on port 4173).
- `@types/node@24.19.2` (dev).

### Decisions worth knowing

- **Reload guard window** is now **5 s**, down from 15 s. A real loop bounces back within about a second, and the longer window would have shown the error to a visitor who hard-reloads twice.
- **The forced-reload e2e test** uses CDP `Page.reload({ ignoreCache: true })`, which bypasses the service worker like Shift+Reload.
- **Fixture source:** an archive's address is the SHA-256 of its tar, and pointer fixtures are `sha256("fixture-pointer:<name>")`. `public/_autonomi/fixtures/index.json` lists everything; entries with `listed: false` are hidden on the landing page.
- **Oversize archives** (> 64 MiB) are only unit-level so far. There's no 64 MiB fixture, to keep the repo light. The fixture source checks the HEAD `Content-Length`.

## M2 (mainnet, immutable links): done 11 November 2026

### Published files (user uploaded with the ant CLI)

| File | Address |
| --- | --- |
| `spa-v1.tar` | `9ea63625861bd3e72a31bf54af2f2e5daf9a1a1f0a04c5f5fb43d8e281a1e9e1` |
| `not-a-site.txt` | `3c58fa1efb58346a639ab423b95ec9b039c0b46179496486f880e1281cefc822` |

The CLI prints addresses with `0x`. The landing page, `link.mjs` and the mainnet tests now accept that prefix.

### Results

- **`npm run test:mainnet`:** 4 of 4 pass, with `ANT_SPA_V1` and `ANT_NOT_SITE` set. The SPA opens by its `i…` link, timings show on the info page, a non-tar shows "Not a site archive", the lowered limit refuses the download, and a missing address shows "Nothing found".
- **Cold opens of spa-v1** (4.6 kB, 4 records), Chromium on Windows:
  - **Connect** is steady at 0.84–0.90 s.
  - **Download** takes 8.4–14.2 s typically, with some outliers:
    - one auto run took 22 s;
    - two runs at concurrency 16 took 44 s and 50 s;
    - one auto run printed no result. It probably hit the probe's 120 s timeout, but this wasn't investigated.
  - **Warm open** takes 41 ms.
- **From SDK debug events** (`npm run probe -- <url> --debug`):
  - The DataMap takes about 2.2 s.
  - The three chunks then arrive about 1.5–3 s apart, even at concurrency 16. The concurrency setting (`--concurrency`, sessionStorage `autonomiConcurrency`) makes no difference, so the per-record lookup cost looks like an SDK or network issue worth raising upstream.
  - The 44–50 s outliers match the SDK's documented retries for missing records at 15 s and 45 s.
- **Progress:** SDK 0.1.5 reports chunk progress only in the message text ("Downloaded chunk 2/3"). The source parses that, so the loading screen shows "2 of 3 records".
- **Gate risk for M5:** a 2 MB site is still 4 records, so expect about 10 s too. That is right at the gate's 10 s median.

## M3 (pointers and updates): done on mainnet (with a raised check budget); budget decision pending

- **`tests/e2e/m3.spec.ts`:** 8 tests pass (36 fixture e2e in total). They cover:
  - a due check with no change;
  - a re-point installing the new version, with the old cache deleted;
  - a slow check: the 5 s budget is respected, the outcome is "timed out", and the next check is due in about 10 min;
  - a failed check;
  - an expired check while offline;
  - immutable links never checking;
  - the info page's "check now" and "clear" actions.
- **Bugs those tests found and fixed:**
  - The info page's "Cleared" message was written into the page it had just replaced.
  - `readState()` used `caches.open()`, which re-created an empty cache after "Clear". It now checks `caches.has()` first.
- **`tools/m3-mainnet.mjs before|after <pointer>`:** a two-phase mainnet test with a persistent profile in `test-results/m3-profile`. It needs `npx vite preview --port 4174` running on a fresh `npm run build`.
  1. `before` installs v1 through the pointer and times a no-change check.
  2. The user re-points the pointer.
  3. `after` expects the due check to install v2.

### Mainnet run (2026-11-11)

- **Addresses:**
  - pointer `ddabf062d1bbc960eaaaa01edf3cacbd3b3cbae8329cb4f48685a093032e4699` (owner key `publish/site.key`, gitignored), created pointing at spa-v1;
  - spa-v2 `5423f9da1e46527e28228f90553add3089f5bbd4adbc8c7c210675afbe0541b3`.
- **`before`:** passes. A cold open through the pointer installed v1. Measured times:
  - pointer resolve 18.6–18.8 s;
  - total 33–54 s, including one chunk that took 33 s on the SDK's retry.
- **Finding: the 5 s check budget doesn't work on mainnet with SDK 0.1.5.** `tools/pointer-timing.mjs` shows:
  - the first pointer read on a new connection takes 18.7–19.5 s, whether `getPointer` or `resolvePointer`;
  - later reads on the same connection take 1.3–4.5 s;
  - idling 10–20 s after connecting before the first read still leaves it at 9.3 s, so it's per-request lookup work, not connection warm-up;
  - every update check is a new connection, so with a 5 s budget it always times out. The fallback works as designed (cached site, retry in 10 min).
- **Test setting `checkBudgetMs`:** sessionStorage, 1–60 s, set through `m3-mainnet.mjs --budget <s>`. With 30 s, the no-change check succeeded in 18.9 s.
- **Design question for the user:** raise the budget, bring forward background checks (spec 10 / phase 2), and/or take the first-read latency up with the SDK maintainers. This is open question 486 in the spec.

- **`after` (pointer re-pointed to spa-v2, counter 1, 30 s budget):** passes. The due check found the new archive and installed v2:
  - pointer resolve 16.96 s, download 7.51 s, 24.7 s in total until Version 2 showed;
  - state recorded "new version installed", with the archive in use now spa-v2.
- **Fix:** an install made during an update check showed "connect —" on the info page. The check now times connect and resolve separately and passes both on.

**M3 done-when is met on mainnet: a re-pointed pointer shows the new version on the next due check, and a slow check falls back to the cached site.**

- **Budget decision (user, 2026-11-11):** `CHECK_BUDGET_MS` raised to 25 s for now. With that default and no override, a due check with no change succeeded in 17.9 s on mainnet. The fixture test for a slow check now sets `checkBudgetMs` to 3 s to stay fast. Background checks remain the better long-term fix.
- **SDK issue drafted:** `docs/sdk-issue-read-latency.md`, for WithAutonomi/ant-browser-sdk. It is related to the user's existing issue #10 there, about chunks that can't be fetched.

## Hosting: live at https://antnet.autonomirror.com/ (2026-11-11)

- **Server:** the user's VPS (Ubuntu 26.04, 77.42.84.209), with nginx alongside impactivefinance.com.
- **DNS:** at GoDaddy, `A antnet` and `A *.antnet` records point to the VPS.
- **Certificate:** a wildcard certificate from acme.sh via the GoDaddy DNS API (`dns_gd`), installed to `/etc/ssl/antnet/` and renewed automatically.
- **Files:**
  - `deploy/nginx/antnet.conf` is the nginx site;
  - `deploy/deploy.ps1 -Server root@77.42.84.209` deploys, using `npm run build:deploy` and atomic release switching under `/var/www/antnet`;
  - `deploy/README.md` has the setup steps.
- **Production builds no longer include `public/`** (the test fixtures).
- **Checked live:**
  - HTTP redirects to HTTPS, and the certificate is valid for subdomains;
  - the shell, service worker and assets have the right caching headers;
  - spa-v1 opened by its `i…` link at `/users/42` in 10.5 s, with download 8.8 s and connect 1.55 s (the WASM now comes over the internet);
  - the M3 pointer opened v2 in 23 s, with resolve 18.9 s.

## Demo, step 1: Start and the Library (plumbing done, plain look; 2026-11-11)

- **`sites/`** (see `sites/README.md`):
  - `build.mjs` builds each site from `site.mjs` plus `static/`, adds the shared receipt and the Start link, and writes a strict CSP (`default-src 'self'`) into each settings file;
  - `addresses.json` keeps track of uploads, and the build warns when a site has changed since it was uploaded;
  - Start lists its earlier versions;
  - `npm run sites` builds for mainnet into `publish/sites/`.
- **The Library:** four Standard Ebooks texts (CC0), fetched by `sites/library/fetch-books.mjs` with Standard Ebooks' branding sections dropped. The archive is 835 kB.
- **Start:**
  - the receipt;
  - the directory cards;
  - "How this page reached you", with this visit's timings from the loader's state;
  - Try this, Earlier versions, Publish your own and the fine print.
- **Fixtures:** `tools/build-fixtures.mjs` builds the demo sites linked exactly as on mainnet: `demo: Antnet Start` (pointer) and `demo: The Library`.
- **`tests/e2e/demo.spec.ts`** (5 tests; 41 in total, all passing):
  - links both ways, with back and forward history (the M4 behaviour, on fixtures);
  - receipt and timings;
  - the full tour offline;
  - the Library's 404;
  - archive size.
- **Checked:** no console errors or CSP violations on the demo pages.

## Demo, step 1b: design pass on Start and the Library (done 2026-11-11)

- **Looks:** described in `sites/README.md`. Fonts are bundled under the Open Font License: Literata for the Library; Instrument Sans and JetBrains Mono for Start.
- **The Library gained:**
  - cloth-bound covers on the shelf;
  - a title page in each book's cover colour;
  - a contents list and reading time built from the text;
  - a "next on the shelf" link;
  - a reading-progress line, where the browser supports scroll-driven animation.
- **Start gained:**
  - the three-dot mark;
  - the receipt as a card;
  - site cards tinted with each site's own colours;
  - the five-step trail;
  - the offline band;
  - numbered publish commands.
- **Checked** in light, dark and phone layouts: no console errors, CSP violations or sideways scrolling. All 41 e2e tests and 57 unit tests pass.
- **Archive sizes:** the Library is 1.09 MB and Start is 142 kB, both far under 12 MiB.
- **Not done:**
  - Safari and Firefox haven't been looked at.
  - The Library's receipt doesn't yet lead with its publish date and cost (DEMO.md 3.5); that needs the date at publish time.
  - Start shows one card until the other sites exist.

## Demo, step 1c: short names and the updated DEMO.md (done locally 2026-11-11; not deployed)

DEMO.md was revised (short names, "Where this page came from", a new top line for Start). The parts that change the Start and Library archives are built, so the sites can be published.

- **Short names in the loader** (`src/names.ts`, `src/host.ts`, `src/main.ts`):
  - **Rules:** 1–32 characters of a–z, 0–9 and single hyphens, with a reserved list. `ant`, `p`, `i` and `name` are reserved too, because they would clash with the address paths.
  - **Name hosts:** `library.<root>` looks the name up in `/_autonomi/names.json` and installs what it points to, on the name's own origin. The state record gains `name`, `nameSince` and `declaredName`.
  - **Name links:** `/_autonomi/go/name/<name>/…` is answered by the service worker. `<root>/<name>`, `?open=<name>` and the address box work on the root domain.
  - **Due checks:** a named site re-reads the directory first. A changed entry installs the new target; a removed name stops being served; an unreadable directory falls back to the cached site and retries in 10 minutes. A name on a pointer then does the pointer check as before.
  - **Other pages:** an unknown name gets a plain page. The info page shows the chain and what the site calls itself.
- **`names.json`** at the repository root is the live directory. `sites/build.mjs` writes it from `sites/addresses.json`. Production builds emit it at `_autonomi/names.json`; fixture builds use a test directory written by `tools/build-fixtures.mjs`.
- **nginx:** `deploy/nginx/antnet.conf` has a new rule so `/_autonomi/names.json` serves the file, not the shell. **It must be copied to the VPS again** (deploy/README.md, "When the nginx config changes").
- **Per-record detail:** the Autonomi source stores `recordList` (the DataMap with its serving node, and each chunk's address and size) and `arrivals` (when each chunk arrived, plus the peer when a later SDK reports it). The info page shows them as "Where this site came from".
- **Site builds:**
  - Links are by name, and each site's settings carry its `name`.
  - Content sites carry their publish date, pinned so an unchanged site rebuilds to the same bytes.
  - `record` notes the last build's hash rather than rebuilding, and takes `--cost`.
- **Start:**
  - the claim as its top line, with the tagline quieter beneath;
  - the name line, with the full address on click;
  - "Where this page came from" in place of the offline band;
  - the publish command showing the loader in use;
  - the fine-print line about names.
- **The Library:** the footer leads with the publish date, and the offline clause is gone.
- **Receipt fix:** it now counts the DataMap, so it agrees with the info page ("4 records").
- **One change to DEMO.md's wording:** the developer-tools line said the Network tab shows no request for the site's content. It does list the files, marked as served by the service worker, so the line now says that.
- **Tests:** 71 unit (14 new in `names.test.ts`) and 58 e2e (`names.spec.ts` is new; `demo.spec.ts` moved to name hosts), all passing. No console errors, CSP violations or sideways scrolling in light, dark and phone layouts.
- **`tools/m4-mainnet.mjs`** runs M4 against the live loader once the sites are published.

## Publishing Start and the Library (2026-11-11, evening)

- **Done:**
  - The nginx config was copied to the VPS and reloaded; `/_autonomi/names.json` returned 404 before the deploy.
  - The loader was deployed with names support; `names.json` is served as `200 application/json`, with an empty directory at that point.
  - **The Library** was uploaded: `9dd1fcae0e27248c4c3a87e3676e3ac03d100bab7a63eaa7b410c8c7abf785ae`, costing 0.3213 ANT plus 0.000004 ETH gas, and recorded.
    - Checked on mainnet through the live loader, opened by its `i…` link in a fresh profile: 9.85 s in total (connect 1.50 s, download 8.22 s), 4 records.
  - **Start's pointer key** is `publish/start.key` (gitignored; the user is to back it up). The pointer address is `797c42a3c98e910a027825f7f3785175d9c80750baa1e564e1401166354be5f1`, recorded.
  - **Start v1** was uploaded: `e18cdc3620a70498e17f78b1d04eb0a7a7047a34147756eb767b6fa160748c90`, costing 0.3738 ANT plus 0.000004 ETH gas, and recorded.
  - `names.json` now maps `start` to the pointer and `library` to the Library's archive. `sites/addresses.json` holds all of this.
- **Given to the user, not yet confirmed:**
  1. `ant pointer create --key publish\start.key e18cdc3620a70498e17f78b1d04eb0a7a7047a34147756eb767b6fa160748c90`
  2. `.\deploy\deploy.ps1 -Server root@77.42.84.209`, so `names.json` with both names reaches the host.
  3. `Remove-Item Env:SECRET_KEY`.
- **None of today's short-names work is committed or pushed yet,** including `sites/addresses.json` and `names.json`. The user hasn't yet said whether to push.

- **Confirmed:**
  - Start's pointer (counter 0) targets `e18cdc36…8c90`.
  - The live `names.json` lists `start` and `library`.

## M4 (links between sites): done on mainnet, 2026-11-11

`node tools/m4-mainnet.mjs` passed all 6 checks against https://antnet.autonomirror.com/, in a fresh profile:

| Check | Result |
| --- | --- |
| Start opens by name, `start.antnet.autonomirror.com` | connect 1.89 s · resolve 14.32 s · download 3.28 s · total 19.60 s |
| Start links to the Library by a name link | connect 1.85 s · download 8.33 s · total 10.30 s |
| The Library links back to Start | pass |
| Back and forward work across the two sites | pass |
| A portable address link keeps its path, query and fragment | `/users/42?from=m4#top` on the M2 SPA |
| The root-domain path form reaches the same site | pass |

- **The live info page** shows the chain `start` → pointer `797c…5f1` → archive `e18c…8c90`, and the records. The DataMap's serving node is named (`e04804fc…ae0fda`); the chunk nodes aren't reported by SDK 0.1.5, as expected.
- **Fixes to the tools:**
  - `m4-mainnet.mjs` opened the info page in a separate browser session.
  - `probe.mjs` read a named site's info page before it rendered.

## Demo, step 3: warm-up and the front door (built locally 2026-11-11; not deployed)

- **Warm-up** (`src/warm.ts`, DEMO.md 5.2):
  - **The warm path:** `<site>/_autonomi/warm` installs the site without reloading and reports to the page that embedded it. The frame sends `{type:"antnet:warm", status, step, done, total, unit}` in reply to `{type:"antnet:hello"}`.
  - **Who it answers:** only a parent on this loader (`isLoaderOrigin`: the root or a subdomain, same scheme and port), and only the window that embedded it.
  - **Already installed:** a site that is already there reports ready without fetching.
  - **`install()`** now takes an `InstallUI`: the loading screen, or a reporter for the warm path.
- **Front door** (`showFrontDoor`, DEMO.md 5.1): when `names.json` has `start`, the root page says "This is the last page a web server will send you." It warms Start in a hidden frame, shows its progress, and has an Enter link that also works early. The address box, handler offer and test-fixture list sit below. Without `start`, the old landing page shows. The design is plain; it gets a Fable pass later.
- **Shell CSP:** gains `frame-src 'self' https://*.<root>` (`http://*.localhost:*` without a root).
- **Start, v2 (built, not uploaded):**
  - Each card warms its site one at a time, through its portable link to `/_autonomi/warm`, showing "Arriving… 2 of 3 records" and then "Ready".
  - Start's CSP adds `frame-src 'self' https: http://localhost:* http://*.localhost:*` (`cspExtra` in its `site.mjs`).
  - **Holding the upload** until the next site exists, so Start is only paid for once more.
- **Tests:** 74 unit (`warm.test.ts` is new) and 65 Chromium e2e (`warm.spec.ts` is new), all passing. Opening Start after the front door, or the Library after Start's card says Ready, fetches nothing from the network.
- **Cross-browser** (new `playwright.browsers.config.ts`; `npx playwright install firefox webkit` done):
  - **Firefox:** warm-up works.
  - **WebKit:** keeps framed storage apart from top-level visits on `*.localhost`, so warm-up doesn't help there. This is the open question for Safari on the real domain. Nothing breaks: Enter shows the loading screen, though a WebKit card can say "Ready" when it isn't.
  - **Full suite in Firefox and WebKit:** 14 failures. Mostly tool limits:
    - CDP-only forced-reload tests;
    - request interception not reaching WebKit's service worker and frames;
    - WebM/VP9 not playing in Windows WebKit.
  - **Possibly real, to check on the Mac mini in Safari:** `?open=<name>` after a path-form visit (`names.spec.ts`, "the root domain opens a name…"), and the reload-guard behaviour.

- **Root page:** both versions now list every site in `names.json` as links, and say what to type (commit `511ed37`), after the user found the old page left visitors stuck.
- **Deployed and live (2026-11-11, about 22:10 UTC).** `tools/warm-live.mjs` on the live loader, fresh profiles:

| Browser | Front door fetch | Enter → Start | Result |
| --- | --- | --- | --- |
| Chromium | ready after 21.4 s | 191 ms | Warmed |
| Firefox | ready after 26.3 s | 226 ms | Warmed |
| WebKit (Playwright, Windows) | "Couldn't reach the Autonomi network" within 2 s | — | Can't test: this build has no `RTCPeerConnection` |

- **Safari** therefore has to be checked on the user's Mac mini.
- **To do:** say plainly when a browser has no WebRTC ("This browser can't make the direct connections Antnet needs"), rather than "Couldn't reach the Autonomi network". This belongs with DEMO.md 5.5.

- **Safari on the Mac mini, with the frame-based front door:** it worked, but after "ready" and Enter, Start was fetched again, pointer read included. So Safari keeps a framed site's storage apart from a top-level visit even on the real domain. The same applies to every iPhone and iPad browser, since they all use WebKit.

## Front door, redesigned: on the site's own origin, no frames (2026-11-11, late)

The user agreed to the redesign after the Safari result.

- **The bare root** (`/`, no query) on a loader whose directory has `start` redirects to `start.<root>/_autonomi/door`. `?landing`, `/<unknown-name>`, `?open=` and the path forms behave as before. A loader without `start` shows the address page, now with the named sites listed.
- **`/_autonomi/door`** on any site:
  - **Already installed:** the service worker redirects straight to `/`, without the shell (`DOOR_PATH` in `config.ts`, handled in `sw.ts`). The shell does the same if the worker isn't active yet.
  - **Otherwise:** the shell shows the front door ("This is the last page a web server will send you") while it installs the site on its own origin. Enter opens it at once once it has arrived. Pressed early, it opens the site as soon as the install finishes, with no second install. On failure the button becomes "Try again". The door replaces itself in history.
  - **Lower down:** the other named sites, and the address box.
- **The shell no longer embeds frames:** the parent side of `warm.ts` and the shell's `frame-src` were removed. `/_autonomi/warm` stays, for Start's cards.
- **Start v2 cards** skip warm-up on WebKit, including every iOS browser, and say "Fetched when you open it". Elsewhere they warm as before.
- **Tests:** Chromium 66/66 and 74 unit tests pass. In Firefox, the door, demo and names files all pass. In WebKit the door's main path passes (root → door → ready → Enter → Start instantly); what fails:
  - the four directory-change tests (interception doesn't reach WebKit's service worker);
  - **two that need checking in real Safari:** after a script redirect from the root (`localhost`) to an installed site (`start.localhost`), WebKit shows the meta cache but no `state.json`, so it reinstalls. That covers a returning visitor at the root, and `?open=library` after visiting the Library. It may be specific to `localhost`.

- **Deployed and confirmed (2026-11-11, late):**
  - **Chromium, fresh profile (`tools/warm-live.mjs`):** root → door, ready after 25.8 s → Enter → Start in 116 ms.
  - **Safari on the Mac mini, return visit:** the root goes straight to Start, in a new tab and in an existing one.
  - **Safari, first visit** (after clearing Start's data on its info page): the loading screen and front door show, become ready, and Enter opens Start instantly.
  - **So the front door works in Chrome, Brave, Firefox and Safari.** The WebKit return-visit failure seen locally was specific to `localhost`.

- **Safari, `?open=library` after visiting the Library:** works. Both WebKit failures seen locally were artefacts of `*.localhost`.

## Non-blocking updates (DEMO.md 5.3; built 2026-11-11, late; not yet deployed)

- **The service worker no longer holds navigations for due checks** (the old Rule 4 is removed). An installed site is always served at once.
- **The check script:** for pointer and named sites, the worker adds `<script src="/_autonomi/check.js" defer>` as the first element of each HTML page's `<head>`, and serves that script itself (`src/check-client.js`, bundled raw into the worker). It is loader code, and the info page says so in a new "Updates" row.
- **How the check runs:** about 1 s after the page loads, the script opens `/_autonomi/check` in a hidden frame on the **site's own origin**, so it shares storage in every browser, Safari included.
  - The shell there runs `checkForUpdate()` if a check is due. That function re-reads `names.json` for named sites, then reads the pointer within `BACKGROUND_CHECK_BUDGET_MS` (30 s), installs any new version and records the outcome.
  - It reports `updated`, `no-change`, `removed`, `not-due` or `not-installed` to the page.
- **What the visitor sees:** `updated` shows a notice, "A newer version of this page is available. [Reload]"; `removed` shows "This site's name has been removed from the directory." The notice is in an open shadow root and styled through CSSOM, so a site policy of `style-src 'self'` allows it.
- **Info page:** "Check for a new version now" runs `checkForUpdate()` on the spot and shows the outcome there.
- **Removed:** the blocking `updateCheck` and `nameCheck`. A hard reload of an installed site just hands back to the worker.
- **Tests:** `m3.spec.ts` and the names due-check tests were rewritten for background semantics. Helpers `readState`, `expireCheck`, `waitForCheck` and `updateNotice` are in `helpers.ts`.
  - **Results:** Chromium 67/67, unit 74, and Firefox all pass. WebKit passes too, apart from the interception-based tests, which are skipped there with `INTERCEPT`.
- **Not handled:** a site whose own CSP blocks same-origin frames, or the script, won't get background checks (there is no blocking fallback any more). The demo sites allow both.

- **Deployed and checked live (`tools/checks-live.mjs`, fresh profiles):** the loader script is first in `<head>` on both sites. With a check due, each page showed at once and the check ran afterwards, with no notice (nothing had changed):

| Site | Page shown | Background check |
| --- | --- | --- |
| Start, Chromium | 79 ms | no change, 15.2 s |
| Start, Firefox | 111 ms | no change, 15.9 s |
| Library, Chromium | 92 ms | no change, 0.1 s |
| Library, Firefox | 138 ms | no change, under 0.1 s |

## Front door design pass: planned, not started (2026-11-11, end of session)

The user asked for the pass in Fable: clear, attractive, strong and confident without being over the top, and highlighting the benefits that come from Autonomi. The session ended before any code changed. The only change on disk is `src/ui/fonts/`, which holds copies of Start's Instrument Sans and JetBrains Mono with their licences. It is untracked and not yet referenced.

**The plan:**
- **Look:** the same family as Start (cool paper, deep green ink, the three-dot mark, Instrument Sans with JetBrains Mono), so door → Start feels like one place. Scope the styles to the door with a page attribute (for example `data-page="door"` on `<html>`), leaving the loading, info and error views as they are. Bundle the fonts through `src/ui/style.css`; Vite emits them under `/_autonomi/assets/`.
- **Layout:** a full page, not a card.
  1. **Top bar:** the mark, "antnet", and a Source link.
  2. **Hero:** "This is the last page a web server will send you.", with one line beneath: from here on, sites come straight from the Autonomi network, fetched by the browser and checked piece by piece.
  3. **Live panel:** a five-node trail (Connect, Find, Fetch, Check, Hand over) matching Start's strip, the status line, and Enter. When ready, a mono line shows this visit's numbers (records, size, time).
  4. **Three benefits:** no server in the middle (checked in your browser); opens from an ordinary link (nothing to install); paid for once (no hosting bill, no renewal).
  5. **Lower, quieter:** the other named sites, the address box, and a fine-print line that this first page is the loader, small and open source.
- **Plumbing needed:**
  - `InstallUI.step(text, stage?)` with stages `connect | find | fetch | install`, so the trail doesn't depend on message text.
  - The door's `done()` reads the state record for the summary line.
- **Keep for tests** (`tests/e2e/warm.spec.ts`):
  - `[data-door]` with `working | ready | error`;
  - `data-testid="door-status"`, with ready text "Antnet Start is here, checked and ready.";
  - `data-testid="enter"`, reading "Try again" on error;
  - "Opening as soon as it arrives" after an early Enter;
  - `data-testid="named-sites"`;
  - the `h1` text.

  Update the test's "Enter tries again" wording if the error copy changes.
- **Avoid:** forever, unstoppable, uncensorable, revolutionary, Web3 (DEMO.md section 1).

## Front door design pass: built and deployed (2026-11-12)

Built in Fable, to the plan above. Only the door changed look; the loading, info, error and address pages are as before.

- **Scope:** `showFrontDoor` sets `data-page="door"` on `<html>` (`mount()` clears it for every other view). The door's styles are the last block of `src/ui/style.css`, with the two fonts bundled from `src/ui/fonts/`.
- **Layout:** top bar (mark, "antnet", Source) → hero (the `h1` and one line on what it means) → live panel on the dark band → "What changes on the other side" (three benefits) → "Going somewhere else?" (named sites, address box) → fine print → footer.
- **Live panel:**
  - a five-node trail (Connect, Find, Fetch, Check, Hand over), each pending, under way (turning ring), done (tick) or failed;
  - a seconds counter, a status line, and a second line that holds the hint ("A first visit usually takes 10 to 30 seconds…"), then this visit's numbers, or the error;
  - Enter is an outline while the site is on its way and filled once it is ready ("Enter Antnet Start"). Pressed early it reads "Opening when ready".
  - The tab title becomes "Ready · Antnet Start", for visitors who switched tabs.
- **Plumbing:** `InstallUI.step(text, stage)` with `connect | find | fetch | install`; the door's `done()` reads the state record for the numbers; `FrontDoorView.entered()` replaces the old step-text report.
- **Copy change:** a failure now reads "Antnet Start couldn't be fetched." with the reason beneath (was "… Enter tries again."). `warm.spec.ts` was updated to match.
- **Checked:** screenshots at 1280, 820, 390 and 320 px wide, light and dark, in the working, early-Enter, ready and error states; no sideways scroll at any width. Unit 74/74, Chromium e2e 67/67.
- **Deployed 2026-11-12;** the user checked it live and is happy with it.
- **Left for later:** the plain message for browsers without WebRTC (DEMO.md 5.5); the loading screen still has the old look, so an early deep link looks different from the door.

## Cinema, step 1: checking the film (2026-11-12)

`tools/media-probe.mjs <address>` (needs `npx cross-env VITE_SOURCE=autonomi vite --port 5180 --strictPort`) opens a public file with the SDK and reads only its head and tail.

- **The film at `a6fbc263…e7a1a` is WebM, not MP4:** AV1 video at 1920×1080, Opus stereo audio at 48 kHz, 10 min 35 s, 162.5 MB (about 2 Mbit/s).
  - Its index (Cues) is in the last 2.6 kB, inside the SDK's 64 KiB tail prime. Media starts at byte 661.
  - The SDK reports it as `public-file-….bin`, `application/octet-stream`, so it isn't recognised as media: pass `primePlayback: true`. The stream worker takes the type from the media URL's `type` query parameter, so set `type=video/webm` on `source.url` before giving it to the `<video>`.
- **Plays in Playwright Chromium** (dev server, the SDK's own stream worker, two runs):

| | Run 1 | Run 2 |
| --- | --- | --- |
| Connect | 0.8 s | 0.9 s |
| `createMediaSource` (opens the file) | 12.1 s | 12.3 s |
| First frame after `src` is set | 8.2 s | 3.5 s |
| Seek to 50% / 85% / 20% | 1.8 / 15.8 / 4.0 s | 3.3 / 7.7 / 4.0 s |
| 60 s of playback | no stalls, 0 dropped frames | no stalls, 219 of 2106 frames dropped |

- **So a cold start is about 16–21 s, not the 3–4 s DEMO.md 3.4 expected.** Most of it is opening the file (about 12 s), which can start as soon as the page loads, behind the poster, before Play is pressed.
- **Firefox:** not tested. From the `localhost` dev server, Playwright Firefox can't connect to any seed at all (WebRTC fails), but it does on the live loader, so test it there in step 2.
- **Codecs:** Chromium, Firefox and Playwright's Windows WebKit all say they can play WebM with AV1 and Opus. Windows WebKit isn't Safari, though. Real Safari decodes AV1 only on Apple hardware with an AV1 decoder (M3 Macs and later, iPhone 15 Pro and later), so this film probably won't play on older Macs or iPhones. **Confirmed on the Mac mini (M1, Safari), 2026-11-12:** `canPlayType` for WebM AV1 + Opus returns `""`, so Safari there can't play it. The same goes for every Mac before M3 and every iPhone before the 15 Pro. **Open decision for the user:** keep this film and say so on Safari, upload an H.264 MP4 copy (about 250 MB), or pack a short clip.

- **The replacement, uploaded by the user (12 November 2026):** `b1d797857bfb241c5123164b86cb78882f78d24c0d57a5567cbc67739bf7f13c`, 64 records (63 chunks and the DataMap), 239.4 MB as the CLI counts it, 3.43 ANT plus 0.000012 ETH gas. It is Blender's `bbb_sunflower_1080p_30fps_normal.mp4` with the AC-3 5.1 track dropped (`ffmpeg -map 0:0 -map 0:1 -c copy -movflags +faststart`): H.264 High 1920×1080 at 30 fps, MP3 stereo, index at the start, 251,070,017 bytes, 10 min 35 s, 3.2 Mbit/s. `media-probe.mjs` confirms the network copy is the same.

## Cinema, step 2: the media bridge in the loader's worker (built 2026-11-12; not deployed)

- **The bridge:** `vite.config.ts` appends the pinned SDK's `autonomi-stream-sw.js`, in its own function scope, to the built `autonomi-loader-sw.js`, in dev and in builds alike, so it always matches the installed SDK. A site passes `serviceWorkerUrl: "/autonomi-loader-sw.js"` to `createMediaSource`.
- **Order matters:** the loader's code comes first. In Chromium, once one fetch listener has answered, later listeners never run. So the loader's listener sees `/__autonomi_stream/` URLs first, notes them and steps aside, and the bridge's listener answers them.
- **What the loader notes:** once per media session, the file's name, size and type (from the stream URL; the page chooses them) in `/_autonomi/streams.json` in the meta cache. The info page shows them under "Streamed from Autonomi". The worker never sees the address: the page opens the file and the worker only relays byte ranges.
- **Reserved:** archive files under any `__autonomi_stream/` folder are listed as ignored, since the bridge would answer those paths first.
- **Tests:** the new `fixtures/stream` site plays its own clip through the bridge, answering the worker's range requests as the SDK's page side does (`stream.js`). `stream.spec.ts` covers playback and seeking, exact byte ranges with the bridge's headers (206, 416, `sandbox`, `nosniff`), and the info-page listing. Chromium 70/70 and unit 75/75 pass; Firefox passes all three stream tests, and WebKit the two that don't decode the clip.
- **Real SDK on mainnet through the loader's worker** (dev server, Playwright Chromium, the new film, `type=video/mp4` set on the URL):

| | Run 1 | Run 2 |
| --- | --- | --- |
| `createMediaSource` (opens the file) | 6.8 s | 6.1 s |
| First frame after `src` is set | 1.7 s | 3.0 s |
| Seek to 50% / 85% / 20% | 2.6 / 12.5 / 14.8 s | 4.5 / 11.8 / 11.1 s |
| 60 s of playback | no stalls, 0 dropped frames | no stalls, 0 dropped frames |

- **So a cold start is about 9–10 s,** about half the AV1 film's. Most of it is opening the file, which Cinema can do as the page loads. Seeks far from what has already played take 11–15 s, so Cinema's status line should say so while it seeks.
- **Still to do:** Firefox and Safari with the real SDK, on the live loader once Cinema exists (step 3). Deploy this loader change before uploading Cinema.

## Cinema, step 3: the site (built 2026-11-12, in Fable; live the same day)

- **The site** (`sites/cinema/`, name `cinema`, second in `CONTENT_SITES`): one page with the poster, a play button, a status line, the "Streamed so far" counter, this visit's timings, the "No video host." claim, three points on how it works, small print and credits. Its look is described in `sites/README.md`.
- **The player** (`src/player.js`, bundled by Vite with the Autonomi client when the site is built):
  - connects and opens the film as soon as the page loads, behind the poster, and attaches it with `preload="metadata"`;
  - play pressed early waits and starts as soon as the film is open; pressed when ready, it starts at once;
  - once playing, the browser's own controls take over; a status line returns only while a seek or stall lasts over 0.7 s;
  - the counter adds up the byte ranges the worker asks the page for, counting each part once;
  - failures say what happened on the screen, with "Try again" (no WebRTC, no service workers, can't connect, film not found, can't decode, stopped mid-film).
- **Archive:** 6.1 MiB, the same bytes on every build. The client's upload worker, with a second copy of the WebAssembly, is left out.
- **Policy:** Cinema exports its whole CSP as `csp` (new in `build.mjs`): the shared policy plus `'wasm-unsafe-eval'` and `connect-src 'self' https: wss:`.
- **Measured locally** (the fixture loader, Playwright Chromium, the film from mainnet):

| | Pressed early | Pressed when ready (two runs) |
| --- | --- | --- |
| Connected | 0.9 s | 0.8 s, 0.9 s |
| Film found | 5.4 s | 6.1 s, 6.7 s |
| First frame after play | 8.9 s (most of it waiting for the film to open) | at once, 0.4 s |
| Streamed after 10 s of film | 12 MB | 11 MB, 13 MB |

- **Tests:** `cinema.spec.ts` checks the page, its policy, the address toggle and an early press, with no network. `CINEMA_LIVE=1` adds a test that streams from mainnet: play, the counter, a seek to the middle, and the info-page listing. All pass in Chromium; Firefox passes the three that need no network. `warm.spec.ts` now counts only the page's own fetches, since Start's cards fetch two sites in the background.
- **Not yet checked:** real Firefox and Safari, which need Cinema on the live loader; and Start v2's Cinema card by eye.
- **Published (2026-11-12):**
  - Cinema: `e4b5d6a0…2e705`, 4 records, 0.2411 ANT.
  - Start v2: `648bfeb9…49e76`, 0.2285 ANT; it adds Cinema's card and the card warm-up. Start's pointer was updated to it.
  - Before Start was uploaded, a local loader against mainnet installed Cinema by name in 7 s, and the film's first frame came 0.9 s after play.
  - The loader was then deployed with `cinema` in `names.json`. The user checked it live and reports that it works.

## The Download Button: the Antnet version (ported 2026-11-12; not uploaded)

Ported from github.com/DavidMc0/autonomirror at `4a2d8e3` (7 November 2026), following DEMO.md 3.6. It is the download page and the button generator, without uploads or payments. It still looks like Autonomirror; the design pass is for Fable.

- **Layout:**
  - `sites/download/src/` holds Autonomirror's TypeScript (`download.ts`, `generator.ts`, `lib/`), with `removals.ts` and `main.ts` added.
  - `views/` holds each view's markup, taken from Autonomirror's two HTML pages.
  - `static/` holds Autonomirror's CSS, the fonts (Inter and IBM Plex Mono, Latin subsets) and `theme.js`.
  - `site.mjs` builds one `index.html` holding both views as `<template>`s, and bundles `src/main.ts` with the client into `app/`.
- **Shared bundling:** the bundling moved to `sites/shared/bundle.mjs`, used by both Cinema and the Download Button. Cinema rebuilds to the same archive, so its upload is still current.
- **One page, two views** (`"spa": true`, so every path serves the page):
  - `/` is the generator;
  - `/f/ant/<address>?n=&s=` is the download page;
  - `/d/?a=…` (Autonomirror's old form) moves to the new form, keeping the name and size.

  Each view loads its own stylesheet and script only when it is shown.
- **Buttons point at `https://download.antnet.autonomirror.com/f/ant/…`** (`PUBLIC_BASE` in `site.mjs`, given to the page in a `<meta>`).
- **Changes for Antnet:**
  - the theme script moved to `static/theme.js` (no inline scripts);
  - a top-bar link to Antnet Start, and the receipt under the footer;
  - the download line now reads "This page and this file both come from the Autonomi network… Free to download."
- **Policy:** the site's own `csp` adds the client's needs, plus `style-src 'unsafe-inline'`, for the button preview only (see `sites/README.md`).
- **The removal list** (`src/lib/removals.ts`, DEMO.md 3.6):
  - **On the download page:** the page reads the list through its pointer while it checks the file, with a 45 s budget. A listed file is refused as soon as the list arrives.
  - **At Download:** Chrome and Edge open the save window first (`showSaveFilePicker`, which creates no file), wait for the list, then stream into that file. Other browsers download into memory, wait for the list, then save. So a quick click can't get round the list.
  - **On the generator:** it refuses to make a button for a listed file.
  - **It never fails closed.** Until a pointer is recorded, there is nothing to check.
  - **The list file:** `{ v: 1, updated, sha256: [...] }`, where each entry is the SHA-256 of an address's lowercase hex text.
- **Publishing the list** (`sites/removals.mjs`, run by hand):
  - put addresses in `publish/removals.txt`, one per line with `#` comments (gitignored);
  - `node sites/removals.mjs` writes `publish/removals.json` and prints the upload command;
  - `node sites/removals.mjs record …` notes the uploaded address and prints `ant pointer create` the first time and `ant pointer update` after that;
  - the pointer's key is `publish/removals.key`, and `node sites/build.mjs record removals-pointer …` records its address, which is built into the site.
- **Tests:**
  - **Unit:** Autonomirror's own tests for addresses, sizes, links, progress and snippets, ported to `tests/unit/download/`. The snippet tests run under jsdom, added as a dev dependency at Autonomirror's 30.1.1. There are also tests for the list and the publishing script. 195 unit tests in all.
  - **Browser:** `download.spec.ts` checks the two views, the old-link move, a broken link, the pre-filled generator, the preview's styling and that the policy raises no errors. `DOWNLOAD_LIVE=1` adds a real download of `lucky.jpg` from mainnet: it streamed, verified and showed its hash in 11 s. Chromium 78/78.
- **Not yet tested:**
  - **Refusing a listed file in a browser:** the logic is unit-tested, but no list is published yet.
  - **Firefox's in-memory download from mainnet:** Playwright's Firefox can't connect from `localhost`.
  - **Real Safari.**
- **Removal list pointer (2026-11-12):** `f3e9e13c…7ae9`, recorded and built into the site. Its key is `publish/removals.key`, which is gitignored; the user was asked to back it up. No list is published yet.
- **Design pass (2026-11-12, in Fable):** the user was happy for it to keep Autonomirror's look, which already sets it apart from the other sites. The pass changed how it works as an Antnet site:
  - **Download page:**
    - the "Autonomi app" route is a closed `<details id="app-route">`, which the script opens when the browser route fails (blocked or error);
    - the "This page and this file both come from the Autonomi network" line is a mint-edged callout with a strong first sentence;
    - a removed file sets `#app[data-refused]`: nothing lit, no badge, no other route offered, and the title "Not available".
  - **Generator:**
    - the embed code runs across the bottom, HTML beside Markdown and the link, where it used to leave a hole under step 2;
    - long code no longer pushes the card off a phone's screen;
    - the "Also show the full address" label is normal weight.
  - **Antnet pieces:** the Start link carries Antnet's three-dot mark; the receipt sits under the footer behind a hairline; the top bar wraps to two lines on phones.
  - **Checked by screenshot:** connecting, ready, downloading, done, blocked, error, removed (stood in for by hand, since no list is published), broken link, and the generator empty and checked, in dark and light, at 1280, 390 and 320 px. No sideways scroll.
  - **Tests:** unit 195/195; Chromium 79/79 with `DOWNLOAD_LIVE=1`, including the real download.
- **Before uploading:**
  1. Decide whether Cinema's "Download this film" and the Library's EPUB buttons (DEMO.md 3.6) go in the same round. Each means re-uploading that site, and Start lists every site's size.
  2. Upload `publish/sites/download.tar` and record it, then Start v3 and its pointer, then deploy the loader so `names.json` carries `download`.

## Demo download buttons: done and live (2026-11-13)

The user asked for the demo buttons before publishing, and for EPUB buttons on all four books.

- **Done, uncommitted:**
  - `sites/shared/button.mjs` makes a button with the generator's own `snippets.ts` (via Vite's `runnerImport`). It turns each inline style into a class in `download-button.css`, so Cinema and the Library keep `style-src 'self'`.
  - **Cinema:** a "Take a copy home" section under the claim, with the Dark button for the film, linking through `/_autonomi/go/name/download/f/ant/…`.
  - **Library:** each book page has a Light "Download The Time Machine.epub" button on its cloth header, with the note "The Standard Ebooks EPUB, unchanged". A book whose EPUB isn't recorded yet gets no button.
  - **`node sites/build.mjs record file <path> <address>`** records a file's address and size in `sites/addresses.json` under `files`, keyed by file name.
  - **Checked by screenshot**, with a stand-in address that was then removed: both buttons, at 1280 and 320 px, with no sideways scroll and no policy errors.
- **The EPUBs** are downloaded to `publish/epub/` (gitignored):
  - `h-g-wells_the-time-machine.epub`
  - `robert-louis-stevenson_the-strange-case-of-dr-jekyll-and-mr-hyde.epub`
  - `arthur-conan-doyle_a-study-in-scarlet.epub`
  - `oscar-wilde_the-importance-of-being-earnest.epub`
- **Tests:** unit 195/195. Chromium 77 passed, with 1 failure in `m3.spec.ts:114` ("pointer sites get the loader's check script"): `page.request.get` gets ECONNREFUSED to 127.0.0.1:4173. It fails the same way with these changes stashed, so it isn't caused by them. Look into it separately.
- **Published 2026-11-13:**
  - The four EPUBs, recorded under `files`. Each SHA-256 matched the file on disk.
  - Library v2 `f5c75fa5…cd521` (0.2849 ANT), Cinema v2 `b3d7795e…0c651` (0.2306 ANT), Download Button `161b69a0…e48b6` (0.2665 ANT), Start v3 `bcdc36d7…77ae3` (0.4964 ANT). Start's pointer was updated to v3, and the loader was deployed with `download` in `names.json`.
- **Checked live** (scratch script, Chromium and Firefox): Start v3 shows the library, cinema and download cards. Cinema's button links to the film. In Firefox, The Time Machine's button opens the Download page in a new tab (the generator's snippets use `target="_blank"`), and the saved EPUB's SHA-256 matches the original. There were no console errors.
- **Fixed:** the `m3.spec.ts:114` ECONNREFUSED failure. The test made an unused `page.request.get` from Node, which went to IPv4 `127.0.0.1` while the preview server listens on `::1`. The request is removed, and e2e passes at 78 tests, with 2 skipped.

## ColonySim: built and designed; ready to upload (2026-11-13)

DEMO.md 3.3. Built in `sites/colonysim/`, at 26 KiB. It uses the shared policy, with no Autonomi client and no WebAssembly.

- **`src/sim.ts`:** the colony on a 192×120 grid. It is pure and seeded, so the same seed always gives the same colony. Searching ants lay "home" scent and carrying ants lay "food" scent. Each follows the other's, so trails form, bend round walls and fade once the food runs out.
  - The colony starts with 70 ants. A new ant costs 20 food, up to 420.
  - A day is 14,400 steps, about two minutes at normal speed.
  - A small windfall pile turns up every sixth of a day while food is low, so an idle colony keeps foraging.
- **`src/save.ts`:** saves to `localStorage` (`colonysim:v1`) on this site's own origin. It saves every 5 s, on `pagehide` and when the tab is hidden. Scents are rounded to 1/255. A save that is missing, broken or in another format starts a new colony. If storage is blocked, the page shows a line saying the colony won't be kept.
- **`src/render.ts`:** draws on a canvas. Every colour comes from a `--sim-*` CSS property, so the look lives in `static/style.css`.
- **`src/main.ts`:** the brushes (Food, Wall, Clear), drawn by dragging and working with touch; Pause; Faster (×4); Start a new colony; and the corner line ("Day N of your colony…").
- **Start:** ColonySim is second in `CONTENT_SITES`, after the Library. Start already had an icon for it.
- **Tests:**
  - 9 unit tests (`tests/unit/colonysim/`): determinism, foraging and growth, walls, windfalls, days, the save round trip, and broken saves.
  - One e2e test in `demo.spec.ts`: the colony runs, a wall is drawn, and after a reload the colony is restored, still running, with the same wall and founding date.
  - The warm-up test now counts only the Library's own fetches: ColonySim's card is still warming when it clicks.
  - Totals: 204 unit and 79 e2e tests pass.
- **Checked by screenshot:** light, dark and 360 px, with no sideways scroll and no console errors.
- **Design pass (Fable, 2026-11-13).** The look is described in `sites/README.md`. The simulation and the saving are unchanged.
  - **`src/render.ts` was rewritten.** It draws textured sand, pebble walls, the nest's mound, torn leaf for food and ants with legs. Sand and pebbles are drawn once and kept; pebbles are redrawn only when the walls change. Trails are blurred at twice the grid's size, so they have soft edges.
  - **Day and night:** the last third of each colony day is night (`nightness()`): a blue wash, trails added back as light, a glow from the nest and fireflies. Fireflies are left out under `prefers-reduced-motion`.
  - **`src/main.ts`:** a ring the size of the brush follows the pointer; keys F, W, C, space and full stop; a "Day N" banner when a day begins; a "Paused" note; the time of day beside the counts.
  - **`site.mjs` and `static/style.css`:** new markup and styles. Fredoka (Latin subset, 30 KB, Open Font License) is in `static/fonts/` with its licence. The archive is 84 KiB.
  - **The colony's colours** are the `--sim-*` properties, the same in light and dark: the tray keeps its own clock.
  - **Checked by screenshot:** light and dark at 1280 px, and a 360 px phone, by day and by night; the day banner, the paused state and the keys. No sideways scroll and no console errors.
  - **Tests:** 204 unit and 79 e2e pass.
- **Behaviour pass (Fable, 2026-11-13, at the user's request).** The user found the ants a blur and saw them circle loops with no food on them. Measured headlessly first; the numbers above for `src/sim.ts` are superseded by these.
  - **The circling was a bug.** Scent faded but never reached zero, and ants turned towards the strongest of three sensors however faint. After a few minutes they followed the remains of old trails: over six seeds they walked on 8–21% of the tray and left 400–1,250 pieces of food unfound, and in four of the six foraging stopped. The tests missed it because they ran for one minute.
  - **Fixes in `src/sim.ts`:**
    - scent below 0.02 can't be smelt, and scent below 0.0001 is set to zero;
    - ants turn in proportion to scent strength, not winner-takes-all;
    - a searcher that finds nothing for about 1,500 steps walks home and sets out again;
    - ants heading home lean towards the nest in open ground, and treat weaker home scent ahead as the wrong way;
    - searchers on a food trail lean away from the nest;
    - food scent adds up (0.3 per ant), so a trail is as strong as it is busy.
  - **Measured after:** about 50% more food brought home in the first six minutes, the slowest 1% of trips home down from about 900 steps to about 500, and almost no food trail west of the nest, where there is no food.
  - **Pace:** the page runs the colony by the clock at 30 steps a second (`STEPS_PER_SECOND`), a quarter of the old pace on a 60 Hz screen. Before, it ran per frame, so it was 2–2.4 times too fast on 120–144 Hz screens. Ants are drawn part-way between steps (`settle()` in `src/main.ts`, `Pose` in `src/render.ts`). Faster is ×4. A colony day is 7,200 steps: four minutes.
  - **The larder:** the colony eats what it brings home (one piece per ant every 1,500 steps).
    - A new ant hatches when the larder holds 20 plus one piece per ant. The larder holds three times that.
    - With the larder empty, one ant is lost for every four meals missed, down to 12 ants.
    - A new colony starts with 120 in the larder.
    - Windfalls are now a few crumbs every third of a day.
    - Left alone, a colony peaks at about 155 ants at six minutes, then settles at about 50. Fed about once a minute, it reaches 420. When feeding stops, it shrinks back over about ten minutes.
  - **On the page:** a Larder card with a meter, a mood (Starving, Hungry, Well fed, Growing, Thriving) and a line of advice; "growing" or "shrinking" beside the ant count; a banner when the larder runs out; the Food button pulses while the colony starves.
  - **Saving:** the save format is now 2 (it adds `appetite` and `missed`). A format 1 save starts a new colony; none were published.
  - **Tests:** 18 unit tests for ColonySim, including long runs that catch the circling, starving, feeding and a wall with one gap. The unit suite now takes about 30 s, up from 4 s. Totals: 212 unit and 79 e2e pass.
  - **Checked in the browser:** 30 steps a second at normal speed; the larder card in its fed and starving states; the phone layout. Not checked: Firefox, Safari, a real phone, or a 120 Hz screen.
- **Next:** upload ColonySim, then Start v4 and its pointer, then deploy, so `names.json` carries `colonysim`.

## Publishing ColonySim, Cinema's wording and the loader claim (2026-11-13)

- **Uploaded:** ColonySim `d21268dc…0857` (0.3040 ANT); Start v4 `98e8befb…f46d` (0.2650 ANT), superseded before its pointer was updated; Cinema v3 `d237ccea…aed2` (0.3628 ANT); Start v5 `123e1879…9e80` (0.2598 ANT).
- **Cinema v3:** the film is a 10 min 35 s short, so its card no longer says "full-length film": "A ten-minute video, streamed straight from the network, with no video host." The page and the player's messages say "video" instead of "film".
- **The loader claim (DEMO.md 4.4, 4.5, 5.4):** the host sends each site's loader page the first time that site is opened, so no page is "the last one a web server will send".
  - **The front door** now says: "A web server sent you this page, and it will only ever send this small loader. It never sends the sites." Its fine print says the host sends the same small loader page the first time each site is opened, and never a site's content.
  - **The loading screen** has a footer line: "This loading page came from <root>. The site is coming from the Autonomi network."
  - **Start's fine print** says the same, so Start is now v6 (`publish/sites/start.tar`, SHA-256 `83d6414b…ef7f`), to be uploaded in place of v5.
  - Section 5.10 (a 1 kB stub with shared, cached loader code, and a published loader build) is planned, not built.
- **Done and live:** Start v6 `ae5078da…9edd` (0.2571 ANT); Start's pointer updated to it; the loader deployed. Checked on the live site in Chromium: the new front door heading, Start's four cards (Cinema's new wording, ColonySim's card) and its fine print, and ColonySim and Cinema opening by name.
- **Next:** the Autonomi Developer Docs site, once Autonomi's GitHub is reachable (source repository, licence, commit). Section 5.10 (stub and published loader) is in DEMO.md's build order, step 6. **With the next change to the loader, Cinema or the Download Button:** include the Autonomi browser SDK's licence notice (its `LICENSE-MIT` / `LICENSE-APACHE`, © 2026 Autonomi) in the built output, for example as a licence file beside the bundled SDK, since both licences ask for the notice wherever the SDK is redistributed. The repository has carried MIT OR Apache-2.0 licence files since `5509d3a`.

## Cinema read-ahead (built 2026-11-17; not uploaded)

- **Why:** a tester couldn't stream Cinema well on a good connection, and the user couldn't on 4G. The bridge's worker asks the page for one 1 MiB block at a time, each waiting for the last, and the SDK's reader reads only about one record ahead (the core's four-record streaming mode is off for media; see the SDK README, "Seekable media"). So playback leaned on one 4 MB record (about 10 s of film) at a time arriving promptly, and one slow record, or one retried after 15 s, stalled it. AntTP, the Autonomi HTTP gateway, fetches many records at once for the same reason.
- **The change (Cinema only; no loader or SDK change):**
  - `sites/cinema/src/readahead.js` answers the worker's `autonomi-file-range` messages itself, as `fixtures/stream/stream.js` does, from `client.openFile()` instead of `createMediaSource()`. It keeps a window of 1 MiB blocks ahead of the player's position, fetched 8 at a time (about two records). That's 8 blocks before play (the opening 20 s), and 32 once the first frame shows (about 80 s; 20 on devices reporting 2 GB or less). It drops blocks behind the player but keeps block 0, and a failed prefetch waits 5 s before it's tried again.
  - **Override:** sessionStorage `cinemaReadAhead` = `"ahead,parallel"`; `"0,1"` is one block at a time, as before.
  - **"Streamed so far"** now counts bytes fetched from the network, read-ahead included. A new "· N s ready ahead" adds the player's buffer to the read-ahead held, at the film's average bitrate. It has its own line on phones.
  - **Licence:** `bundleScript({ licences: true })` adds the SDK's `LICENSE-SDK-MIT.txt` and `LICENSE-SDK-APACHE.txt` under `player/`. The Download Button doesn't use it yet, so its upload stays current; turn it on with its next change. The SDK's wasm `THIRD-PARTY-NOTICES.txt` (0.7 MB) and `RUST-STD-COPYRIGHT.html` (1.5 MB) aren't included: decision for the user.
- **Measured on mainnet** (`CINEMA_MEASURE=1`, new `tests/e2e/cinema-measure.spec.ts`, fixture loader, Chromium, desktop broadband; `CINEMA_MODES`, `CINEMA_PLAY_S`):

| | One block at a time (2 runs) | Read-ahead, 8 at a time (3 runs) | Read-ahead, 16 at a time (4 runs) |
| --- | --- | --- | --- |
| Ready ahead while playing | 7–29 s, falling to 7 s once | 104–114 s once full | 104–114 s once full |
| Stalls | one of 1.9 s in 45 s | none | none |
| First frame after play | 1.3, 1.8 s | 2.5, 0.7, 3.9 s | 2.9*, 0.5, 2.0, 1.7 s |
| Seek to the middle | 2.5, 4.3 s | 6.2, 3.2, 1.0 s | 1.0, 11.1, 5.4, 5.8 s |

  \* With the window widened when play was pressed. It now widens at the first frame instead. 16 at a time filled the window no faster and slowed seeks (old fetches can't be cancelled), so 8 is the default. The first frame and seeks vary a lot run to run. With a few runs each, read-ahead looks no worse at the start, and much better once playing. 4G hasn't been measured: Playwright can't throttle WebRTC.
- **Tests:** unit 212/212, e2e 79 (4 skipped), `CINEMA_LIVE=1` passes.
- **Checked by screenshot:** 1280 and 375 px. At 375 px the page is 3 px wider than the window, before this change too (no element's box overflows; probably a shadow or glow). Worth a look in the next Cinema design pass.
- **To publish:** `npm run sites`; upload `publish/sites/cinema.tar`; `node sites/build.mjs record cinema <address>`; Start v7 (it lists Cinema's size) and its pointer; deploy the loader.
- **Committed** as `5d2281c`. Uploaded together with the 720p copy (next section).

## Cinema's 720p copy and automatic quality (built 2026-11-17; 720p uploaded, Cinema not yet)

- **The copy:** `publish/media/big-buck-bunny-720p.mp4` (gitignored), 123,705,804 bytes, 1.56 Mbit/s. It was made from the network's 1080p file (`ant file download b1d79785… -o publish/media/bbb-1080p.mp4` took 12.3 s for 251 MB, so the network itself is fast when records are fetched in parallel):
  `ffmpeg -i bbb-1080p.mp4 -map 0:v:0 -map 0:a:0 -vf scale=1280:720:flags=lanczos -c:v libx264 -preset slow -profile:v high -level 4.0 -pix_fmt yuv420p -crf 22 -maxrate 1600k -bufsize 3200k -g 60 -keyint_min 60 -sc_threshold 0 -c:a aac -b:a 128k -ac 2 -movflags +faststart big-buck-bunny-720p.mp4`
  - The result is H.264 High at 1280×720 with AAC stereo, a keyframe every 2 s and its index at the start. Its busiest 10 s needs 1.7 Mbit/s. The 1080p file's busiest 10 s needs 6.7 Mbit/s (median 2.75), with keyframes about 8 s apart.
- **Recording it:** `node sites/build.mjs record file publish/media/big-buck-bunny-720p.mp4 <address> --cost "<n> ANT"`. `record file` now keeps `--cost`. Cinema reads the copy from `files` in `addresses.json`; without it, the page offers the 1080p copy alone, as before.
- **The page:**
  - `data-films` lists the copies, best first.
  - The meter reads "Streamed so far: N MB from the Autonomi network · N s ready ahead, in 720p" (the "of 251 MB" is gone, since two files count).
  - "The video has its own address" mentions the 720p copy and both costs, and the film credit says the 720p copy was re-encoded.
  - The billing line still says "1080p".
- **Quality rules** (`src/player.js`, "Quality"):
  - **Start on 720p** on narrow screens (≤ 900 px), with save-data, or on a 2G/3G `effectiveType`. Phones never go up to 1080p.
  - **Start on 1080p** otherwise. If the opening seconds came in under 1.5 × 1080p's bitrate by the time play is pressed, it switches to 720p before starting.
  - **Drop to 720p** while playing when less than 15 s is ready ahead for 5 s, or the video waits on the network for 3 s. This doesn't apply in the 15 s after a start, seek or switch.
  - **Back up to 1080p** when 30 s is ready ahead, the network has delivered at least 2 × 1080p's bitrate in the last two minutes (or nothing has been measured in that time), and the wait since the last drop has passed: 1 min, doubling with each drop, up to 10 min.
  - **Throughput** (`ReadAhead.rate`) counts only time when all 8 slots are busy, so it measures the network, not the playback.
  - **Both copies open at page load.** The one not playing keeps only its first block, which holds the MP4 index, so a switch starts quickly. A switch keeps the playing position.
  - **Test overrides:** sessionStorage `cinemaQuality` (`1080p`/`720p`) plays one copy only. `cinemaThrottle` (Mbit/s) caps block delivery, since Playwright can't slow WebRTC; it's read on every block.
- **Tested on mainnet** with a stand-in "720p" (the 1080p address recorded under the 720p name, since removed):
  - **Switching down and up:** capped at 0.5 Mbit/s 20 s in, it dropped to 720p 33 s later and carried on from 53 s into the film. With the cap lifted, it went back to 1080p exactly when the one-minute wait ran out.
  - **Starting copy:** 720p on a 375 px screen and on a desktop capped at 2 Mbit/s; 1080p on a fast desktop.
  - **Tests:** unit 212/212 and e2e 79 pass. The new tests are in `cinema-measure.spec.ts` under `CINEMA_MEASURE=1`. `CINEMA_THROTTLE` sets the cap (default 2). `CINEMA_LIFT=1` lifts it at the drop, which a stand-in needs.
- **The 720p copy is uploaded:** `76bb918c…de51`, 34 records, 2.89 ANT. Its SHA-256 matches the local file, and it's recorded in `files`.
- **Tests with the real copy found three problems, now fixed:**
  - **No copy to switch to at play.** The 720p copy can take 10 s or more to open alongside 1080p, so it often wasn't open when play was pressed. On a slow start, play now waits up to 5 s for it. A copy that opens after playback starts gets set up as standby straight away (its first block and index).
  - **Switches stalled for 25–60 s under a 2 Mbit/s cap.** A switch throws away the browser's buffer. Five causes, each fixed:
    1. The old copy's read-ahead was thrown away when the switch began. It now holds its blocks (`hold()`) until the switch.
    2. The blocks fetched ahead of the switch were let go as they arrived.
    3. The browser's re-read of the file's header moved the window to the start of the film. Reads in the first two blocks no longer move a window that is further on.
    4. The first fetches of the new copy queued behind 8 blocks of the old copy that were still in flight.
    5. The switch point came from a speed measured minutes earlier.
  - **How a switch works now** (`changeTo`):
    - It picks a point the old copy's buffer will reach, up to 20 s ahead.
    - It finds that point's keyframe in the new copy's MP4 index (`src/mp4index.js`, checked against ffprobe on both films and unit-tested on `tests/unit/cinema/tiny.mp4`).
    - It fetches the new copy from there, plus its window, while the old copy plays on.
    - It switches when playback reaches that point. If playback has already gone past by then, it plans again, up to 3 times. After 30 s it switches regardless.
  - **Fewer fetches at once on a slow link:** `ReadAhead.limit` keeps about 8 s of data in flight (`rate × 8 s`), between 2 and 8 blocks. A copy that hasn't measured the network yet goes by the other copy's rate. 4 s was too few: each record takes 1.5–4 s to find whatever the link's speed, so the measured rate fell and held the window down on a fast connection.
  - **Drop threshold:** under 25 s ready ahead for 3 s (it was 15 s for 5 s), to leave time to fetch ahead of the switch.
- **Results with the real copy:**
  - **2 Mbit/s cap held** (natural drop): 1080p → 720p with 24 s ready, no stall (0.1 s). 720p played on under the cap. With the cap lifted, 720p → 1080p at 11.9 Mbit/s measured, with a 0.3 s stall.
  - **Starting copy:** 720p on a phone; 720p on a desktop capped at 2 Mbit/s (this failed before the fix); 1080p on a fast desktop.
  - **Fast desktop:** about 110 s ready ahead, no stalls. Some runs on mainnet saw single records take 11–29 s at the start, which stalled before any buffer existed, and the stall rule then rightly dropped to 720p.
- **Not covered:** a link that slows suddenly soon after playback starts. Blocks fetched at the fast rate are still in flight and can't be cancelled, so the new copy's start waits behind them. One such run stalled 17 s after the switch, before the new copy began filling its window during the wait. Not rerun since.
- **One wasted block per switch:** after the switch, the browser reads the new copy from byte 0 for its header, and the worker reads on into block 1 before the browser seeks away. That's 1 MiB, about 4 s at 2 Mbit/s. Avoiding it needs a change to the bridge's worker (the loader).
- **Debugging:** sessionStorage `cinemaDebug` logs each range the player asks for and each block fetched. A `cinema-switch` event on `[data-player]` (detail `"720p"`/`"1080p"`) switches as the rules would. Each switch logs its plan.
- **Upload order** (each step needs the address from the one before):
  1. the 720p file, then `record file`;
  2. `npm run sites` and upload Cinema, then `record cinema`;
  3. `npm run sites` and upload Start v7, then `record start` and `ant pointer update`;
  4. deploy the loader.

## Cinema in 4K: files checked, plan pending the user's choices (2026-11-17)

- **Sources** (the user's, in `publish/media/`): Blender's `bbb_2160p_30fps.mp4` and `bbb_2160p_60fps.mp4`. Both are H.264 High at 3840×2160, with MP3 stereo plus 5.1 AC-3, and the index at the start.
- **Prepared for upload** (`-map 0:v:0 -map 0:a:0 -c copy -movflags +faststart`, no re-encode):

| File | Bytes | Video | Peak (10 s) | Keyframes | SHA-256 |
| --- | --- | --- | --- | --- | --- |
| `big-buck-bunny-2160p30.mp4` | 607,951,519 | 7.5 Mbit/s, level 5.1 | 16.5 Mbit/s | about every 4 s, up to 8.3 s | `99da55c0…0564` |
| `big-buck-bunny-2160p60.mp4` | 648,325,708 | 8.0 Mbit/s, level 5.2 | 18.2 Mbit/s | about every 4 s | `50b63915…719f` |

  - The 60 fps source said level 5.1, which can't carry 4K at 60 fps (5.1 allows about 30). It was relabelled 5.2 with `-bsf:v h264_metadata=level=5.2`, so a decoder that can't manage it says so rather than stutters. The 30 fps file is a true 5.1.
  - Both decode cleanly in 20 s samples from 300 s.
  - Their indexes (236 kB and 431 kB) fit in the first 1 MiB block, as the switching needs.
- **Can the browser fetch 4K fast enough?** Cinema was filling a 96 MiB window on mainnet, measured in 5 s steps:
  - 8 blocks at a time: 0–47 Mbit/s, about 21 on average;
  - 16 at a time: 13–39 Mbit/s, about 26.
  - That's enough for 4K's average on a good connection, but its peaks need a bigger buffer than 32 blocks: about 80 s of 4K is 80 MiB.
- **Can the machine decode it?** `navigator.mediaCapabilities.decodingInfo` reports `supported`/`smooth`/`powerEfficient` for each size and frame rate. Playwright's Chromium reports 4K30 and 4K60 as supported and smooth here (`powerEfficient: false`, being headless). `canPlayType` says "probably" for both `avc1.640033` and `avc1.640034`.
- **Plan:**
  1. **N copies:** generalise the player from two copies to a ladder.
  2. **Auto mode never starts in 4K.** It steps up to 4K only when all of these hold: the screen is at least 2560 px wide in device pixels, `decodingInfo` says smooth (and power-efficient, for 60 fps), the network has measured at least 2 × the 4K bitrate, and the wait since the last drop has passed. It steps down one rung at a time.
  3. **A window sized in seconds:** about 80 s of the playing copy, so 4K holds about 80 MiB, with 16 at a time for 4K. Memory permitting (`deviceMemory`).
  4. **A quality menu:** Auto / 4K 60 fps / 4K / 1080p / 720p. A chosen copy stays fixed, and 4K mostly happens by choice. The look is Fable's.
  5. **Page wording:** the billing line and "How it reaches your screen".
- **The user chose both 4K copies and a quality menu.** Built and committed (`934f1ef`):
  - **Copies on the page:** `COPIES` in `site.mjs` lists each copy with its codec, size, frame rate and 10 s peak. The page offers the 1080p film and whichever others are recorded.
  - **Wording:**
    - "How it reaches your screen" lists each file's size and the total cost.
    - The billing line says "Up to 4K" once a 4K copy is recorded.
    - The credit notes the 4K copies.
  - **Auto rules:**
    - Phones get only the smallest copy. 4K needs a screen at least 2560 px wide in device pixels, `decodingInfo` smooth (and power-efficient, for 60 fps), and more than 2 GB of device memory.
    - It starts on the best copy short of 4K and steps one copy at a time.
    - Up to 1080p, it steps up on a rate not measured for two minutes. 4K needs a measured rate of at least 1.25 × its bitrate (`upFactor4k`): the rate is measured at 8 fetches at a time, against 4K's 16.
  - **Read-ahead:** about 80 s of the copy playing, between 32 and 96 blocks (48 on devices reporting 4 GB or less, 20 on 2 GB or less), 16 at a time for 4K.
  - **Opening copies:** the starting copy and the smallest at page load, then the neighbours of the copy playing, each kept ready with its first block and index.
  - **A switch fetches 10 s of the new copy first** (it was 6 s; `peak` sets the bytes).
  - **The menu:** a plain `<select>` under the meter: Auto, then each copy. It's remembered per viewer in localStorage (`cinemaQualityChoice`). A chosen copy stays fixed. A copy the browser says it can't decode is offered but disabled, marked "(not on this device)". It needs a design pass in Fable.
- **Tests:**
  - The offline menu test (its options, and the choice kept across a reload) passes.
  - **Live:** choosing 720p mid-film switches to it and keeps it for the next 80 s. The starting copy is right in all three cases.
  - **2 Mbit/s cap held:** down with a 0.2 s stall, up at 11.0 Mbit/s with 0.4 s.
  - **Full suite:** unit 216, e2e 80.
  - **Not yet tested with 4K:** stepping up to 4K, the window and 16 fetches at a time, and decoding. These need the 4K files uploaded, and a screen of 2560 px or wider, which Playwright can emulate.
- **Upload order:** the two 4K files and `record file … --cost` for each; then `npm run sites`, Cinema and `record cinema`; then Start v7, `record start` and `ant pointer update`; then deploy.
- **The 4K uploads (2026-11-17):** the user uploaded Blender's **original** files, not the prepared ones. They still have the AC-3 track, and both audio tracks are flagged default; the 60 fps file still says level 5.1.
  - 4K 30 fps: `7cc0b916…1359`, 156 records, 21.67 ANT, SHA-256 `37f0ff25…5520`.
  - 4K 60 fps: `32e07381…d28a`, 165 records, **0.5789 ANT** in 110 s. Most likely most of its chunks were already on the network: self-encryption is convergent, so the same file gives the same chunks, and this Blender file is a common test upload. Not confirmed.
  - **Recorded as uploaded.** `publish/media/big-buck-bunny-2160p30.mp4` and `-2160p60.mp4` are now copies of the originals, so the sizes recorded are exact. The prepared files are kept as `big-buck-bunny-2160p30-without-ac3.mp4` and `big-buck-bunny-2160p60-prepared.mp4`.
- **Found with the originals:** they end with a 58-byte `free` box after `mdat`. Chrome (its FFmpeg demuxer) reads the file's last bytes on opening it, before playing. Three effects, the first two now fixed:
  1. **The tail read moved the read-ahead window to the end of the file,** dropping what had been fetched ahead of a switch. Fixed: a read of the last block doesn't move the window, and the last block is kept.
  2. **A switch waited on the tail** while playback stalled. Fixed:
     - standby copies and the starting copy fetch the tail ahead (`primeTail`, using `mediaEnd` in `mp4index.js`, unit-tested);
     - a switch waits for it while the current copy plays on.
     - Also, Chrome reads the first 3 MiB of media data before seeking, so standby copies now fetch and keep the first 3 blocks (`HEAD_BLOCKS`). That also removes the wasted block 1 read on every switch, 720p included.
  3. **The 4K 30 fps file's last record takes 29–30 s to arrive,** in all four runs (the 60 fps file's took about 4 s). So 4K 30 fps chosen from the start shows its first frame after about 30 s. That's the network, and nothing on the page can shorten it. The prepared files end with `mdat`, so a player never reads their tail.
- **Live 4K results (fixture loader, Chromium, this PC):**
  - **4K 30 fps alone:** 3840×2160 with no stalls and 0 dropped frames in 60 s, holding 37–78 s ahead. First frame 30 s after play (the tail).
  - **4K 60 fps alone:** one run failed to get going (5 s ahead, 100 dropped frames; probably the network). A traced run played normally: 41–57 s ahead, 1 dropped frame in 2,400, software decoding fine on this PC.
  - **Auto on an emulated 2560 px screen:** it stepped up from 1080p to 4K after measuring 19.5 Mbit/s and played on.
  - **Forced switch 1080p → 4K, traced:** seamless; every block the player asked for was already held.
- **Decision for the user:** re-upload the prepared 4K 30 fps file (`big-buck-bunny-2160p30-without-ac3.mp4`, about 21 ANT) to remove the 30 s start? Or wait to see whether that record gets faster? The 60 fps original's tail is quick, so it can stay unless its level label causes trouble on real hardware.
- **The prepared 4K 30 fps file, uploaded (2026-11-17):** `289d3381…5a51`, 150 records, 27.21 ANT, SHA-256 `99da55c0…0564`. Its first frame came at once. **But playback stopped for good at 38.1 s,** in every run: blocks 43–47 never arrived.
  - **`tools/record-scan.mjs` (new):** reads one byte from the middle of each record of a file through the browser SDK, 8 at a time, waiting up to 90 s each. The scan found:

| File | Records | Never arrived | Slow (over 10 s) |
| --- | --- | --- | --- |
| `289d3381` (4K 30 fps, prepared) | 149 | 5 | 32 |
| `7cc0b916` (4K 30 fps, original) | 155 | 0 | 27 |
| `32e07381` (4K 60 fps) | 164 | 1 | 40 |
| `b1d79785` (1080p) | 63 | 2 | 4 |
| `76bb918c` (720p) | 33 | 0 | 3 |

  - **Retried with up to 180 s each:** the 1080p and 4K 60 fps records arrived (20–23 s and 1.5 s): mainnet was congested during the scan. In `289d3381`, records 81 and 99 arrived, and record 100 never answered. Records 11 and 70 failed after 128 s with "Missing chunk `2184f7b0…9621`" and "Missing chunk `219bce56…3a24`". Yet `ant file download` fetched the whole file in 23 s with a matching SHA-256.
  - **Drafted for the SDK:** `docs/sdk-issue-10-update.md`. The user is posting it to Autonomi's support channel, since GitHub is closed to outsiders for now.
- **Decision (user, 2026-11-17): 4K 60 fps is the only 4K for now.** The 4K 30 fps entry is out of `addresses.json` `files`. Either upload can be recorded again later:
  - prepared: `289d33813926d03993357676ea3a34ddca35540be40090498120985f585d5a51`, 607,951,519 bytes, 27.21 ANT;
  - original: `7cc0b9162b6e0ca003239ed302aa4c73a9097614a07cc3d041d2d61e31c81359`, 633,016,449 bytes, 21.67 ANT, with a 59 s last record.
  - The local copies are `publish/media/big-buck-bunny-2160p30.mp4` (prepared) and `bbb_2160p_30fps.mp4` (original).
- **Player changes from this:**
  - **A copy chosen in the menu that keeps the video waiting for 20 s hands over to Auto,** which steps down. The status line says so, and the stored choice isn't changed.
  - **A switch made while the video is stalled happens at once,** without first fetching ahead.
  - **Tested live:** 4K 60 fps chosen and then capped at 2 Mbit/s stalled at 53 s. Auto took over 20 s later and switched to 1080p at once. But the 4K blocks already in flight (up to 16) held the link for over a minute, so playback hadn't resumed 18 s later. That's an extreme case: 4K chosen on a link a sixth of its rate.
- **Page wording:** the billing says "Up to 4K". The first "How it reaches your screen" point says "three files … 673 MB in 4K at 60 frames a second, 251 MB in 1080p and 124 MB in 720p … 6.90 ANT in all". The film credit has a sentence per copy (`credit` in `COPIES`).

## Cinema v4: live (2026-11-17, evening)

- **Published:** Cinema v4 `382a517e…dbd35` (4 records, 0.3188 ANT; committed `fc536c9`). Start didn't change (it rebuilds to v6: the card links by name and the size is rounded), so there was no Start upload and no pointer update. The user deployed the loader for `names.json`.
- **Checked live** (`https://cinema.antnet.autonomirror.com/`, Playwright, scratch script):

| | Chromium | Firefox |
| --- | --- | --- |
| Archive served | `382a517e…` | the same |
| Copies | 4K 60 fps, 1080p, 720p; menu with Auto | the same |
| First frame after play | 3.7 s | 6.3 s |
| Ready ahead after 30 s, 1080p | 108 s | 114 s |
| Choosing 720p mid-film | switched, played on | switched, played on |
| Console errors | none | 3 (see below) |

  - **Firefox logs** "A ServiceWorker intercepted the request and encountered an unexpected error" on each seek or switch: Firefox cancels the old range request, and the bridge's answer to it fails. Playback carries on.
  - **A far seek in Firefox** (to 300 s) took about 40 s to resume. It stalled, Auto dropped to 720p, and it played on at 301 s with 116–224 s ready. Chromium's seeks have been 1–15 s on mainnet. Worth a look: is Firefox slower, or was the network slow then?
- **Open: sound before Play (the user, Brave and Edge, after the deploy).** The sound started before Play was pressed, as if a hidden copy were playing; Play then Pause stopped it. Later, choosing 4K brought the sound back while the visible picture stayed still. By the end of the evening it no longer happened in either browser.
  - **Not reproduced in headless Chromium,** even with autoplay allowed and `play()` wrapped to log its callers. Opening without pressing Play, with no saved choice and with saved 4K 60 fps or 720p: paused and silent. Choosing 4K before Play, then Play, Pause, and choosing 1080p while paused: `play()` was called once, from the Play button. The video stayed paused at the same moment, and the page has one media element.
  - **Neither hidden frame renders Cinema:** the loader's background check (`/_autonomi/check`) and Start's warm-up (`/_autonomi/warm`) both run the loader shell.
  - **Possible causes to check with the user:**
    - another tab or window of Cinema (an old v3 page from before the deploy, say) playing at the same time;
    - the first visits after the deploy, while the loader's worker and the site updated under an open page;
    - something specific to a real (non-headless) browser.
  - **Asked the user:** whether another Cinema tab was open, where in the film the sound started, and to send the console's `[cinema]` lines if it happens again.
- **Next:**
  1. The sound report, if it recurs.
  2. Firefox seek times.
  3. A design pass on the quality menu (Fable).
  4. Watch for an answer to the issue #10 update (posted to Autonomi support by the user).
  5. Re-record a 4K 30 fps copy if the browser can fetch its chunks: run `node tools/record-scan.mjs 289d33813926d03993357676ea3a34ddca35540be40090498120985f585d5a51 149`, with the dev server running.

## Cinema v5: a 4K download button, live (2026-11-18)

- **What changed:** "Take a copy home" now has a second button, for the 4K 60 fps copy (`big-buck-bunny-2160p60.mp4`, 673 MB, `32e07381…d28a`). It sits under the 1080p button. Both buttons come from the Download Button's generator (`sites/shared/button.mjs`), in the dark style, and are stacked and centred. The 4K button appears only while that copy is recorded in `addresses.json`. When it shows, the text above the buttons says "These buttons were… Each leads…".
- **Published:** Cinema v5 `220cd79b…aa9f` (4 records, 0.2910 ANT). The SHA-256 matched the built archive. The user deployed the loader for `names.json`. Committed `370a15d`.
- **Not checked live by Claude.** The built page was checked: both buttons are there, and their links point to the right addresses and sizes.
- **Next:** unchanged from Cinema v4 above.

## Antnet Gateway and GatewaySource (2026-11-19)

The proof of concept in DEMO.md 12.14, steps 1 and 2.

**The gateway**
- A new repo, `antnet-gateway`: `C:\antnet-gateway`, private on GitHub as DavidMc0/antnet-gateway.
- It serves the loader on `*.antnet.localhost:47114` and passes `/_autonomi/local/{status,pointer,fetch,stream}` to antd.
- 15 Rust tests.

**The loader**
- **`npm run build:local`** builds into `dist-local/`.
- **`src/source/gateway.ts`** adds two sources:
  - `GatewaySource` reads through the gateway.
  - `GatewayFirstSource` tries the gateway first. It falls back to WebRTC if the gateway is absent, antd isn't connected, or a call fails with a network error, and then stays on WebRTC for that source's life. Not found, too large and "not a file" are passed on without asking WebRTC.
- **`createSource()`** uses `GatewayFirstSource` only when the loader root ends in `.localhost`, so the hosted loader never calls the gateway.
- **The fetch path is recorded:** fetch results and the site state record `via: "gateway" | "browser"`.
- **The wording:**
  - The front door's receipt says "every byte checked on your computer" when the gateway fetched the site.
  - The info page has a "Fetched by" row.
  - The local landing page no longer says "No gateway sits in the data path".
- **Chunk count:** the gateway doesn't report one, so `chunks` is now optional and the Records row is left out for gateway installs.
- **Tests:** 12 unit tests in `tests/unit/gateway.test.ts`. All 229 unit tests and the 80 fixture end-to-end tests pass.

**End-to-end check, against `tools/fake-antd.mjs`** (a stand-in for antd serving the fixtures):
- The plain fixture opens by immutable label and through a pointer in Chromium and Firefox.
- The info page says "Fetched by: Antnet Gateway on this computer…".
- The gateway's content hash matches `b3sum` of the archive.

**Against a real antd (the user, 2026-11-19):**
- The user installed antd v0.17.0 and ran the gateway. `start.antnet.localhost:47114` opened Start through the gateway on mainnet.
- **Content hash:** `39b2f518…a6ba`. This is `b3sum` of `publish/sites/start.tar`, Start v6 (`ae5078da…`).
- A fresh Chromium install from the hosted loader gives the same hash for the same archive, so the SDK's hash is plain BLAKE3 as well.
- The user's own hosted copy of Start showed `646a06d1…`, which is an older version that hadn't been checked since Start v6 went live. On the next visit, the background check offered a reload to the latest version, and afterwards the hash was `39b2f518…a6ba`, matching the local copy. Not a bug.

**Measured (2026-11-19, `docs/measurements/2026-11-19-gateway.md`):**
- The set-up: 100 cold opens in Chromium, alternating paths, with antd's cache at 1 chunk. All succeeded.
- **The gateway reached two records the browser still can't.** Records 11 and 70 of `289d3381…` arrived through the gateway in 33 s and 9.5 s. In the browser SDK they failed with "Missing chunk", as on 17 November. They also failed in headed Chromium and in the installed Edge, so it isn't a headless problem (raised on the Autonomi Discord).
- **Pointers resolve about ten times faster:** median 1.3 s against 14.4 s.
- **A first fetch through antd was not faster:**
  - The gateway took 12–31 s against WebRTC's 6–37 s, and was slower for 4 of the 5 sites.
  - Re-fetches of a site antd had fetched before took 1–4 s against 9–31 s for a fresh browser, even with its cache at 1 chunk.
  - The cause isn't known.
- **So, in the demo:**
  - Say "reaches records the browser can't" and "resolves pointers faster".
  - Don't say "faster" in general.
- **Tools:**
  - `tools/measure-gateway.mjs` makes the measurements.
  - The record test was a variant of `tools/record-scan.mjs` that reads only records 11, 70 and 100.
- **Set-up notes:**
  - The user restarted antd with `--chunk-cache-capacity 1` for this. The old instance (started by the installer, with no window) needed `Stop-Process`.
  - Restart antd normally afterwards.

**Not checked yet:**
- Real Safari.

**Known limits:**
- The gateway only answers once antd has the whole archive, so the loading screen shows no download progress on this path.
- Cinema's media still streams through the SDK's bridge. The gateway's `stream` endpoint isn't used yet.
- The front door's local wording (DEMO.md 12.5) isn't done.

**Next:**
1. Run against a real antd and take the measurements (DEMO.md 12.14 step 2).
2. Then the ant-ui fork.

## The ant-ui fork: browsing (2026-11-19)

DEMO.md 12.14 step 3, browsing half.

- **Where:** `C:\ant-ui`, cloned from `gitlab.com/autonomi/ant-ui` (the `upstream` remote). Branch `antnet-sites`, pushed to the private repo DavidMc0/ant-ui (`origin`). `ANTNET.md` there describes the change.
- **Building on Windows:** it builds and its tests pass.
  - The `ant` sidecar is the user's installed `ant.exe` 0.3.13, because upstream's `download-sidecar.ps1` uses GitHub, which is unreachable.
  - Run `npx nuxt prepare` before its tests.
- **What it adds:**
  - `src-tauri/src/antnet.rs` runs the gateway in-process, started and stopped by `antnet-gateway`'s new `start()` and `Running::stop()`. If antd isn't running, it finds and starts one, detached.
  - An `antnet_sites` setting, off by default, with a section in Settings: the switch, the gateway's status and antd's peers, and an open box.
  - `ant://` links open sites. With the setting off, they lead to Settings, and turning it on opens the link.
  - The loader is bundled as a resource and antd as a second sidecar. `scripts/setup-antnet.ps1` puts both in place.
- **The loader** now accepts `ant://p/<hex>` for pointers. A `?name=` hint is dropped; a deep link's other query parameters and its fragment are kept.
- **Tests:**
  - ant-ui: 97 frontend tests (5 new) and 32 Rust tests pass.
  - The gateway: 16 tests (1 new, start and stop).
- **The user tried it in the app (Windows) and everything worked:** the setting, opening by name, `ant://` links with the app open and closed, and turning it off.
- **Next:** publishing a folder as a site (step 3, second half), then the bridges (step 4).

## The ant-ui fork: publishing (2026-11-19)

DEMO.md 12.14 step 3, second half. It's in Settings, under "Publish a folder as a site".

**The flow**
1. `antnet_pack_site` packs the folder with `antnet_gateway::pack`. That's a Rust port of `tools/tar-writer.mjs`, and it gives the same bytes: tested against `pack.mjs`'s SHA-256 for a fixture with a PAX path, a prefix split, dotfiles and a non-ASCII name.
2. The archive is uploaded as a public file through the Files store's `startRealUpload`, with the usual wallet payment.
3. `antnet_prepare_pointer` signs the pointer (`pointer_sign_create` or `pointer_sign_update`) and quotes it with `prepare_pointer_payment`. Only non-zero quotes are paid, as antd does.
4. The frontend pays with `payForQuotes`.
5. `antnet_confirm_pointer` builds the proof and calls `pointer_put_paid`. On failure the proof is kept, so "Try storing the link again" doesn't pay twice.
6. The site opens as `ant://p/<pointer>` through the gateway.

**Keys**
- **Where:** `%APPDATA%\autonomi\ant-gui\antnet\keys\<pointer>.key`.
- **Format:** the `ant pointer keygen` format, a 32-byte ML-DSA-65 seed as hex, so the files also work with the CLI and antd.
- **Written before any payment.** The site list is `antnet\sites.json`.
- The wallet only pays for the pointer and never signs it.

**Checks**
- **Tests:** ant-ui 101 frontend (8 new) and 32 Rust; gateway 18 (2 new, the packer).
- **The user tried it on mainnet and everything worked:** a new site, then an update behind the same link.
- **Update checks (found by the user):** a browser with the old version cached didn't update at once, because checks were at most hourly. The local loader now checks on any visit at least a minute after the last check (`LOCAL_CHECK_INTERVAL_MS`, commit `3e9283d`); through antd a check is one pointer read of about a second. Hosted stays hourly. Consider about 5 minutes for an official app, so a popular site's pointer isn't read too often. A page left open doesn't check by itself.

**A dev snag**
- The app starts antd and the node daemon from `target\debug` and leaves them running.
- While they run, a build that redoes Tauri's sidecar copy fails with "Access is denied". `cargo clippy` did; `cargo build` and `tauri dev` didn't.
- The fix is to stop the `target\debug\antd.exe` process.

**Next:** step 4, the bridges ("Open in the Autonomi app" on the hosted loader), then the video.

## Open in the Autonomi app (2026-11-19)

DEMO.md 5.11, and step 4 of 12.14.

**The loader**
- `appLink()` in `src/host.ts` builds the link: `ant://<hex>` for an immutable site, `ant://p/<hex>` for a pointer.
  - It carries the page's path, query and fragment, plus a `name` hint.
  - Unit tests check that each link reads back as the same site and page through `parseAddressInput`, which is what the app hands it to.
- **Where it shows:** on the loading screen, linking to the page being opened, and on the info page, linking to the site's home page.
- **The text:** a line beside the link says it needs the app with the setting on, for now an Antnet test build.
- **When it shows:** only with `VITE_OPEN_IN_APP=1`, and never on the local loader. The hosted build has it off.
- **Tests:** 231 unit and 80 end-to-end.

**The fork**
- With the setting on, `ant://` links are now opened by the app's Rust side (`antnet::take_site_links`): from single-instance forwarding, the launch URL and the deep-link event.
- So a click works even when the app's window can't load. The user found that case: a development build launched by a click while `npm run tauri dev` wasn't running.
- One click delivered by two routes opens once (a 2-second guard).
- With the setting off, links still go to the frontend, which shows the switch in Settings.
- **Tests:** 34 Rust tests.

**Checked by the user:** the button on a mainnet loader served locally with the button on. It worked with the app closed (a cold start) and with it running.

**Open decision:** whether the hosted site shows the button. The suggestion is to keep it off while the fork is private: on for the video only, or once the fork is public.

**Next:** the ant-webex patch (optional), then the video.

**Decided by the user (2026-11-19, end of day):** the hosted build keeps the button off while the fork is private. Turn it on only for recording the video (`cross-env VITE_OPEN_IN_APP=1 npm run build:deploy`, then deploy), and deploy without it afterwards.

## Next session: the ant-webex patch (planned 2026-11-19)

The user agreed to go ahead (DEMO.md 12.11, "Changes to request from ant-webex", request 1 only).

**Where**
- Clone `gitlab.com/autonomi/ant-webex` to `C:\ant-webex`, with the GitLab repo as `upstream`, on branch `antnet-redirect`.
- Repo name suggested: DavidMc0/ant-webex, private. **Confirm the name with the user before creating it**, as for ant-ui.

**The code**
- It's a small MV3 TypeScript extension, about 3,400 lines: background worker in `src/background/index.ts`; manifests in `src/manifest.json`, `manifest.chrome.json` and `manifest.firefox.json`; build with `build.mjs`.
- It already has `http://127.0.0.1/*` and `http://localhost/*` host permissions, used to find antd on port 8082.

**The patch, about 100 lines**
- **A popup switch, off by default:** "Open Antnet links in the Autonomi app when it's running".
- **Permissions are optional,** requested when the switch is turned on, so existing users get no new-permission prompt: `declarativeNetRequest`, plus host access to `*.antnet.autonomirror.com`.
- **While on, the background polls the gateway** (`http://127.0.0.1:47114/_autonomi/local/status`, on the existing 30-second alarm). While it answers, a dynamic redirect rule maps `https://<label>.antnet.autonomirror.com/<path>` to `http://<label>.antnet.localhost:47114/<path>`, keeping the query. When it stops answering, the rule is removed.
- Names and `p…`/`i…` labels are the same on both loaders, so no address lookup is needed. The root `antnet.autonomirror.com` maps to `antnet.localhost:47114`.
- **The popup notes** that a site's saved data stays with the hosted copy, because the local copy is a different origin.

**Out of scope:** requests 2 (open a site archive as a site) and 3 (tell the hosted loader the app is there) stay as written proposals.

**Also next session (the user's idea, agreed 2026-11-19): a "Websites" page in the fork's sidebar, under Wallet.**
- Move browsing and publishing out of the Settings card into that page: the open box, gateway and antd status, publishing with its steps, and the list of published sites with Open and Copy link.
- With the setting off, the page explains the feature and offers the switch.
- Settings keeps only the switch, with a link to the page.
- `ant://` links that arrive while the setting is off go to the Websites page, not Settings.
- Look at `components/AppSidebar.vue` and `pages/` for the pattern. About half a day.

**To test:** load it unpacked in Chrome (and Edge), with the app's setting on. A hosted link, such as `https://start.antnet.autonomirror.com/`, should open locally. With the app closed, it should open the hosted site.

## The ant-webex patch: built (2026-11-20)

- **Repo:** `C:nt-webex`, branch `antnet-redirect` (commit `6857a61`). `upstream` is GitLab; `origin` is the private GitHub repo DavidMc0/ant-webex, approved by the user, with `main` and the branch pushed. The fork is explained in `ANTNET.md` and the repo description; the README is unchanged.
- **Built as planned:**
  - The switch is in the popup's Settings and applies at once.
  - The optional permissions are asked for on turning it on and given back on turning it off.
  - The redirect rule applies to top-level pages only.
  - The popup shows whether the app is running, plus the saved-data note.
- **One difference from the plan:** the check calls `http://antnet.localhost:47114/_autonomi/local/status`, not `127.0.0.1`, because the gateway only answers its own host names. The redirect also needs antd to answer, not just the gateway.
- **A gateway change was needed** (`antnet-gateway` `e629337`, pushed): the status endpoint now answers any caller. The extension's `chrome-extension://` Origin was refused before. Status starts no download. The fork builds the gateway from its path, so it gets the change on its next build.
- **Tests:**
  - 32 unit tests, typecheck and lint pass.
  - An end-to-end run in Playwright Chromium, with the optional permissions granted up front because a script can't click the prompt. With the gateway up, start and the root opened locally, keeping the query and fragment. With it down, both stayed hosted. Turning the switch off removed the rule.
- **Still to do:**
  - The user tries it unpacked in Chrome and Edge: run `npm run build` in `C:nt-webex`, then load `dist/` unpacked with the app running.
  - Firefox is untried.

- **Fix after the user's first try (`b43052c`, pushed):** the switch unticked itself with no prompt.
  - Chrome doesn't allow `declarativeNetRequest` as an optional permission, so the request was refused at once. The earlier end-to-end run missed this because it granted the permissions up front.
  - `declarativeNetRequestWithHostAccess` is now required. It shows no install warning. The host access stays optional.
  - Checked on the real build: the prompt now opens.

- **Two more fixes from the user's testing (pushed):**
  - `95a08b4`: the popup said the app wasn't running.
    - Cause: granting the permission and saving the switch each start a check. The second reused the first, which had read the switch while it was still off.
    - Fix: a check asked for mid-check now runs again afterwards. A test reproduced it 5 out of 5 times before the fix, and 0 after.
  - `ba381a3`: **sites visited before stayed hosted.**
    - Cause: their service worker answers navigations, which the network rule never sees.
    - Fix: while the gateway is ready, a `document_start` script on hosted Antnet pages calls `location.replace` to the local copy. This adds the `scripting` permission, which shows no install warning.
    - Checked with the service worker installed: the query and fragment are kept, Back doesn't bounce, and turning the switch off removes the script.
  - **Lesson:** test with a profile that has visited the hosted sites, not only a fresh one.

**Next:** the Websites page in the fork, then the video.

## The Websites page in the fork (2026-11-20)

Built in Opus, since Fable is no longer in the user's plan. It's ant-ui commit `735765a` on `antnet-sites`, committed locally.

- **`pages/websites.vue`, in the sidebar under Wallet** (icon ◇, header title "Websites").
- **With the setting off:** an intro covering Browse, Publish, and "Reads only, until you publish", with a "Turn on Websites" button.
  - An `ant://` link that arrives while it's off now comes here, not to Settings.
  - A banner shows the link, and the button becomes "Turn on and open the link".
- **With it on**, from top to bottom:
  - A status card: a dot, the gateway's address and antd's state, with the switch.
  - Open a site, with a "Try start" hint.
  - Your sites: Open, Copy link and Update…, which fills in the publish form. Sites whose link isn't published yet are marked.
  - Publish a folder: the folder, "Publish as" and a name, a note that it takes two wallet payments, the steps, the retry button, and the key backup note.
- **Settings** keeps only the switch, with "Go to Websites →".
- **Strings:** moved to a `websites` section of `en.json`. Other languages fall back to English.
- **Checked:**
  - 101 unit tests pass and vue-tsc reports no errors in these files.
  - Screenshots on the Nuxt dev server, with Tauri's invoke faked: off, off with a link, on, on with no sites and no antd, light mode, and Settings.
- **To do:** the user tries it in the app (`npm run tauri dev`), then push.

## DEMO.md: the Download Button site (added by the user, 2026-11-11, late)

Section 3.6 adds **Download Button**: Autonomirror's download page and button generator as an Antnet site named `download`, with links of the form `/f/ant/<address>?n=&s=`. It makes six sites, adds a step to the script, and is built after Cinema in section 10. Notes for building it:

- **The site's CSP must loosen as Cinema's does:** export the whole policy as `csp` in its `site.mjs`, with `'wasm-unsafe-eval'` and `connect-src 'self' https: wss:` for the bundled SDK. No autonomirror.com entry is needed.
- **The Library's "Download as EPUB" button means a Library v2 upload.** Upload it together with Start v2.
- **`/f/ant/…` paths are fine:** the loader reserves only `/_autonomi/…`, and `"spa": true` serves deep links and reloads.
- **Removal list, decided 12 November:**
  - It is read only from Autonomi, through a pointer, as a file of SHA-256 hashes of the removed addresses. Nothing is fetched from autonomirror.com.
  - It never fails closed. Only listed files are refused, on every loader.
  - The user publishes the copies by hand, with a funded wallet. Build a script that writes the file of hashes and prints the upload and pointer commands (DEMO.md 3.6).

### Next

1. **Next:** the Download Button (DEMO.md 3.6). It reuses Cinema's set-up: the SDK bundled into the site, its own `csp`, and the loader's worker. Then ColonySim and the Docs.
2. **In DEMO.md section 10's order:**
   - **Cinema streaming** (section 5.8), then ColonySim and the Docs. Upload Start v2 with the next new site.
   - **The loading screen and "can't connect" page,** including a plain message for browsers without WebRTC.
   - **The address bar.**
   - **The name claim form and Action.**
3. **Then, in DEMO.md section 10's order:**
   - non-blocking updates (Start's hourly check holds the page for about 15–20 s);
   - Cinema streaming;
   - ColonySim and the Docs;
   - the loading screen and "can't connect" page;
   - the address bar;
   - the claim form and Action.
4. **Then, in DEMO.md section 10's order:**
   - warm-up and the front door;
   - non-blocking updates;
   - Cinema streaming (section 5.8);
   - ColonySim and the Docs;
   - the loading screen and "can't connect" page;
   - the address bar (5.7);
   - the claim form and Action;
   - the node list, when an SDK release reports it.
5. **M5:** upload the bench archives, then do ten cold opens each with `npm run probe` on the live host.

**Tried by the user (2026-11-20):** the Websites page works in the app, and is better than having the feature in Settings. The first launch failed with "Can't listen on port 47114 … (os error 10048)". An earlier copy of the app (PID 11336) had ended, but Windows still listed the port under it, and nothing answered. It was free once the old app window and a leftover node daemon (`ant.exe node daemon run`, from 16:30) had closed. It isn't known which one held it. **Not pushed yet:** ant-ui `735765a` waits for the user's OK.

## Before recording the video (written 2026-11-20, end of day)

The script is the table in DEMO.md section 12.14. Where each scene stands:

| Time | Scene | Ready? |
| --- | --- | --- |
| 0:00 | The app with a node running; turn the feature on | Yes. It's now **Websites in the sidebar → "Turn on Websites"**, not a setting. Update the script's wording. |
| 0:15 | An email with an `ant://` link opens Start locally | The app side works. The user writes the email themselves (for example `ant://start`). |
| 0:35 | Cinema plays and seeks through the app | Probably. Streaming the film through antd hasn't been checked on camera; try it once first (a step 0 item still open). |
| 0:55 | The 4K file (`289d3381…`, records 11 and 70) stops in the browser, then plays through the app | **No.** Cinema no longer lists that copy (`addresses.json` dropped it on 2026-11-17), and nothing plays an arbitrary address. Needs a small player page or a Cinema option, used on both the hosted and the local loader. |
| 1:10 | The measurements as a table on screen | **No.** Make one still: two unreachable records (33 s and 9.5 s through the app; failed in the browser), and pointers resolved in 1.3 s against 14.4 s. |
| 1:25 | Publish a folder from the Websites page | Yes. Have a small folder ready, and wallet funds for two payments. Record the upload once in real time and cut it. |
| 1:45 | A hosted link's "Open in the Autonomi app" button | Needs a hosted build with the button: `npx cross-env VITE_OPEN_IN_APP=1 npm run build:deploy`, then deploy. Afterwards, rebuild with `npm run build:deploy` and deploy again. (ant-webex's redirect could replace the button in this scene.) |
| 1:55 | The questions slide | **No.** Make it from DEMO.md's "Questions for the Autonomi team". |

**Next session:** the 0:55 player, then the two stills, then a dry run of the whole script. Also tick the done items in section 12.14's checklist: the fork's setting and links, publishing, and the button.

**Starting the app again:** `cd C:\ant-ui; npm run tauri dev`. If port 47114 is taken, close any earlier copy of the app and check with `Get-NetTCPConnection -LocalPort 47114 -State Listen` (an error means it's free). Restarting Windows always clears it.

## Cinema through the app, and the 0:55 test copy (2026-11-25; built, not uploaded)

**Cinema now streams through the Autonomi app when it's opened there.** Before, it still used the browser's own client inside the app, so the 0:35 line ("streamed … through the app") wasn't true.
- `sites/cinema/src/gateway.js`: on `*.antnet.localhost`, if `/_autonomi/local/status` says antd is connected, each copy is read with ranged GETs to `/_autonomi/local/stream/<address>` instead of `client.openFile`. ReadAhead and the media bridge are unchanged. A short or misplaced answer is an error, never wrong bytes.
- No WebRTC connection is made on that path. `data-via` on the player says `app` or `browser`. The visit line says "Through the Autonomi app on this computer", and the meter says "from the Autonomi network, through the Autonomi app".
- The hosted loader never asks for the gateway.

**`?copy=4k30` plays a test copy alone:** the prepared 4K 30 fps file `289d3381…5a51` (`TEST_COPIES` in `sites/cinema/site.mjs`). It isn't in the menu or in Auto. The visit line names it.

**Checked**
- 238 unit tests (7 new, `tests/unit/cinema/gateway.test.ts`); Cinema's fixture end-to-end tests, plus a new one for `?copy=4k30`.
- **The app path in installed Edge:** a test gateway (port 47124) and `tools/fake-antd.mjs` serving the real 607,951,519-byte file. It played at 3840×2160 from the start, then after seeks to 36 s and 300 s: past both records the browser failed on before. 222 MB came through the gateway.
- `tools/fake-antd.mjs` now streams ranges from disk instead of reading the whole file per request.

**Found: the browser now reaches records 11 and 70.**
- **Same page, browser path:** the fixture loader, mainnet over WebRTC, in Edge. `?copy=4k30` played past 38 s (where it used to stop for good) and on to 282 s, with 84 s ready ahead, so past record 70 too.
- **`tools/record-scan.mjs` on all three 4K files:**
  - `289d3381`: 148 of 149, record 100 no answer in 90 s. Record 100 is the one that came and went before: it failed on 17 Nov and arrived on 19 Nov.
  - `7cc0b916` and `32e07381`: every record. Many were slow (10–41 s).
- **So the 0:55 scene ("stops in the browser, plays through the app") can't be shown live today.** The 19 November measurement still stands as a measurement.

**Not done:** Cinema v6 isn't uploaded. `node sites/build.mjs` says Cinema changed. Then `ant file upload publish/sites/cinema.tar --public`, `node sites/build.mjs record cinema <address>`, and deploy the loader for `names.json`.
