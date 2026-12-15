import { createProof, proofFilename, proofSummary, shortHash, scrubUrl, domainOf, GENESIS_HASH } from "./src/proof-core.js";
import { hashBytes, hashText } from "./src/hash.js";
import { STRINGS } from "./src/i18n.js";

const $ = (id) => document.getElementById(id);
let lang = "en";
let currentProof = null;

function applyStrings() {
  const s = STRINGS[lang];
  document.documentElement.lang = lang;
  $("tagline").textContent = s.tagline;
  $("capture").textContent = s.capture;
  $("dl-png").textContent = s.downloadPng;
  $("dl-json").textContent = s.downloadJson;
  $("copy").textContent = s.copySummary;
  $("verify-link").textContent = s.verify + " →";
  $("honest").textContent = s.honest;
  $("chain-label").textContent = s.chain;
}

async function refreshChain() {
  const { proofs = [] } = await chrome.storage.local.get("proofs");
  $("chain-count").textContent = String(proofs.length);
  const last = proofs[proofs.length - 1];
  $("last-proof").textContent = last
    ? `${STRINGS[lang].lastProof}: ${shortHash(last.captureId)} · ${last.domain} · ${last.capturedAt}`
    : STRINGS[lang].none;
  return proofs;
}

async function stampImage(dataUrl, { domain, capturedAt, captureIdShort }) {
  const img = new Image();
  await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = dataUrl; });
  const strip = Math.max(56, Math.round(img.width * 0.045));
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height + strip;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0);
  ctx.fillStyle = "#141210";
  ctx.fillRect(0, img.height, img.width, strip);
  ctx.fillStyle = "#fff8ec";
  const fontPx = Math.max(18, Math.round(strip * 0.34));
  ctx.font = `600 ${fontPx}px system-ui, sans-serif`;
  ctx.textBaseline = "middle";
  const ist = new Date(capturedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour12: true });
  ctx.fillText(`SABOOTSnap ✓ ${domain} · ${ist} IST · ID ${captureIdShort}`, 16, img.height + strip / 2, img.width - 32);
  const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
  return { blob, bytes: new Uint8Array(await blob.arrayBuffer()) };
}

$("capture").addEventListener("click", async () => {
  const s = STRINGS[lang];
  $("status").textContent = s.capturing;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error("no-tab");
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
    const originalBytes = new Uint8Array(await (await fetch(dataUrl)).arrayBuffer());
    const capturedAt = new Date().toISOString();
    const url = scrubUrl(tab.url || "");
    const proofs = await refreshChain();
    const prevHash = proofs.length ? proofs[proofs.length - 1].proofHash : GENESIS_HASH;
    // First pass only to learn the capture ID for the visible stamp strip.
    const draft = await createProof(
      { url, title: tab.title || "", capturedAt, originalBytes, stampedBytes: originalBytes, prevHash },
      hashBytes, hashText);
    const stamped = await stampImage(dataUrl, {
      domain: domainOf(url), capturedAt, captureIdShort: shortHash(draft.captureId),
    });
    const proof = await createProof(
      { url, title: tab.title || "", capturedAt, originalBytes, stampedBytes: stamped.bytes, prevHash },
      hashBytes, hashText);
    currentProof = proof;
    const kept = [...proofs, proof].slice(-50);
    await chrome.storage.local.set({ proofs: kept });

    const pngUrl = URL.createObjectURL(stamped.blob);
    $("preview").src = pngUrl;
    $("dl-png").href = pngUrl;
    $("dl-png").download = proofFilename(proof, "png");
    const jsonBlob = new Blob([JSON.stringify(proof, null, 2)], { type: "application/json" });
    $("dl-json").href = URL.createObjectURL(jsonBlob);
    $("dl-json").download = proofFilename(proof, "proof.json");
    $("result").hidden = false;
    $("status").textContent = `✓ ${shortHash(proof.captureId)} · ${proof.domain}`;
    await refreshChain();
  } catch {
    $("status").textContent = s.error;
  }
});

$("copy").addEventListener("click", async () => {
  if (!currentProof) return;
  await navigator.clipboard.writeText(proofSummary(currentProof));
  $("status").textContent = STRINGS[lang].copied;
});

$("lang").addEventListener("change", async (e) => {
  lang = e.target.value;
  await chrome.storage.local.set({ lang });
  applyStrings();
  await refreshChain();
});

(async () => {
  const { lang: saved } = await chrome.storage.local.get("lang");
  if (saved && STRINGS[saved]) { lang = saved; $("lang").value = saved; }
  applyStrings();
  await refreshChain();
})();
