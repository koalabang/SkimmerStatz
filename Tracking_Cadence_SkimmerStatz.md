# Cadence de suivi & rituels — Skimmer/RBN
Dernière mise à jour: 2025-11-10 16:08Z

## 1) Statut hebdomadaire (lundi)
Template:
- Semaine: YYYY‑WW
- Avancement par Gate: 1–6 (✅/⚠️/❌) + faits marquants
- Risques & blocages: description + plan d’action
- KPIs projet: nb tests verts, build, temps ingestion, taille DB
- Next week: objectifs prioritaires (Top 3)

Livraison: mettre à jour la section "Journal de progrès" dans la Memory Bank + commit `docs: weekly status`.

## 2) Changelog par release
- Conventions: Conventional Commits, Changesets (ou semantic-release)
- À chaque release:
  - version semver, tag `vX.Y.Z`
  - `CHANGELOG.md`: ajout des features, fixes, perf, docs
  - lien vers artefact (binaire Tauri/Electron)

## 3) Règles de mise à jour de la Memory Bank
- Mettre à jour après toute décision (runtime, schémas, KPI, UI majeure)
- Enregistrer questions ouvertes et réponses dès qu’elles sont tranchées
- Journal de progrès: au moins 1 entrée/semaine

## 4) Rituels journaliers
- Stand‑up (10 min): Hier / Aujourd’hui / Risques
- Focus time: 2×90 min pour tâches deep work (Parsing, agrégats, UI charts)

## 5) Definition of Done (DoD) par Gate
- Gate 1: tests parsing (≥1000 lignes), schéma JSON validé, CLI parse-log OK
- Gate 2: ≥99% DXCC mappés, validate-dxcc OK, distances/azimuts vérifiés
- Gate 3: agrégats J‑1 complets, zscores stables, CSV audit validé
- Gate 4: heatmap/timeline/rose visibles, drag&drop + persistance OK, export PNG
- Gate 5: installeur Win, settings UI, lecture %LOCALAPPDATA%, watchdog basique
- Gate 6: tests CI verts, tag v1.0.0, changelog publié, doc utilisateur

## 6) Checklist PR
- Tests passent localement (`pnpm test`)
- Lint/format OK
- Documentation mise à jour (README/Memory Bank si besoin)
- Conventional Commit message

Fin du document.