# Criterion Collection for Stremio

An **unofficial** [Stremio](https://www.stremio.com/) catalog addon that adds a
**daily mix of the Criterion Collection's most popular films right now** to your home screen,
filterable by genre. Not affiliated with The Criterion Collection.

It is a fully static addon: plain JSON files served by GitHub Pages, refreshed once a day by a
GitHub Actions job. There is no server.

## Install

Open **https://kendall-lang.github.io/criterion-stremio/** and click *Install*, or paste
this URL into Stremio's addon search box:

```
https://kendall-lang.github.io/criterion-stremio/manifest.json
```

The addon only provides the catalog. Streams come from whatever other addons you have installed.

## How it works

Every day at 06:17 UTC, `.github/workflows/daily.yml`:

1. **Gets the whole Collection** (~1,700 films) from [Wikidata](https://www.wikidata.org/): every
   film with a Criterion spine number (P12279) or criterion.com film ID (P9584), with its IMDb ID.
2. **Ranks it by current popularity** using [TMDB](https://www.themoviedb.org/)'s daily
   popularity score, and keeps the top 300 in `data/pool.json`.
3. **Builds today's mix**: the 300 are shuffled with a date-seeded, popularity-weighted
   shuffle, so popular films tend to sit near the front but the row changes every day.
   Stremio shows 100 per page and loads the rest as you scroll.
4. Commits `data/pool.json` and `docs/`, and GitHub Pages publishes them.

If TMDB or Wikidata is down, the job keeps yesterday's pool and still re-mixes.

| Path | What it is |
| --- | --- |
| `data/manifest.json` | Addon manifest (name, version, genre list) |
| `data/pool.json` | Today's 300 most popular Criterion films (generated) |
| `data/include.json` / `data/exclude.json` | IMDb IDs to add to or remove from the Collection list by hand |
| `scripts/update.js` | Wikidata + TMDB → `data/pool.json` (needs a TMDB token) |
| `scripts/build.js` | `data/pool.json` → today's mix in `docs/` |
| `docs/` | What GitHub Pages serves (generated) |

### Setup: TMDB token

The daily job needs a free TMDB **API Read Access Token** (themoviedb.org → Settings → API).
Add it to the repo under **Settings → Secrets and variables → Actions → New repository secret**,
named `TMDB_TOKEN`. To run it immediately: **Actions → Daily mix → Run workflow**.

### Running locally

```
TMDB_TOKEN=... npm run update   # refresh data/pool.json
npm run build                   # build today's mix (MIX_DATE=2026-12-25 to preview another day)
npm run serve                   # then install http://127.0.0.1:7000/manifest.json in Stremio
```

## Hosting

GitHub Pages: **Settings → Pages → Deploy from a branch → `main` / `/docs`**.

## License

Code: MIT. The Collection list comes from Wikidata (CC0). Popularity and descriptions come from
TMDB; this product uses the TMDB API but is not endorsed or certified by TMDB. Artwork comes from
metahub.space. "Criterion" and
"The Criterion Collection" are trademarks of their owner; this project is not endorsed by them.
