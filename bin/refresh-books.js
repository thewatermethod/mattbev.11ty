const fs = require("node:fs");
const { DateTime } = require("luxon");
const storyGraph = require("../lib/storyGraph");
const newBook = require("./new-book");
const bookSlug = require("../lib/bookSlug");

async function getCurrentBookshelf() {
  const books = await fs.promises.readdir("./books");
  const shelf = new Set();
  const titles = books
    .filter((book) => book.endsWith(".md"))
    // Recognize older filenames that retained colons and other punctuation.
    .map((book) => bookSlug(book.slice(0, -3)));
  for (const title of titles) {
    shelf.add(title);
  }
  return shelf;
}

async function main({ dryRun = false } = {}) {
  const newBooks = await storyGraph.refreshBookshelf({ force: true });

  const date = DateTime.now().toFormat("y-MM-dd");

  const currentShelf = await getCurrentBookshelf();

  const created = [];
  for (const book of newBooks) {
    if (!currentShelf.has(book.slug)) {
      if (dryRun) {
        console.log(`Would add "${book.title}" by ${book.author}`);
        created.push(book.slug);
        continue;
      }
      // params: title, author, date in YYYY-MM-DD format
      const slug = await newBook(book.title, book.author, date);
      created.push(slug);
    }
  }

  return created;
}

if (require.main === module) {
  const dryRun = process.argv.includes("--dry-run");
  main({ dryRun })
    .then((created) => {
      if (created.length > 0) {
        console.log(
          `\n${dryRun ? "Would create" : "Created"} ${created.length} new book(s)`,
        );
        // Output file paths for use by callers (e.g. pre-commit hook)
        for (const slug of created) {
          console.log(`books/${slug}.md`);
        }
      } else {
        console.log("No new books to add");
      }
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = main;
