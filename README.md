# Bobbin Grove

A browser-local, MIT-licensed cross-stitch journal. See [installation and use](dist/guide.txt). No backend, subscriptions, analytics, API keys or project count limits. Storage and memory depend on the device. Manual JSON transfer only.

## Run and deploy

Serve dist with python -m http.server 8080 --directory dist and open http://localhost:8080/. Use HTTPS for other hosts. Publish only dist. For GitHub Pages push the repository to an empty public repository, run git subtree push --prefix dist origin gh-pages and select the root of gh-pages under Settings > Pages. Bump the cache version in sw.js after changes. Generate the optional public source download before deployment using git archive --format=zip -o dist/source.zip HEAD from a commit that excludes the download itself.

PDF.js 4.10.38 legacy minified module and worker are from pdfjs-dist, Apache 2.0 (dist/PDF-LICENSE.txt). All pattern processing happens client-side. Grid detection uses contiguous peaks of row and column projections. Symbol grouping compares 12 by 12 coverage matrices and ink color. IndexedDB stores a reconstructed chart and symbol thumbnails. Check results before use. See guide for limits.

## Acceptance test

Generate original test data using python fixtures.py with ReportLab, Pillow and DejaVu Sans. art.py regenerates original artwork. Install/cache on localhost, stop the server, reload, import overlap.pdf. Check page 1 is excluded and page 3 automatically joins on the right with two repeated columns. Repeat with both PNGs without editing placement. Expect 8 columns by 5 rows and 33 stitches, 9/9/7/8 per symbol. Mark row 3 column 5, check thread 2 has one mark, try Run then Undo, clear using Fix then Undo. Reload and verify 1/33. Back up all and restore into an empty origin. Check pinch, pan, thread filtering, zoom and portrait/landscape layout on hardware before relying on it.

## Design research

Official product descriptions informed the tasks, including page assembly, overlap and symbol filtering. All interface design, code outside the credited dependency and chart art are original.

- https://rutastitch.com/
- https://patternkeeper.app/help/highlighting-your-progress/
- https://patternkeeper.app/help/how-to-spot-overlap/
- https://help.markuprxp.co.uk/help/welcome/

## Mobile regression suite

Install Python Playwright and Pillow, then run `python -m playwright install --with-deps chromium webkit` and `python mobile.py` from the repository root. By default it exercises the deployed public site with temporary empty profiles and the original fixtures only. Override GROVE_URL with a local test address ending in a slash. Chromium tests simulated offline mode and two simultaneous touch contacts. WebKit uses the iPad Pro 11 profile with an online reload. For a server-disconnect WebKit test run GROVE_PAUSE=1 with a local server you control and follow the prompts. Browser engine testing does not certify hardware installation, memory limits or iPadOS offline retention.

## Start here

[Open the app](https://bobbin-grove.optimisticbeach9.chatgpt.site/) and choose **Try a sample**. It resets when you leave practice and is excluded from backups. See the [one-minute walkthrough](dist/start.txt). Use a single installation as your primary copy. Each host, device or browser profile has separate storage. Transfer by exporting and restoring a JSON backup.

## Scan and first-run tests

Run `python usability.py` for the live site or set GROVE_URL=https://grove.test/ to run from local files using isolated browser routing. The supplied scanned.pdf contains two differently sized JPEG scans, five drawn symbols, three overlapping columns, 518 stitches and 185 blanks. Regenerate with `python scans.py`. The tests compare the exported result cell by cell, exercise whole-group correction and undo, and verify that the practice sampler never becomes a project.

WebKit 26.5 in the iPad Pro profile initially gave an internal navigation error when the Playwright offline switch was enabled. In a separate test the public app was loaded normally, then network transport to the site was cut after its worker took control. An uncached request failed while reload, first-time PDF and image imports, marking, undo and local progress worked. Host-injected network scripts failed while offline without preventing chart use. This isolates the observed failure to the simulation in this environment. Physical iPadOS testing is still recommended.

## Chart tools and journal release

Next stitch walks unfinished cells in row order and honors thread and working-area filters. Park a location per thread, increase contrast, review unusual matches or switch to manual markers when setting up a tricky scan. The journal adds per-project skein counts, a downloadable estimated shopping list, local dated marks, session pace, a finish forecast and PNG progress export. See [instructions and estimate assumptions](dist/guide.txt).

Existing version 1 JSON backups remain supported. No account or remote database is required. Use the same host each time. Backup transfer does not synchronize edits. Automatic floss-key extraction, automatic special-stitch recognition, specialist chart formats and advanced vector editing are outside this release.

Run `python extras.py` for review, working areas, contrast, pins, journal, downloads and manual marker tests. The test uses the same environment overrides as usability.py. Run `node estimates.mjs` for estimate and version 1 compatibility checks.

## Manual detail release

Half crosses and quarters use corner or center coordinates. Backstitch connects intersections. Knots sit at cell centers. The independent detail layer supports overlapping positions, separate completion and undo. Only full crosses are inferred on import. Use the original key to enter floss codes and chart symbols. The [guide](dist/guide.txt) describes stitch counts, fabric size, the shared stash, print reports and private file transfer.

The additive version 1 JSON format accepts older full-cross backups. New backups can include special stitch records and dated completion. Restore into the latest release to preserve these additions. All-project backups can include shared stock. Existing stock wins on matching codes and projects restore as independent copies.

Run `python details.py` to exercise the old schema, manual legend edits, four detail types, duplicate segment prevention, restore conflicts and shared inventory in both engines. Run `node estimates.mjs` for geometry validation and shopping calculations.

## Stage 6 · PDF key assistance and bulk edits

Text-layer suggestions are editable and never assign a code automatically. For a text PDF use Find unmapped after import, including when the legend page is excluded from stitching. No OCR, color catalog or automatic thread inference. Use Chart tools to review bulk edits, record earlier undated stitches and request a screen wake lock where supported. Project notes and key suggestions are optional fields in version 1 backups. See [the guide](dist/guide.txt) for limits.

Run python legend_fixture.py to recreate the original reference chart. Run python legend_test.py chromium webkit against GROVE_URL to exercise exact suggestions, cancellation, prior work, correction, notes, backup and 50,000 changes with undo. Source downloads are made with git archive excluding .openai and dist/source.zip.

## Stage 7 · accessibility and recovery

Run python audit_test.py chromium webkit for first use, keyboard navigation, 320/360/390/540/768/820 CSS pixel widths, dialogs, invalid PDF recovery and mixed valid/invalid backup rejection. See the guide for backup and keyboard instructions. App assets refresh on each new service worker version. Browser storage can be evicted. Keep exported backups elsewhere. OXS is deferred pending trustworthy interchange tests. The app imports images and PDF, with its own JSON format for editable transfers. No cloud account is required.

## Import and deletion update

Each project has a separate Delete project control. Confirm the name before deleting a local copy. Use Back up all before destructive edits.

The main grid inputs are Columns and Rows per page. A line projection estimates edges. Pitch follows from the counts and edges. When a clear grid is available, likely non-grid pages are excluded for review. Check every page. Symbol grouping uses local image samples. For adjacent pages we compare exact matching strips from one to twelve squares wide, requiring at least six occupied cells and three symbol groups. We check right and down joins with equal perpendicular dimensions, up to 6,000 cells per page and 18,000 across the preview. Ambiguous matches and unsupported pages use a flagged vertical layout. The check can miss or misplace repeated motifs. Inspect the combined dimensions before creation. Advanced offers overrides in pixels and stitch counts.

Run python import_test.py chromium webkit for synthetic deletion, cancellation, restore, manual adjustment, uncertain matches and joins in both directions. Set GROVE_URL to the local test server including its trailing slash. Generated images and test backups contain synthetic data only.

## DMC core palette

New recognized charts support deliberate DMC mapping with 489 solid six-strand cotton codes. All 489 identifiers were present in the DMC US 117MC-E listing at review. This is the core set, not every product or specialty thread. The chart editor uses original, stable symbols independent of each pattern's imported image samples. Older projects retain their previous editing behavior. The DMC collection shares quantities with the existing stash and full backup.

The separate [palette data and attribution](dist/PALETTE.txt) are adapted from ChartAStitch under CC BY 4.0. The MIT license applies to the app code. See the [user guide](dist/guide.txt) for importing a list and reviewing approximations.

Run node palette_test.mjs for code and symbol uniqueness. Run python dmc_test.py chromium webkit for the collection, invalid rows, mixed legacy and new data, image hints and a synthetic 900 by 1680 no-grid portrait. GROVE_URL selects the root of the build. Use a trailing slash.

## Create pattern from photo
See [the photo walkthrough](dist/guide.txt). The local generator samples one point per stitch, groups similar colors into 5-bit RGB bins, finds nearest weighted RGB shades from the licensed DMC palette and selects a subset by frequency and squared distance from previously selected shades. Pure white is handled separately. This approximation can lose thin lines. It cannot identify physical floss from a photograph. No original photo is stored in the chart.

Run `python photo_test.py chromium webkit` alongside the other regressions. The synthetic 8 × 8 diagonal exercises transparent blanks, B5200, DMC 699, exact PNG pixels, rendered board fills and symbol contrast. A synthetic gradient exercises 100 × 150 and 500 × 500 previews and 250,000-square project storage. This photo-specific memory guard is independent of existing grid recognition. Both use the same 10,000-axis backup format.
