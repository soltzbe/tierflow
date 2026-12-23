# TierFlow

TierFlow imports public TierMaker template links into a streamlined ranking interface.

## Ranking and discovery

Every new import starts with S, A, B, C, D, F. The existing tier editor can still rename, recolor, add, or remove tiers. Source tier labels are not used. Imported image names are formatted locally: extensions and clearly delimited upload timestamps are removed, separators and camel case are spaced, and recognizable joined English words and common typos are repaired. Use **Edit name** on the current item to correct an uncertain or opaque filename; the actual source URL and original filename are retained. The local word list is derived from the installed SCOWL/Hunspell English lexicon; see `assets/english-words-LICENSE.txt`. No external NLP or AI service is required.

- The paste-a-link importer remains at the top.
- Search the small, manually curated library. The default item range is **15–75**; both values are editable. Clear the maximum for no upper limit.
- **TierMaker search** opens TierMaker's real search in a new tab using the current keyword. In that tab, select/copy the result cards or page, then return to TierFlow, click **Paste search results**, and paste. TierFlow reads the copied HTML locally, keeps eligible cards with known item counts, and presents them as selectable templates. Browser clipboard formats vary; if no cards can be read, use the original URL importer.
- Filter by category and item count; sort by recommended order, largest, smallest, or title. Duplicates are grouped within the active range. Pasted results are temporary and are not uploaded or saved.
- Select an eligible template to load it using the original importer.

## In-page web search

TierFlow supports general keyword search through Google's supported Programmable Search Element, without crawling TierMaker's pages for search results. The site owner needs to create a site-specific engine (not an API key):
1. Open https://programmablesearchengine.google.com/controlpanel/create.
2. Name it TierFlow Search, scope it to `tiermaker.com/create/*`, disable image search, and enable SafeSearch.
3. Copy the public Search Engine ID from its Overview.
4. Set `window.TIERFLOW_SEARCH_ENGINE_ID` in `search-config.js` to that ID and publish the change, or enter it in Web search settings on the site for this browser only.

Search web or Enter submits the current query. Results must link to TierMaker template pages and are screened using title/URL keywords, normalized title grouping, template ID deduplication, and English title heuristics. Google may not index every template and normally does not provide item counts. When the count is unknown, selecting Check count & open validates the imported image count against the active 15–75 (or custom) range before opening the board. The manual URL importer is unrestricted. Category filtering hides web results with unknown categories if a specific category is selected.

Until the Search Engine ID is set, Search filtered web opens a SafeSearch-enabled web query in a new tab. No secret key, paid plan, or automatic TierMaker scraper is enabled.

## Catalog maintenance

`catalog.json` contains manually curated template links and observed item counts. The library is not a complete TierMaker search index. Direct, automatic site-wide discovery requires a permitted search integration. TierMaker's [Terms of Use](https://tiermaker.com/guidelines/terms-of-use/) restrict automated collection, so we paused the existing periodic crawler. Its workflow is manual-only and guarded by the repository variable `TIERMAKER_CATALOG_AUTHORIZED=true`; enable this only after obtaining appropriate permission.

## Filtering limitations

Title/category screening excludes obvious anime, waifu, NSFW and non-English markers. It is heuristic and does not assess every image, reliably detect every language, or identify all visually identical templates. Pasted cards without displayed item counts are skipped. The source pages remain on TierMaker.

## Tests

Run `node --test tests/discovery.test.js`, `node --check app.js`, and `python -m json.tool catalog.json`.

The original ranker, tier editor, drag-and-drop ranking, undo, shuffle, and PNG export remain part of the app.
