# Bobbin Grove

A browser-local, MIT-licensed cross-stitch journal. See [installation and use](dist/guide.txt). No backend, subscriptions, analytics, API keys or project count limits. Storage and memory depend on the device. Manual JSON transfer only.

## Run and deploy

Serve dist with python -m http.server 8080 --directory dist and open http://localhost:8080/. Use HTTPS for other hosts. Publish only dist. For GitHub Pages push the repository to an empty public repository, run git subtree push --prefix dist origin gh-pages and select the root of gh-pages under Settings > Pages. Bump the cache version in sw.js after changes. Generate the optional public source download before deployment using git archive --format=zip -o dist/source.zip HEAD from a commit that excludes the download itself.

PDF.js 4.10.38 legacy minified module and worker are from pdfjs-dist, Apache 2.0 (dist/PDF-LICENSE.txt). All pattern processing happens client-side. Grid detection uses contiguous peaks of row and column projections. Symbol grouping compares 12 by 12 coverage matrices and ink color. IndexedDB stores a reconstructed chart and symbol thumbnails. Check results before use. See guide for limits.

## Acceptance test

Generate original test data using python fixtures.py with ReportLab, Pillow and DejaVu Sans. art.py regenerates original artwork. Install/cache on localhost, stop the server, reload, import overlap.pdf. Exclude page 1, stack included, set page 3 X=3 Y=0. Repeat with both PNGs, setting page 2 X=3 Y=0. Expect 8 columns by 5 rows and 33 stitches, 9/9/7/8 per symbol. Mark row 3 column 5, check thread 2 has one mark, try Run then Undo, clear using Fix then Undo. Reload and verify 1/33. Back up all and restore into an empty origin. Check pinch, pan, thread filtering, zoom and portrait/landscape layout on hardware before relying on it.

## Design research

Official product descriptions informed the tasks, including page assembly, overlap and symbol filtering. All interface design, code outside the credited dependency and chart art are original.

- https://rutastitch.com/
- https://patternkeeper.app/help/highlighting-your-progress/
- https://patternkeeper.app/help/how-to-spot-overlap/
- https://help.markuprxp.co.uk/help/welcome/

## Mobile regression suite

Install Python Playwright and Pillow, then run `python -m playwright install --with-deps chromium webkit` and `python mobile.py` from the repository root. By default it exercises the deployed public site with temporary empty profiles and the original fixtures only. Override GROVE_URL with a local test address ending in a slash. Chromium tests simulated offline mode and two simultaneous touch contacts. WebKit uses the iPad Pro 11 profile with an online reload. For a server-disconnect WebKit test run GROVE_PAUSE=1 with a local server you control and follow the prompts. Browser engine testing does not certify hardware installation, memory limits or iPadOS offline retention.
