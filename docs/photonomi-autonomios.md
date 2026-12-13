# Photonomi as an AutonomiOS app

Looked at on 2026-12-10 and put off for now. Nothing has been built or tried in the OS: this comes from the
[developer docs](https://safemedia.com/developers/apps/) and Photonomi's code at commit `0154b64`. Check the docs
again before starting, as they may have changed.

**In short:** a moderate rework, not a simple wrap. Uploading gets simpler; opening large albums gets slower unless
one of the options below is taken. The first step is a small test app.

## How apps work

- An app (a "pack") is a signed zip with `manifest.json` at its root. It runs in a sandboxed frame with its own opaque
  origin, and nothing is allowed unless the manifest asks for it.
- Publishing is uploading the zip to Autonomi as a public file and sharing its address. No review or registration.
- Pack files load from `blob:` URLs, so scripts can't import other pack files: one classic script, no code splitting,
  no `import()`, relative paths only.
- Not available: IndexedDB, cookies, service workers, popups, reading the clipboard, moving between pages.

## What changes in Photonomi

| Part | Now | In the app |
| --- | --- | --- |
| Pages | `/`, `/a/`, `/test/` | One page with builder and viewer views; drop `/test/` |
| Build | Vite, ES modules, split chunks | A third mode beside `antnet`: one IIFE script and the CSS |
| Upload and payment | Autonomi SDK, ethers, MetaMask | `os.autonomi.upload({ file, name, contentType })`; the OS does price, wallet and resume |
| Opening an album | Range reads through the SDK | `os.autonomi.download` (whole file only; see below) |
| Share link | Built from `location.href` (`src/builder.ts`) | Built from a fixed public viewer URL (GitHub Pages or Antnet) |
| Album from a link | URL fragment | A "paste an album link" box and the saved list; no documented way for a link to pass the key |
| Photo in view | `history.replaceState` (`src/viewer.ts`) | Keep it in memory instead |
| Adding photos | File input and drop | `pick.open` with `multiple` (32 files at a time) and the OS `drop` event (16 files, 64 MB each) |
| Saving originals | `<a download>` | The same, with the `downloads` permission |
| Saving the zip | Streams to disk where it can | Built in memory, at most 1 GiB |
| Saved albums, theme | `localStorage` | The same, with the `storage` permission (50 MB by default) |

Also:

- Older OS versions don't accept `file` in `os.autonomi.upload` and answer `bad-request`: fall back to `bytes`.
- Uploads are limited to 1 GB, one at a time. Handle the `retained` outcome (paid but unfinished; the user resumes it in
  the OS Uploads window), and read the `uploads` that `launch` delivers so that an album's link isn't lost. The album's
  key must be saved **before** the upload starts, or a resumed album can't be opened.
- The OS chooses how to pay, so Photonomi's own payment planning (`planPayment`) no longer applies.

Likely permissions: `autonomi.read`, `autonomi.upload`, `storage`, `files`, `downloads`, `clipboard.write`, `fullscreen`,
`links`. Each needs a `reason` of at most 140 characters.

## The main problem: large albums

The web viewer reads the start of the file and shows the grid. The documented OS download has no range reads, so the
whole album has to arrive first. Estimate for the 174 MB demo album, from the speeds in Photonomi's `FINDINGS.md`:
25–45 s, against 7–11 s on the web.

1. **Accept it** in version 1, with a progress bar. Albums without originals are much smaller.
2. **Split new albums into two files**, viewing and originals, uploaded with `os.autonomi.uploadFiles` (one payment).
   Needs a link holding two addresses, and a web viewer that reads both link formats.
3. **Keep the SDK in the app.** Opens as fast as the web. Needs `"wasm": true`, `internet.any`, and WebRTC to work in the
   frame, which the docs don't mention. Doesn't work if the user has set Connections to "Autonomi network only".

Plan: test option 3 first. If it doesn't work, ship option 1 and add option 2 if the wait is annoying.

## Privacy wording to change

- Photos chosen with the OS picker, or dropped, pass through the OS page before they're encrypted. Photos dropped from
  the computer are also copied to the OS Desktop.
- Saved album links, with their keys, are kept in the OS's storage.

## Steps

1. **Test app** (free: install the signed zip from the Dev section of the OS App Store). Check the things the docs
   don't cover:
   - `<input type="file" multiple>`
   - `crypto.subtle`
   - `createObjectURL` images and canvas `toBlob`
   - the SDK connecting over WebRTC, and its upload worker
2. Choose option 1, 2 or 3 from the results.
3. In the Photonomi repository: the build mode, the single page, and an OS version of the upload, download and file code
   behind the same interface as the web version.
4. Make a signing key with the docs' `pack.mjs keygen`. Keep it out of the repositories and back it up: without it,
   users must uninstall, losing the app's data, to get an update.
5. Test with each permission off, with Connections set to "None", and with one small paid upload. Open that album's link
   in the web viewer.
6. Publish. Rough guess: 0.2–0.3 ANT plus a little gas, and the same for each update. Updates go to a new address; users
   are only told about them through an app catalog. Being in the built-in App Store would mean asking the OS's author.

## Docs worth rereading

[Essentials](https://safemedia.com/developers/apps/essentials/),
[manifest](https://safemedia.com/developers/apps/manifest/),
[Autonomi network](https://safemedia.com/developers/apps/autonomi-network/),
[files and storage](https://safemedia.com/developers/apps/files-and-storage/),
[packaging](https://safemedia.com/developers/apps/packaging/). Not read yet:
[example app](https://safemedia.com/developers/apps/example/), media.
