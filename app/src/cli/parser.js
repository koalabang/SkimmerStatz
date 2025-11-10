import { fileURLToPath } from 'url';

// Regex inspirée du prompt maître; capture principaux champs.
export const LINE_REGEX = /^.*?DX de\s+(?<skimmer>[A-Z0-9\/\-#]+):\s+(?<freq>\d+\.?\d*)\s+(?<dxcall>[A-Z0-9\/\-]+)\s+(?<snr>\d+)\s+dB\s+(?<wpm>\d+)\s+WPM\s+(?<tag>CQ|[A-Z]+)?/;

export function bandFromFreq(freqKHz) {
  const f = Number(freqKHz);
  if (f >= 3500 && f <= 4000) return 3.5; // 80m
  if (f >= 7000 && f <= 7300) return 7;   // 40m
  if (f >= 10100 && f <= 10150) return 10.1; // 30m
  if (f >= 14000 && f <= 14350) return 14; // 20m
  if (f >= 18068 && f <= 18168) return 18.1; // 17m
  if (f >= 21000 && f <= 21450) return 21; // 15m
  if (f >= 24890 && f <= 24990) return 24.9; // 12m
  if (f >= 28000 && f <= 29700) return 28; // 10m
  return null;
}

function parseDateTimeFromLine(line) {
  // Exemple observé: ",11/10/2025 15:56:05.318,638983869653185475"
  const dm = line.match(/,(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?/);
  let fromZ = null;
  const zMatch = line.match(/(\d{4})Z/);
  if (zMatch) {
    fromZ = { hh: parseInt(zMatch[1].slice(0, 2), 10), mm: parseInt(zMatch[1].slice(2, 4), 10) };
  }
  if (!dm) {
    if (fromZ) {
      // Fallback: utiliser date du jour avec HHMMZ
      const now = new Date();
      const yyyy = now.getUTCFullYear();
      const mm = now.getUTCMonth();
      const dd = now.getUTCDate();
      const date = new Date(Date.UTC(yyyy, mm, dd, fromZ.hh, fromZ.mm, 0));
      return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
    }
    return null;
  }
  let a = parseInt(dm[1], 10); // partie 1 (mois ou jour)
  let b = parseInt(dm[2], 10); // partie 2 (jour ou mois)
  const yyyy = parseInt(dm[3], 10);
  const hh = parseInt(dm[4], 10);
  const min = parseInt(dm[5], 10);
  const ss = parseInt(dm[6], 10);
  // Heuristique: si a > 12 => dd/mm, sinon mm/dd
  let month = a <= 12 ? a - 1 : b - 1;
  let day = a <= 12 ? b : a;
  // Si HHMMZ capturé, on fait confiance au Z (UTC) pour l'heure/minute
  const useHh = fromZ ? fromZ.hh : hh;
  const useMm = fromZ ? fromZ.mm : min;
  const date = new Date(Date.UTC(yyyy, month, day, useHh, useMm, ss || 0));
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function parseLine(line) {
  const m = line.match(LINE_REGEX);
  if (!m || !m.groups) return null;
  const freqKHz = Math.round(parseFloat(m.groups.freq));
  const band = bandFromFreq(freqKHz);
  const tsUtc = parseDateTimeFromLine(line);
  const cqFlag = m.groups.tag === 'CQ' ? 1 : 0;
  return {
    ts_utc: tsUtc,
    freq_khz: freqKHz,
    band_mhz: band,
    dx_call: m.groups.dxcall,
    snr_db: Number(m.groups.snr),
    wpm: Number(m.groups.wpm),
    cq_flag: cqFlag,
    src_line: line
  };
}