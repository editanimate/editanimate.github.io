"use strict";

// A server without byte ranges can play a clip but may reject a seek. Use a local
// object URL for synchronized figures and chapter jumps on that type of server.
let supportsRanges;
function serverSupportsRanges(src) {
  if (location.protocol === "file:") return Promise.resolve(true);
  supportsRanges ??= fetch(src, {method: "HEAD", headers: {Range: "bytes=0-0"}})
    .then(response => response.status === 206 || response.headers.get("Accept-Ranges") === "bytes")
    .catch(() => true);
  return supportsRanges;
}

async function playableUrl(src, signal, cache = "default") {
  if (await serverSupportsRanges(src)) return src;
  if (signal?.aborted) return null;
  try {
    const response = await fetch(src, {signal, cache});
    if (!response.ok) return src;
    const data = await response.blob();
    return signal?.aborted ? null : URL.createObjectURL(data);
  } catch (error) {
    return error.name === "AbortError" ? null : src;
  }
}

function releaseUrl(url) {
  if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
}
