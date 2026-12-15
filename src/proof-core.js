// SabootSnap proof core — pure, dependency-free, testable.
// A proof binds: the stamped image bytes, the (scrubbed) page URL + title,
// the capture time, and the previous proof's hash (a hash chain).
// Honest limit: this proves the file has not changed since capture.
// It does NOT prove a payment happened or that page content was true.

export const GENESIS_HASH = "0".repeat(64);
export const PROOF_VERSION = 1;

const SECRET_PARAMS = new Set([
  "token", "access_token", "refresh_token", "password", "passwd", "pwd",
  "otp", "pin", "cvv", "secret", "api_key", "apikey", "auth", "session",
  "sessionid", "key", "code", "signature", "sig",
]);

/** Remove secret-looking query values so a proof never leaks them. */
export function scrubUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    for (const name of [...u.searchParams.keys()]) {
      if (SECRET_PARAMS.has(name.toLowerCase())) u.searchParams.set(name, "REDACTED");
    }
    u.username = "";
    u.password = "";
    return u.toString();
  } catch {
    return String(rawUrl || "");
  }
}

export function domainOf(rawUrl) {
  try { return new URL(rawUrl).hostname; } catch { return ""; }
}

/** Deterministic JSON: sorted keys, no whitespace. Same input -> same bytes. */
export function canonicalize(record) {
  const sorted = {};
  for (const key of Object.keys(record).sort()) sorted[key] = record[key];
  return JSON.stringify(sorted);
}

export function shortHash(hex, len = 12) {
  return String(hex || "").slice(0, len);
}

/**
 * Build a proof record.
 * hashBytes: async (Uint8Array) => hex string (SHA-256)
 * hashText:  async (string) => hex string (SHA-256 of UTF-8)
 */
export async function createProof({ url, title, capturedAt, originalBytes, stampedBytes, prevHash }, hashBytes, hashText) {
  const cleanUrl = scrubUrl(url);
  const originalSha256 = await hashBytes(originalBytes);
  const imageSha256 = await hashBytes(stampedBytes);
  const captureId = await hashText(canonicalize({
    v: PROOF_VERSION, url: cleanUrl, title: title || "", capturedAt,
    originalSha256, prevHash: prevHash || GENESIS_HASH,
  }));
  const body = {
    v: PROOF_VERSION,
    app: "saboot-snap",
    captureId,
    url: cleanUrl,
    domain: domainOf(cleanUrl),
    title: title || "",
    capturedAt,
    originalSha256,
    imageSha256,
    prevHash: prevHash || GENESIS_HASH,
  };
  const proofHash = await hashText(canonicalize(body));
  return { ...body, proofHash };
}

/** Recompute a proof's own hash (chain link + metadata integrity). */
export async function verifyProofRecord(proof, hashText) {
  if (!proof || proof.app !== "saboot-snap" || proof.v !== PROOF_VERSION) {
    return { ok: false, reason: "not-a-saboot-proof" };
  }
  const { proofHash, ...body } = proof;
  const recomputed = await hashText(canonicalize(body));
  return recomputed === proofHash
    ? { ok: true, reason: "record-intact" }
    : { ok: false, reason: "record-tampered" };
}

/** Full check: image bytes match the proof AND the record is intact. */
export async function verifyProof(proof, imageBytes, hashBytes, hashText) {
  const record = await verifyProofRecord(proof, hashText);
  const actual = await hashBytes(imageBytes);
  const imageMatches = actual === proof?.imageSha256;
  return {
    ok: record.ok && imageMatches,
    recordIntact: record.ok,
    imageMatches,
    reason: !record.ok ? record.reason : imageMatches ? "verified" : "image-changed",
  };
}

/** Verify an ordered list of proofs forms an unbroken hash chain. */
export async function verifyChain(proofs, hashText) {
  let expectedPrev = GENESIS_HASH;
  for (let i = 0; i < proofs.length; i++) {
    const record = await verifyProofRecord(proofs[i], hashText);
    if (!record.ok) return { ok: false, index: i, reason: record.reason };
    if (proofs[i].prevHash !== expectedPrev) return { ok: false, index: i, reason: "chain-broken" };
    expectedPrev = proofs[i].proofHash;
  }
  return { ok: true, count: proofs.length, head: expectedPrev };
}

export function proofFilename(proof, ext) {
  const stamp = String(proof.capturedAt || "").replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
  return `saboot-${stamp}-${shortHash(proof.captureId, 8)}.${ext}`;
}

export function proofSummary(proof) {
  return [
    `SabootSnap proof ${shortHash(proof.captureId)}`,
    `Page: ${proof.title || proof.domain}`,
    `URL: ${proof.url}`,
    `Captured: ${proof.capturedAt}`,
    `Image SHA-256: ${proof.imageSha256}`,
    `Proof hash: ${proof.proofHash}`,
    `Previous proof: ${shortHash(proof.prevHash)}`,
    `Verify: drop the PNG + proof JSON into SabootSnap Verify. A matching hash proves the file is unchanged since capture — not that a payment or claim is true.`,
  ].join("\n");
}
