# Criterion Collection for Stremio

An **unofficial** [Stremio](https://www.stremio.com/) catalog addon that adds a row of
100 popular films from the Criterion Collection to your home screen, ranked by
popularity and filterable by genre. Not affiliated with The Criterion Collection.

It is a fully static addon: plain JSON files served by GitHub Pages. There is no server.

## Install

Open **https://kendall-lang.github.io/criterion-stremio/** and click *Install*, or paste
this URL into Stremio's addon search box:

```
https://kendall-lang.github.io/criterion-stremio/manifest.json
```

The addon only provides the catalog. Streams come from whatever other addons you have installed.

## How it works

| Path | What it is |
| --- | --- |
| `data/manifest.json` | Addon manifest (edit name, version, genre list here) |
| `data/films.json` | The film list, in popularity order (Cinemeta-style metas) |
| `scripts/build.js` | Validates the data and writes everything under `docs/` |
| `docs/` | What GitHub Pages serves: manifest, catalog pages, logo, landing page |

Stremio requests these static URLs, which the build generates:

```
/manifest.json
/catalog/movie/criterion-popular.json
/catalog/movie/criterion-popular/genre=Drama.json
/catalog/movie/criterion-popular/skip=100.json
```

Genres with no films are left out of the published manifest, so the genre filter never shows an empty list.

## Updating the list

1. Edit `data/films.json` (add, remove or reorder entries; IDs are IMDb `tt` IDs).
2. Bump `version` in `data/manifest.json` so Stremio picks up the change.
3. Run `npm run build` and commit both `data/` and `docs/`.

CI fails if `docs/` doesn't match what the build produces from `data/`.

Test locally with `npm run serve`, then install `http://127.0.0.1:7000/manifest.json` in Stremio.

## Hosting

GitHub Pages: **Settings → Pages → Deploy from a branch → `main` / `/docs`**.

## License

Code: MIT. Film metadata and artwork come from IMDb/Cinemeta (metahub.space). "Criterion" and
"The Criterion Collection" are trademarks of their owner; this project is not endorsed by them.
