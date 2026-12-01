# GENESIS-001 implementation contract

All agents work in this single shared checkout and branch. Do not create extra agents or branches. Principal owns commits and pushes. Use native ES modules (.mjs); no runtime dependencies. All engine and discovery modules must run in browsers and Node with no DOM or Node imports.

## Ownership

- Simulation agent: `src/engine/`, `tests/engine*.test.mjs`, `docs/SIMULATION-MODELS.md`.
- Laboratory agent: `index.html`, `src/ui/`, `styles/`, UI-specific tests/docs.
- Discovery agent: `src/discovery/`, `atlas/`, `campaigns/`, discovery tests, discovery and atlas docs, `tools/discover.mjs`.
- Principal: `src/render/`, remaining tools/tests, project files, integration, qualification, research and release documentation.

## Engine API — `src/engine/index.mjs`

Exports `ENGINE_VERSION`, `FAMILIES`, `createExperiment(family, overrides={})`, `validateExperiment(input)`, `createWorld(definition)`, `restoreWorld(checkpoint)`.

`FAMILIES` is an object keyed by stable identifiers: `gray-scott`, `barkley`, `cyclic`, `life`, `lenia`, `physarum`, `hybrid`. Each descriptor has `name`, `description`, `parameters` (object keyed by parameter name, values `{label,min,max,step,default}`), `channels` (array of field names), `defaultChannel`, and `initializations` (array of supported initialization names).

Experiment JSON: `{schemaVersion:1, engineVersion:'0.1.0', id, name, description, family, seed:uint32, width, height, boundary:'wrap'|'reflect', parameters:{}, initialization:{kind, density}, render:{palette,channel,mode,gain}, steps, provenance:{}}`. Additional optional metadata may include `tags`, `observation`, `metrics`. Dimensions bounded 16..512; no unknown family or nonfinite values. All configurable initializations must use deterministic PRNG. Validation returns normalized definition or throws.

World: `definition` (normalized source definition), `parameters` (current), `width`, `height`, `tick`, `fields` (named Float32Array grids), `field` (default scalar field), optional `agents` with `x`, `y`, `angle` Float32Array. Methods `step(count=1)`, `paint(x,y,radius,value,channel?)`, `setParameter(key,value)`, `snapshot()`, `hash()`.

Paint coordinates/radius in cells; value in [0,1]; default channel defaultChannel. `step` increments semantic tick, fixed dt in parameters. `snapshot()` yields JSON-serializable `{schemaVersion:1,kind:'checkpoint',engineVersion,definition,tick,parameters,fields,...}` with PRNG and agents sufficient for exact continuation. `restoreWorld()` validates and restores. Hash covers complete evolving state and current parameters, deterministic within documented JS backend. Interactive parameter changes and paint are preserved by checkpoints. Definition export/restart is explicitly separate from checkpoint continuation.

## Rendering — `src/render/color.mjs`

Exports `PALETTES` (object palette name -> color stops), `colorize(world, options={}, output?)` -> RGBA Uint8ClampedArray. Options `{palette,channel,mode:'scalar'|'gradient'|'contour',gain}`. Renderer never mutates state. `ember`, `lagoon`, `mineral`, `mono`, `phase` palettes. Principal implements. Browser Canvas puts ImageData; CLI encodes PNG using Node zlib.

## Metrics and search — `src/discovery/index.mjs`

Exports `measureWorld(world, previousField?)` returning numeric metrics including `mean`, `variance`, `occupancy`, `entropy`, `activity`, `edgeDensity`, `components`, `bounded`; `featureVector(metrics)`, `runCampaign(config, hooks={})` async -> report, and `mutateExperiment(def, seed, strength=0.1)`.

Campaign `{id, seed, families:[...], candidates, steps, width, height, strategy:'random'|'latin'|'novelty', retain, ...}`. Hook `onProgress({completed,total,candidate,best})`; browser worker imports same module. Report includes config, candidate results with definitions/metrics/hash/retention/failure reasons, retained definitions and summary. Keep runtime/resource bounds. Coordinate details with principal and UI agent.

## Atlas — `atlas/index.json`

An array of normalized experiment definitions with `id`, `name`, `family`, `description`, `tags`, `steps` (curated observation tick), `provenance` and measured `metrics`/`observation`. UI fetches array and loads createWorld then advances to steps cooperatively. Optional `atlas/thumbnails/{id}.png` produced by principal. Each entry reproducible; do not invent observed behaviours. Aim 25–50 only if diversity and maturity justify.

## Product direction

A microscope/terrarium/synthesizer instrument: large luminous simulation, quiet dark charcoal chrome, warm ivory typography, cyan/lime accents, deliberate controls. Atlas, experiment inspector, live instrumentation, discovery worker, full screen canvas. No imagegen; all specimen imagery must be generated from actual simulation state.
