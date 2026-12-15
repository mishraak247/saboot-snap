// WebCrypto SHA-256 adapters (browser + extension pages).
function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function hashBytes(bytes) {
  return toHex(await crypto.subtle.digest("SHA-256", bytes));
}
export async function hashText(text) {
  return hashBytes(new TextEncoder().encode(text));
}
