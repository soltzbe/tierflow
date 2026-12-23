# TierFlow

TierFlow imports public TierMaker templates and provides a streamlined ranking interface.

## Template discovery

The homepage includes both the original paste-a-link importer and a searchable template catalogue.

- Default item range: **15–75** (both fields are editable; clear the maximum for no upper limit).
- Search by template title.
- Filter by TierMaker category.
- Sort by recommended order, largest, smallest, or title.
- Select a template to pass its URL to the existing importer.

## Catalog refresh

`scripts/build_catalog.py` reads TierMaker's public category pages and writes `catalog.json`.
The GitHub Actions workflow in `.github/workflows/refresh-catalog.yml` refreshes it twice daily and can also be run manually from the Actions tab.

The collector:
- Reads publicly available category pages and their pagination.
- Uses the item counts displayed by TierMaker.
- Excludes categories and titles with obvious anime, waifu, NSFW, or non-English markers.
- Groups exact and very similar titles, keeping the larger version.
- Stores metadata only; template images remain hosted by TierMaker.

## Filtering limitations

TierMaker says public templates are moderated, but the crawler's language and content screening is heuristic. It does not inspect every image for explicit content or determine language from every image. Review the catalog and report unsuitable templates to TierMaker. Duplicate detection is based on title similarity, not visual comparison of every image.

## Existing importer

The original top-bar URL importer, ranking workflow, tier editor, drag-and-drop ranking, undo, shuffle, and PNG export remain part of the app.
