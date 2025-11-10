#!/usr/bin/env node
import express from 'express';
import path from 'path';
import fs from 'fs';
import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 3000;
const DB_PATH = process.env.DB_PATH || path.resolve(process.cwd(), './skimmer.db');

if (!fs.existsSync(DB_PATH)) {
  console.error(`SQLite DB not found at ${DB_PATH}. Seed it with npm run db:seed.`);
}

const app = express();
app.use(express.json());

// Static assets
const publicDir = path.resolve(__dirname, '../../public');
app.use(express.static(publicDir));

// DB connection (read-only is fine)
let db;
try {
  db = new Database(DB_PATH, { readonly: true });
} catch (e) {
  console.error('Failed to open DB:', e.message);
}

function parseFilters(q) {
  const windows = q.windows ? String(q.windows).split(',').map(s => parseInt(s.trim(), 10)).filter(Number.isFinite) : null;
  const window = q.window != null ? parseInt(q.window, 10) : null;
  const from = q.from || null;
  const to = q.to || null;
  const band = q.band_mhz != null ? (isFinite(Number(q.band_mhz)) ? Number(q.band_mhz) : null) : null;
  const region = q.region || null;
  const limit = q.limit != null ? parseInt(q.limit, 10) : 200;
  const useWindows = windows || (window != null ? [window] : null);
  return { useWindows, from, to, band, region, limit };
}

function buildQuery({ useWindows, from, to, band, region, limit }) {
  const where = [];
  const params = {};
  if (useWindows && useWindows.length) {
    where.push(`window_minutes IN (${useWindows.map((_, i) => `@w${i}`).join(',')})`);
    useWindows.forEach((w, i) => params[`w${i}`] = w);
  }
  if (from) { where.push('window_start_utc >= @from'); params.from = from; }
  if (to) { where.push('window_start_utc <= @to'); params.to = to; }
  if (band != null) { where.push('band_mhz = @band'); params.band = band; }
  if (region) { where.push('region = @region'); params.region = region; }
  const sql = `SELECT window_start_utc, window_minutes, band_mhz, region, count, uniques, snr_p90, distance_p90, opening_score
               FROM aggregates_window
               ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
               ORDER BY window_start_utc ASC
               LIMIT @limit`;
  params.limit = limit;
  return { sql, params };
}

app.get('/api/aggregates', (req, res) => {
  try {
    if (!db) return res.status(500).json({ error: 'Database not available' });
    const filters = parseFilters(req.query);
    const { sql, params } = buildQuery(filters);
    const rows = db.prepare(sql).all(params);
    res.json({ rows, filters });
  } catch (e) {
    console.error('Error in /api/aggregates:', e);
    res.status(500).json({ error: 'Internal error' });
  }
});

app.get('/api/kpis', (req, res) => {
  try {
    if (!db) return res.status(500).json({ error: 'Database not available' });
    const filters = parseFilters(req.query);
    const { sql, params } = buildQuery(filters);
    const rows = db.prepare(sql).all(params);
    const total_rows = rows.length;
    const total_count = rows.reduce((acc, r) => acc + (r.count || 0), 0);
    const total_uniques = rows.reduce((acc, r) => acc + (r.uniques || 0), 0);
    const snr_p90_avg = total_rows ? rows.reduce((a, r) => a + (r.snr_p90 || 0), 0) / total_rows : 0;
    const distance_p90_avg = total_rows ? rows.reduce((a, r) => a + (r.distance_p90 || 0), 0) / total_rows : 0;
    const opening_score_max = rows.reduce((m, r) => Math.max(m, r.opening_score || 0), 0);
    res.json({ total_rows, total_count, total_uniques, snr_p90_avg, distance_p90_avg, opening_score_max, filters });
  } catch (e) {
    console.error('Error in /api/kpis:', e);
    res.status(500).json({ error: 'Internal error' });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true, db_path: DB_PATH });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Dashboard running at http://localhost:${PORT}/`);
});