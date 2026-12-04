// dataURL（`data:audio/ogg;base64,…`）→ ArrayBuffer。独立成纯函数，便于单测。
const B64_PREFIX = /^data:[^,]*,/;

export function dataUrlToBuffer(url) {
  if (typeof url !== "string") return null;
  const b64 = url.replace(B64_PREFIX, "");
  if (typeof atob !== "function") return null;
  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  } catch (e) {
    return null;
  }
}
