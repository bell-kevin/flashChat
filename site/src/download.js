// Downloads the model's weight files, picking up where it stopped when the
// connection drops, and saves them where WebLLM looks for them. WebLLM's own
// download starts a file over after a drop, and one of them is 254 MB.
// This follows the downloader in https://github.com/bell-kevin/ai.

const CACHE = 'webllm/model';
const AT_ONCE = 4;
/** Tries in a row for one file without a single new byte. */
const TRIES = 8;
const STALL_MS = 30000;
const FLUSH_BYTES = 8 * 1024 * 1024;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class DownloadError extends Error {
  name = 'DownloadError';
}

/** The folder a WebLLM model's files are in, by WebLLM's own rule. */
export function folderOf(address) {
  let url = address.endsWith('/') ? address : `${address}/`;
  if (!/.+\/resolve\/.+\//.test(url)) url += 'resolve/main/';
  return url;
}

async function downloadFile({ url, size }, onBytes, signal) {
  let parts = [];
  let pending = [];
  let pendingBytes = 0;
  let received = 0;
  let furthest = 0;
  let failures = 0;
  const restart = () => {
    onBytes(-received);
    parts = [];
    pending = [];
    pendingBytes = 0;
    received = 0;
  };
  for (;;) {
    let status = 0;
    // A phone's download can hang without an error, for example after the
    // screen turns off, so silence counts as a dropped connection.
    const attempt = new AbortController();
    const cancel = () => attempt.abort();
    signal.addEventListener('abort', cancel, { once: true });
    let timer = setTimeout(cancel, STALL_MS);
    try {
      const response = await fetch(url, { signal: attempt.signal, headers: received ? { Range: `bytes=${received}-` } : {} });
      status = response.status;
      if (!response.ok) throw new DownloadError(`HTTP ${status}`);
      // The server sent the whole file instead of the rest of it.
      if (received && status === 200) restart();
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        clearTimeout(timer);
        timer = setTimeout(cancel, STALL_MS);
        pending.push(value);
        pendingBytes += value.length;
        received += value.length;
        onBytes(value.length);
        if (received > furthest) {
          furthest = received;
          failures = 0;
        }
        // Blobs can live on disk; a pile of small pieces stays in memory.
        if (pendingBytes >= FLUSH_BYTES) {
          parts.push(new Blob(pending));
          pending = [];
          pendingBytes = 0;
        }
      }
      const blob = new Blob([...parts, ...pending]);
      if (size && blob.size !== size) {
        restart();
        throw new DownloadError(`${blob.size} bytes instead of ${size}`);
      }
      return blob;
    } catch (error) {
      if (signal.aborted) throw error;
      // A missing file or a refused request won't fix itself.
      const refused = status >= 400 && status < 500 && status !== 408 && status !== 429;
      if (refused || ++failures >= TRIES) throw new DownloadError(`${error.message} (${new URL(url).hostname})`);
      await sleep(Math.min(1000 * 2 ** (failures - 1), 15000));
      if (signal.aborted) throw error;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
    }
  }
}

/** Downloads what's missing. `onProgress` gets the bytes so far and the bytes in all. */
export async function downloadModel(address, onProgress) {
  const folder = folderOf(address);
  const cache = await caches.open(CACHE);
  const listUrl = `${folder}tensor-cache.json`;
  let list = await cache.match(listUrl);
  if (!list) {
    const fresh = await fetch(listUrl);
    if (!fresh.ok) throw new DownloadError(`HTTP ${fresh.status} (${new URL(listUrl).hostname})`);
    await cache.put(listUrl, fresh.clone());
    list = fresh;
  }
  const files = (await list.json()).records.map((r) => ({ url: new URL(r.dataPath, folder).href, size: r.nbytes }));
  const saved = new Set((await cache.keys()).map((request) => request.url));
  // Biggest first, so a big one isn't left to finish on its own.
  const queue = files.filter((f) => !saved.has(f.url)).sort((a, b) => b.size - a.size);
  const total = files.reduce((sum, f) => sum + f.size, 0);
  let done = total - queue.reduce((sum, f) => sum + f.size, 0);
  onProgress(done, total);
  const stop = new AbortController();
  const lane = async () => {
    while (queue.length && !stop.signal.aborted) {
      const file = queue.shift();
      try {
        const blob = await downloadFile(file, (n) => onProgress((done += n), total), stop.signal);
        const headers = { 'Content-Type': 'application/octet-stream', 'Content-Length': String(blob.size) };
        await cache.put(file.url, new Response(blob, { headers }));
      } catch (error) {
        const first = !stop.signal.aborted;
        stop.abort();
        if (first) throw error;
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, lane));
}
