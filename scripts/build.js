#!/usr/bin/env node
// Builds the static Stremio addon into docs/ (served by GitHub Pages).
// Source of truth: data/manifest.json + data/films.json (already in popularity order).
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'docs');
const PAGE = 100; // Stremio's page size; it asks for skip=N once a page is full

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'data/manifest.json'), 'utf8'));
const films = JSON.parse(fs.readFileSync(path.join(root, 'data/films.json'), 'utf8'));
const catalog = manifest.catalogs[0];

// Sanity checks: unique IMDb ids, required fields, genres the manifest knows about.
const genreOpts = catalog.extra.find(e => e.name === 'genre').options;
const seen = new Set();
for (const f of films) {
  if (!/^tt\d+$/.test(f.id)) throw new Error(`bad id: ${f.id}`);
  if (seen.has(f.id)) throw new Error(`duplicate id: ${f.id}`);
  seen.add(f.id);
  if (!f.name || f.type !== 'movie') throw new Error(`bad entry: ${f.id}`);
  for (const g of f.genres || []) {
    if (!genreOpts.includes(g)) throw new Error(`${f.id} has genre "${g}" missing from manifest options`);
  }
}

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

emit(films, null);
const counts = {};
for (const g of genreOpts) {
  const list = films.filter(f => (f.genres || []).includes(g));
  counts[g] = list.length;
  if (list.length) emit(list, `genre=${encodeURIComponent(g)}`);
}

// Publish only genres that have films, so Stremio's filter never shows an empty row.
const published = JSON.parse(JSON.stringify(manifest));
published.catalogs[0].extra.find(e => e.name === 'genre').options = genreOpts.filter(g => counts[g] > 0);
write('manifest.json', published);

const empty = genreOpts.filter(g => !counts[g]);
if (empty.length) console.log(`Hidden (no films yet): ${empty.join(', ')}`);
console.log(`Built ${films.length} films into docs/`);
console.log(Object.entries(counts).map(([g, n]) => `${g}: ${n}`).join(', '));
