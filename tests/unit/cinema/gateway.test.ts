// Cinema's reader through the Autonomi app's gateway (sites/cinema/src/gateway.js).

import { describe, expect, it } from "vitest";
// @ts-expect-error: a plain JavaScript module of the Cinema site
import { gatewayReader, gatewayReady, isLocalLoader, rangeHeader } from "../../../sites/cinema/src/gateway.js";

const ADDR = "a".repeat(64);
const FILE = Uint8Array.from({ length: 100 }, (_, i) => i);

/** A stand-in gateway: answers ranges of FILE, as antd does through it. */
function fakeFetch(mode: "range" | "whole" | "short" | "shifted" | "missing" = "range") {
  const calls: { url: string; range: string | null }[] = [];
  const f = async (url: string, init?: RequestInit) => {
    const range = new Headers(init?.headers).get("Range");
    calls.push({ url, range });
    if (mode === "missing") {
      return new Response(JSON.stringify({ error: "not-found", message: "antd couldn't find it." }), { status: 404 });
    }
    if (mode === "whole") return new Response(FILE.slice(), { status: 200 });
    const [, a, b] = /^bytes=(\d+)-(\d+)$/.exec(range ?? "")!.map(Number);
    const from = mode === "shifted" ? a + 1 : a;
    const to = mode === "short" ? b - 1 : b;
    return new Response(FILE.slice(from, to + 1), {
      status: 206,
      headers: { "Content-Range": `bytes ${from}-${to}/${FILE.length}` },
    });
  };
  return { f, calls };
}

describe("Cinema through the Autonomi app", () => {
  it("knows the app's local loader by its host name", () => {
    expect(isLocalLoader("cinema.antnet.localhost")).toBe(true);
    expect(isLocalLoader("cinema.antnet.autonomirror.com")).toBe(false);
  });

  it("asks for one byte range, inclusive at both ends", () => {
    expect(rangeHeader(0, 1)).toBe("bytes=0-0");
    expect(rangeHeader(1048576, 1048576)).toBe("bytes=1048576-2097151");
  });

  it("reads a range of the file from the gateway", async () => {
    const { f, calls } = fakeFetch();
    const reader = gatewayReader(ADDR, FILE.length, { fetch: f });
    expect(reader.size).toBe(100);
    expect(Array.from(await reader.read(10, 5))).toEqual([10, 11, 12, 13, 14]);
    expect(calls).toEqual([{ url: `/_autonomi/local/stream/${ADDR}`, range: "bytes=10-14" }]);
  });

  it("keeps only the part asked for when the whole file comes back", async () => {
    const reader = gatewayReader(ADDR, FILE.length, { fetch: fakeFetch("whole").f });
    expect(Array.from(await reader.read(98, 2))).toEqual([98, 99]);
  });

  it("refuses short or misplaced answers rather than play the wrong bytes", async () => {
    await expect(gatewayReader(ADDR, 100, { fetch: fakeFetch("short").f }).read(0, 10)).rejects.toThrow("9 of 10 bytes");
    await expect(gatewayReader(ADDR, 100, { fetch: fakeFetch("shifted").f }).read(0, 10)).rejects.toThrow("different part");
  });

  it("passes on the gateway's own error message", async () => {
    await expect(gatewayReader(ADDR, 100, { fetch: fakeFetch("missing").f }).read(0, 10)).rejects.toThrow("antd couldn't find it. (404)");
  });

  it("uses the app only when its antd has peers, and never on the hosted loader", async () => {
    const answer = (body: unknown) => async () => new Response(JSON.stringify(body));
    const local = "cinema.antnet.localhost";
    expect(await gatewayReady({ fetch: answer({ connected: true }), hostname: local })).toBe(true);
    expect(await gatewayReady({ fetch: answer({ connected: false }), hostname: local })).toBe(false);
    expect(await gatewayReady({ fetch: async () => Promise.reject(new TypeError("down")), hostname: local })).toBe(false);
    let asked = false;
    const spy = async () => ((asked = true), new Response("{}"));
    expect(await gatewayReady({ fetch: spy, hostname: "cinema.antnet.autonomirror.com" })).toBe(false);
    expect(asked).toBe(false);
  });
});
