import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  createProof, verifyProof, verifyChain, scrubUrl, canonicalize, GENESIS_HASH,
} from "../src/proof-core.js";
import { STRINGS } from "../src/i18n.js";

const hashBytes = async (b) => createHash("sha256").update(b).digest("hex");
const hashText = async (t) => hashBytes(new TextEncoder().encode(t));
const enc = (s) => new TextEncoder().encode(s);

// Seeded PRNG so property tests are reproducible.
function rng(seed) { let x = seed; return () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648; }

test("known value: SHA-256('abc') matches NIST vector", async () => {
  assert.equal(await hashBytes(enc("abc")),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("canonicalize is key-order independent", () => {
  assert.equal(canonicalize({ b: 1, a: 2 }), canonicalize({ a: 2, b: 1 }));
});

test("create + verify round-trip", async () => {
  const proof = await createProof({
    url: "https://example.com/order/42", title: "Order", capturedAt: "2026-12-15T13:43:42.000Z",
    originalBytes: enc("original"), stampedBytes: enc("stamped"), prevHash: GENESIS_HASH,
  }, hashBytes, hashText);
  const result = await verifyProof(proof, enc("stamped"), hashBytes, hashText);
  assert.equal(result.ok, true);
  assert.equal(proof.prevHash, GENESIS_HASH);
});

test("property: flipping any byte breaks verification (seeded, 200 cases)", async () => {
  const rand = rng(20261215);
  for (let i = 0; i < 200; i++) {
    const bytes = new Uint8Array(64).map(() => Math.floor(rand() * 256));
    const proof = await createProof({
      url: "https://example.com/x", title: "t", capturedAt: "2026-12-15T00:00:00.000Z",
      originalBytes: bytes, stampedBytes: bytes, prevHash: GENESIS_HASH,
    }, hashBytes, hashText);
    const tampered = Uint8Array.from(bytes);
    tampered[Math.floor(rand() * 64)] ^= 0xff;
    const result = await verifyProof(proof, tampered, hashBytes, hashText);
    assert.equal(result.ok, false, `case ${i} must not verify`);
    assert.equal(result.imageMatches, false);
  }
});

test("tampering with metadata breaks the record hash", async () => {
  const proof = await createProof({
    url: "https://example.com/x", title: "Real", capturedAt: "2026-12-15T00:00:00.000Z",
    originalBytes: enc("a"), stampedBytes: enc("b"), prevHash: GENESIS_HASH,
  }, hashBytes, hashText);
  const forged = { ...proof, title: "Forged", capturedAt: "2020-01-01T00:00:00.000Z" };
  const result = await verifyProof(forged, enc("b"), hashBytes, hashText);
  assert.equal(result.ok, false);
  assert.equal(result.recordIntact, false);
});

test("hash chain verifies, and a removed/reordered link breaks it", async () => {
  const proofs = [];
  let prev = GENESIS_HASH;
  for (let i = 0; i < 5; i++) {
    const p = await createProof({
      url: `https://example.com/${i}`, title: `p${i}`, capturedAt: `2026-12-15T00:0${i}:00.000Z`,
      originalBytes: enc(`o${i}`), stampedBytes: enc(`s${i}`), prevHash: prev,
    }, hashBytes, hashText);
    proofs.push(p); prev = p.proofHash;
  }
  assert.equal((await verifyChain(proofs, hashText)).ok, true);
  assert.equal((await verifyChain(proofs.filter((_, i) => i !== 2), hashText)).ok, false);
  assert.equal((await verifyChain([...proofs].reverse(), hashText)).ok, false);
});

test("scrubUrl redacts secrets, keeps the page identity", () => {
  const clean = scrubUrl("https://shop.example/order?id=42&token=SECRET123&otp=998877&utm=x");
  assert.ok(!clean.includes("SECRET123") && !clean.includes("998877"));
  assert.ok(clean.includes("id=42"));
  assert.ok(scrubUrl("https://user:pass@example.com/a").includes("example.com/a"));
  assert.ok(!scrubUrl("https://user:pass@example.com/a").includes("pass"));
});

test("property: scrubbed URL never contains a secret value (seeded)", () => {
  const rand = rng(42);
  for (let i = 0; i < 100; i++) {
    const secret = `s${Math.floor(rand() * 1e9)}x`;
    const clean = scrubUrl(`https://example.com/p?access_token=${secret}&page=2`);
    assert.ok(!clean.includes(secret));
  }
});

test("i18n parity: EN/HI/MR have identical keys, none empty", () => {
  const en = Object.keys(STRINGS.en).sort();
  for (const lang of ["hi", "mr"]) assert.deepEqual(Object.keys(STRINGS[lang]).sort(), en);
  for (const lang of Object.keys(STRINGS))
    for (const v of Object.values(STRINGS[lang])) assert.ok(v.trim().length > 0);
});

test("manifest is permission-minimal: activeTab + storage, no host access", () => {
  const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual([...manifest.permissions].sort(), ["activeTab", "storage"]);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
});
