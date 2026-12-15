# SabootSnap — a screenshot is just a picture. Make it saboot.

**One click turns any web page screenshot into a tamper-evident proof packet**: a stamped PNG (domain + IST time + proof ID burned into a strip) plus a proof JSON whose SHA-256 hashes bind the image, the page URL/title, the capture time — and the previous proof, forming a hash chain. Anyone can re-check the pair offline in the Verify page. Change one pixel, one letter, one second: verification fails.

![SabootSnap concept](docs/social-preview.svg)

## Why

Screenshots are the everyday "proof" of India — payment done, order placed, form submitted, price promised. They are also trivially edited or generated, and security guidance is blunt: a screenshot alone proves neither a payment nor a conversation, and businesses increasingly dismiss them in disputes. Fake UPI payment screenshots against small sellers are a documented, recurring scam pattern; the only real proof of money is your own bank/UPI app.

SabootSnap does not pretend otherwise. It makes **your own copy** tamper-evident, so when *you* captured a page (a price, a promise, a submission confirmation, a listing), you can later show the file is exactly what you captured, in an unbroken chain of your captures — not a picture you could have quietly edited afterwards.

## 30-second demo

1. Load the extension (below), open any page, press **Alt+Shift+P** → **Capture proof**.
2. Download the stamped PNG + proof JSON. Send both to whoever needs proof.
3. They open **Verify**, drop both files in → `✓ Verified — image unchanged since capture.`
4. Edit one pixel or one character in the JSON → `✗ Mismatch`.

## Honest limits (read this)

- A matching hash proves the **file is unchanged since capture**. It does **not** prove a payment happened, that page content was true, or that the clock was right. Always confirm money in your own bank/UPI app — never trust a customer's screenshot, stamped or not.
- Capture time is your device clock (shown in IST on the stamp, stored as ISO/UTC in JSON). There is no trusted third-party timestamp in v0.1 — that is roadmap, and it will be opt-in because it sends a hash (never the image) to a timestamp authority.
- Visible area only (not full-page stitching) in v0.1.

## Privacy by design

- **Permissions: `activeTab` + `storage` only.** No host permissions, no content scripts, no `<all_urls>`. The extension can only see the tab you invoke it on, only when you invoke it. A test asserts this manifest shape so it cannot silently grow.
- Nothing is uploaded. No account, no analytics, no server. Proofs (metadata only, last 50) stay in `chrome.storage.local`.
- Secret-looking URL parameters (`token`, `otp`, `password`, `session`, …) are redacted before anything is stored or hashed — tested with property tests.

## Install (developer mode, until Web Store listing)

1. Download/clone this repo.
2. Open `chrome://extensions`, enable **Developer mode**.
3. **Load unpacked** → select this folder.
4. Pin SabootSnap, open a page, press **Alt+Shift+P**.

## How it works

```
captureVisibleTab (activeTab)
  → SHA-256(original PNG)
  → captureId = SHA-256(canonical{url(scrubbed), title, time, originalHash, prevProofHash})
  → stamp strip drawn (domain · IST time · ID) → SHA-256(stamped PNG)
  → proofHash = SHA-256(canonical{...all fields, prevHash})
  → proof appended to local chain (prevHash = previous proofHash)
Verify: recompute image hash + record hash → both must match.
```

Core logic is a pure, dependency-free module (`src/proof-core.js`) with known-value + seeded property tests: NIST SHA-256 vector, 200 tamper cases, chain removal/reorder detection, URL-secret scrubbing, EN/HI/MR string parity, manifest permission minimalism. `npm test` → 10/10.

## Languages

English / हिन्दी / मराठी UI, switchable in the popup and Verify page.

## Evidence & existing solutions

- ESET (2026): screenshots treated as proof of payment/booking/conversation "don't necessarily prove" genuineness; easily edited or fabricated; businesses dismiss them in disputes — https://www.eset.com/blog/en/home-topics/cybersecurity-protection/beyond-screenshot-why-verify-you-see/
- Fake UPI payment-screenshot scams against Indian sellers (edited receipts, fake "payment successful" apps; only your own app/bank confirms a credit) — https://www.cyberhasp.com/guides/customer-shows-a-payment-screenshot-why-shopkeepers-can-t-trust-it and https://razorpay.com/learn/fake-qr-code-scams/
- Existing evidence-capture extensions (ProofSnap, WebNotary, GetProofAnchor, compared Oct 2026) target lawyers/forensics: paid plans, eIDAS/RFC 3161 timestamps, ZIP bundles of 11–15 files. Powerful, but not free, not everyday, not EN/HI/MR, and heavier than a student/seller/freelancer needs — https://getproofsnap.com/compare/best-evidence-screenshot-chrome-extensions.html
- Chrome `activeTab` grants temporary access on user invocation with no install warning, and is sufficient for `captureVisibleTab` — https://developer.chrome.com/docs/extensions/mv2/reference/tabs

**The gap SabootSnap fills:** free + open-source + offline + permission-minimal + India-first (IST stamp, EN/HI/MR, honest UPI warning) proof packets for everyday people, with a verifier anyone can run.

## Roadmap

See Issues: trusted timestamp (opt-in RFC 3161/OpenTimestamps, hash-only), full-page capture, redaction brush before stamping, chain export/import, Chrome Web Store listing, CI workflow activation.

## Licence

MIT — see [LICENSE](LICENSE). Built as part of Harsh Mishra's daily open-source tool pipeline.
