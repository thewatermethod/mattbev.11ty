const { refreshCurrentlyReading } = require("../lib/currentlyReading");

// An explicit refresh bypasses both the build's skip setting and the fetch cache.
refreshCurrentlyReading({ force: true })
  .then((books) => {
    console.log(`Updated data/currently-reading.json (${books.length} book(s))`);
    for (const book of books) {
      console.log(`- ${book.title} by ${book.author}`);
    }
  })
  .catch((error) => {
    console.error(`Could not refresh currently reading: ${error.message}`);
    process.exitCode = 1;
  });
