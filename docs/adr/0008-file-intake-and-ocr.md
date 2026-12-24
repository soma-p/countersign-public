# ADR 0008: File intake and OCR in the browser

Status: accepted, Dec 23 2026

## Context
Submitters had to retype copy from PDFs, banners and scans. Any extracted text has to flow into the same copy field, so the pre-check, diff and comments keep working on plain text (ADR 0007). Everything must stay on free tiers, and we would rather not hold marketing files we do not need.

## Options
- **Server extraction** (a Worker or an external OCR API): Workers cannot run Tesseract in the free CPU budget, and an external API sends unreleased marketing to a third party and costs money.
- **Store the file and extract later**: needs R2 or similar, retention rules and access control, for a copy of what the submitter already has.
- **Browser extraction, file not stored**: pdf.js for text PDFs, tesseract.js (WebAssembly) for images and scanned pages. Nothing leaves the page except the text and the file name.

## Decision
Browser extraction. Only the file name, the source kind (`pdf`, `image` or `scan`) and whether the submitter checked the text are recorded on the version.

- **Lazy loading**: pdf.js and OCR are dynamic imports, so the main bundle does not grow. The OCR engine, core and English model are served from our own origin (`/ocr/`), copied at build time, so there is no CDN dependency.
- **Scanned PDFs**: a PDF with no text layer has its pages (up to 10) rendered with pdf.js and read with the same OCR path. Text PDFs are capped at 30 pages.
- **OCR is never trusted silently**:
  - words with low engine confidence and number-shaped tokens with a letter in them are flagged;
  - misread compliance terms ("FDlC", "Subiect to credlt approva1") get one-click fix suggestions, never automatic replacements;
  - the server refuses OCR-sourced text unless the submitter confirmed it against the image;
  - reviewers see the source and the check on every version.
- **Artwork routing**: an image whose palette needs 20 or more colour bins to cover 90% of its pixels is treated as artwork. Its text is offered, not filled in, because OCR on posters drops a third of the words.
- **English only.** Other languages are out of scope.

## Measured (tests/e2e/ocr-bench.spec.ts, English)
- Rendered copy: 100% word and number recall.
- Public-domain posters: 64% word recall, 36% silent misses, and 22% of wrong tokens caught by the flags. Every poster is routed as artwork. Flat ads score 85%, and documents and renders are not routed.
- Preprocessing lost on this corpus. Greyscale stretch, Otsu, Sauvola adaptive thresholding and k-means ink-colour isolation all lowered poster recall, so the default is no preprocessing. The modes stay in the code behind a local setting so the bench can re-measure them.
- Held-out finance ads (four public-domain bank and savings ads, 1868 to 1913, added after the threshold was set and not used to tune anything): 93% word recall. The three text ads were not routed (2, 8 and 10 colour bins). The photo-heavy one was routed (39 bins); its OCR read is mostly noise from the photograph, so offering rather than filling is the right call. That is 4 of 4 as intended, on a small set.
- Lexicon fixes, wrong-fix rate: no fixes offered on any poster or ad in the corpus, including the garbled reads and the finance ads that use "credit", "interest" and "subject to".
- Lexicon fixes, recall: no public-domain ad carries modern lending terms, so recall is measured on lending copy rendered small, blurred and heavily compressed until OCR misreads it. There are two sets that share no copy, font or degradation setting: TUNE (27 images) for developing rules, and TEST (18 images, 99 term occurrences) scored only before and after.
  - Before tuning: TEST recovered 21 of 57 misread terms (37%) and TUNE 29 of 90 (32%).
  - Two rules were added from TUNE misses. First, anchored phrases: when a word of four or more letters is read exactly, the other words may be up to half wrong ("Member FOIC", "Subject 0 credit approval"). Second, a word close to NMLS, one more token and then a 5+ digit number becomes "NMLS ID" ("NALS 10 2045173"). Correct forms such as "NMLS # 1234567" are left alone.
  - After: TUNE 49 of 90 (54%), TEST 33 of 57 (58%). There were no wrong fixes on either set, and none offered anywhere in the real corpus.
  - The remaining misses are mostly reads with no correct anchor word ("Memter FORC", "Eau Housing Landes") or unreadable text. Rules aggressive enough to catch those would start suggesting terms that are not there.
  - Milder rendering (16 px, blur 1, JPEG 0.3) misread only 1 term in 99, so these sets are deliberately harsh.

## Consequences
- No file storage, so there is nothing to secure or expire, but a reviewer cannot open the original. The submitter's check and the source chip are the record of where the text came from.
- OCR speed depends on the submitter's machine (a few seconds per page on a laptop). Scans are capped at 10 pages for that reason.
- The artwork threshold was set on a small corpus with no untouched held-out English poster left. Treat it as a starting point and re-run the bench as real uploads accumulate.
- Missing text cannot be flagged. Silent misses are why the check is required and why artwork is not auto-filled.
