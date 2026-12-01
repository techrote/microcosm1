# Phenomenon Atlas

The Atlas contains **32 reproducible specimens across seven simulation families**: 24 search-derived outcomes and 8 explicitly constructed reference controls. Every entry has an experiment definition, deterministic seed, parameters, observation tick, canonical state hash, measurements and provenance. Names describe visual associations; they do not assert biological status.

## Start here

- **Lacuna Reef** is the default reference chemistry plate. Pause, paint activator, single-step, and compare the disturbed run with a saved checkpoint.
- **Repellent Tide** demonstrates an actual two-way hybrid: agents avoid the chemical they also deposit. Its moving chemical fronts distinguish it from static morphology.
- **Chromatic Faults** shows discrete phase fronts rather than continuous chemistry.
- **Expanding Diadem** begins as a ring and develops many fragments over the longer observation window; it is deliberately labeled a transient.
- **Ember Reticulum** exposes agent-written trails.
- **Glider Convoy** provides a well-understood discrete reference for movement and deterministic stepping.

## Complete inventory

| Name | Stable id | Family | Cells | Observation tick | Origin |
| --- | --- | --- | --- | --- | --- |
| Lacuna Reef | `lacuna-reef` | gray-scott | 128×128 | 1800 | Reference |
| Repellent Tide | `repellent-tide` | hybrid | 96×96 | 1100 | Search |
| Avoidance Orchard | `avoidance-orchard` | hybrid | 96×96 | 1100 | Search |
| Chemical Confluence | `chemical-confluence` | hybrid | 96×96 | 1100 | Search |
| Flowing Weft | `flowing-weft` | hybrid | 96×96 | 1000 | Search |
| Aligned Shoals | `aligned-shoals` | gray-scott | 96×96 | 1600 | Search |
| Tidal Veil | `tidal-veil` | gray-scott | 96×96 | 1600 | Search |
| Lagoon Passages | `lagoon-passages` | gray-scott | 96×96 | 1600 | Search |
| Pearl Field | `pearl-field` | gray-scott | 96×96 | 1600 | Search |
| Held Aperture | `held-aperture` | gray-scott | 96×96 | 1600 | Search |
| Ember Reticulum | `ember-reticulum` | physarum | 96×96 | 700 | Search |
| Gardeners’ Maze | `gardeners-maze` | hybrid | 96×96 | 700 | Search |
| Angular Memory | `angular-memory` | physarum | 96×96 | 700 | Search |
| Restless Tributaries | `restless-tributaries` | physarum | 96×96 | 700 | Search |
| Junction Field | `junction-field` | physarum | 96×96 | 700 | Search |
| Ember Estuary | `ember-estuary` | barkley | 96×96 | 420 | Search |
| Crescent Relay | `crescent-relay` | barkley | 96×96 | 420 | Search |
| Chromatic Faults | `chromatic-faults` | cyclic | 96×96 | 420 | Search |
| Prism Vortices | `prism-vortices` | cyclic | 96×96 | 420 | Search |
| Ivory Labyrinth | `ivory-labyrinth` | lenia | 64×64 | 320 | Search |
| Expanding Diadem | `expanding-diadem` | lenia | 64×64 | 320 | Search |
| Restless Filaments | `restless-filaments` | lenia | 64×64 | 320 | Search |
| Slow Meander | `slow-meander` | lenia | 64×64 | 320 | Search |
| Radial Brocade | `radial-brocade` | lenia | 64×64 | 320 | Search |
| Island Census | `island-census` | lenia | 64×64 | 320 | Search |
| Glider Convoy | `glider-convoy` | life | 96×96 | 64 | Reference |
| Acorn Ledger | `acorn-ledger` | life | 128×128 | 256 | Reference |
| Coral Rule | `coral-rule` | life | 96×96 | 180 | Reference |
| Seeds Field | `seeds-field` | life | 96×96 | 160 | Reference |
| Split Horizon | `split-horizon` | barkley | 128×128 | 600 | Reference |
| Radial Memory | `radial-memory` | physarum | 128×128 | 700 | Reference |
| Eightfold Landing | `eightfold-landing` | physarum | 128×128 | 700 | Reference |

## Provenance and reproducibility

The application reads `atlas/index.json`. PNGs in `atlas/thumbnails/` are generated directly from those definitions at their declared observation ticks; they are not source state. An experiment can be reproduced with:

```sh
npm run lab -- run lacuna-reef --out output/lacuna-reef
npm run lab -- render repellent-tide --out output/repellent-tide
npm run lab -- validate atlas
node tools/render-atlas.mjs
```

Search entries record `provenance.campaign`, zero-based `provenance.candidate`, the search seed, strategy and original candidate id. Mutation descendants also record their parent id. Raw reports under `campaigns/results/` retain every candidate, including outcomes rejected from the Atlas. Manual controls explicitly carry `origin: manual-reference-control` and make no search-discovery claim.

Each `observation.stateHash` is the exact engine state fingerprint at the curated tick. It covers the evolving state, agent arrays, random state and computational parameters; changing a title or palette does not change physics. `observation.longHorizon` records a longer continuation from the same seed, with its own tick, state hash and measurements. All 32 retained worlds have these extended observations.

The research review sets `candidate-review*.json` and `reference-controls.json` are intermediate evidence, not additional Atlas specimens. `campaigns/curate-atlas.mjs` rebuilds the curated index from those records. See [research progression](../campaigns/RESEARCH.md) for how the final collection was selected.

## What the collection establishes

The repository records bounded trajectories through finite horizons, deterministic replay on the qualified engine, visually different structures, and measured differences in activity, occupancy and connectivity. The experiments do not establish biological life, reproduction, ecological fitness, chaos, long-term mathematical stability, or publication-level novelty.

A search-derived specimen means that its parameter/seed combination was generated and retained during this mission. The underlying algorithms are established models and are cited in the simulation documentation. A beautiful static morphology may be retained, but visual noise, duplicate stripes and near-identical spot regimes were rejected even when their heuristic score was high.

## Interpretation notes

- The component count uses a generic scalar threshold of 0.1 and four-connected topology. It is not an organism count.
- Activity is mean absolute field change over the recorded sampling interval; comparing two values requires matching that interval.
- Cyclic fields represent discrete phase labels, so their histogram and occupancy have a different meaning from chemical concentration.
- Lenia-like entries are continuous convolutional matter; no canonical mobile organism was established in this mission.
- Hybrid entries should be inspected through both activator and trail channels. Their visual resemblance to chemistry alone does not capture the agent feedback measured in the ablation experiment.
- Reference controls intentionally retain different initializations or rule sets; they are not counted as novel discoveries.
