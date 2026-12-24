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
- Lexicon fixes: none offered on the whole bench, including the garbled poster reads. That is the false-positive check. The corpus is historical posters with no lending terms, so it cannot measure recall. The unit tests cover misreads that are typical of OCR, such as l for I, 1 for l, 5 for S and rn for m, so treat recall as unmeasured until real ads are in the corpus.

## Consequences
- No file storage, so there is nothing to secure or expire, but a reviewer cannot open the original. The submitter's check and the source chip are the record of where the text came from.
- OCR speed depends on the submitter's machine (a few seconds per page on a laptop). Scans are capped at 10 pages for that reason.
- The artwork threshold was set on a small corpus with no untouched held-out English poster left. Treat it as a starting point and re-run the bench as real uploads accumulate.
- Missing text cannot be flagged. Silent misses are why the check is required and why artwork is not auto-filled.
