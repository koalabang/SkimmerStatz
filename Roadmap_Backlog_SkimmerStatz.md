# Roadmap & Backlog — Skimmer/RBN
Dernière mise à jour: 2025-11-10 16:05Z

Objectif: décomposer le plan en tâches actionnables, avec dépendances, priorités et possibilités de parallélisation.

## Vue synthèse des tracks (multi-task)
- Track A — Pipeline Back (parse + enrichissement + agrégats + DB)
- Track B — Front UI (React, ECharts, widgets, layout, persistance)
- Track C — DevOps/Release (Git, tests, packaging Windows, changesets)

Ces tracks peuvent avancer en parallèle, avec synchronisation sur schémas SQLite et APIs.

---

## Gate 1 — Parsing OK (priorité haute)
- [A] Initialiser monorepo /app (squelettes src/front, src/back, src/cli, ref, db, tests)
- [A] Implémenter regex parser (PCRE) + mapping bande (kHz→MHz)
- [A] CLI `parse-log` (options --file, --from/--to, --sample, --json, --stats)
- [A] Échantillons de test (vrais/faux positifs, lignes partielles, caractères spéciaux)
- [A] Tests unitaires (extraction SNR, WPM, CQ, band)
- [A] Journalisation/format JSON conforme (schéma Annexe B)

Dépendances: aucune (kick-off).

## Gate 2 — Enrichissement DXCC
- [A] Charger `ref/dxcc_prefixes.json`, `continents.json`, `regions.json`, `bands.json`
- [A] Fonctions geodesy (haversine distance_km, azimuth_deg)
- [A] Règles des régions analytiques (USA, Indonesia, Asia, Australia, NonEU) + config UI
- [A] CLI `validate-dxcc` (détecte préfixes inconnus, fallback)
- [A] Tests de cohérence (≥99% mappés, cas connus pour distances/azimuts)

Dépendances: Gate 1 OK.

## Gate 3 — Agrégats & OpeningScore
- [A] Scheduler 5 min, fenêtre glissante 15 min (pas 5 min), offset persistant `state/offset.json`
- [A] Calcul KPI: count, uniques, snr_p90, distance_p90
- [A] Calcul zscores vs historique J-7 + clamp OpeningScore (0–100)
- [A] Table `aggregates_15min` + index (db/migrations.sql)
- [A] Script `cli/aggregate --from -24h --rebuild` + export CSV audit
- [A] Sanity checks KPI (count>=uniques, snr_p90>=mean, pas de NaN)

Dépendances: Gate 2.

## Gate 4 — Front UI & charts
- [B] Bootstrap React+Vite, Tailwind, shadcn/ui, Zustand, ECharts
- [B] KPI Cards (OpeningScore, Count, Uniques, SNR_p90, Distance_p90)
- [B] Heatmap bande×heure (par région sélectionnée)
- [B] Timeline par bande (zoom/range) + légendes
- [B] Rose des azimuts (histogramme directionnel)
- [B] Table "Derniers spots" + filtres + export CSV
- [B] Layout drag & drop (react-grid-layout), persistance (localStorage/SQLite)
- [B] Dark mode + export PNG/PDF

Dépendances: Gate 3 (APIs/KPI disponibles). Certaines pages mockables avant (stubs).

## Gate 5 — Packaging Windows
- [C] Config Tauri (ou Electron) pour accès FS user, binaire/installeur
- [C] Settings UI: chemin log, QTH lat/lon, régions, fenêtres
- [C] Auto-start (optionnel) + watchdog basique
- [C] Lecture par défaut sous %LOCALAPPDATA% (gestion rotation/vidage)

Dépendances: Gates 1–4 pour un binaire utile.

## Gate 6 — Release 1.0.0
- [C] CI: tests parsing/agrégats (vert)
- [C] Changesets (ou semantic-release): version semver, CHANGELOG.md, tag git vX.Y.Z
- [C] Bundle d’icônes, affichage version en UI
- [C] Documentation utilisateur (README rapide + FAQ parsing)

Dépendances: Gates 1–5.

---

## Backlog détaillé (par track)

### Track A — Pipeline Back
- Créer `db/migrations.sql` (tables spots, aggregates_15min, index)
- Implémenter tail incrémental avec offset persisté et gestion rotation
- Parser: robustesse (retry/backoff si verrou I/O)
- Enrichissement: module DXCC/prefixes + cache mémoire
- Agrégats: planificateur et job glissant (pas 5 min)
- Export CSV d’audit (agrégats)

### Track B — Front UI
- Setup structure pages & widgets
- Intégration ECharts: heatmap, timeline, rose, scatter geo (option)
- TanStack Table pour "Derniers spots"
- Gestion d’état global (filtres, plage temporelle, layout) via Zustand
- Layout drag & drop + persistance profil utilisateur
- Export PNG/PDF

### Track C — DevOps/Release
- Git + Conventional Commits
- CI basique (build + tests)
- Changesets / semantic-release config
- Packaging Tauri/Electron pour Windows
- README, CHANGELOG, documentation utilisateur

---

## Parallélisation (proposition)
- Semaine 1–2: Track A (Parsing+DXCC) en priorité; Track B démarre en parallèle (squelette UI, thèmes, composants bases). Track C initialise CI et conventions.
- Semaine 3: Track A (agrégats+OpeningScore); Track B implémente KPI Cards/Heatmap avec données stub puis réelles.
- Semaine 4: Track B finalise widgets/layout; Track C prépare packaging.
- Semaine 5: Packaging + Settings UI.
- Semaine 6: Release + doc.

---

## Dépendances externes & assets à préparer
- Fichiers référentiels: dxcc_prefixes.json, continents.json, regions.json, bands.json
- Échantillons de log (≥1 000 lignes) pour tests
- Icônes/app branding

## Points de vérification
- Performance tail+SQLite sur volumes réels
- Qualité mappage DXCC et distances
- UX charts et lisibilité des insights

## Statut & notes
- 2025-11-10: Backlog initial créé à partir du prompt maître.