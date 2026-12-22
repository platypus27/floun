# Report truth round: PDF before and after

The pages are from the build of the second correction round (see the end of this file for what changed after the first round). Both reports come from the same real scan of `https://www.wikipedia.org/` in the real extension (Chromium with the unpacked build, headed, real GPU), downloaded through the report button. "Before" is the build at the start of the round, "after" is the build in this branch. Pages are 780 px wide renders of the PDF.

| Before (9 pages) | After (7 pages) |
| --- | --- |
| `before-page-1.png` to `before-page-9.png` | `after-page-1.png` to `after-page-7.png` |

## What differs and why

1. **Cover (page 1).** Same text, logo and colours. The block now sits at the optical centre of the sheet (42 percent above, 58 percent below) instead of in the top half, so the page is no longer half empty.
2. **Executive summary and findings index (page 2).** Before: "13 items need migration review". Wikipedia answers on IPv4 and IPv6, and every suite was listed once per address, so each suite counted twice. After: a suite is one finding with all the protocols it is offered under. The three TLS 1.3 suites are Info (they are AEAD suites, a classical key exchange is not part of them), not Review. Result: 0 vulnerable, 4 review, 1 safe, 5 info.
3. **Finding titles.** Before: every suite was titled "TLS 1.3 cipher ..." because the protocol was guessed from the name. After: the title carries the protocol id SSL Labs reported. The three ECDHE suites are "TLS 1.2" (they are offered under TLS 1.2 only), the AES and ChaCha suites are "TLS 1.3". Appendix lines say "Offered under TLS 1.2." or "Offered under TLS 1.3.".
4. **Rule text (pages 3 and 4).** Before: one generic sentence ("Classical or unrecognized TLS suites ..."). After: TLS 1.2 ECDHE suites say that the key exchange is finite-field or elliptic-curve Diffie-Hellman that Shor's algorithm breaks, that recorded traffic can be decrypted later, and what SSL Labs cannot tell. TLS 1.3 suites say that a TLS 1.3 suite names only the AEAD and hash, and that the key exchange group decides. References now include RFC 8446, RFC 5246 and the IANA registry.
5. **New finding (page 5).** "Hybrid post-quantum key exchange group offered: X25519MLKEM768" (Safe). SSL Labs lists it under named groups for this host. It is a group, not a cipher suite. If the groups are not reported, the report says it cannot tell instead of claiming it is missing.
6. **Empty results (pages 2 and 6).** "No cryptographic methods found" became "No known cryptographic patterns found" and "No session tokens found" became "No browser-visible session tokens found", with the note that HttpOnly cookies are hidden from page scripts. The old wording claimed more than a page scan can know.
7. **Long names.** Before, "TLS_ECDHE_..." broke after "TL" in the findings table. After, names break only after an underscore and never leave their cell.
8. **Pages 6 and 7 (appendix).** Duplicate suites are gone and the rule text is shorter in the appendix, so the report is 7 pages instead of 9. The last before page (9) held only two lines of an overflow.
9. **Scan partial.** Not visible here because every part of this scan ran. When a part fails the badge says "Scan partial", the executive summary says which parts did not run, and the report no longer reads as a complete result.

## Contrast of the touched colours

Measured in the real popup (light and dark) from rendered pixels, and for the PDF by `reportColors.test.ts`.

| Element | Light | Dark |
| --- | --- | --- |
| Scan partial (warning) | 5.01 | 6.71 |
| Info badge (signals, v3) | 6.55 | 6.44 |
| Vulnerable count | 6.75 | 5.01 |
| Neutral count | 6.25 | 5.80 |

All are at or above 4.5. The PDF colours did not change.

## Second round (after the review of the first)

The after pages were retaken from the final build. What differs from the first after pages:

1. **Page breaks.** A finding heading stays with at least its first three rows, an appendix entry title stays with its first two rows and a sub-heading ("TLS Results:") stays with its first entry. When a finding splits, the next page holds at least two rows, so a single last row ("Evidence") no longer starts a page alone (it did on page 4) and an appendix entry title is no longer the last line of a page (it was on page 6). A row taller than a page is split by line, so a very long finding still breaks and ends. Layout tests sweep every start position.
2. **Appendix titles** wrap at an underscore instead of running past the right margin when the protocol list is long.
3. **Rule text.** The limitation of the TLS 1.2 suite rule no longer says the scanner cannot list key exchange groups (the same report lists X25519MLKEM768). It now says that a server offering the suite does not show that clients negotiate it, and that a hybrid ML-KEM group offered by the same server protects TLS 1.3 connections only, because RFC 10024 defines these groups for TLS 1.3. The hybrid group finding says the same and cites RFC 10024. The unknown suite fallback speaks of the suite list instead of the scanner.
4. **"Updated" dates.** Each rule shows when its content was last reviewed: 2026-12-22 for rules written in the first round, 2026-12-23 for rules reworded in the second, 2026-06-05 for rules that did not change (for example the certificate rule on the last page).
5. **Cover.** Same layout; the date line is the day of the new scan and the contents list holds the new page numbers.
