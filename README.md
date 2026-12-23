# TierFlow

TierFlow imports public TierMaker template links into a streamlined ranking interface.

## Template discovery

- The paste-a-link importer remains at the top.
- Search the small, manually curated library. The default item range is **15–75**; both values are editable. Clear the maximum for no upper limit.
- **Search all of TierMaker** opens TierMaker's real search in a new tab using the current keyword. In that tab, select/copy the result cards or page, then return to TierFlow, click **Paste search results**, and paste. TierFlow reads the copied HTML locally, keeps eligible cards with known item counts, and presents them as selectable templates. Browser clipboard formats vary; if no cards can be read, use the original URL importer.
- Filter by category and item count; sort by recommended order, largest, smallest, or title. Duplicates are grouped within the active range. Pasted results are temporary and are not uploaded or saved.
- Select an eligible template to load it using the original importer.

## Catalog maintenance

`catalog.json` contains manually curated template links and observed item counts. The library is not a complete TierMaker search index. Direct, automatic site-wide discovery requires a permitted search integration. TierMaker's [Terms of Use](https://tiermaker.com/guidelines/terms-of-use/) restrict automated collection, so we paused the existing periodic crawler. Its workflow is manual-only and guarded by the repository variable `TIERMAKER_CATALOG_AUTHORIZED=true`; enable this only after obtaining appropriate permission.

## Filtering limitations

Title/category screening excludes obvious anime, waifu, NSFW and non-English markers. It is heuristic and does not assess every image, reliably detect every language, or identify all visually identical templates. Pasted cards without displayed item counts are skipped. The source pages remain on TierMaker.

## Tests

Run `node --test tests/discovery.test.js`, `node --check app.js`, and `python -m json.tool catalog.json`.

The original ranker, tier editor, drag-and-drop ranking, undo, shuffle, and PNG export remain part of the app.
