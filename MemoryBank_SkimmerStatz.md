# Memory Bank — Projet Skimmer/RBN
Dernière mise à jour: 2025-11-10 16:00Z

Objet: Document vivant pour suivre objectifs, décisions, jalons, risques, tâches et progrès du projet Skimmer/RBN.

## 1. Vision & objectifs clés
- App autonome Windows (Tauri recommandé) qui:
  1) lit et parse AggregatorLog.txt toutes 5 min (tail incrémental),
  2) enrichit spots (DXCC, continent, région, distance, azimut),
  3) calcule KPI et OpeningScore (0–100),
  4) persiste en SQLite (spots + agrégats 15 min),
  5) fournit un front React moderne (ECharts, shadcn/ui, drag & drop widgets),
  6) inclut outils de debug (CLI, JSON, tests),
  7) packagé pour Windows avec versionning propre.

## 2. Architecture synthèse (décision)
- Runtime: Tauri (Rust+JS) + React. Alternative: Electron (Node+JS) + React.
- Front: React+Vite, TailwindCSS, shadcn/ui, Apache ECharts, TanStack Table, Zustand, dayjs.
- Back local: scheduler 5 min, parse regex, enrichissement DXCC/geo, agrégats, SQLite.
- Référentiels: ref/dxcc_prefixes.json, continents.json, regions.json, bands.json.
- Packaging: Binaire Windows (installeur), lecture du log sous %LOCALAPPDATA% par défaut.

## 3. Données, métriques & formules
- Modèle SQLite: tables spots, aggregates_15min (index sur ts, band, region, call).
- Agrégation: fenêtre glissante 15 min, pas 5 min.
- KPI: count, uniques, snr_p90, distance_p90.
- OpeningScore = clamp(30*C + 30*U + 30*S + 10*D, 0, 100) avec zscore vs J-7 même tranche UTC.
- Seuils ouverture: 60 notable, 80 forte, 90 exceptionnelle.

## 4. Vues UI & fonctionnalités
- KPI Cards par bande; Heatmap bande×heure par région; Timeline par bande; Rose des azimuts; Carte monde (option); Table derniers spots.
- Layout drag & drop (react-grid-layout), persistance layout (localStorage/SQLite), export PNG/PDF.
- Panneau Insights (règles + stats, option WebLLM offline).

## 5. Structure repo (prévue)
/app
  /src/front (React, ECharts, shadcn, Zustand, pages & widgets)
  /src/back  (scheduler, parser, sqlite, dxcc, aggregates, bindings Tauri/Electron)
  /src/cli   (parse-log, aggregate, validate-dxcc)
  /public
  /ref (dxcc_prefixes.json, continents.json, regions.json, bands.json)
  /db (migrations.sql, seed.sql)
  /tests (samples parsing, unit tests)
README.md, CHANGELOG.md, package.json/Cargo.toml, config changesets ou semantic-release.

## 6. Jalons (gates) & critères
- Gate 1 Parsing OK: CLI parse-log, 0 erreur sur 1000 lignes, JSON conforme.
- Gate 2 Enrichissement DXCC OK: ≥99% mappés, distance/azimut corrects, validate-dxcc OK.
- Gate 3 Agrégats & OpeningScore: aggregates_15min peuplée -24h, zscores/seuils sans NaN, CSV audit.
- Gate 4 Front UI & charts: heatmap opérationnelle, timeline, drag&drop + persistance, dark mode, export.
- Gate 5 Packaging Windows: installeur, settings UI, auto-start (opt), watchdog.
- Gate 6 Release 1.0.0: tests verts, tag v1.0.0, changelog, doc utilisateur.

## 7. Décisions prises
- Recommandation runtime: Tauri (léger, accès FS natif, packaging propre). À confirmer par PO.
- Fenêtre agrégats: 15 min glissante, pas 5 min.
- Référentiels modifiables via UI settings (regions.json).

## 8. Questions ouvertes / à clarifier
- Chemin exact d’AggregatorLog.txt sur la machine cible (par défaut %LOCALAPPDATA%).
- Choix final runtime: Tauri vs Electron (contraintes d’équipe/outillage Windows).
- QTH skimmer (lat/lon) par défaut et gestion multi‑profils.
- Licence et source des données DXCC/prefixes (open data?) + fréquence de mise à jour.
- Volume log typique et exigences perfs (taille, rotation, verrouillage fichier).
- Besoin d’export Excel/CSV additionnel et formats attendus.

## 9. Risques & mitigation
- Parsing fragile face à log bruité → tests unitaires + CLI debug + échantillons variés.
- Référentiels incomplets → validate-dxcc, fallback continent, mise à jour régulière.
- Emballage Windows/permissions → Tauri privilégie user-mode, lecture seule du log.
- Performance SQLite → index ciblés, WAL mode, vacuum périodique.

## 10. Roadmap (haute niveau)
- Semaine 1: Gate 1 (CLI parse-log + tests), init repo, référentiels DXCC.
- Semaine 2: Gate 2 (enrichissement, calcul distance/azimut), DB spots.
- Semaine 3: Gate 3 (agrégats + OpeningScore), DB aggregates.
- Semaine 4: Gate 4 (Front UI, ECharts, layout), persistance.
- Semaine 5: Gate 5 (Packaging, Settings UI, watchdog).
- Semaine 6: Gate 6 (Release, doc, changelog).

## 11. Suivi & cadence
- Statut hebdo (lundi): avancement gates, risques, blocages.
- Changelog par release (Changesets/semantic-release).
- Règle: mettre à jour cette Memory Bank à chaque décision ou changement d’architecture.

## 12. Journal de progrès
- 2025-11-10: Création de la Memory Bank, lecture du prompt maître, extraction des objectifs et jalons.

Fin de document.