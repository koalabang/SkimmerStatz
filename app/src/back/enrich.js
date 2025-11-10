import fs from 'fs';
import { haversineDistanceKm, initialBearingDeg, maidenheadToLatLon } from './geodesy.js';

function readJson(rel) {
  const url = new URL(rel, import.meta.url);
  const txt = fs.readFileSync(url, 'utf-8');
  return JSON.parse(txt);
}

const prefixes = readJson('../../ref/dxcc_prefixes.json');
const regionsRules = readJson('../../ref/regions.json');
const settings = readJson('../../config/settings.json');

const prefixKeys = Object.keys(prefixes).sort((a, b) => b.length - a.length); // plus long d'abord

function matchPrefix(call) {
  const clean = call.replace(/[^A-Z0-9]/g, '');
  for (const key of prefixKeys) {
    if (clean.startsWith(key)) return key;
  }
  const m = clean.match(/^[A-Z]+/);
  return m ? m[0] : null;
}

function resolveDxcc(call) {
  const p = matchPrefix(call);
  if (p && prefixes[p]) {
    const e = prefixes[p];
    return { dxcc: p, country: e.country, continent: e.continent, lat: e.lat, lon: e.lon };
  }
  return { dxcc: null, country: null, continent: null, lat: null, lon: null };
}

function assignRegion(dxccInfo) {
  const { dxcc, continent } = dxccInfo;
  for (const rule of regionsRules.rules) {
    if (rule.dxcc && dxcc && rule.dxcc.includes(dxcc)) return rule.name;
    if (rule.name === 'Australia' && dxcc === 'VK') return 'Australia';
    if (rule.continent && continent === rule.continent) return rule.name;
    if (rule.continent_not && continent && continent !== rule.continent_not) return rule.name;
  }
  return continent === 'EU' ? 'EU' : 'Unknown';
}

function getQthOverride() {
  const loc = process.env.QTH_LOCATOR;
  const latStr = process.env.QTH_LAT;
  const lonStr = process.env.QTH_LON;
  let lat = latStr != null ? Number(latStr) : null;
  let lon = lonStr != null ? Number(lonStr) : null;
  if (loc) {
    const pos = maidenheadToLatLon(loc);
    if (pos) return { lat: pos.lat, lon: pos.lon };
  }
  if (Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon };
  return null;
}

export function enrichSpot(spot) {
  const info = resolveDxcc(spot.dx_call);
  const { lat: dxLat, lon: dxLon } = info;

  const qthCfg = settings.qth || {};
  let qthLat = qthCfg.lat ?? null;
  let qthLon = qthCfg.lon ?? null;
  const override = getQthOverride();
  if (override) { qthLat = override.lat; qthLon = override.lon; }
  else if (qthCfg.locator) {
    const pos = maidenheadToLatLon(qthCfg.locator);
    if (pos) { qthLat = pos.lat; qthLon = pos.lon; }
  }

  let distance_km = null;
  let azimuth_deg = null;
  if (dxLat != null && dxLon != null && qthLat != null && qthLon != null) {
    distance_km = haversineDistanceKm(qthLat, qthLon, dxLat, dxLon);
    azimuth_deg = initialBearingDeg(qthLat, qthLon, dxLat, dxLon);
  }
  const region = assignRegion(info);
  return {
    ...spot,
    dxcc: info.dxcc,
    country: info.country,
    continent: info.continent,
    region,
    lat: dxLat,
    lon: dxLon,
    distance_km,
    azimuth_deg
  };
}