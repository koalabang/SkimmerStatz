#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';

function parseArgs(argv) {
  const args = { db: './skimmer.db', window: null, windows: null, from: null, to: null, filter: null, json: false, csv: false, limit: 100 };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--db') args.db = argv[++i];
    else if (a === '--window') args.window = parseInt(argv[++i], 10);
    else if (a === '--windows') args.windows = argv[++i]?.split(',').map(s => parseInt(s.trim(), 10)).filter(Number.isFinite) || null;
    else if (a === '--from') args.from = argv[++i];
    else if (a === '--to') args.to = argv[++i];
    else if (a === '--filter') args.filter = argv[++i] || null; // band_mhz=14,region=EU
    else if (a === '--json') args.json = true;
    else if (a === '--csv') args.csv = true;
    else if (a === '--limit') args.limit = parseInt(argv[++i], 10);
  }
  return args;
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

function buildQuery(args) {
  const where = [];
  const params = {};
  const windows = args.windows || (args.window != null ? [args.window] : null);
  if (windows && windows.length) {
    where.push(`window_minutes IN (${windows.map((_, i) => `@w${i}`).join(',')})`);
    windows.forEach((w, i) => params[`w${i}`] = w);
  }
  if (args.from) { where.push('window_start_utc >= @from'); params.from = args.from; }
  if (args.to) { where.push('window_start_utc <= @to'); params.to = args.to; }
  const filters = parseFilterString(args.filter);
  for (const f of filters) {
    if (f.key === 'band_mhz') { where.push('band_mhz = @band'); params.band = f.val; }
    else if (f.key === 'region') { where.push('region = @region'); params.region = f.val; }
  }
  const sql = `SELECT window_start_utc, window_minutes, band_mhz, region, count, uniques, snr_p90, distance_p90, opening_score
               FROM aggregates_window
               ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
               ORDER BY window_start_utc DESC
               LIMIT @limit`;
  params.limit = args.limit;
  return { sql, params };
}

function toCsv(rows) {
  const headers = ['window_start_utc','window_minutes','band_mhz','region','count','uniques','snr_p90','distance_p90','opening_score'];
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(headers.map(h => r[h]).join(','));
  }
  return lines.join('\n');
}

function run() {
  const args = parseArgs(process.argv);
  const dbPath = path.resolve(process.cwd(), args.db);
  if (!fs.existsSync(dbPath)) {
    console.error(`DB not found: ${dbPath}`);
    process.exit(1);
  }
  const db = new Database(dbPath);
  const { sql, params } = buildQuery(args);
  const stmt = db.prepare(sql);
  const rows = stmt.all(params);
  if (args.json) {
    for (const r of rows) process.stdout.write(JSON.stringify(r) + '\n');
  } else if (args.csv) {
    process.stdout.write(toCsv(rows) + '\n');
  } else {
    console.log(`Rows: ${rows.length}`);
    if (rows.length) console.log('Exemple:', rows[0]);
  }
}

run();