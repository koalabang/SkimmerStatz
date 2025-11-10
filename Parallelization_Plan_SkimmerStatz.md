# Plan de parallélisation (Multi-task) — Skimmer/RBN
Dernière mise à jour: 2025-11-10 16:10Z

Objectif: maximiser l’avancement en parallèle tout en contrôlant les dépendances et interfaces.

## Règles générales
- Une seule source de vérité pour schémas SQLite et APIs (contrats versionnés)
- Feature flags/stubs pour permettre au Front d’avancer avant disponibilité des données réelles
- Points de synchronisation hebdo entre tracks A/B/C

## Découpage par tracks

### Track A — Pipeline Back
- A1 Parsing & CLI (Gate 1)
- A2 Enrichissement DXCC + géo (Gate 2)
- A3 Scheduler + Agrégats + OpeningScore (Gate 3)
- A4 Exposition APIs/commands (getKpi, getHeatmap, getAzimuthRose, listBands/Regions)

Livrables stubs rapides: `mock-db.sqlite`, commandes Tauri simulées.

### Track B — Front UI
- B1 Setup React+Vite+Tailwind+shadcn/Zustand
- B2 Widgets en mode stub (KPI Cards, Heatmap, Timeline, Table)
- B3 Intégration réelle avec APIs Track A (après Gate 3)
- B4 Layout drag & drop + persistance

### Track C — DevOps/Release
- C1 Git + CI + Conventional Commits
- C2 Changesets/semantic-release
- C3 Packaging Tauri/Electron
- C4 Documentation utilisateur

## Interfaces & contrats
- Schéma JSON spot (Annexe B) — immuable pour Gate 1–3 (évolutions via versioning)
- SQLite: tables `spots`, `aggregates_15min` (migrations versionnées)
- API: getKpi/getHeatmap/getAzimuthRose/listBands/listRegions (doc de contrat)

## Synchronisations clés
- Semaine 1: valider regex + schéma JSON; Front commence B1/B2 (stub)
- Semaine 2: livrer module DXCC + règles régions; Front raccorde filtres et UI de sélection
- Semaine 3: livrer agrégats + OpeningScore; Front bascule sur données réelles
- Semaine 4: finaliser widgets + layout; DevOps prépare packaging

## Risques & garde‑fous
- Incohérence de schémas → migrations versionnées + changelog technique
- Perf insuffisante → profiler tail/SQLite, index, WAL, vacuum
- Droits Windows → Tauri user-mode, lecture seule du log, path configurable

Fin du document.