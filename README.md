# TierFlow

TierFlow imports public TierMaker template links into a streamlined ranking interface.

## Ranking and discovery

Every new import starts with S, A, B, C, D, F. The tier editor keeps a draft of renamed, recolored, added, or removed tiers until Done; closing it discards unsaved changes. On narrow screens, the voting panel sits above the board. Source tier labels are not used. Imported image names are formatted locally: extensions and clearly delimited upload timestamps are removed, separators and camel case are spaced, and recognizable joined English words and common typos are repaired. The actual source URL and original filename are retained; automatically generated display names are approximate. The local word list is derived from the installed SCOWL/Hunspell English lexicon; see `assets/english-words-LICENSE.txt`. No external NLP or AI service is required.

- The paste-a-link importer remains at the top.
- On the homepage, curated suggestions rotate on page load or **More suggestions**. Completed templates and recent suggestions are remembered locally in the same browser so new choices take priority. The default item range is **15–75**; both values are editable. Clear the maximum for no upper limit.
- **TierMaker search** opens TierMaker's real search in a new tab using the current keyword. In that tab, select/copy the result cards or page, then return to TierFlow, click **Paste search results**, and paste. TierFlow reads the copied HTML locally, keeps eligible cards with known item counts, and presents them as selectable templates. Browser clipboard formats vary; if no cards can be read, use the original URL importer.
- Filter by category and item count; sort by recommended order, largest, smallest, or title. Duplicates are grouped within the active range. Pasted results are temporary and are not uploaded or saved.
- Select an eligible template to load it using the original importer.

## In-page web search

TierFlow supports general keyword search through Google's supported Programmable Search Element, without crawling TierMaker's pages for search results. The site owner needs to create a site-specific engine (not an API key):
1. Open https://programmablesearchengine.google.com/controlpanel/create.
2. Name it TierFlow Search, scope it to `tiermaker.com/create/*`, disable image search, and enable SafeSearch.
3. Copy the public Search Engine ID from its Overview.
4. Set `window.TIERFLOW_SEARCH_ENGINE_ID` in `search-config.js` to that ID and publish the change, or enter it in Web search settings on the site for this browser only.

Once connected, typing a keyword automatically searches the indexed template pages; Search templates or Enter also submits it. Results must be genuine TierMaker create pages, match the search keywords, and have a count explicitly present in the indexed page text (e.g. the published "This template has 40 images" sentence) or a known catalog count. Results without a count, outside the selected range, or with excluded topics/gibberish titles are hidden. Counts are checked again against the actual imported images when opening the template. This uses public indexed results, not an exhaustive or live TierMaker database; some pages are not indexed or have snippets without counts. Category filtering uses known or indexed category labels, and title/NSFW/language checks are heuristic.

Until the Search Engine ID is set, the primary action opens connection settings, and the rotating curated suggestions remain available. External TierMaker search and pasted search cards remain available without a key.

## Catalog maintenance

`catalog.json` contains manually curated template links and observed item counts. The library is not a complete TierMaker search index. Direct, automatic site-wide discovery requires a permitted search integration. TierMaker's [Terms of Use](https://tiermaker.com/guidelines/terms-of-use/) restrict automated collection, so we paused the existing periodic crawler. Its workflow is manual-only and guarded by the repository variable `TIERMAKER_CATALOG_AUTHORIZED=true`; enable this only after obtaining appropriate permission.

## Filtering limitations

Title/category screening excludes obvious anime, waifu, NSFW and non-English markers. It is heuristic and does not assess every image, reliably detect every language, or identify all visually identical templates. Pasted cards without displayed item counts are skipped. The source pages remain on TierMaker.

## Tests

Run `node --test tests/discovery.test.js`, `node --check app.js`, and `python -m json.tool catalog.json`.

The original ranker, tier editor, drag-and-drop ranking, undo, shuffle, and PNG export remain part of the app.
