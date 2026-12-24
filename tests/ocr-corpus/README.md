# OCR corpus

Real marketing from Wikimedia Commons: eleven WWI-era and early-20th-century posters (`kind: poster`), two flat digital ads (`kind: ad`), and four bank and savings ads from 1868 to 1913 (`split: heldout-finance`, added after the artwork threshold was set and kept out of tuning). Sources, licenses and the transcribed ground truth are in `manifest.json`. All are CC0 or public domain on their file pages.

The ground truth is the legible printed text, transcribed by hand. Illustration text and fine print that could not be read reliably are left out, so scores measure recall of the truth tokens. Transcriptions were checked by eye, not by a second reader.

This is still a small set: two English digital ads is too few to set a threshold on. Use it to compare settings against each other. Thresholds should be tested on more examples before being trusted.
