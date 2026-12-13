// Photonomi on the fixture loader. Its app is built from the Photonomi repository (see
// sites/photonomi/site.mjs); albums are on Autonomi mainnet. The tests that run by default need
// no network: the three pages carry Antnet's pieces, the policy holds, and an album link's
// fragment (where the key is) survives the install and a name link. Set PHOTONOMI_ALBUM to an
// album's fragment (<address>.<key>, without the #) to also open that album from mainnet. Album
// keys don't belong in this repository.

import { type Page, expect, test } from "@playwright/test";
import { nameUrl, openName } from "./helpers";

/** A well-formed fragment for no real album: 32 bytes, then a 32-byte key, base64url. */
const FAKE = `${"A".repeat(43)}.${"B".repeat(43)}`;

function policyErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy/i.test(m.text())) errors.push(m.text());
  });
  return errors;
}

async function antnetPieces(page: Page): Promise<void> {
  await expect(page.locator(".antnet-start")).toHaveAttribute("href", "/_autonomi/go/name/start/");
  await expect(page.locator("[data-antnet-receipt]")).toBeAttached();
  await expect(page.locator('meta[name="photonomi-commit"]')).toHaveAttribute("content", /^[0-9a-f]{40}(-dirty)?$/);
  // The light/dark button stays in the header's corner, below the Start link.
  const head = await page.locator(".page-head").boundingBox();
  const toggle = await page.locator(".page-head .theme-toggle").boundingBox();
  const start = await page.locator(".antnet-start").boundingBox();
  expect(Math.abs(toggle!.y - head!.y)).toBeLessThan(2);
  expect(start!.y + start!.height).toBeLessThanOrEqual(head!.y);
}

test("the builder carries Antnet's pieces under Photonomi's policy", async ({ page }) => {
  const errors = policyErrors(page);
  await openName(page, "photonomi", "#b");
  await expect(page.locator("h1")).toHaveText("Private photo albums, paid once");
  await antnetPieces(page);
  // A demo album to open, after the description.
  await expect(page.locator(".page-head .antnet-demo a")).toHaveAttribute("href", /^\/a\/#[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/);
  // The receipt fills in with this visit's numbers.
  await expect(page.locator("[data-antnet-receipt]")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the album and test pages are served as directory indexes", async ({ page }) => {
  const errors = policyErrors(page);
  await openName(page, "photonomi", "#rt", "/test/");
  await antnetPieces(page);
  await page.goto(nameUrl("photonomi", "/a/"));
  await expect(page.locator("#v")).toHaveAttribute("data-state", "nolink");
  await antnetPieces(page);
  expect(errors).toEqual([]);
});

test("an album link keeps its fragment through the first visit's install", async ({ page }) => {
  // The first visit installs the site, then reloads into it.
  await page.goto(nameUrl("photonomi", `/a/#${FAKE}`));
  await expect(page.locator("#v")).toBeAttached({ timeout: 15_000 });
  expect(new URL(page.url()).hash).toBe(`#${FAKE}`);
});

test("an album link keeps its fragment through a name link from another site", async ({ page }) => {
  await openName(page, "start", ".cards");
  await page.goto(nameUrl("start", `/_autonomi/go/name/photonomi/a/#${FAKE}`));
  await expect(page.locator("#v")).toBeAttached({ timeout: 15_000 });
  const url = new URL(page.url());
  expect(url.host).toBe(new URL(nameUrl("photonomi")).host);
  expect(url.pathname + url.hash).toBe(`/a/#${FAKE}`);
});

test("an album opens from mainnet", async ({ page }) => {
  const album = process.env.PHOTONOMI_ALBUM;
  test.skip(!album, "set PHOTONOMI_ALBUM=<address>.<key> to open an album from Autonomi mainnet");
  test.setTimeout(180_000);
  const errors = policyErrors(page);
  await page.goto(nameUrl("photonomi", `/a/#${album}`));
  await expect(page.locator("#v")).toHaveAttribute("data-state", "album", { timeout: 150_000 });
  await expect(page.locator("#v-grid img").first()).toBeVisible({ timeout: 60_000 });
  expect(new URL(page.url()).hash).toBe(`#${album}`);
  expect(errors).toEqual([]);
});

test("a new album is encrypted and priced from mainnet, up to the wallet", async ({ page }) => {
  test.skip(!process.env.PHOTONOMI_LIVE, "set PHOTONOMI_LIVE=1 to ask Autonomi mainnet for a price (free; nothing is paid)");
  test.setTimeout(240_000);
  const errors = policyErrors(page);
  await openName(page, "photonomi", "#b");
  // A photo drawn in the page: noise, so it doesn't compress to nothing.
  const png = await page.evaluate(async () => {
    const c = new OffscreenCanvas(640, 480);
    const g = c.getContext("2d")!;
    const img = g.createImageData(640, 480);
    for (let i = 0; i < img.data.length; i++) img.data[i] = (i * 2654435761) >>> 24;
    g.putImageData(img, 0, 0);
    return [...new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer())];
  });
  await page.locator("#b-title").fill("Antnet test");
  await page.locator("#b-files").setInputFiles({ name: "noise.png", mimeType: "image/png", buffer: Buffer.from(png) });
  await expect(page.locator("#b-start")).toBeVisible({ timeout: 30_000 });
  await page.locator("#b-start").click();
  await expect(page.locator("#b")).toHaveAttribute("data-state", "quote", { timeout: 200_000 });
  await expect(page.locator("#b-price")).toContainText(/ANT/);
  expect(errors).toEqual([]);
});
