const fs = require("node:fs");
const path = require("node:path");
const bookSlug = require("./bookSlug");

const BOOKS_DIR = path.join(__dirname, "..", "books");
const SNAPSHOT_PATH = path.join(__dirname, "..", "data", "currently-reading.json");

async function readSnapshot() {
  return JSON.parse(await fs.promises.readFile(SNAPSHOT_PATH, "utf8"));
}

// Mark any book flagged as currently reading that StoryGraph no longer
// returns as read.
async function markFinishedBooksAsRead(currentlyReading) {
  const readingSlugs = new Set(currentlyReading.map((book) => bookSlug(book.slug)));
  const files = await fs.promises.readdir(BOOKS_DIR);

  for (const file of files.filter((file) => file.endsWith(".md"))) {
    const slug = bookSlug(file.slice(0, -3));
    if (readingSlugs.has(slug)) {
      continue;
    }

    const filePath = path.join(BOOKS_DIR, file);
    const contents = await fs.promises.readFile(filePath, "utf8");
    if (!/^currentlyReading:\s*true\s*$/m.test(contents)) {
      continue;
    }

    await fs.promises.writeFile(
      filePath,
      contents.replace(
        /^currentlyReading:\s*true\s*$/m,
        "currentlyReading: false",
      ),
    );
    console.log(`Marked ${file} as read`);
  }
}

async function refreshCurrentlyReading({ force = false } = {}) {
  const { fetchCurrentlyReading } = require("./storyGraph");
  // The fetcher validates pages and throws on blocked or unrecognized results.
  // An explicitly empty shelf is valid and should clear an outdated snapshot.
  const books = await fetchCurrentlyReading({ force });
  await markFinishedBooksAsRead(books);
  const snapshot = `${JSON.stringify(books, null, 2)}\n`;
  const previousSnapshot = await fs.promises.readFile(SNAPSHOT_PATH, "utf8")
    .catch((error) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
  // Avoid triggering development watchers when the snapshot hasn't changed.
  if (snapshot !== previousSnapshot) {
    await fs.promises.writeFile(SNAPSHOT_PATH, snapshot);
  }
  return books;
}

module.exports = { readSnapshot, refreshCurrentlyReading };
