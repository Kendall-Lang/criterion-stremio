#!/usr/bin/env node
// Builds the static Stremio addon into docs/ (served by GitHub Pages).
//
// Input: data/manifest.json + data/pool.json (the most popular Criterion films right now,
// refreshed by scripts/update.js). Output: today's "daily mix" of that pool.
//
// Daily mix: every film gets a random sort key weighted by its popularity
// (Efraimidis–Spirakis: key = u^(1/weight)), seeded by the date. Popular films tend to
// land near the front, but the order and the first page change every day, and the
// same date always gives the same mix. Override the date with MIX_DATE=YYYY-MM-DD.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'docs');
const PAGE = 100; // Stremio's page size; it asks for skip=N once a page is full
const mixDate = process.env.MIX_DATE || new Date().toISOString().slice(0, 10);

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'data/manifest.json'), 'utf8'));
const pool = JSON.parse(fs.readFileSync(path.join(root, 'data/pool.json'), 'utf8'));
const catalog = manifest.catalogs[0];
const genreOpts = catalog.extra.find(e => e.name === 'genre').options;

// Sanity checks: unique IMDb ids, required fields, genres the manifest knows about.
const seen = new Set();
for (const f of pool) {
  if (!/^tt\d+$/.test(f.id)) throw new Error(`bad id: ${f.id}`);
  if (seen.has(f.id)) throw new Error(`duplicate id: ${f.id}`);
  seen.add(f.id);
  if (!f.name || f.type !== 'movie') throw new Error(`bad entry: ${f.id}`);
  if (!(f.popularity > 0)) throw new Error(`missing popularity: ${f.id}`);
  for (const g of f.genres || []) {
    if (!genreOpts.includes(g)) throw new Error(`${f.id} has genre "${g}" missing from manifest options`);
  }
}

// Seeded PRNG (mulberry32) from a string hash, so a given date always produces the same mix.
function rng(seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353), h = (h << 13) | (h >>> 19);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Weight = popularity squared. Within the pool TMDB scores only span ~4-40, so weaker
// weights make the row look random; squared keeps the first 20 mostly from today's top 50
// (and the #1 film in it ~85% of days) while the order and the rest still change daily.
const rand = rng(`criterion-${mixDate}`);
const mix = pool
  .map(f => ({ f, key: Math.pow(rand() || 1e-12, 1 / (f.popularity * f.popularity)) }))
  .sort((a, b) => b.key - a.key)
  .map(({ f }) => {
    const { popularity, ...meta } = f; // internal field, not part of the Stremio meta
    return meta;
  });

const write = (rel, data) => {
  const file = path.join(out, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
};

// Remove previously generated catalog files so dropped genres/pages don't linger.
fs.rmSync(path.join(out, 'catalog'), { recursive: true, force: true });

const base = `catalog/${catalog.type}/${catalog.id}`;
const emit = (list, extraPrefix) => {
  // Stremio URL shapes: /catalog/movie/id.json, /catalog/movie/id/genre=X.json,
  // /catalog/movie/id/skip=100.json, /catalog/movie/id/genre=X&skip=100.json
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  // Stremio asks for the next page only when a page comes back full, so add one
  // empty page in that case to end pagination cleanly.
  const total = list.length > 0 && list.length % PAGE === 0 ? pages + 1 : pages;
  for (let p = 0; p < total; p++) {
    const metas = list.slice(p * PAGE, (p + 1) * PAGE);
    const parts = [extraPrefix, p ? `skip=${p * PAGE}` : null].filter(Boolean);
    write(parts.length ? `${base}/${parts.join('&')}.json` : `${base}.json`, { metas });
  }
};

emit(mix, null);
const counts = {};
for (const g of genreOpts) {
  const list = mix.filter(f => (f.genres || []).includes(g));
  counts[g] = list.length;
  if (list.length) emit(list, `genre=${encodeURIComponent(g)}`);
}

// Publish only genres that have films, so Stremio's filter never shows an empty row.
const published = JSON.parse(JSON.stringify(manifest));
published.catalogs[0].extra.find(e => e.name === 'genre').options = genreOpts.filter(g => counts[g] > 0);
write('manifest.json', published);

const empty = genreOpts.filter(g => !counts[g]);
if (empty.length) console.log(`Hidden (no films right now): ${empty.join(', ')}`);
console.log(`Daily mix for ${mixDate}: ${mix.length} films. First 5: ${mix.slice(0, 5).map(f => f.name).join(', ')}`);
console.log(Object.entries(counts).map(([g, n]) => `${g}: ${n}`).join(', '));
