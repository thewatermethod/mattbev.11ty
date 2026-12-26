const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const storyGraph = require("../lib/storyGraph");

const URL = "https://app.thestorygraph.com/books-read/test-reader";
const book = (title = "A Book: &amp; More", author = "An Author") => `
  <div class="book-pane-content">
    <div class="book-cover"><img src="https://example.com/cover.jpg"></div>
    <div class="book-title-author-and-series">
      <a href="/books/a-book">${title}</a>
      <a href="/authors/an-author">${author}</a>
    </div>
  </div>`;
const pagination = (after) => {
  const data = Buffer.from(JSON.stringify(["nav", { after }, {}, null])).toString("base64");
  return `<nav data-pagy="${data}"></nav>`;
};

async function setup(t, responses) {
  const cacheDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "storygraph-test-"));
  t.after(() => fs.rm(cacheDirectory, { recursive: true, force: true }));
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    assert.ok(responses.length, "Unexpected extra request");
    return responses.shift();
  });
  return { options: { cacheDirectory }, fetchMock };
}

test("fetches all pages, deduplicates desktop/mobile books, and caches JSON", async (t) => {
  const { options, fetchMock } = await setup(t, [
    new Response(book() + book() + pagination('<a href="?per_page=100&amp;page=2" aria-label="Next">Next</a>')),
    new Response(book("Second Book") + pagination('<a aria-disabled="true">Next</a>')),
  ]);
  const books = await storyGraph.fetchFromStoryGraph(URL, options);
  assert.deepEqual(books.map(({ title }) => title), ["A Book: & More", "Second Book"]);
  assert.equal(books[0].slug, "a-book-and-more");
  assert.equal(books[0].author, "An Author");
  assert.equal(books[0].thumbnail, "https://example.com/cover.jpg");
  assert.equal(fetchMock.mock.calls[0].arguments[0], `${URL}?per_page=100`);
  assert.equal(fetchMock.mock.calls[1].arguments[0], `${URL}?per_page=100&page=2`);
  assert.deepEqual(await storyGraph.fetchFromStoryGraph(URL, options), books);
  assert.equal(fetchMock.mock.callCount(), 2);
});

test("force refresh fetches fresh data and preserves the last good cache on failure", async (t) => {
  const { options, fetchMock } = await setup(t, [
    new Response(book()),
    new Response(book("New Book")),
    new Response("challenge", { status: 403, headers: { "cf-mitigated": "challenge" } }),
  ]);
  await storyGraph.fetchFromStoryGraph(URL, options);
  const updated = await storyGraph.fetchFromStoryGraph(URL, { ...options, force: true });
  assert.equal(updated[0].title, "New Book");
  await assert.rejects(
    storyGraph.fetchFromStoryGraph(URL, { ...options, force: true }),
    /Cloudflare challenge/,
  );
  assert.deepEqual(await storyGraph.fetchFromStoryGraph(URL, options), updated);
  assert.equal(fetchMock.mock.callCount(), 3);
});

for (const [name, response, message] of [
  ["Cloudflare HTML with status 200", () => new Response('<title>Just a moment...</title>'), /Cloudflare challenge/],
  ["HTTP failure", () => new Response("unavailable", { status: 503 }), /request failed \(503\)/],
  ["login or changed markup", () => new Response('<title>Sign in</title>'), /No book data/],
  ["incomplete book markup", () => new Response(book("A Book", "")), /markup has changed/],
  ["pagination loop", () => new Response(book() + '<a rel="next" href="?per_page=100">Next</a>'), /pagination loop/],
  ["unexpected pagination host", () => new Response(book() + '<a rel="next" href="https://example.com">Next</a>'), /Unexpected StoryGraph pagination/],
]) {
  test(`rejects ${name} without caching empty or partial results`, async (t) => {
    const { options } = await setup(t, [response(), new Response(book())]);
    await assert.rejects(storyGraph.fetchFromStoryGraph(URL, options), message);
    assert.equal((await storyGraph.fetchFromStoryGraph(URL, options)).length, 1);
  });
}

test("accepts an explicitly empty shelf", async (t) => {
  const { options } = await setup(t, [new Response('<p class="search-results-count">0 books</p>')]);
  assert.deepEqual(await storyGraph.fetchFromStoryGraph(URL, options), []);
});

test("currently reading falls back to its saved snapshot when fetching fails", async (t) => {
  const previous = process.env.SKIP_STORYGRAPH;
  delete process.env.SKIP_STORYGRAPH;
  t.after(() => {
    if (previous === undefined) delete process.env.SKIP_STORYGRAPH;
    else process.env.SKIP_STORYGRAPH = previous;
  });
  t.mock.method(storyGraph, "fetchCurrentlyReading", async () => { throw new Error("Cloudflare challenge"); });
  t.mock.method(console, "warn", () => {});
  const writeMock = t.mock.method(require("node:fs").promises, "writeFile", async () => {
    assert.fail("A failed refresh must not write book files or the snapshot");
  });
  const expected = JSON.parse(await fs.readFile(path.join(__dirname, "../data/currently-reading.json"), "utf8"));
  assert.deepEqual(await require("../_data/currentlyReading")(), expected);
  assert.equal(writeMock.mock.callCount(), 0);
});

test("currently reading excludes paused books and deduplicates active covers", async (t) => {
  const { options, fetchMock } = await setup(t, [new Response(`
    <h4 class="page-heading">A reader's current reads <span>1 book</span></h4>
    <div class="read-books">${book("The Current Book")}${book("The Current Book")}</div>
    <div class="paused-books hidden">${book("A Paused Book")}${book("Another Paused Book")}</div>
  `)]);
  const books = await storyGraph.fetchCurrentlyReading(options);
  assert.deepEqual(books.map(book => book.title), ["The Current Book"]);
  assert.deepEqual(await storyGraph.fetchCurrentlyReading(options), books);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("currently reading accepts an explicitly empty active shelf with paused books", async (t) => {
  const { options } = await setup(t, [new Response(`
    <h4 class="page-heading">A reader's current reads <span>0 books</span></h4>
    <div class="read-books"></div>
    <div class="paused-books hidden">${book("A Paused Book")}</div>
  `)]);
  assert.deepEqual(await storyGraph.fetchCurrentlyReading(options), []);
});

test("currently reading rejects a missing active section instead of importing paused books", async (t) => {
  const { options } = await setup(t, [new Response(`<div class="paused-books">${book()}</div>`)]);
  await assert.rejects(storyGraph.fetchCurrentlyReading(options), /currently reading markup has changed/);
});
