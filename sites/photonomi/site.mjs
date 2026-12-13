// Photonomi: private photo albums. Pay once from your own wallet, share a link, view free in
// any browser. Unlike the Download Button, the app is not copied here: it lives in its own
// repository (github.com/DavidMc0/Photonomi), which also deploys to GitHub Pages. This file
// runs that repository's Antnet build (`npm run build:antnet`, output in dist-antnet/; see its
// antnet/README.md) and wraps the result: Antnet's shared pieces in each page, the site's
// policy from antnet/csp.txt, and the commit the archive was built from.
//
// The repository is expected next to this one (../!Photonomi); set PHOTONOMI_DIR to use
// another checkout.
//
// Album links look like /a/#<address>.<key>. The key is in the fragment, which never leaves
// the browser. Nothing added here reads or rewrites the fragment, and the loader keeps it
// through installs and name links.

import { execFileSync, spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readDir } from "../../tools/tar-writer.mjs";

export const meta = {
  title: "Photonomi",
  description: "Private photo albums. Pay once from your own wallet, share a link, and anyone with it can view free.",
};

/** The loader serves /a/ and /test/ as directory indexes, so the site needs no "spa". */
export const settings = {};

const HERE = fileURLToPath(new URL(".", import.meta.url));
export const PHOTONOMI_DIR = resolve(process.env.PHOTONOMI_DIR ?? join(HERE, "..", "..", "..", "!Photonomi"));

/** Photonomi's whole policy, as its repository states it (antnet/csp.txt). */
export const csp = (await readFile(join(PHOTONOMI_DIR, "antnet", "csp.txt"), "utf8")).trim();

const PAGES = ["index.html", "a/index.html", "test/index.html"];

/**
 * The publisher's demo album, linked from the builder: <address>.<key>. Its key is public on
 * purpose, since anyone may open it. Never put any other album's link here.
 */
const DEMO_ALBUM = "AQt5eFv46MXDWiYqB5A4YVruI3aaIqOmXga3m8avfAg.FIMIDMLqTnzJ_amErCT2q4mvZFcxnQK1D-ECB2HPVnk";

/** The commit dist-antnet/ is built from; "-dirty" when the working tree has changes. */
function commit() {
  const git = (...args) => execFileSync("git", ["-C", PHOTONOMI_DIR, ...args], { encoding: "utf8" }).trim();
  const sha = git("rev-parse", "HEAD");
  const dirty = git("status", "--porcelain") !== "";
  if (dirty) console.warn(`photonomi: ${PHOTONOMI_DIR} has uncommitted changes; this build is not from a commit. Commit before uploading.`);
  return dirty ? `${sha}-dirty` : sha;
}

/** Run Photonomi's Antnet build once per run and read dist-antnet/. */
let distFiles;
const dist = () =>
  (distFiles ??= (async () => {
    const run = spawnSync("npm run build:antnet", { cwd: PHOTONOMI_DIR, shell: true, encoding: "utf8" });
    if (run.status !== 0) {
      throw new Error(`photonomi: "npm run build:antnet" failed in ${PHOTONOMI_DIR}\n${run.stdout}\n${run.stderr}`);
    }
    return { files: await readDir(join(PHOTONOMI_DIR, "dist-antnet")), commit: commit() };
  })());

/** Replace the one place `anchor` occurs in a page; fail loudly if Photonomi's markup moved. */
function insert(html, page, anchor, replacement) {
  const at = html.indexOf(anchor);
  if (at < 0 || html.indexOf(anchor, at + 1) >= 0) {
    throw new Error(`photonomi: ${page} should contain ${JSON.stringify(anchor)} exactly once`);
  }
  return html.slice(0, at) + replacement(anchor) + html.slice(at + anchor.length);
}

function wrap(html, page, ctx, sha) {
  // <head>: the commit, then the shared pieces before Photonomi's stylesheet (they follow
  // its favicon, which comes before its scripts and styles), and the wrapper's own small
  // stylesheet last, so it can place them in Photonomi's layout.
  html = insert(html, page, '<link rel="icon" href="/favicon.svg" type="image/svg+xml" />', (a) =>
    `<meta name="photonomi-commit" content="${sha}" />\n    ${a}\n    ${ctx.headTags.replaceAll("\n", "\n    ")}`);
  html = insert(html, page, "</head>", (a) => `  <link rel="stylesheet" href="/antnet/photonomi.css" />\n  ${a}`);
  // <main>: the Start link above the header (the light/dark button is placed against the
  // header, so it doesn't move), and the receipt at the end.
  html = insert(html, page, "<header class=\"page-head\">", (a) => `<p class="antnet-bar">${ctx.startLink}</p>\n      ${a}`);
  html = insert(html, page, "</main>", (a) => `  <div class="antnet-foot">${ctx.receipt}</div>\n    ${a}`);
  // The builder: a demo album to open, at the end of the header, after the description.
  if (page === "index.html") {
    html = insert(html, page, "</header>", (a) =>
      `  <p class="antnet-demo"><a href="/a/#${DEMO_ALBUM}">View a demo album</a>, stored on Autonomi and opened in your browser, for free.</p>\n      ${a}`);
  }
  return html;
}

export async function build(ctx) {
  const { files: built, commit: sha } = await dist();
  const dec = new TextDecoder();
  const files = new Map(built);
  for (const page of PAGES) {
    const bytes = files.get(page);
    if (!bytes) throw new Error(`photonomi: dist-antnet/ has no ${page}`);
    files.set(page, wrap(dec.decode(bytes), page, ctx, sha));
  }
  return files;
}
