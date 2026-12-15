import { verifyProof, proofSummary } from "./src/proof-core.js";
import { hashBytes, hashText } from "./src/hash.js";
import { STRINGS } from "./src/i18n.js";

const $ = (id) => document.getElementById(id);
let lang = "en";

function applyStrings() {
  const s = STRINGS[lang];
  document.documentElement.lang = lang;
  $("hint").textContent = s.verifyHint;
  $("image-label").textContent = s.imageFile;
  $("json-label").textContent = s.jsonFile;
  $("check").textContent = s.check;
  $("honest").textContent = s.honest;
}

$("lang").addEventListener("change", (e) => { lang = e.target.value; applyStrings(); });

$("check").addEventListener("click", async () => {
  const s = STRINGS[lang];
  const verdict = $("verdict");
  verdict.hidden = false;
  try {
    const imageFile = $("image").files[0];
    const jsonFile = $("json").files[0];
    if (!imageFile || !jsonFile) throw new Error("missing-files");
    const proof = JSON.parse(await jsonFile.text());
    const bytes = new Uint8Array(await imageFile.arrayBuffer());
    const result = await verifyProof(proof, bytes, hashBytes, hashText);
    verdict.textContent = result.ok ? "✓ " + s.verified : "✗ " + s.changed;
    $("detail").textContent = proofSummary(proof) + `\nResult: ${result.reason}`;
  } catch {
    verdict.textContent = "✗ " + s.changed;
    $("detail").textContent = "";
  }
});

applyStrings();
