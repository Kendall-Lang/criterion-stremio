#!/usr/bin/env node
// Refreshes data/pool.json: the Criterion films that are most popular right now.
//
// 1. Wikidata gives every film in the Criterion Collection with its IMDb ID
//    (spine number P12279 or criterion.com film ID P9584).
// 2. TMDB gives each film's current popularity score (recomputed daily by TMDB).
// 3. The top POOL_SIZE films, most popular first, are written with Stremio metadata.
//
// Auth: TMDB_TOKEN (API Read Access Token, sent as Bearer) or TMDB_API_KEY (v3 key).
// Nothing is written unless the whole run succeeds, so a failed run keeps yesterday's pool.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const POOL_SIZE = 300;
const CONCURRENCY = 8;
const UA = 'criterion-stremio-addon/2.0 (+https://github.com/Kendall-Lang/criterion-stremio)';

const TOKEN = process.env.TMDB_TOKEN;
const API_KEY = process.env.TMDB_API_KEY;
if (!TOKEN && !API_KEY) {
  console.error('Set TMDB_TOKEN (API Read Access Token) or TMDB_API_KEY.');
  process.exit(1);
}

// TMDB genre names -> the IMDb-style names Stremio users expect. Unlisted genres are dropped.
const GENRES = {
  'Science Fiction': 'Sci-Fi',
  Action: 'Action', Adventure: 'Adventure', Animation: 'Animation', Comedy: 'Comedy',
  Crime: 'Crime', Documentary: 'Documentary', Drama: 'Drama', Family: 'Family',
  Fantasy: 'Fantasy', History: 'History', Horror: 'Horror', Music: 'Music',
  Mystery: 'Mystery', Romance: 'Romance', Thriller: 'Thriller', War: 'War', Western: 'Western',
};

const readJson = (rel, fallback) => {
  try { return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')); } catch { return fallback; }
};

async function get(url, opts = {}, tries = 4) {
  for (let i = 1; ; i++) {
    const res = await fetch(url, { ...opts, headers: { 'User-Agent': UA, ...opts.headers } });
    if (res.ok) return res.json();
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || i >= tries) throw new Error(`${res.status} ${res.statusText} for ${url.split('?')[0]}`);
    const wait = Number(res.headers.get('retry-after')) * 1000 || 1000 * 2 ** i;
    await new Promise(r => setTimeout(r, wait));
  }
}

async function criterionFilms() {
  const query = `
    SELECT ?imdb (SAMPLE(?label) AS ?title) (GROUP_CONCAT(DISTINCT ?dirLabel; separator="|") AS ?directors)
    WHERE {
      { ?film wdt:P12279 ?spine } UNION { ?film wdt:P9584 ?cid }
      ?film wdt:P345 ?imdb . FILTER(STRSTARTS(?imdb, "tt"))
      OPTIONAL { ?film rdfs:label ?label . FILTER(LANG(?label) = "en") }
      OPTIONAL { ?film wdt:P57 ?dir . ?dir rdfs:label ?dirLabel . FILTER(LANG(?dirLabel) = "en") }
    }
    GROUP BY ?imdb`;
  const url = 'https://query.wikidata.org/sparql?query=' + encodeURIComponent(query);
  const data = await get(url, { headers: { Accept: 'application/sparql-results+json' } });
  const films = new Map();
  for (const b of data.results.bindings) {
    films.set(b.imdb.value, {
      title: b.title?.value,
      directors: b.directors?.value ? b.directors.value.split('|') : [],
    });
  }
  return films;
}

function tmdb(pathname, params = {}) {
  const url = new URL('https://api.themoviedb.org/3' + pathname);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (API_KEY && !TOKEN) url.searchParams.set('api_key', API_KEY);
  const headers = { Accept: 'application/json' };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  return get(url.toString(), { headers });
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }));
  return out;
}

async function main() {
  const films = await criterionFilms();
  // Manual corrections: data/include.json adds IMDb IDs Wikidata misses, data/exclude.json removes some.
  for (const id of readJson('data/include.json', [])) if (!films.has(id)) films.set(id, { directors: [] });
  for (const id of readJson('data/exclude.json', [])) films.delete(id);
  if (films.size < 500) throw new Error(`Only ${films.size} films from Wikidata; refusing to overwrite the pool.`);
  console.log(`Wikidata: ${films.size} Criterion films with IMDb IDs`);

  const genreNames = Object.fromEntries((await tmdb('/genre/movie/list', { language: 'en-US' })).genres
    .map(g => [g.id, g.name]));

  const ids = [...films.keys()];
  let done = 0, notFound = 0;
  const results = await mapLimit(ids, CONCURRENCY, async (imdb) => {
    const r = await tmdb(`/find/${imdb}`, { external_source: 'imdb_id', language: 'en-US' });
    if (++done % 250 === 0) console.log(`  TMDB ${done}/${ids.length}`);
    const m = r.movie_results?.[0];
    if (!m) { notFound++; return null; }
    const wd = films.get(imdb);
    const genres = (m.genre_ids || []).map(id => GENRES[genreNames[id]]).filter(Boolean);
    return {
      id: imdb,
      type: 'movie',
      name: m.title || wd.title,
      poster: `https://images.metahub.space/poster/medium/${imdb}/img`,
      background: `https://images.metahub.space/background/medium/${imdb}/img`,
      logo: `https://images.metahub.space/logo/medium/${imdb}/img`,
      description: m.overview || undefined,
      releaseInfo: m.release_date ? m.release_date.slice(0, 4) : undefined,
      genres: [...new Set(genres)],
      director: wd.directors.length ? wd.directors : undefined,
      popularity: Math.round(m.popularity * 1000) / 1000,
    };
  });

  const pool = results.filter(Boolean)
    .sort((a, b) => b.popularity - a.popularity || a.id.localeCompare(b.id))
    .slice(0, POOL_SIZE);
  if (pool.length < 100) throw new Error(`Only ${pool.length} films matched on TMDB; refusing to overwrite the pool.`);

  fs.writeFileSync(path.join(root, 'data/pool.json'), JSON.stringify(pool, null, 1) + '\n');
  console.log(`TMDB: matched ${ids.length - notFound}, not found ${notFound}`);
  console.log(`Wrote data/pool.json with ${pool.length} films. Top 10 right now:`);
  pool.slice(0, 10).forEach((f, i) => console.log(`  ${i + 1}. ${f.name} (${f.releaseInfo}) ${f.popularity}`));
}

main().catch(err => { console.error(err.message); process.exit(1); });
