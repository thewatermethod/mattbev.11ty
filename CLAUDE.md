# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Personal website for Matt Bevilacqua (mattbev.com) built with Eleventy v3. Deployed to Netlify.

## Commands

- `npm run build` - Build the site (outputs to `_site/`)
- `npm run serve` or `npm start` - Build and serve locally with hot reload
- `npm run dev` - Run with Netlify Dev (includes serverless functions)
- `npm run maker "Post Title"` - Create a new blog post in `posts/`
- `npm run refresh-books` - Scrape StoryGraph for books read and create markdown files for new ones
- `npm run refresh-currently-reading` - Force a fresh StoryGraph fetch and update the currently reading snapshot, regardless of `SKIP_STORYGRAPH`

## Architecture

### Eleventy Configuration (`.eleventy.js`)

- Uses Nunjucks as the template engine for markdown and HTML
- Custom collections: `posts`, `booksByYear`, `currentlyReading`, `currentProjects`, `tagList`
- Custom filters: `readableDate`, `htmlDateString`, `year`, `head`, `min`, `filterTagList`
- Plugins: RSS feed, YouTube embed
- Image shortcode using `@11ty/eleventy-img`

### Content Structure

- `posts/` - Blog posts (markdown with frontmatter)
- `books/` - Book entries scraped from StoryGraph
- `projects/` - Project pages
- `songs/` - Month of songs content
- `delicious/` - Legacy bookmarks imported from Delicious

### Data Flow

- `_data/metadata.json` - Site metadata (title, author, URLs)
- `_data/posts.js` - Custom posts data file
- `_data/currentlyReading.js` - Fetches currently reading books

### External Integrations

- **StoryGraph**: `lib/storyGraph.js` fetches public shelf HTML directly (currently reading + books read), follows pagination, and caches validated JSON for one day. Currently reading is limited to `.read-books`, excluding the hidden `.paused-books` section. `npm run refresh-books` always fetches fresh data and fails on blocked/unrecognized pages. Local builds fall back to `data/currently-reading.json` if a fetch fails.
- **Netlify Functions**: Located in `netlify/functions/` (includes Mastodon integration)

### Build Notes

- Netlify build sets `SKIP_STORYGRAPH=true` to read `data/currently-reading.json` without StoryGraph scraping; local builds can also skip via this setting. Use `npm run refresh-currently-reading` to explicitly refresh the tracked snapshot without cache or fallback.
- Node 22 required (see `netlify.toml`)
- Playwright browsers install on `postinstall`
