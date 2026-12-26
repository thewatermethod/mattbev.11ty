[![Netlify Status](https://api.netlify.com/api/v1/badges/adc3a241-39e6-41ee-a912-8bfa0ae9a953/deploy-status)](https://app.netlify.com/projects/mattbev/deploys)

This is maybe version 4? Now using Eleventy.

For more info, [visit the site](https://www.mattbev.com/about-this-site).

Refresh books from the public StoryGraph shelf with `npm run refresh-books`.
Preview new entries without writing book files with `npm run refresh-books -- --dry-run`.
The command fetches fresh data, follows pagination, and reports blocked requests as errors.
New filenames omit punctuation; the full title is preserved in YAML. Existing
filenames are recognized without renaming them.
New entries use today's date, so review historical books before importing a backlog.

Refresh the currently reading list with `npm run refresh-currently-reading`.
This always fetches fresh data, bypasses `SKIP_STORYGRAPH`, updates
`data/currently-reading.json`, and exits with an error if the fetch fails.
Only the active `.read-books` section is imported; paused books are excluded.
Commit snapshot changes to update the deployed currently reading list.
Netlify builds use the committed snapshot via `SKIP_STORYGRAPH=true`.
Local Eleventy builds refresh it only when that setting is disabled, and may
reuse a fetch cached for one day.

Run the StoryGraph regression tests with `npm run test:books`.
