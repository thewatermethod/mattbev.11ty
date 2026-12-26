const path = require("node:path");
const { DateTime } = require("luxon");
const { JSDOM } = require("jsdom");
const bookSlug = require("./bookSlug");
const { AssetCache } = require("@11ty/eleventy-fetch");

const CACHE_DIRECTORY = path.join(__dirname, "..", ".cache");
const caches = new Map();

function parseShelf(html, url) {
  const dom = new JSDOM(html, { url });
  try {
    const document = dom.window.document;
    if (
      document.querySelector(
        '#challenge-form, script[src*="/cdn-cgi/challenge-platform/"]',
      ) ||
      /just a moment|attention required/i.test(document.title)
    ) {
      throw new Error(`StoryGraph returned a Cloudflare challenge for ${url}`);
    }

    // The currently-reading page also embeds a hidden .paused-books section.
    // Only .read-books contributes to the active reading snapshot.
    const isCurrentlyReading = new URL(url).pathname.startsWith("/currently-reading/");
    const shelf = isCurrentlyReading ? document.querySelector("div.read-books") : document;
    if (!shelf) {
      throw new Error(`StoryGraph currently reading markup has changed at ${url}`);
    }
    const books = new Map();
    for (const element of shelf.querySelectorAll(".book-pane-content")) {
      const title = element.querySelector(
        '.book-title-author-and-series a[href^="/books/"]',
      )?.textContent.trim();
      const author = element.querySelector(
        '.book-title-author-and-series a[href^="/authors/"]',
      )?.textContent.trim();
      if (!title || !author) {
        throw new Error(`StoryGraph book markup has changed at ${url}`);
      }
      const slug = bookSlug(title);
      books.set(slug, {
        title,
        author,
        slug,
        thumbnail: element.querySelector(".book-cover img")?.src || "",
        permalink: "currently-reading",
        date: DateTime.now().toFormat("y-MM-dd"),
        type: "book",
        tags: [],
      });
    }

    // Missing markup could mean a login page, a challenge, or a redesign.
    const count = document.querySelector(".search-results-count")?.textContent.trim() ||
      (isCurrentlyReading && document.querySelector(".page-heading")?.textContent.match(/\b\d+ books?\b/i)?.[0]);
    if (books.size === 0 && !/^0 books?$/i.test(count || "")) {
      throw new Error(`No book data found on StoryGraph at ${url}; refresh aborted`);
    }

    let nextLink = document.querySelector(
      'a[rel="next"], a[aria-label="Next"][href]',
    );
    // Pagy renders its navigation in JavaScript from base64-encoded HTML.
    const pagy = document.querySelector("nav[data-pagy]");
    if (!nextLink && pagy) {
      const [, navigation] = JSON.parse(
        Buffer.from(pagy.dataset.pagy, "base64").toString("utf8"),
      );
      nextLink = JSDOM.fragment(navigation.after || "").querySelector("a[href]");
    }
    const nextUrl = nextLink ? new URL(nextLink.getAttribute("href"), url) : null;
    const currentUrl = new URL(url);
    if (
      nextUrl &&
      (nextUrl.origin !== currentUrl.origin || nextUrl.pathname !== currentUrl.pathname)
    ) {
      throw new Error(`Unexpected StoryGraph pagination link at ${url}`);
    }
    return { books: [...books.values()], nextUrl: nextUrl?.href };
  } finally {
    dom.window.close();
  }
}

async function fetchFromStoryGraph(
  url,
  { force = false, cacheDirectory = CACHE_DIRECTORY } = {},
) {
  const shelfUrl = new URL(url);
  shelfUrl.searchParams.set("per_page", "100");
  // Version the key to discard old results that included paused books.
  const cacheKey = JSON.stringify([cacheDirectory, shelfUrl.href]);
  // Reuse instances so Eleventy Fetch sees writes during development rebuilds.
  if (!caches.has(cacheKey)) {
    caches.set(
      cacheKey,
      new AssetCache(`storygraph-http-v3:${shelfUrl.href}`, cacheDirectory),
    );
  }
  const cache = caches.get(cacheKey);
  if (!force && cache.isCacheValid("1d")) {
    return cache.getCachedValue();
  }

  const books = new Map();
  const visited = new Set();
  let nextUrl = shelfUrl.href;
  while (nextUrl) {
    if (visited.has(nextUrl)) {
      throw new Error(`StoryGraph pagination loop at ${nextUrl}`);
    }
    visited.add(nextUrl);
    console.log(`Fetching StoryGraph: ${nextUrl}`);
    const response = await fetch(nextUrl, { signal: AbortSignal.timeout(30_000) });
    if (response.headers.get("cf-mitigated") === "challenge") {
      throw new Error(`StoryGraph returned a Cloudflare challenge for ${nextUrl}`);
    }
    if (!response.ok) {
      throw new Error(`StoryGraph request failed (${response.status}) at ${nextUrl}`);
    }
    const shelf = parseShelf(await response.text(), nextUrl);
    for (const book of shelf.books) {
      books.set(book.slug, book);
    }
    nextUrl = shelf.nextUrl;
  }

  const result = [...books.values()];
  // Only cache a complete, validated shelf; errors must never become empty data.
  await cache.save(result, "json");
  return result;
}

async function fetchCurrentlyReading(options) {
  return fetchFromStoryGraph(
    "https://app.thestorygraph.com/currently-reading/thewatermethod",
    options,
  );
}

async function refreshBookshelf(options) {
  return fetchFromStoryGraph(
    "https://app.thestorygraph.com/books-read/thewatermethod",
    options,
  );
}

module.exports = { fetchFromStoryGraph, fetchCurrentlyReading, refreshBookshelf };
