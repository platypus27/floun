# Floun 3.0.0 QA Evidence

Status: release candidate verified locally on Linux on 2026-07-20; artifact evidence and the local fixture Chrome QA were re-verified on 2026-11-22 after the round-2 and round-3 PDF report layout changes. The candidate is ready for Chrome Web Store submission, but has not been tagged, uploaded, or published.

The 2026-12-22 report truth round fixed what the PDF report and the popup say. Each SSL Labs suite list keeps its own protocol id and every suite shows all protocols it is offered under (the old label named TLS 1.3 for TLS 1.2 ECDHE suites), a hybrid post-quantum group is reported only from the named groups SSL Labs lists, TLS 1.3 suites, deprecated suites and classical key exchange suites each have their own rule text, a partial scan is no longer called complete and the report says which parts did not run, cipher suite names wrap only after an underscore in the report tables and the popup, a short SSL Labs network failure is retried twice and the message now says the TLS check could not be reached, the PDF cover page is balanced on the sheet, a finding or appendix entry keeps its heading with its first rows and never leaves one last row alone on the next page (a row taller than a page is split by line), the TLS rule limitations no longer say the scanner cannot list key exchange groups and say that a hybrid ML-KEM group protects TLS 1.3 connections only (RFC 10024), every rule shows the date it was last reviewed, and no store picture calls the scan local while every privacy text says that the hostname goes to SSL Labs on each scan. The package changed with the code: new SHA-256 below, taken from two deterministic packaging runs. The store pictures were retaken from the production build in a real browser on a real GPU. The before and after pages of the PDF report are in `docs/release/3.0.0/report-truth/`.

The 2026-12-22 software rendering fix: without a GPU and at a pixel ratio above 1, Chromium (151.0.7922.34) let a sharp ghost of the Scan button and the settings gear through the dialog blur (largest L* step of the difference along their edges 3.9 to 5.7, limit 2). On a real GPU (NVIDIA RTX 3070 through ANGLE) and with SwiftShader as the GPU process the step is at most 0.8 at pixel ratios 1, 1.5 and 2, in light and dark. Floun now sets `data-teal-glass="off"` on the root element before the first render when WebGL is missing, reports a software renderer or throws (`src/glassSupport.ts`, with tests for GPU, no GPU and an error); with that, software rendering measures 0.35 or less. The answer is remembered in the popup's own `localStorage`, so later opens cost 0.006 ms before the first paint and probe again after it; the first open probes once (median 14 ms without GPU, 28 ms with). The check needs no inline script and no permission.

The 2026-12-22 Teal 1.6.0 soft glass refresh moved Floun from Teal 1.5.0 to 1.6.0 and then 1.6.1 (which replaced the brand bar and dialog transform overrides), replaced Floun-owned blur, radii and surface paint with Teal glass, depth and radius tokens, and extended the raw-colour guard to raw `backdrop-filter` and `box-shadow`; the PDF report pages were pixel identical before and after, and the artifact and publication gate were re-run locally on Linux with Node 22. The popup was captured before and after in light and dark at the real popup size and in a full tab, and the scripted real-extension flows passed; the manual browser QA rows below were not re-run and retain their original run evidence.

The 2026-12-22 Teal 1.5.0 colour refresh re-verified the artifact and publication gate locally on Linux with Node 22 after the Teal move from 1.3.1 to 1.5.0, the Teal-sourced PDF, icon and store artwork colours, the raw-colour guard, and the PDF fix that wraps long finding titles so the severity pill stays inside the margin. The browser QA rows below retain their original run evidence.

The 2026-12-09 dependency refresh verified the artifact and publication gate locally on Linux with Node 22. The browser QA rows below retain their original run evidence.

## Artifact Evidence

- Package path: `floun/release/floun-3.0.0.zip`
- Alias package path: `floun/release/floun-3.0.zip`
- Extension version: `3.0.0`
- SHA-256: `b917276e6ba26a6cc1fa753c48604ef96d852cc5152b2093749b0c7c93a6f0be`
- Alias SHA-256: `b917276e6ba26a6cc1fa753c48604ef96d852cc5152b2093749b0c7c93a6f0be`
- Size bytes: `376865`
- Two independent deterministic packaging runs produced matching SHA-256: `b917276e6ba26a6cc1fa753c48604ef96d852cc5152b2093749b0c7c93a6f0be`

Required archive entries:

- `LICENSE.txt`
- `NOTICE.txt`
- `THIRD_PARTY_NOTICES.txt`
- `assets/ai-handler-QNVNloQ-.js`
- `assets/index-fWmT40Br.js`
- `assets/index-RRnSUPOU.css`
- `assets/pdfService-Bh0Bu_oh.js`
- `assets/reportDraftingSettings-BYEoowat.js`
- `background.js`
- `icons/favicon.ico`
- `icons/floun.png`
- `icons/icon_128.png`
- `icons/icon_16.png`
- `icons/icon_48.png`
- `index.html`
- `manifest.json`
- `robots.txt`

The artifact gate verifies the Apache-2.0 license, Kryv Labs notice, generated production-dependency notices, safe relative ZIP entries, an exact MV3 manifest schema, `activeTab`, `scripting`, and `storage` permissions, the SSL Labs and DeepSeek host allowlist, CSP, internal asset references, expected file types, and absence of source, fixtures, source maps, environment files, raw QA tokens, or API-key-like values.

## Scripted Verification

| Check | Result | Evidence |
| --- | --- | --- |
| Teal dependency install | Pass | Installed published `@kryv/teal@1.6.1` in the Teal soft glass refresh (1.6.0 and 1.5.0 before, 1.3.1 before that). The production and full dependency audits reported zero vulnerabilities. |
| `npm run release:check` | Pass | 39 test files and 198 tests passed; lint, production build, production dependency audit, typecheck, and worker syntax check passed. |
| `npm run release:artifact` | Pass | Canonical and alias archives matched the recorded version, entries, size, and SHA-256. |
| `npm run release:determinism` | Pass | Two clean package runs were byte-identical. |
| `npm run store:check` | Pass | Required store documents and 128x128, 1280x800, and 440x280 PNG assets passed. |
| `npm run qa:chrome:flows` | Pass | Chrome 150.0.7871.128 completed all required popup flows against the production build. |
| `npm audit` | Pass | Full dependency audit reported zero vulnerabilities. |
| `git diff --check` | Pass | No whitespace errors. |

## Manual Chrome QA

These rows are backed by the Chrome DevTools Protocol QA run against the unpacked production build. External provider responses for BYOK were intercepted and mocked so no real API key or user content left the isolated QA profile.

| Scenario | Result | Evidence |
| --- | --- | --- |
| Load `floun/build/` in Chrome extensions | Pass | Chrome 150.0.7871.128 loaded Floun 3.0.0 as an unpacked MV3 extension. |
| Scan `http://127.0.0.1:4174/crypto-readiness.html` | Pass | Detected 20 signals and rendered all four Teal result accordions; external TLS and certificate lookups were explicitly unavailable for the loopback host. |
| Scan `https://www.cloudflare.com/` | Pass | Detected 95 signals, rendered TLS and certificate evidence from one SSL Labs assessment, and displayed page truncation in a Teal warning alert. |
| Scan `http://example.com/` | Pass | Completed with explicit TLS and certificate unavailable warnings for the blacklisted host. |
| Attempt unsupported page such as `chrome://extensions/` | Pass | Displayed the expected HTTP/HTTPS-only Teal danger alert without crashing the popup. |
| Generate PDF report | Pass | Downloaded a 27,035-byte PDF; none of the five raw fixture token values appeared in the file. |
| Configure and clear DeepSeek BYOK with explicit consent | Pass | Saved the fake key only after consent, reopened the Teal dialog with masked status, sent seven redacted authenticated requests to the intercepted endpoint, generated a leak-free PDF, and removed the key through the UI. |
| Store package built without AI key | Pass | Artifact secret scanning found no DeepSeek-style key, environment file, or build-time AI secret. |
| Inspect v3 wordmark, animation, dialog, and narrow layout | Pass | Production screenshots confirmed the lowercase teal `floun` wordmark, 400 px layout, status cards, warning alert, centered AI dialog, masked key card, and button alignment without horizontal overflow or clipping. |

## Round 2-3 Refresh (2026-11-22)

After the PDF report layout changes (finding blocks, summary tables, slim appendices in round 2; padded index cells, crisp 512 px cover logo, shared grid geometry, and muted Not rated cells in round 3), the artifact evidence above was regenerated and the local-fixture Chrome QA was re-run against each new production build. Chrome 157.0.8103.78 loaded Floun 3.0.0 as an unpacked MV3 extension, scanned `http://127.0.0.1:4174/crypto-readiness.html` with 20 detected signals across all four Teal result accordions (TLS and certificate lookups explicitly unavailable for the loopback host), and exported a 105,740-byte, 10-page PDF report in which none of the five raw fixture token values appeared. Every page image of that PDF was visually inspected for overlap, orphans, clipping, and uneven spacing, and the cover logo was checked at 200% zoom. The external HTTPS, HTTP, and BYOK rows above remain from the 2026-07-20 verification.

## Publication Boundary

Local implementation and release evidence are complete. Chrome Web Store account submission, reviewer feedback, staged rollout, and production telemetry remain operational steps outside this repository.
