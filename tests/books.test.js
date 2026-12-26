const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const matter = require("gray-matter");
const bookSlug = require("../lib/bookSlug");
const newBook = require("../bin/new-book");
const refreshBooks = require("../bin/refresh-books");
const storyGraph = require("../lib/storyGraph");

async function inTemporaryBookshelf(t) {
  const previousCwd = process.cwd();
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "books-test-"));
  t.after(async () => {
    process.chdir(previousCwd);
    await fs.rm(directory, { recursive: true, force: true });
  });
  await fs.mkdir(path.join(directory, "books"));
  process.chdir(directory);
}

test("writes a safe filename while preserving punctuation and escapes in YAML", async (t) => {
  await inTemporaryBookshelf(t);
  const title = 'A Book: The "Other" Volume \\ Notes';
  const author = 'An "Author": A\\B';
  const slug = await newBook(title, author, "2026-12-26");
  assert.equal(slug, "a-book-the-other-volume-notes");
  const { data } = matter(await fs.readFile(`books/${slug}.md`, "utf8"));
  assert.equal(data.title, title);
  assert.equal(data.author, author);
  assert.equal(data.date.toISOString().slice(0, 10), "2026-12-26");
});

test("refresh recognizes legacy filenames and previews the same slug it writes", async (t) => {
  await inTemporaryBookshelf(t);
  const legacyFile = "books/a-book:-the-subtitle.md";
  const contents = '---\ntitle: "A Book: The Subtitle"\nauthor: "An Author"\ndate: 2020-01-01\n---\n';
  await fs.writeFile(legacyFile, contents);
  const books = [
    { title: "A Book: The Subtitle", author: "An Author" },
    { title: 'Another Book: "A Volume"', author: "Another Author" },
  ].map(book => ({ ...book, slug: bookSlug(book.title) }));
  t.mock.method(storyGraph, "refreshBookshelf", async () => books);

  assert.deepEqual(await refreshBooks({ dryRun: true }), ["another-book-a-volume"]);
  assert.deepEqual(await fs.readdir("books"), ["a-book:-the-subtitle.md"]);
  assert.deepEqual(await refreshBooks(), ["another-book-a-volume"]);
  assert.deepEqual((await fs.readdir("books")).sort(), [
    "a-book:-the-subtitle.md", "another-book-a-volume.md",
  ]);
  assert.equal(await fs.readFile(legacyFile, "utf8"), contents);
  assert.deepEqual(await refreshBooks(), []);
});

test("rejects titles that would produce an empty filename", async () => {
  await assert.rejects(newBook(":?!", "An Author", "2026-12-26"), /Cannot generate a book filename/);
});

test("currently reading still recognizes legacy filenames with punctuation", async (t) => {
  const previous = process.env.SKIP_STORYGRAPH;
  delete process.env.SKIP_STORYGRAPH;
  t.after(() => {
    if (previous === undefined) delete process.env.SKIP_STORYGRAPH;
    else process.env.SKIP_STORYGRAPH = previous;
  });
  const books = [{ title: "A Book: The Subtitle", slug: "a-book-the-subtitle" }];
  t.mock.method(storyGraph, "fetchCurrentlyReading", async () => books);
  t.mock.method(fs, "readdir", async () => ["a-book:-the-subtitle.md"]);
  t.mock.method(fs, "readFile", async (file) => {
    if (String(file).endsWith("currently-reading.json")) return `${JSON.stringify(books, null, 2)}\n`;
    return '---\ntitle: "A Book: The Subtitle"\ncurrentlyReading: true\n---\n';
  });
  const writeMock = t.mock.method(fs, "writeFile", async () => {
    assert.fail("A matching book must not be marked as finished");
  });
  assert.deepEqual(await require("../_data/currentlyReading")(), books);
  assert.equal(writeMock.mock.callCount(), 0);
});

test("explicit currently reading refresh bypasses skip settings and forces a fresh fetch", async (t) => {
  const previous = process.env.SKIP_STORYGRAPH;
  process.env.SKIP_STORYGRAPH = "true";
  t.after(() => {
    if (previous === undefined) delete process.env.SKIP_STORYGRAPH;
    else process.env.SKIP_STORYGRAPH = previous;
  });
  const books = [{ title: "The Current Book", author: "An Author", slug: "the-current-book" }];
  const fetchMock = t.mock.method(storyGraph, "fetchCurrentlyReading", async () => books);
  t.mock.method(fs, "readdir", async () => []);
  t.mock.method(fs, "readFile", async () => '[{"title":"An Old Book"}]\n');
  const writeMock = t.mock.method(fs, "writeFile", async () => {});

  const { refreshCurrentlyReading } = require("../lib/currentlyReading");
  assert.deepEqual(await refreshCurrentlyReading({ force: true }), books);
  assert.deepEqual(fetchMock.mock.calls[0].arguments, [{ force: true }]);
  assert.equal(writeMock.mock.callCount(), 1);
  assert.equal(path.basename(writeMock.mock.calls[0].arguments[0]), "currently-reading.json");
  assert.deepEqual(JSON.parse(writeMock.mock.calls[0].arguments[1]), books);
});

test("explicit currently reading refresh fails without overwriting saved data", async (t) => {
  t.mock.method(storyGraph, "fetchCurrentlyReading", async () => {
    throw new Error("Cloudflare challenge");
  });
  const writeMock = t.mock.method(fs, "writeFile", async () => {
    assert.fail("Failed fetch must leave the snapshot and book files untouched");
  });
  const { refreshCurrentlyReading } = require("../lib/currentlyReading");
  await assert.rejects(refreshCurrentlyReading({ force: true }), /Cloudflare challenge/);
  assert.equal(writeMock.mock.callCount(), 0);
});

test("a validated empty currently reading shelf clears the old snapshot", async (t) => {
  t.mock.method(storyGraph, "fetchCurrentlyReading", async () => []);
  t.mock.method(fs, "readdir", async () => []);
  t.mock.method(fs, "readFile", async () => '[{"title":"An Old Book"}]\n');
  const writeMock = t.mock.method(fs, "writeFile", async () => {});
  const { refreshCurrentlyReading } = require("../lib/currentlyReading");
  assert.deepEqual(await refreshCurrentlyReading({ force: true }), []);
  assert.equal(writeMock.mock.callCount(), 1);
  assert.equal(writeMock.mock.calls[0].arguments[1], "[]\n");
});
