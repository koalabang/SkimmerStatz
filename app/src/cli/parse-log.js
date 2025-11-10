#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { parseLine } from './parser.js';
import { enrichSpot } from '../back/enrich.js';

function parseArgs(argv) {
  const args = { file: null, sample: null, json: false, enrich: false, stats: false, dedupe: false, by: null, filter: null, qthLocator: null, qthLat: null, qthLon: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--file') args.file = argv[++i];
    else if (a === '--sample') args.sample = parseInt(argv[++i], 10);
    else if (a === '--json') args.json = true;
    else if (a === '--enrich') args.enrich = true;
    else if (a === '--stats') args.stats = true;
    else if (a === '--dedupe') args.dedupe = true;
    else if (a === '--by') args.by = argv[++i]?.split(',').map(s => s.trim()).filter(Boolean) || null;
    else if (a === '--filter') args.filter = argv[++i] || null;
    else if (a === '--qth-locator') args.qthLocator = argv[++i] || null;
    else if (a === '--qth-lat') args.qthLat = argv[++i] || null;
    else if (a === '--qth-lon') args.qthLon = argv[++i] || null;
  }
  return args;
}

function quantile(arr, q) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (s[base + 1] !== undefined) return s[base] + rest * (s[base + 1] - s[base]);
  return s[base];
}

function dedupeSpots(spots) {
  const seen = new Set();
  const out = [];
  for (const o of spots) {
    const key = `${o.dx_call}|${o.ts_utc}|${o.freq_khz}`;
    if (!seen.has(key)) { seen.add(key); out.push(o); }
  }
  return out;
}

function parseFilterString(str) {
  if (!str) return [];
  return str.split(',')
    .map(p => p.trim())
    .filter(Boolean)
    .map(p => {
      const idx = p.indexOf('=');
      if (idx === -1) return null;
      const key = p.slice(0, idx).trim();
      const rawVal = p.slice(idx + 1).trim();
      const numVal = Number(rawVal);
      const val = Number.isFinite(numVal) ? numVal : rawVal;
      return { key, val };
    })
    .filter(Boolean);
}

function applyFilters(spots, filters) {
  if (!filters || !filters.length) return spots;
  return spots.filter(o => filters.every(f => {
    const v = o[f.key];
    if (v == null) return false;
    if (typeof v === 'number' && typeof f.val === 'number') return v === f.val;
    return String(v) === String(f.val);
  }));
}

function groupStats(spots, byKeys) {
  const groups = new Map();
  const makeKey = (o) => byKeys.map(k => String(o[k])).join('|');
  for (const o of spots) {
    const k = makeKey(o);
    if (!groups.has(k)) groups.set(k, { items: [], calls: new Set() });
    const g = groups.get(k);
    g.items.push(o);
    if (o.dx_call) g.calls.add(o.dx_call);
  }
  const result = [];
  for (const [k, g] of groups.entries()) {
    const snrs = g.items.map(o => o.snr_db).filter(v => v != null);
    const dists = g.items.map(o => o.distance_km).filter(v => v != null);
    result.push({
      key: k,
      count: g.items.length,
      uniques: g.calls.size,
      snr_p90: quantile(snrs, 0.9),
      distance_p90: quantile(dists, 0.9)
    });
  }
  return result.sort((a,b) => b.count - a.count);
}

async function run() {
  const args = parseArgs(process.argv);
  if (!args.file) {
    console.error('Usage: parse-log --file <path> [--sample N] [--json] [--enrich] [--stats] [--dedupe] [--by band,continent] [--filter k=v,k2=v2] [--qth-locator LOC] [--qth-lat LAT --qth-lon LON]');
    process.exit(1);
  }
  const filePath = path.resolve(process.cwd(), args.file);
  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    process.exit(1);
  }

  // Override QTH via env for enrichment
  if (args.qthLocator) process.env.QTH_LOCATOR = args.qthLocator;
  if (args.qthLat) process.env.QTH_LAT = args.qthLat;
  if (args.qthLon) process.env.QTH_LON = args.qthLon;

  const rl = readline.createInterface({ input: fs.createReadStream(filePath), crlfDelay: Infinity });
  let parsed = 0;
  let matched = 0;
  let total = 0;
  let out = [];

  for await (const line of rl) {
    total++;
    const obj = parseLine(line);
    if (obj) {
      matched++;
      const enriched = args.enrich ? enrichSpot(obj) : obj;
      out.push(enriched);
      parsed++;
      if (args.sample && parsed >= args.sample) break;
    }
  }

  if (args.dedupe) out = dedupeSpots(out);

  const filters = parseFilterString(args.filter);
  if (filters.length) out = applyFilters(out, filters);

  if (args.json) {
    for (const o of out) process.stdout.write(JSON.stringify(o) + '\n');
  } else {
    console.log(`Total lignes: ${total}`);
    console.log(`Lignes parsées: ${matched}`);
    console.log(`Échantillon retourné: ${out.length}`);
    if (filters.length) console.log('Filtre:', filters);
    if (out.length > 0) console.log('Exemple:', out[0]);
  }

  if (args.stats) {
    const uniques = new Set(out.map(o => o.dx_call));
    const snrs = out.map(o => o.snr_db).filter(v => v != null);
    const distances = out.map(o => o.distance_km).filter(v => v != null);
    const bands = {};
    for (const o of out) {
      if (o.band_mhz != null) bands[o.band_mhz] = (bands[o.band_mhz] || 0) + 1;
    }
    const snrMean = snrs.length ? (snrs.reduce((a, b) => a + b, 0) / snrs.length) : null;
    const snrP90 = quantile(snrs, 0.9);
    const distP90 = quantile(distances, 0.9);
    console.log('--- Stats ---');
    console.log(`Count: ${out.length}`);
    console.log(`Uniques: ${uniques.size}`);
    console.log(`SNR mean: ${snrMean != null ? snrMean.toFixed(2) : 'n/a'}`);
    console.log(`SNR p90: ${snrP90 != null ? snrP90.toFixed(2) : 'n/a'}`);
    console.log(`Distance p90: ${distP90 != null ? distP90.toFixed(1) : 'n/a'}`);
    console.log('Par bande:', bands);

    if (args.by && args.by.length) {
      const breakdown = groupStats(out, args.by);
      console.log(`--- Breakdown par ${args.by.join(', ')} ---`);
      for (const b of breakdown) {
        console.log(`${b.key} -> count=${b.count}, uniques=${b.uniques}, snr_p90=${b.snr_p90?.toFixed(2) ?? 'n/a'}, dist_p90=${b.distance_p90?.toFixed(1) ?? 'n/a'}`);
      }
    }
  }
}

run().catch((e) => { console.error('Erreur:', e); process.exit(1); });