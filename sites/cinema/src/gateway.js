// Reading the film through the Autonomi app (DEMO.md 12.14), when Cinema is opened from the
// app's local loader (*.antnet.localhost). The app's gateway passes byte ranges of a public file
// to antd, the app's Autonomi client, at /_autonomi/local/stream/<address>. The loader's worker
// leaves /_autonomi/ paths to the network, so these requests reach the gateway.
//
// The reader has the same shape as the browser client's (client.openFile), so ReadAhead and the
// media bridge work as before: only where the bytes come from changes.

/** Whether this page was served by the app's local loader. */
export function isLocalLoader(hostname = location.hostname) {
  return /\.localhost$/i.test(hostname);
}

/**
 * Whether the app's gateway is here and antd has peers. False on the hosted loader, without
 * asking: it has no gateway.
 */
export async function gatewayReady({ fetch: f = fetch, hostname = location.hostname, timeoutMs = 3_000 } = {}) {
  if (!isLocalLoader(hostname)) return false;
  try {
    const res = await f("/_autonomi/local/status", { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return false;
    const status = await res.json();
    return status?.connected === true;
  } catch {
    return false;
  }
}

/** The HTTP Range header for bytes [start, start + length). */
export const rangeHeader = (start, length) => `bytes=${start}-${start + length - 1}`;

/**
 * A reader for one public file through the gateway: { size, read(start, length), close() }.
 * `size` comes from the page, which lists each copy's size; a short or misplaced answer is an
 * error, never bytes in the wrong place.
 */
export function gatewayReader(address, size, { fetch: f = fetch } = {}) {
  const stop = new AbortController();
  return {
    size,
    close: () => stop.abort(),
    async read(start, length) {
      const res = await f(`/_autonomi/local/stream/${address}`, {
        headers: { Range: rangeHeader(start, length) },
        signal: stop.signal,
      });
      if (!res.ok) {
        let message = `the app's gateway answered ${res.status}`;
        try {
          const body = await res.json();
          if (body?.message) message = `${body.message} (${res.status})`;
        } catch {
          // Not JSON: keep the status.
        }
        throw new Error(message);
      }
      let bytes = new Uint8Array(await res.arrayBuffer());
      if (res.status === 200) {
        // The whole file, if antd ignored the range: keep only the part asked for.
        if (bytes.byteLength !== size) throw new Error("the app's gateway sent the wrong number of bytes");
        bytes = bytes.slice(start, start + length);
      } else {
        const from = Number(/^bytes (\d+)-/.exec(res.headers.get("Content-Range") ?? "")?.[1]);
        if (from !== start) throw new Error("the app's gateway sent a different part of the file");
      }
      if (bytes.byteLength !== length) throw new Error(`the app's gateway sent ${bytes.byteLength} of ${length} bytes`);
      return bytes;
    },
  };
}
