
# Projet Skimmer/RBN — Prompt de création & plan d’implémentation
_Date: 2025-11-10 15:58:26Z_

Ce document est le **brief maître** pour générer, piloter et valider un programme **autonome Windows** qui :
1) collecte et parse `AggregatorLog.txt` (RBN Aggregator) à intervalle régulier,  
2) enrichit les spots (DXCC, continent, azimut, distance), calcule des indicateurs (KPI) et un **OpeningScore** par bande/région,  
3) persiste les données en **SQLite**,  
4) expose un **front moderne** (React + shadcn/ui + Apache ECharts) permettant dashboards dynamiques (drag & drop, ajout/suppression de widgets),  
5) offre **outils de debug** (CLI, JSON, tests) pour fiabiliser parsing et statistiques,  
6) est **versionné** proprement (Git, sémantique, tags, changelog) et packagé (Windows, stand‑alone).

---

## 0) Architecture globale (résumé)
- **Runtime**: _Tauri (Rust+JS) + React_ **ou** _Electron (Node+JS) + React_. Reco: **Tauri** (léger, natif FS, packaging propre).
- **Front**: React + Vite, TailwindCSS, **shadcn/ui**, **Apache ECharts**, TanStack Table, Zustand, dayjs.
- **Back local** (dans l’app): Scheduler 5 min, tail incrémental de `AggregatorLog.txt`, parse regex, enrichissement DXCC, calculs, SQLite.
- **Données de référence**: tables DXCC/Préfixes/continents (JSON), position du skimmer (config UI), constantes bandes.
- **Debug**: CLI (Node ou Python) + sorties JSON (échantillons lignes → objets), tests unitaires parsing, scripts de validation KPI.
- **Versionning**: Git, Conventional Commits, **Changesets** (ou semantic‑release), tags, changelog, versions app.
- **Packaging**: binaire Windows (setup), exécution en utilisateur standard, lecture du fichier log sous `%LOCALAPPDATA%` par défaut.

---

## 1) Back‑end local (app autonome)
### 1.1 Objectifs
- Lire `AggregatorLog.txt` de façon **incrémentale** (offset persistant) toutes les **5 minutes**.
- Parser les lignes _“DX de …”_ → enregistrements structurés.
- Enrichir: DXCC, pays, continent, **région analytique** (USA, Asia, Indonesia, Australia, NonEU…), géo (lat/lon), **distance** & **azimut** (grand cercle) depuis QTH skimmer.
- Stocker **spots** + **agrégats** (fenêtre 15 min) dans **SQLite**.
- Calculer **OpeningScore** (heatmap de décision).

### 1.2 Parsing — Spécification
- **Pattern source** (exemple de ligne):
  ```
  0DX de F4EGZ-#:   28031.0  4X0UK          20 dB  20 WPM  CQ            1534Z, + 28031.0 ...
  ```
- **Regex** (PCRE):
  ```regex
  ^.*?DX de\s+(?P<skimmer>[A-Z0-9/\-#]+):\s+(?P<freq>\d+\.?\d*)\s+(?P<dxcall>[A-Z0-9/\-]+)\s+(?P<snr>\d+)\s+dB\s+(?P<wpm>\d+)\s+WPM\s+(?P<tag>CQ|[A-Z]+)?
  ```
- **Champs dérivés**: bande (par fréquence kHz), timestamp UTC (depuis préfixe log), mode=CW (constant ici).

### 1.3 Enrichissement — Référentiels
- **DXCC / préfixes**: fichier `ref/dxcc_prefixes.json` (licence open), mappage → `{{ call_prefix → dxcc, country, continent, lat, lon }}`.
- **Régions analytiques** (exemples):
  - `USA` : DXCC {{K, KL, KH6, KH7K…}}
  - `Indonesia` : DXCC {{YB, YE}}
  - `Asia` : continent `AS`
  - `Australia` : DXCC {{VK}}
  - `NonEU` : continent != `EU`
  _Liste modifiable en config UI (`settings.json`)._
- **Géo calculs**: haversine (distance_km), azimut initial (bearing).

### 1.4 Modèle de données — SQLite
```sql
-- Spots bruts
CREATE TABLE IF NOT EXISTS spots (
  id INTEGER PRIMARY KEY,
  ts_utc TEXT,              -- ISO8601
  freq_khz INTEGER,
  band_mhz INTEGER,
  snr_db REAL,
  wpm INTEGER,
  dx_call TEXT,
  cq_flag INTEGER,          -- 1 si CQ
  src_line TEXT,            -- pour audit
  -- Enrichissement
  dxcc TEXT,
  country TEXT,
  continent TEXT,
  region TEXT,              -- USA, Indonesia, Asia, Australia, NonEU, ...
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
CREATE TABLE IF NOT EXISTS aggregates_15min (
  window_start_utc TEXT,
  band_mhz INTEGER,
  region TEXT,
  count INTEGER,
  uniques INTEGER,
  snr_p90 REAL,
  distance_p90 REAL,
  opening_score REAL,
  PRIMARY KEY (window_start_utc, band_mhz, region)
);
```

### 1.5 Agrégation & formules
- **Fenêtre**: glissante 15 min, pas 5 min.
- **Mesures**: `count`, `uniques (distinct dx_call)`, `snr_p90`, `distance_p90`.
- **OpeningScore (0–100)**:
  ```
  C = zscore(count)
  U = zscore(uniques)
  S = zscore(snr_p90)
  D = zscore(distance_p90)
  OpeningScore = clamp(30*C + 30*U + 30*S + 10*D, 0, 100)
  ```
  - zscore calculé vs historique J-7 même tranche UTC (lissage saisonnier).
  - Seuils: 60=ouverture notable, 80=forte, 90=exceptionnelle.

### 1.6 Scheduler & résilience
- Job 5 min (Tauri/Electron): tail **incrémental** (offset → `state/offset.json`).
- Gestion rotation/vidage du log (reset offset si taille < offset).
- Rejoue les lignes manquées si verrou I/O (retry/backoff).

### 1.7 Interfaces programmatiques (option)
- **Tauri Commands** (reco) ou mini-HTTP local (interne) pour requêtes front:
  - `getKpi(band, region, from, to)`
  - `getHeatmap(region, from, to)`
  - `getAzimuthRose(band, from, to)`
  - `listBands()`, `listRegions()`

---

## 2) Front‑end (React moderne)
### 2.1 Stack UI
- **React + Vite**
- **TailwindCSS** + **shadcn/ui** (cards, tabs, dialogs, toasts, dark mode)
- **Apache ECharts** (heatmap, line/area, pie/donut, scatter geo, rose des vents)
- **TanStack Table** (tableaux KPI)
- **Zustand** (état global: filtres, plage temporelle, layout)
- **dayjs** (UTC)

### 2.2 Vues & widgets
- **KPI Cards** (par bande): OpeningScore, Count, Uniques, SNR_p90, Distance_p90.
- **Heatmap DX Openings**: axe X=heure UTC, Y=bande, couleur=OpeningScore (région sélectionnée).
- **Timeline par bande**: courbes Count / SNR_p90 (range/zoom).
- **Rose des azimuts**: histogramme directionnel (pondéré par Count ou SNR).
- **Carte monde (option)**: scatter (taille=Count, couleur=SNR_p90).
- **Table “Derniers spots”**: tri par ts/snr, filtres bande/région, export CSV.

### 2.3 Layout dynamique (drag & drop)
- **Grid layout** (ex: `react-grid-layout`) pour déplacer/redimensionner widgets.
- **Modes**: _Full dashboard_ vs _Sélection_ (favoris).
- **Persistance**: `localStorage`/SQLite pour sauvegarde des layouts par profil utilisateur.
- **Export**: PNG/PDF (ECharts toolbox, html2canvas).

### 2.4 Panneau “Insights” (AI locale / règles)
- Génération de 3–5 bullet points contextuels (par ex. “28 MHz → ouverture VK 14:00–15:30Z, SNR_p90 21 dB, score=78”).
- Implémentation simple par règles + statistiques (option: **WebLLM** offline).

---

## 3) Debug & Qualité (indispensable)
### 3.1 CLI de parsing
- Binaire/Script `cli/parse-log`:
  - Entrées: `--file`, `--from "2025-11-10T15:00:00Z"`, `--to`, `--sample N`
  - Sorties: **JSON** stream `{{ ts, freq_khz, band_mhz, dx_call, snr_db, wpm, cq_flag, ... }}`
  - Options: `--validate`, `--stats` (compte/uniques/SNR), `--dry-run` (sans DB)
- Commandes utiles:
  ```bash
  parse-log --file "C:\Users\...\AggregatorLog.txt" --from -1h --stats > out.json
  parse-log --file ... --sample 50 --json
  ```

### 3.2 Tests unitaires parsing
- Jeux d’échantillons (vrais/faux positifs, lignes partielles, caractères spéciaux).
- Asserts sur mapping de bandes, extraction SNR/WPM, CQ flag.

### 3.3 Debug agrégats
- Script `cli/aggregate --from -24h --rebuild` pour recalculer `aggregates_15min`.
- Export CSV des fenêtres (contrôle dans Excel).

### 3.4 Sanity checks KPI
- Vérifier cohérence: `count >= uniques`, `snr_p90 >= snr_mean`, bandes dans référentiel, `OpeningScore` ∈ [0;100].

---

## 4) Données DXCC & géo
### 4.1 Référentiels
- `ref/dxcc_prefixes.json`: `{{ "VK": {{ "country": "Australia", "continent": "OC", "lat": -25.27, "lon": 133.77 }}, ... }}`
- `ref/continents.json`: mapping DXCC → continent standard.
- `ref/regions.json`: définition des groupes analytiques (USA, Indonesia, Asia, Australia, NonEU…).

### 4.2 Mise à jour & cache
- Chargement en mémoire au démarrage, invalidation sur maj fichiers.
- Commande CLI: `cli/validate-dxcc` (détecte préfixes inconnus, propose fallback).

---

## 5) Versionning, Git & Releases
### 5.1 Règles
- **Conventional Commits**: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `perf:`…
- **Branching**: `main` (stable), `dev` (intégration), `feat/<topic>`.
- **Protection**: PR avec CI (tests parsing/agrégats).

### 5.2 Bump & tags automatiques
- **Changesets** (reco) ou **semantic-release**:
  - Génère **version semver**, **CHANGELOG.md**, **tag git vX.Y.Z**.
  - Conditions: tests OK → release (binaire Tauri/Electron en artefacts).
- **Rollback**: `git checkout tags/vX.Y.Z` puis rebuild (ou installeur précédent).

### 5.3 Changelog & nomenclature
- Chaque release: notes (ajouts KPI, correctifs parsing, perf), hash court, date UTC.

---

## 6) Structure du repo (monorepo simple)
```
/app
  /src
    /front (React, ECharts, shadcn, Zustand, pages & widgets)
    /back  (scheduler, parser, sqlite, dxcc, aggregates, tauri/electron bindings)
    /cli   (parse-log, aggregate, validate-dxcc)
  /public (assets, icons)
  /ref    (dxcc_prefixes.json, continents.json, regions.json, bands.json)
  /db     (migrations.sql, seed.sql)
  /tests  (parsing samples, unit tests)
CHANGELOG.md
README.md
package.json / Cargo.toml (selon Tauri/Electron)
changeset config (ou semantic-release)
```

---

## 7) Étapes & critères de validation (gates)
### Gate 1 — **Parsing OK**
- ✅ CLI `parse-log` fonctionne sur échantillons.
- ✅ 0 erreur extraction sur 1 000 lignes test.
- ✅ JSON conforme au schéma.

### Gate 2 — **Enrichissement DXCC OK**
- ✅ 99% des calls mappés DXCC/continent.
- ✅ Distance/azimut corrects (tests contre cas connus).
- ✅ CLI `validate-dxcc` sans alerte bloquante.

### Gate 3 — **Agrégats & OpeningScore**
- ✅ Table `aggregates_15min` peuplée sur -24h.
- ✅ Seuils & zscores produits, aucun NaN.
- ✅ CSV d’audit validé.

### Gate 4 — **Front UI & charts**
- ✅ Heatmap (bande×heure) opérationnelle (région sélectionnée).
- ✅ Timeline 28 MHz (USA/VK/ID/AS) OK (zoom, légendes).
- ✅ Drag & drop widgets + persistance layout.
- ✅ Dark mode, export PNG.

### Gate 5 — **Packaging Windows**
- ✅ Binaire/installeur, lecture chemin `%LOCALAPPDATA%` par défaut.
- ✅ Settings UI (chemin log, QTH lat/lon, régions, fenêtres).
- ✅ Auto‑start (optionnel) et watchdog basique.

### Gate 6 — **Release 1.0.0**
- ✅ Tests verts, tag `v1.0.0`, changelog publié.
- ✅ Bundle d’icônes, version affichée en UI.
- ✅ Documentation utilisateur (README rapide + FAQ parsing).

---

## 8) Commandes type (scripts)
```bash
# Dev front
pnpm dev

# Tests parsing/agrégats
pnpm test

# CLI debug
pnpm cli:parse --file "%LOCALAPPDATA%\Afreet\Aggregator\AggregatorLog.txt" --from -2h --stats --json > out.json
pnpm cli:agg --from -24h --rebuild

# Build app
pnpm build
pnpm tauri build   # (ou) electron-builder

# Versionning (Changesets)
pnpm changeset
pnpm changeset version
git push --follow-tags
```

---

## 9) Sécurité & perfs
- Lecture seule du log (pas d’écriture).
- DB locale (SQLite) — vacuum périodique, index ciblés, WAL mode.
- Pas d’upload externe par défaut (RGPD‑friendly).

---

## 10) Personnalisation & extensions
- Ajout d’autres régions (JA, ZL, PY, etc.) via `ref/regions.json`.
- Import de fichiers **Excel** KPI (SheetJS) pour comparer vs métriques calculées.
- ECharts map/geo advanced, annotations auto (pics d’ouverture).
- Option **WebLLM** pour “Insights” hors‑ligne.

---

## 11) Acceptation finale
- Démonstration en conditions réelles (≥ 48h d’ingestion).
- Validation visuelle (heatmap, timelines, rose) + chiffres clés.
- Livraison: binaire, sources Git, documentation, jeux de tests, référentiels DXCC.

---

### Annexe A — Mapping bandes (kHz → MHz)
- 80 m: 3500–4000 kHz | 40 m: 7000–7300 | 30 m: 10100–10150 | 20 m: 14000–14350 |
- 17 m: 18068–18168 | 15 m: 21000–21450 | 12 m: 24890–24990 | **10 m: 28000–29700**

### Annexe B — Schéma JSON spot (post‑parse)
```json
{{
  "ts_utc":"2025-11-10T15:34:55Z",
  "freq_khz":28031,
  "band_mhz":28,
  "dx_call":"4X0UK",
  "snr_db":20,
  "wpm":20,
  "cq_flag":1,
  "dxcc":"4X",
  "country":"Israel",
  "continent":"AS",
  "region":"Asia",
  "lat":31.0,
  "lon":35.0,
  "distance_km":3000.2,
  "azimuth_deg":132.5
}}
```
---

**Fin du prompt.**
