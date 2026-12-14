# Overwatch Skins Manager

A web app to browse Overwatch heroes and skins, wishlist the ones you want, compare them, and track the ones you own.

## Features

- Browse heroes and all skins, with search
- Mark skins as **Favorites** (wishlist) or **Owned**
- Edit skin categories (overrides saved locally)
- Export images as a ZIP and manage the skin database from the Options page

## Data and privacy

- Your favorites, owned skins and category overrides are stored only in your browser (`localStorage`). Nothing is sent to a server.
- Hero info comes from the public [OverFast API](https://overfast-api.tekrop.fr/).
- Skin data (`src/data/skins.json`) was scraped from the Overwatch Fandom wiki with `src/data/scrape.js`. Skin images are loaded from the wiki's CDN. Overwatch and its content belong to Blizzard Entertainment; this is an unofficial fan project.

## Run locally

```
npm install
npm run dev
```

Opens on http://localhost:3000. No API keys are needed.

Originally prototyped in Google AI Studio.
