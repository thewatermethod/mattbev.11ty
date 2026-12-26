---
title: Some miscellany and site updates
date: 2026-12-15
tags: [meta, for fun]
summary: A recap of recent updates to this site
eleventyExcludeFromCollections: false
---
Well, we are really and truly living in the era of completing projects. Having embraced AI at work like I think most software engineers, I have been hesitant to use it for personal projects lest it rob my of the job of _doing things_.

Still, even in more of an advisory capacity, I have been allowing it to finish and refine some longstanding personal projects related to this, my personal website. I'll note the involvement of Claude & Co per each feature.

## del.icio.us clone

This has been present on my site in some capacity for a long time. I had even made a hidden layout that was meant to ape old del.icio.us, an old favorite web destination of mine. Claude finished it in one-shot. <a href="{{ '/delicious/' | url }}">It's now up and public</a>.

## Tumblr

Tumblr, now owned by Automattic, has been suffering a slow death for over a decade. I don't really have anything on there that I care deeply about as far as personal writing. I've always kind of used it as an evolving mood-board. I wrote a script to scrape my tumblr API key, put the images in Cloudflare, save the posts here (hidden by default). The script worked. AI involvement: making the script work much better, with retry logic, place saving, etc. I'll be integrating the tumblr posts gradually into this blog. I've largely stopped posting on Tumblr so I didn't need it to be persistent.

## Theme switching

I just wrote this, although it probably says something about me that I had Claude commit and make the PR. Probably, so I could be doing two other things at the same time. Going to start hand rolling a theme for 2027, probably with very minimal AI involvement if any because despite being what no one would describe as a designer, I enjoy the creative part.

## Recipes

Claude & friends handled this basically themselves. My girlfriend moved in and wanted to digitize her recipe cards. I took pictures and told Claude what to do. Did some follow up prompting to get things exactly right.

## Style updates

I removed the emoji indicators because even though I've had them for years, they scream AI design choice, and I do want this to be a human-looking website, clumsy and weird though it is.

## Bookshelf

Storygraph seems to be blocking playwright, which was how the books got updated, so I am rethinking those automations. I really hate updating two places, but I'm not sure what I can do there until they get an API (which I don't think is even on their roadmap at the moment).
