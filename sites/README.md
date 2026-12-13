# Demo sites

The linked sites from [DEMO.md](../DEMO.md). Each site is built into one archive and uploaded to Autonomi. Antnet
Start is the hub: it is reached through a pointer and links to every other site.

Sites link to each other by **short name** (`/_autonomi/go/name/library/`), so no archive contains another site's
address. A site's name is its folder name here, and each site declares it in its settings file. The loader's
directory, `names.json` at the repository root, maps each name to an address.

```
sites/
  build.mjs          builds every site and names.json; keeps track of uploads in addresses.json
  addresses.json     Start's pointer, each uploaded site's address, Start's versions (created on first record)
  shared/            pieces every site includes: receipt.js, antnet.css
  start/             Antnet Start: site.mjs builds index.html; static/ is copied as-is
  library/           The Library: site.mjs, static/, books.mjs, content/ (the book texts)
  cinema/            Cinema: site.mjs, static/, src/player.js (bundled with the Autonomi client at build time)
  colonysim/         ColonySim: site.mjs, src/ (sim.ts, save.ts, render.ts, main.ts; TypeScript, bundled), static/ (style.css, Fredoka)
  download/          The Download Button: site.mjs, views/ (each view's markup), src/ (TypeScript), static/
  photonomi/         Photonomi: site.mjs wraps the Photonomi repo's own Antnet build; static/antnet/ (placement of the shared pieces)
  removals.mjs       builds and records the Download Button's removal list (published by hand)
```

## Working on a site locally

```sh
npm run fixtures   # rebuilds the test fixtures, including every demo site
npm run dev        # http://localhost:5173/, which lists "demo: Antnet Start" and "demo: The Library"
npm run test:e2e   # all browser tests, including tests/e2e/demo.spec.ts and names.spec.ts
```

Locally the sites are at `http://start.localhost:5173/` and `http://library.localhost:5173/`. They are built
exactly as for mainnet; the fixtures build writes a test directory that maps the names to test addresses. After changing a site, run
`npm run fixtures` again and reload. A site is installed once per origin, so to see changes use the site's info page
(`/_autonomi/`), then **Clear this site's data**, or use a fresh browser profile.

## The look of each site

- **Antnet Start** is calm and confident:
  - cool paper, deep green ink and one accent;
  - Instrument Sans for text, with JetBrains Mono for every number and address, so each claim reads like a
    measurement;
  - a mark of three dots in a row (an ant, and three nodes on a network), repeated in the five-step trail.
- **The Library** is bookish:
  - cream paper, with Literata throughout;
  - each book has one cloth colour, used for its cover on the shelf and its title page;
  - chapters open with a raised initial and a first line in small capitals;
  - each book has a contents list and a reading time, both built from the text.

- **Cinema** is a night out:
  - an aubergine-dark house with one warm marquee amber; by day (a light colour scheme) the lobby is pale lilac
    and the screen stays dark;
  - Big Shoulders Display, in capitals, for the sign, the film's title and the claim, over DM Sans for text;
  - a centred layout, with the screen sized so the play button and the counter are in view when the page opens;
  - the poster is a frame from the film itself (1 min 36 s in), grabbed from the stream.

- **ColonySim** is a toy on a sunny table:
  - a terracotta tray of sand, seen from above, on a warm page; terracotta is the accent, with leaf green for
    food and warm umber ink;
  - Fredoka throughout, round and friendly, with heavy numbers;
  - the colony is drawn, not plotted: pebble walls, torn leaf for food, a mound round the nest, and ants with
    bodies, legs and feelers that carry their leaf home;
  - the colony keeps its own clock. The last third of each colony day is night: the sand turns moonlit blue, the
    scent trails glow, the nest gives off a warm light and fireflies drift over. The page follows the visitor's
    light or dark setting; the tray doesn't;
  - a Larder card under the tray shows how well fed the colony is, in green, amber or terracotta, and says
    whether it is growing or shrinking;
  - the tools are chunky buttons that take the colour of what they place, with a ring on the tray the size of
    the brush, keys for each (F, W, C, space, full stop), and a banner when a new day begins.

- **The Download Button** keeps Autonomirror's own look, which is its character among these sites:
  - navy, with Autonomi red and mint;
  - Inter for text and IBM Plex Mono for addresses;
  - a constellation of nodes behind each file, and a grid that lights as chunks arrive;
  - a light/dark toggle (the only site with one).

  Its code is ported from github.com/DavidMc0/autonomirror. The design pass kept the look and worked on how the
  page behaves as an Antnet site: the download card has one job, with the Autonomi-app route folded away until the
  browser route fails; a removed file has its own plain state; the generator's embed code sits across the bottom.

- **Photonomi** keeps its own look, and its code stays in its own repository (github.com/DavidMc0/Photonomi), which
  also deploys to GitHub Pages. Nothing is ported: `site.mjs` runs `npm run build:antnet` in that checkout (next to this
  repository, or `PHOTONOMI_DIR`), wraps `dist-antnet/` and declares `antnet/csp.txt` as the site's policy. Each page
  gets the Start link above its header and the receipt at the end of `<main>`, placed by `static/antnet/photonomi.css`
  with Photonomi's own colour variables, and a `photonomi-commit` meta tag naming the commit it was built from
  (`-dirty`, with a warning, if the checkout has changes: commit before uploading). Change the app in that repository,
  not here. Album links are `/a/#<address>.<key>`: nothing Antnet adds may read or rewrite the fragment.

Fonts are bundled in each site's `static/fonts/`, with their licence files (SIL Open Font License). They are the
Latin subsets from the Fontsource packages.

In each page's `<head>`, `ctx.headTags` comes **before** the site's own stylesheet, so the site's CSS can restyle
the shared receipt and Start link.

## Rules for the design pass

The look of each site is free to change. These parts are load-bearing:

- **No inline styles or scripts, and nothing from outside the archive.** Every site declares
  `default-src 'self'` (see `CSP` in `build.mjs`). That means:
  - no `style="…"` attributes and no `<style>` or `<script>` blocks;
  - no web fonts, images or scripts from other hosts.

  Put fonts, images and scripts in the site's `static/` folder. That is also what makes the offline moment work.

  **Cinema and the Download Button are the exceptions to "nothing from outside":** their files stay on the network.
  Each `site.mjs` exports its whole policy as `csp`, which adds `'wasm-unsafe-eval'` and `connect-src https: wss:` for
  the Autonomi client. The Download Button also allows inline *styles*, and only styles: its button preview is an
  `srcdoc` frame, which takes the page's policy, showing markup that carries its own `style` attributes. Inline
  scripts are still not allowed anywhere.
- **Keep `ctx.headTags`, `ctx.startLink` and `ctx.receipt`** in every page. They are:
  - `headTags`: the shared stylesheet and the receipt script;
  - `startLink`: the link back to Start;
  - `receipt`: the line that fills in with this visit's numbers.

  Restyle them from the site's own CSS (`.antnet-start`, `.antnet-receipt`); don't remove them.
- **Links to other sites come from `ctx`:** `ctx.startHref` and `ctx.hrefFor(name)`. On Start, the `href` of each
  entry in `ctx.sites` is the link to that site. These are portable name links (`/_autonomi/go/name/<name>/`), which
  work on any loader domain that carries the names. Never write a site's address or a loader domain into a page by
  hand. Where a page shows the loader's domain, as Start's publish command does, a script fills it in from the
  address bar.
- **Light and dark themes,** following `prefers-color-scheme`.
- **Each archive under 12 MiB,** so it stays four network records. `node sites/build.mjs` prints the sizes.
- **Cinema's elements that `src/player.js` and the tests rely on:**
  - `[data-player]`, with `data-state` (`preparing`, `waiting`, `ready`, `playing`, `trouble`) and the film's
    `data-address`, `data-bytes`, `data-type` and `data-file`;
  - `[data-play]`, `[data-status]`, `[data-streamed]`, `[data-visit]`;
  - `[data-trouble]` with its title, text and `[data-retry]`;
  - `[data-address-toggle]` and `[data-address-full]`.
- **The Download Button's elements and attributes that its scripts and tests rely on:** Autonomirror's ids (see
  `views/*.html` and `src/download.ts`, `src/generator.ts`). On top of those:
  - `#view` and the two `<template id="view-…">` elements;
  - `<meta name="download-base">` and `<meta name="removals-pointer">`;
  - `#app[data-state]` and `#app[data-removals]` (`loading`, `none`, `loaded`, `unavailable`).
- **Start's elements that tests or scripts rely on:**
  - `.cards` and `.card-link`;
  - `.receipt-main`;
  - `.journey`, with its `data-step` items and `.t` spans, filled by `static/start.js`;
  - `.claim`, the two `[data-note]` lines with `.address-toggle`, and `[data-loader-root]`;
  - `.origin`, with its `[data-origin]` parts, filled by `static/start.js` as `.record` tiles.

  The Library's are `.shelf`, `.book` and `.book-head`. Rename any of these only together with
  `tests/e2e/demo.spec.ts`.
- **The Library's credit lines stay:** each book credits its Standard Ebooks edition. Don't use Standard Ebooks' name
  or logo as branding.

## Publishing (mainnet)

Run `node sites/build.mjs` (or `npm run sites`). It builds every archive into `publish/sites/` and prints the next
commands. The sites can be uploaded in any order:
1. **Upload each content site** and record its address: `node sites/build.mjs record library <address>`.
   Add `--cost "…"` to note what the upload cost; Start then shows it.
2. **Start:**
   - Create its pointer key once and record the pointer's address.
   - Upload Start and record its address.
   - Create the pointer, or update it for a later version.
3. **Deploy the loader.** Recording an address rewrites `names.json`, and a name only works once the directory is
   on the host: `.\deploy\deploy.ps1 -Server …`.

Always upload the file the last build wrote. `record` notes the hash and publish date of that file, and a later
build compares against it. If a site changes after it was uploaded, the build says so. Upload it again, record the
new address and deploy: the name then leads to the new archive, and visitors who already have the site get it at
their next hourly check.
