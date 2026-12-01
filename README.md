# Criterion Collection for Stremio

A row of Criterion Collection films on your [Stremio](https://www.stremio.com/) home screen.
**It changes every day:** a fresh mix of the Collection's most popular films right now,
from crowd favourites to titles you've never heard of. Filter it by genre, scroll for more.

Unofficial. Not affiliated with The Criterion Collection.

## Install

**[Install it here](https://kendall-lang.github.io/criterion-stremio/)**, or paste this into
Stremio's addon search box:

```
https://kendall-lang.github.io/criterion-stremio/manifest.json
```

This addon only adds the catalog row. To actually watch something, you need a streaming
addon too.

## What you get

- About 300 of the Collection's most popular films right now, 100 per page
- A new order every day, so the front of the row doesn't go stale
- Genre filters: Drama, Comedy, Crime, Horror, Sci-Fi, Romance and more
- Free, with no account and no tracking: it's just static files on GitHub Pages

## How it works

Once a day, a GitHub Actions job ([`daily.yml`](.github/workflows/daily.yml)):

1. Gets the whole Collection (~1,700 films) from [Wikidata](https://www.wikidata.org/)
2. Ranks it by [TMDB](https://www.themoviedb.org/)'s current popularity score and keeps the top 300
3. Shuffles them with a popularity-weighted shuffle seeded by the date, so popular films tend to
   sit near the front but the order changes every day
4. Commits the result, which GitHub Pages publishes

If TMDB or Wikidata is down, it keeps the previous day's list and just reshuffles.

<details>
<summary>Developer notes</summary>

| Path | What it is |
| --- | --- |
| `data/manifest.json` | Addon manifest (name, version, genre list) |
| `data/pool.json` | Today's 300 most popular Criterion films (generated) |
| `data/include.json` / `data/exclude.json` | IMDb IDs to add to or remove from the Collection by hand |
| `scripts/update.js` | Wikidata + TMDB → `data/pool.json` |
| `scripts/build.js` | `data/pool.json` → today's mix in `docs/` |
| `docs/` | What GitHub Pages serves (generated) |

**Setup:** the daily job needs a free TMDB API Read Access Token (themoviedb.org → Settings → API),
saved as a repository secret named `TMDB_TOKEN`. To run it now: Actions → Daily mix → Run workflow.
GitHub Pages serves `main` / `docs`.

**Locally:**

```
TMDB_TOKEN=... npm run update   # refresh data/pool.json
npm run build                   # build today's mix (MIX_DATE=2026-12-25 to preview another day)
npm run serve                   # then install http://127.0.0.1:7000/manifest.json in Stremio
```

</details>

## Credits

Collection list from Wikidata (CC0). Popularity and descriptions from TMDB. This product uses the
TMDB API but is not endorsed or certified by TMDB. Artwork from metahub.space.
"Criterion" and "The Criterion Collection" are trademarks of their owner.

Code is MIT licensed.
