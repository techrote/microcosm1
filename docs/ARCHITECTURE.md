# Architecture and engineering decisions

## One numerical engine, two instruments

MICROCOSM has one implementation of every simulation kernel. Native ECMAScript modules run unchanged in Node.js and browsers. The browser is the interactive observation instrument; the headless CLI is the batch instrument. Neither implements an approximation of the other. Typed arrays hold scalar fields and agent coordinates. Rendering receives fields and produces RGBA without altering numerical state.

## Why this architecture

GENESIS-001 prioritizes a usable laboratory, reproducible searches, and portability in a cloud environment with no owner GPU. A CPU implementation with no runtime dependencies reduces installation burden and avoids maintaining separate GPU and reference code paths. The same files can be served statically, tested by Node, imported in a Web Worker, and packaged for offline use with a local server.

Rust/Wasm could improve tight-loop throughput and strengthen type checking, but would add a compiler and binding boundary during the initial mission. Python/NumPy would accelerate numerical prototyping but require a second browser engine or server process. WebGPU is attractive for large stencils and convolutions, but introduces adapter limits, floating-point variation, and unavailable-hardware qualification. Those are meaningful future experiments. They are not required to reproduce this laboratory.

This decision does not claim JavaScript is the fastest numerical backend. The measured capacity envelope is recorded separately. Direct convolution in continuous cellular matter is intentionally bounded and is a candidate for FFT or Wasm acceleration.

## World model

An inspectable, versioned experiment specifies family, width, height, boundary, parameters, initialization, seed, intended observation tick, visual mapping, and provenance. Each family owns its appropriate update semantics. The shared interface exposes named fields, semantic ticks, deterministic stepping, painting, parameter changes, snapshots, and hashes.

The common scalar field is a measurement projection. For example, Gray–Scott exposes activator concentration; the trail collective exposes its trail field. Metrics across families describe these projections and cannot establish that two underlying mechanisms are equivalent. Additional channels remain directly inspectable.

## Time and numerics

A semantic tick is one model update. Some models internally substep for stability; this is part of their documented algorithm. Browser animation requests determine how many whole ticks are attempted, never their mathematical duration. Pausing, displaying a different palette, taking a screenshot, or collecting metrics does not advance simulation time.

Float32 field writes and explicit seeded random streams make restart and checkpoint continuation reproducible in the tested backend. Elementary transcendental functions are provided by the JavaScript runtime. Long chaotic trajectories are not promised to be bit-identical across all engines or processor architectures. Tests and retained hashes identify the environment in which exact equality was established.

## Definitions and checkpoints

A definition describes a seeded experiment. Loading it constructs initial conditions and can advance to the documented observation tick. It does not contain interactive brush history.

A checkpoint captures the actual current fields, agents, parameters, random-generator state, and tick. Loading it continues the perturbed world. This distinction is visible in the UI and CLI. To preserve an interactive manipulation, export a checkpoint; to share a compact seed-based recipe, export a definition. Rendering preferences remain interpretation rather than model inputs.

## Discovery

Search generates candidate definitions, simulates and samples them, extracts structural and temporal descriptors, rejects degenerate states, and retains a diverse subset. Random, stratified Latin-style sampling, grid sweeps, and archive-guided mutation share the same evaluation path. The archive balances family coverage with descriptor distance and a heuristic quality score. The score is not a measure of life, intelligence, beauty, or scientific novelty.

Search runs in a browser Web Worker or a headless process. Candidate failures are recorded without discarding the whole campaign. World dimensions, populations, steps, candidate counts, and aggregate work have explicit bounds.

## Components and ownership

| Path | Responsibility |
| --- | --- |
| `src/engine/` | Validated experiments, numerical models, deterministic random streams, checkpoints |
| `src/render/` | Pure scalar/gradient/contour color interpretation |
| `src/discovery/` | Descriptors, scoring, mutation, search, diversity retention |
| `src/ui/` | Browser laboratory, Atlas, interaction, instrumentation and search worker |
| `atlas/` | Curated definitions and simulation-derived thumbnails |
| `campaigns/` | Actual campaign configurations, results, failures and lineage |
| `tools/` | Local server, static package, headless CLI, PNG encoding, qualification |
| `tests/` | Mathematical reference cases, reproducibility, containment and integration |
| `evidence/` | Measured qualification, performance and research records |

## Deliberate limits

GENESIS-001 is two-dimensional and CPU-based. It has no arbitrary code execution surface, user-supplied shader compiler, distributed search service, GPU path, or biological-life certification. The transport models are qualitative computational systems; spatial cell units and simulation time do not represent calibrated laboratory chemistry.
