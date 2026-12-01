# MICROCOSM

### Artificial life, morphogenetic matter and computational phenomena

MICROCOSM is a working instrument for exploring the space between equations, matter, life and visual form. Choose a computational world, disturb it, inspect its rules, measure what happens, and keep enough information to reproduce it.

![The MICROCOSM laboratory, rendered from an actual simulation](evidence/laboratory.png)

**GENESIS-001 · Seven simulation families · Shared browser and headless engine · No third-party runtime dependencies**

The evolving field is the centre of the laboratory. Its Atlas contains reproducible specimens drawn from recorded search campaigns and explicit reference controls. An independent discovery worker explores new parameter combinations while the main instrument remains available for observation.

The mission evaluated **236 candidates in six campaigns** and curated **32 Atlas worlds: 24 search-derived specimens and eight reference controls**. All 32 reproduce their recorded observation fingerprints. The [GENESIS-001 mission report](docs/GENESIS-001-REPORT.md) records the discoveries, controlled experiments, failed hypotheses and qualification evidence.

## Start the laboratory

**Open the ready-to-run [MICROCOSM.html](distribution/MICROCOSM.html) from the downloaded repository.** Save the HTML file to your computer and double-click it. The standalone instrument includes its engine, all 32 Atlas specimens, real thumbnails and discovery worker. It runs locally without Node.js, an account or a network connection. Chromium and Firefox are the qualified browsers.

For the source checkout and headless research tools, install **Node.js 22 or newer** and Git, then run:

```sh
git clone --branch genesis/microcosm-genesis-001 https://github.com/techrote/microcosm1.git
cd microcosm1
npm ci --ignore-scripts
npm start
```

Open **http://127.0.0.1:4173** in your browser. Keep the terminal open. The application runs locally; the simulation, Atlas, search and exported files do not require an account or a remote service.

If port 4173 is already in use:

```sh
npm start -- --port 4180
```

The source `index.html` uses normal HTTP module loading and should be opened through the supplied server. The built `MICROCOSM.html` is a separate self-contained file designed for direct opening.

### A portable evaluation folder

```sh
npm run build
```

The build creates **`dist/MICROCOSM.html`**, a single portable file. Double-click it, or copy it to another computer and open it in Chromium or Firefox. Its full application and discovery search work offline.

The same folder also retains the readable multi-file application and a local server launcher. If you prefer HTTP serving, open `dist/Start-MICROCOSM.cmd` on Windows or run:

```sh
cd dist
node launch.mjs
```

Only the optional server launcher requires Node.js; the standalone HTML does not. The source checkout provides the headless research tools as well. [Offline package details](docs/OFFLINE-PACKAGE.md) explain how source integrity and worker equivalence are checked.

## Your first five minutes

Start with **Lacuna Reef**. Pause it, step once, then resume. Paint a small patch into the activator field and watch the disturbance evolve. Restart from its seed to recover the unmodified experiment.

Then open **Repellent Tide**, **Ember Estuary**, **Chromatic Faults**, **Ivory Labyrinth**, and **Radial Memory**. These use different computational mechanisms: reciprocal agent/chemical feedback, excitable activation/recovery, discrete phase invasion, nonlocal continuous growth, and mobile agents reinforcing a shared trail field. The differences are in their rules and state, not just their palettes.

Select **Observe**, place a point probe, and watch the numerical trace. Pin a reference state before changing parameters. Select **Record → Export exact checkpoint** when you want to preserve an intervention.

The [owner evaluation guide](docs/OWNER-EVALUATION.md) provides five-, fifteen- and thirty-minute routes, an automated discovery exercise, and technical qualification commands. The in-app book button opens a concise first-experiment guide.

## Computational matter

| Family | Mechanism | Useful first specimens |
| --- | --- | --- |
| Gray–Scott | Two reacting and diffusing chemical fields, anisotropic diffusion and spatial feed variation | Lacuna Reef, Aligned Shoals, Tidal Veil |
| Excitable medium | Barkley activation/recovery dynamics with travelling excitation | Ember Estuary, Crescent Relay, Split Horizon |
| Cyclic automaton | Discrete phases invade their predecessors through a local threshold rule | Chromatic Faults, Prism Vortices |
| Outer-totalistic life | Binary cellular matter with editable birth/survival rules | Glider Convoy, Acorn Ledger, Coral Rule |
| Continuous cellular matter | Normalized radial convolution and a smooth growth function | Ivory Labyrinth, Expanding Diadem, Radial Brocade |
| Trail collective | Sensing agents reinforce a diffusing, evaporating trail field | Radial Memory, Ember Reticulum, Angular Memory |
| Chemical gardeners | Agents sense and deposit chemical activator; their trail alters local reaction feed | Gardeners’ Maze |

The continuous cellular family is Lenia-inspired. Its retained patterns are not asserted to be canonical named Lenia organisms. The trail collective is a computational agent model, not a physical or biological Physarum experiment. Mathematical formulations, update ordering and parameter meanings are recorded in [Simulation models](docs/SIMULATION-MODELS.md).

## The interactive instrument

- Play, pause, exact single-tick stepping, seeded restart and simulation speed control.
- Searchable Atlas with real simulation thumbnails and reproducible observation ticks.
- Family-specific parameters, exact numeric entry, Life B/S rules, seeded mutations and new-world construction.
- Paint and erase, field-channel selection, point probes, zoom and pan.
- Independent palettes, scalar/gradient/contour mappings and optical gain.
- Occupancy, value entropy, activity, edge density, component counts, histograms and numerical traces.
- Pinned reference-state comparison and branching from a captured state.
- JSON definitions, exact checkpoints, a session checkpoint timeline, PNG field export and CSV measurements.
- Bounded worker-based search with candidate inspection, cancellation and complete report export.

See [Laboratory controls and persistence](docs/LABORATORY.md) for detailed semantics. In particular, **value entropy is a histogram descriptor**; it does not measure spatial arrangement. Activity depends on sampling lag, which is recorded in CSV exports.

### Two kinds of reproducibility

**A definition** records the current rules, initial conditions and seed. Importing it starts a fresh experiment at tick zero. Atlas loading additionally advances to the recorded observation tick.

**An exact checkpoint** records current fields, agents, live parameters, tick and random state. It preserves brush interventions and restores continuation. Use checkpoints when sharing a modified world.

The engine uses explicit deterministic random streams and Float32 fields. Same-backend restart and checkpoint continuation are tested. Transcendental functions and chaotic trajectories can differ across JavaScript engines or hardware; cross-platform equality is qualified only where the recorded evidence establishes it.
## Headless laboratory

The CLI imports the same simulation modules used by the browser. Run `npm run lab -- help` for the complete command reference.

```sh
# List and validate the retained collection.
npm run lab -- atlas
npm run lab -- validate atlas

# Reproduce a specimen and export numerical and visual evidence.
npm run lab -- run lacuna-reef --out output/lacuna
npm run lab -- render ember-estuary --scale 4 --out output/estuary

# Compare measured descriptors.
npm run lab -- compare lacuna-reef ivory-labyrinth

# Execute an actual bounded search campaign.
npm run lab -- search --families gray-scott,hybrid --strategy novelty --seed 731 --candidates 24 --steps 600 --size 64 --retain 8 --out output/search

# Sweep one parameter while retaining each run's provenance.
npm run lab -- sweep lacuna-reef feed --min 0.02 --max 0.06 --count 8 --steps 1000 --out output/feed-sweep

# Measure the current machine rather than assuming a performance target.
npm run lab -- benchmark --families gray-scott,physarum --sizes 64,128,256 --steps 60 --repeat 3 --out output/benchmark.json
```

Passing a checkpoint file to `run` resumes its saved state; `--steps` then means **additional** ticks. Definitions, by contrast, construct a fresh world. Run outputs include the actual final tick and state fingerprint.

## Discovery and research

Search implements random sampling, stratified Latin-style sampling, and archive-guided novelty/mutation. The CLI also supports grid-like one-parameter sweeps. Candidates evolve, are measured, and enter a diversity archive; degenerate candidates and numerical failures are recorded separately.

A candidate's score is a search heuristic. It is not a measure of biological life, intelligence, beauty, or novelty to science. Retained specimens distinguish automated-search origins from manually configured reference controls. Named worlds are observations at explicit ticks, with provenance and measured descriptors.

- [Discovery and metrics](docs/DISCOVERY.md) explains search, descriptors and failure handling.
- [Architecture](docs/ARCHITECTURE.md) explains the shared engine, CPU choice, world model and deterministic boundaries.
- [Research sources](docs/RESEARCH-SOURCES.md) records the mathematical and computational prior art.
- [Measured performance](docs/PERFORMANCE.md) reports 31 cloud workloads with raw wall-clock and process CPU samples.
- `campaigns/` retains actual campaign definitions, results and candidate histories.
- `atlas/index.json` is the authoritative retained specimen index.
- `evidence/` holds qualification outputs, image evidence and measured performance.

## Qualification

The final integrated suite passes **78 tests**. Full qualification reproduces all **32 Atlas specimens**, and browser evidence records **25 successful interaction/delivery checks** across explicitly retained sessions. [Packaged-application CI](evidence/ci-final.json) passed on Linux with Node 22 and 24 and on Windows with Node 24. The [mission report](docs/GENESIS-001-REPORT.md#qualification-and-evidence) explains the exact scope and source commits.

```sh
npm test
npm run build
npm run qualify
```

The automated suite checks numerical invariants, reference behaviour, deterministic seeds, exact checkpoint continuation, malformed inputs, metrics and search. The qualification runner validates and reproduces Atlas entries and records machine-readable results. Consult the retained evidence for exact commands, environment and outcomes; hosted CPU measurements are not owner hardware measurements.

Browser interaction qualification is optional and requires a separately installed Playwright package and its browsers:

```sh
node tools/browser-qualify.mjs
```

Run `npm run build` first. The script starts its own local server, checks real GUI workflows, then opens the standalone file with networking disabled in both browsers. It writes `evidence/browser-ui.json` plus screenshots. `MICROCOSM_PLAYWRIGHT_MODULE`, `MICROCOSM_CHROMIUM_EXECUTABLE` and `MICROCOSM_FIREFOX_EXECUTABLE` can select an existing installation. `--chromium-only` explicitly skips Firefox; `--skip-offline` explicitly skips the standalone artifact. `MICROCOSM_OFFLINE_FILE` selects a different generated HTML path. These are test dependencies; the delivered laboratory itself has none.

## Scope and practical limits

This first laboratory is two-dimensional and CPU-based. It does not claim GPU acceleration, physical realism, biological life, universally stable parameter settings, or bit-identical long trajectories on every runtime. Direct radial convolution is substantially more expensive than local grid rules. Agent populations, dimensions, experiment files and campaigns are bounded to keep the instrument usable.

Browser searches deliberately use smaller limits than headless campaigns. Session checkpoints remain in memory until exported. PNG export captures the native-resolution field; the CLI can generate scaled presentation images. There is no video recorder, distributed search service or 3D backend in GENESIS-001.

The project is structured so that a future accelerated backend can be compared against a clear CPU reference, while the existing laboratory remains useful on its own.

## Source map

| Directory | Role |
| --- | --- |
| `src/engine/` | World schemas, seeded initialization, numerical kernels, state snapshots and hashes |
| `src/render/` | Pure state-to-colour mappings |
| `src/discovery/` | Measurements, descriptors, candidate generation, mutation and diversity archive |
| `src/ui/`, `styles/` | Browser laboratory, scientific controls and discovery worker |
| `atlas/` | Curated definitions and regenerated specimen thumbnails |
| `campaigns/` | Executed computational experiments and retained outcomes |
| `tools/` | Local launch, build, CLI, image generation and qualification |
| `tests/` | Automated behavioural, numerical and robustness checks |
| `docs/`, `evidence/` | Explanations, research provenance and reproducible results |
