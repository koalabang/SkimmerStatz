#!/usr/bin/env node
import fs from 'fs';
import readline from 'readline';
import { parseLine } from '../src/cli/parser.js';

async function main() {
  const filePath = new URL('../../AggregatorLog.txt', import.meta.url);
  const path = filePath.pathname;
  if (!fs.existsSync(path)) {
    console.error('AggregatorLog.txt introuvable pour les tests:', path);
    process.exit(1);
  }
  const rl = readline.createInterface({ input: fs.createReadStream(path), crlfDelay: Infinity });
  let total = 0;
  let parsed = 0;
  const calls = new Set();
  const bands = new Set();
  const examples = [];

  for await (const line of rl) {
    total++;
    const obj = parseLine(line);
    if (obj) {
      parsed++;
      if (obj.dx_call) calls.add(obj.dx_call);
      if (obj.band_mhz) bands.add(obj.band_mhz);
      if (examples.length < 3) examples.push(obj);
      if (parsed >= 200) break; // échantillon
    }
  }

  // Assertions de base
  if (parsed === 0) {
    console.error('Aucune ligne parsée');
    process.exit(1);
  }
  for (const ex of examples) {
    if (!ex.freq_khz || !ex.dx_call || ex.snr_db == null || ex.wpm == null) {
      console.error('Champs manquants dans exemple:', ex);
      process.exit(1);
    }
  }

  console.log('Tests parsing basiques OK');
  console.log(`Total lu: ${total}, Parsé: ${parsed}, Distinct calls: ${calls.size}, Bands: ${Array.from(bands).join(',')}`);
}

main().catch((e) => {
  console.error('Erreur test:', e);
  process.exit(1);
});