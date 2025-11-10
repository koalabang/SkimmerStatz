-- SQLite migrations for Skimmer/RBN
-- Spots bruts
CREATE TABLE IF NOT EXISTS spots (
  id INTEGER PRIMARY KEY,
  ts_utc TEXT,
  freq_khz INTEGER,
  band_mhz INTEGER,
  snr_db REAL,
  wpm INTEGER,
  dx_call TEXT,
  cq_flag INTEGER,
  src_line TEXT,
  dxcc TEXT,
  country TEXT,
  continent TEXT,
  region TEXT,
  lat REAL,
  lon REAL,
  distance_km REAL,
  azimuth_deg REAL
);
CREATE INDEX IF NOT EXISTS ix_spots_ts ON spots(ts_utc);
CREATE INDEX IF NOT EXISTS ix_spots_band ON spots(band_mhz);
CREATE INDEX IF NOT EXISTS ix_spots_region ON spots(region);
CREATE INDEX IF NOT EXISTS ix_spots_call ON spots(dx_call);

-- Agrégats 15 minutes
CREATE TABLE IF NOT EXISTS aggregates_window (
  window_start_utc TEXT,
  window_minutes INTEGER,
  band_mhz INTEGER,
  region TEXT,
  count INTEGER,
  uniques INTEGER,
  snr_p90 REAL,
  distance_p90 REAL,
  opening_score REAL,
  PRIMARY KEY (window_start_utc, window_minutes, band_mhz, region)
);