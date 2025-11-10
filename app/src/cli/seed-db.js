#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import Database from 'better-sqlite3';

function parseArgs(argv) {
  const args = { db: null, file: null, window: 15, windows: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--db') args.db = argv[++i];
    else if (a === '--file') args.file = argv[++i];
    else if (a === '--window') args.window = Math.max(1, parseInt(argv[++i], 10) || 15);
    else if (a === '--windows') args.windows = (argv[++i] || '').split(',').map(v => parseInt(v, 10)).filter(n => Number.isInteger(n) && n > 0);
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

function floorToWindow(isoUtc, minutesWindow) {
  const d = new Date(isoUtc);
  if (isNaN(d)) return null;
  const minutes = d.getUTCMinutes();
  d.setUTCMinutes(minutes - (minutes % minutesWindow), 0, 0);
  return d.toISOString();
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.db || !args.file) {
    console.error('Usage: seed-db --db <path.sqlite> --file <out_enriched.json> [--window N | --windows a,b,c]');
    process.exit(1);
  }

  const windows = Array.isArray(args.windows) && args.windows.length ? args.windows : [args.window];

  const dbPath = path.resolve(process.cwd(), args.db);
  const filePath = path.resolve(process.cwd(), args.file);
  const migrationsPath = path.resolve(process.cwd(), 'db/migrations.sql');

  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    process.exit(1);
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');

  // Apply migrations
  const migrationsSql = fs.readFileSync(migrationsPath, 'utf8');
  db.exec(migrationsSql);

  const insertSpot = db.prepare(`INSERT INTO spots (
    ts_utc, freq_khz, band_mhz, snr_db, wpm, dx_call, cq_flag, src_line,
    dxcc, country, continent, region, lat, lon, distance_km, azimuth_deg
  ) VALUES (
    @ts_utc, @freq_khz, @band_mhz, @snr_db, @wpm, @dx_call, @cq_flag, @src_line,
    @dxcc, @country, @continent, @region, @lat, @lon, @distance_km, @azimuth_deg
  )`);

  // Prepare aggregation maps per window
  const aggMaps = new Map(); // windowMinutes -> Map(key -> { items, calls })
  for (const w of windows) aggMaps.set(w, new Map());

  const rl = readline.createInterface({ input: fs.createReadStream(filePath), crlfDelay: Infinity });
  let total = 0; let inserted = 0;
  const insertTxn = db.transaction((obj) => insertSpot.run(obj));

  for await (const line of rl) {
    if (!line.trim()) continue;
    total++;
    let obj;
    try { obj = JSON.parse(line); } catch { continue; }
    insertTxn(obj); inserted++;

    for (const w of windows) {
      const windowStart = floorToWindow(obj.ts_utc, w);
      const band = obj.band_mhz;
      const region = obj.region;
      const key = `${windowStart}|${band}|${region}`;
      const map = aggMaps.get(w);
      if (!map.has(key)) map.set(key, { items: [], calls: new Set() });
      const g = map.get(key);
      g.items.push(obj);
      if (obj.dx_call) g.calls.add(obj.dx_call);
    }
  }

  const insertAggWin = db.prepare(`INSERT OR REPLACE INTO aggregates_window (
    window_start_utc, window_minutes, band_mhz, region, count, uniques, snr_p90, distance_p90, opening_score
  ) VALUES (
    @window_start_utc, @window_minutes, @band_mhz, @region, @count, @uniques, @snr_p90, @distance_p90, @opening_score
  )`);

  const aggTxn = db.transaction((row) => insertAggWin.run(row));

  let totalAggRows = 0;
  for (const w of windows) {
    const map = aggMaps.get(w);
    for (const [k, g] of map.entries()) {
      const [windowStart, bandStr, region] = k.split('|');
      const snrs = g.items.map(o => o.snr_db).filter(v => v != null);
      const dists = g.items.map(o => o.distance_km).filter(v => v != null);
      const snr_p90 = quantile(snrs, 0.9);
      const distance_p90 = quantile(dists, 0.9);
      const opening_score = (
        (snr_p90 != null ? snr_p90 / 40 : 0) +
        (distance_p90 != null ? distance_p90 / 10000 : 0) +
        (g.items.length / 50)
      );
      aggTxn({
        window_start_utc: windowStart,
        window_minutes: w,
        band_mhz: bandStr === 'undefined' ? null : Number(bandStr),
        region,
        count: g.items.length,
        uniques: g.calls.size,
        snr_p90: snr_p90 ?? null,
        distance_p90: distance_p90 ?? null,
        opening_score
      });
      totalAggRows++;
    }
  }

  console.log(`Spots insérés: ${inserted}/${total}`);
  console.log(`Fenêtres: ${windows.join(',')}`);
  console.log(`Aggs écrits (total): ${totalAggRows}`);
}

main().catch((e) => { console.error('Erreur:', e); process.exit(1); });