# Simulation models and numerical contract

MICROCOSM 0.1.0 has seven simulation families. They share storage, validation, seed handling, boundary conventions and checkpoint interfaces. They deliberately retain different update rules. Every rendered image is generated from a numerical state; changing palette or gain does not alter a model.

## Guide

- **Common substrate** — precision, topology, time, reproducibility and resource bounds.
- **Gray–Scott chemistry** — autocatalysis, anisotropic diffusion and heterogeneous feed.
- **Excitable medium** — Barkley activation and recovery waves.
- **Cyclic automaton** — discrete phase invasion on a configurable neighbourhood.
- **Outer-totalistic life** — editable binary rules and verified travelling structures.
- **Continuous cellular matter** — normalized radial convolution and smooth growth.
- **Trail collective** — mobile agents that sense, deposit and reorganize a field.
- **Chemical gardeners** — reciprocal chemical / agent coupling and ablation semantics.
- **Initialization and intervention** — what seeds, brushes and parameter edits mean.
- **Checkpoints and fingerprints** — exact continuation and its limits.
- **Qualification and limitations** — what the automated evidence establishes.

## Common substrate

Each world has an integer width and height, a boundary mode, a uint32 seed, typed scalar fields and a semantic tick. Fields are row-major `Float32Array` values, indexed by `y * width + x`. Intermediate arithmetic uses JavaScript numbers (binary64) and every field write rounds to Float32. Agent positions and headings are also Float32; cyclic states use Uint8 internally and a normalized Float32 phase field for observation. No simulation depends on wall time, rendering frame rate, ambient `Math.random()` or DOM APIs.

The seed initializes Mulberry32. Its uint32 state advances explicitly and is saved with checkpoints. Two runs on the same implementation and JavaScript backend with identical inputs and the same sequence of steps and interventions must give identical evolving fields, agent arrays, RNG states and fingerprints. Batching `step(30)` is equivalent to thirty calls to `step()`.

A semantic tick is one cellular generation or one agent movement / field update. Gray–Scott, Barkley and continuous cellular matter additionally have an explicit `dt` parameter: model time advances by `dt` per tick. Chemistry and Barkley subdivide this interval using parameter-derived internal steps; subdivision does not depend on machine speed. In the hybrid model, one tick is one agent update followed by one chemical interval, so changing chemical `dt` changes the relative timescales of agents and chemistry. The saved state records the semantic tick and current parameters, not a cumulative integral of past time-step values. Multiplying `tick` by the current `dt` reconstructs elapsed model time only when `dt` has remained constant. Exact continuation after a time-step edit is supported; reconstruction of the earlier edit history is not.

### Boundaries

`wrap` is a periodic rectangular torus. `reflect` uses mirrored ghost cells with the edge cell repeated: coordinate `-1` maps to `0`, `-2` maps to `1`, and `width` maps to `width-1`. This is a cell-centred zero-normal-gradient convention for fields. Larger sensor and convolution offsets use the same repeated reflection. Agents reflect their position and heading when they cross an edge. A reflected cellular boundary repeats edge states in its neighbourhood count; it does not mean an empty exterior.

Changing dimensions changes the domain and the number of lattice sites. It does not automatically refine a fixed physical domain. Barkley explicitly exposes `dx`; the other families use cell units, and Lenia kernel radius is measured in cells. Comparisons across resolutions must account for this distinction.

### Bounds and failure behaviour

Definitions allow 16–512 cells per dimension, at most 32,768 agents, and kernel radii of 3–12 cells. A single `step(count)` accepts at most 1,000,000 ticks; interactive and search callers apply smaller scheduling budgets. Serialized definitions and their metadata are limited to 1,000,000 JavaScript string code units. The guard checks `JSON.stringify(...).length`, not UTF-8 byte length; checkpoint field arrays have separate dimensional and population bounds. Parameters must be finite, typed numbers within the ranges in `FAMILIES`; integer-valued rules, populations and neighbourhood radii are checked as integers. Unknown family identifiers, parameter names, schema versions, engine versions, channels and initialization names are rejected.

Chemical states outside `[0,4]`, or nonfinite updates, fail the world with a descriptive error. Negative chemical values within `1e-6` of zero are rounded to zero only as a numerical tolerance. Barkley similarly guards its invariant unit square. Trail fields and continuous cellular mass have model-specific unit bounds. Search owns candidate isolation: an individual failure must be recorded and must not invalidate a whole campaign. Resource bounds and numerical checks contain computation; they do not prove all dynamical systems are stable for arbitrary time.

The Gray–Scott subdivision rule depends on parameters rather than the evolving maximum concentration and is not a general stability certificate for every imported state in `[0,4]`. A bounded, structurally valid checkpoint can still fail its next numerical step. A failed tick is not transactional: earlier internal substeps, agent moves or field updates can already have occurred before a guard throws, even though the semantic tick has not incremented. Discard that failed candidate or restore a previously valid checkpoint rather than interpreting its partially advanced state as a completed tick.

## Gray–Scott chemistry

The primary mathematical reference is [Pearson, *Complex Patterns in a Simple System* (1993)](https://arxiv.org/abs/patt-sol/9304003). MICROCOSM implements the dimensionless autocatalytic reaction terms:

\[
\partial_t u = D_u L_a(u)-uv^2+F(x,T)(1-u),\qquad
\partial_t v = D_v L_a(v)+uv^2-[F(x,T)+k]v.
\]

Here `u` is the supplied substrate and `v` the activator. `feed` is the supply/removal rate, `kill` the extra activator removal rate, and `diffusionU` / `diffusionV` set transport strength. These discrete coefficients are not the physical diffusion constants from Pearson's particular spatial mesh.

MICROCOSM's nine-point stencil is explicitly:

\[
L_a(z) = 0.2(1+a)(z_E+z_W)+0.2(1-a)(z_N+z_S)
       +0.05(z_{NE}+z_{NW}+z_{SE}+z_{SW})-z_C.
\]

The weights sum to zero, the neighbour weights are nonnegative over the allowed anisotropy range, and a uniform field has zero discrete diffusion. Positive `anisotropy` favours horizontal spread, negative values favour vertical spread. At zero anisotropy, this weighted stencil approximates `0.3` times the continuum Laplacian for unit cell spacing. It should not be mistaken for the unscaled five-point stencil in the Barkley family.

For standalone chemistry,

\[
F(x)=\operatorname{clip}_{[0,0.15]}\left(F_0+g\left(\frac{2x}{W-1}-1\right)\right),
\]

where `g = feedGradient`. A gradient remains a fixed spatial source; it is not advected. There is no general advection solver in this release. Hybrid worlds add the trail-feed term documented below.

One semantic interval `dt` is divided into

\[
m=\left\lceil dt\max\{3,2(D_u+1)\}\right\rceil
\]

explicit Euler substeps, with a minimum of one. Fields are double-buffered at every substep. Both reactions use the same old `u,v`. The rest state `(u,v)=(1,0)` is invariant. This implementation is a controlled finite lattice experiment, not a claim of converged continuum accuracy. Morphology can depend on the stencil, lattice size, time step and seed distribution.

Default seeds are multiple noisy finite patches near `(u,v)=(0.5,0.25)` in resting substrate. The `noise` initialization uses `v=min(0.5,density*(0.5+rng))` and `u=1-1.8v`, so density controls noise amplitude continuously. Center, ring and stripe options provide geometrically distinct initial conditions.

## Excitable medium

The equations follow [Barkley, *A model for fast computer simulation of waves in excitable media* (1991)](https://doi.org/10.1016/0167-2789(91)90194-E), with an [author-hosted full text](https://warwick.ac.uk/fac/sci/maths/people/staff/dwight_barkley/home_page/papers/barkley_-_1991_-_phys_d_nonlinear_phenom.pdf):

\[
\partial_t u = \epsilon^{-1}u(1-u)\left(u-\frac{v+b}{a}\right)+D\nabla^2u,
\qquad \partial_t v=u-v.
\]

`u` is excitation; `v` is recovery. Increasing `b/a` raises the excitation threshold. `epsilon` controls the fast reaction timescale. Recovery does not diffuse. The numerical Laplacian is the standard cardinal stencil `(uE+uW+uN+uS-4u)/dx²`.

This implementation uses simultaneous explicit Euler updates, not Barkley's fast inactive-region or semi-implicit algorithms. It subdivides `dt` so each internal step is at most:

\[
h_{\max}=\min\left(\frac{0.2}{4D/dx^2},\frac{0.2\epsilon}{1+(1+b)/a}\right).
\]

The actual step is `dt/ceil(dt/hmax)`. This deliberately conservative rule limits internal steps relative to the fast reaction timescale and diffusion coefficient. It does not estimate truncation error or establish that a wave front is spatially resolved at the selected `dx`; convergence requires a separate mesh/time-refinement study. Values are guarded against leaving the unit square, with only floating-point-sized boundary corrections. The code does not suppress small positive excitation values.

The default `spiral` initialization intersects an excited half-plane with a refractory half-plane. It seeds broken wave fronts rather than prescribing the later spirals. Wave, ring, scattered excitation and random excitation/recovery initializations are also available. The observations are computational excitable waves; no cardiac or chemical experimental calibration is implied.

## Cyclic automaton

A cell has an integer state `s` in `0..K-1`. Let `q=(s+1) mod K`. Count neighbours in a Moore square of radius `r`, excluding the centre. If at least `threshold` neighbours are in state `q`, the cell advances to `q`; otherwise it retains `s`. All cells update synchronously. Radius one has eight neighbours; radius two has twenty-four. State count is 3–24 and threshold is 1–8.

This successor-invasion family is distinct from binary life and continuous chemistry. Random initial phases can organize into moving bands or rotating phase boundaries. Sectors and spiral phase seeds allow a controlled alternative to random initialization. The display field is `phase=s/(K-1)`, not concentration or biological population. A cyclic colour map makes the state order legible; changing it has no effect on invasion.

Changing state count interactively maps existing integer states modulo the new count. Changing radius rebuilds only neighbourhood lookup tables. The next generation still uses one complete old state.

## Outer-totalistic life

A cell is zero or one. It counts its eight Moore neighbours. A dead cell becomes one if bit `count` is present in `birthMask`; a live cell stays one if that bit is present in `survivalMask`. Thus `B3/S23` is `(birthMask,survivalMask)=(8,12)`. `parseLifeRule()` and `formatLifeRule()` translate between textual rules and masks. All masks from zero to 511 are valid, including rules with birth on zero neighbours.

The engine includes noise, glider lattice, blinker, acorn and R-pentomino initializations. These are controls for rule exploration and regression tests, not discoveries made by MICROCOSM. Automated tests prove the standard blinker period and glider displacement for Conway's rule, including translation through toroidal edges. Other masks must be observed on their own merits; Conway pattern names do not imply the same motion under another rule.

## Continuous cellular matter

The model follows the convolution/growth construction in [Chan, *Lenia: Biology of Artificial Life* (2019)](https://doi.org/10.25088/ComplexSystems.28.3.251), with [full text](https://content.wolfram.com/sites/13/2019/10/28-3-1.pdf). MICROCOSM uses one scalar mass field `A` and a specific single-ring kernel:

\[
\widetilde K(\delta)=\begin{cases}
\exp\left[-\tfrac12\left(\frac{\|\delta\|/R-p}{s_K}\right)^2\right],&0<\|\delta\|\le R,\\
0,&\text{otherwise},
\end{cases}
\quad K=\widetilde K/\sum\widetilde K.
\]

`R=radius`, `p=kernelPeak`, and `sK=kernelWidth`. The self-site is excluded. This positive, normalized, radial kernel is convolved directly with the mass grid; there is no FFT approximation or learned rule. A padded boundary halo removes modulo operations from the innermost convolution loop. Kernel weights use binary64 and potential samples use Float32.

\[
U=K*A,\qquad G(U)=2\exp\left[-\frac{(U-\mu)^2}{2\sigma^2}\right]-1,
\qquad A_{t+dt}=\operatorname{clip}_{[0,1]}(A_t+dtG(U_t)).
\]

Clipping is part of this cellular rule, unlike emergency numeric clipping. `mu` selects the preferred local potential, and `sigma` sets its tolerance. The `potential` channel has precise operation-dependent timing:

| Most recent operation | Mass channel | Stored potential channel |
|---|---|---|
| Fresh initialization | Initial mass `A0` | `K * A0` |
| An ordinary step from tick `n` to `n+1` | Updated mass `A[n+1]` | `K * A[n]`, the convolution that caused that update |
| Paint mass at the current tick | Intervened current mass | Convolution recomputed from that intervened mass |
| Edit `radius`, `kernelPeak` or `kernelWidth` | Unchanged current mass | Current mass convolved with the newly rebuilt kernel |
| Edit only `mu`, `sigma` or `dt` | Unchanged current mass | Previously stored potential, without recomputation |
| Restore a checkpoint | Saved mass | Exactly the saved potential, without recomputation |

Consequently, after an ordinary step, displaying potential beside mass compares the cause of the last growth update with its result. It is generally not the convolution of the currently displayed mass. Potential is an explanatory derived channel and is not paintable. It is saved and hashed so checkpoint continuation preserves the observable diagnostic state as well as the autonomous variables. Import checks its shape, range and finite values, not mathematical consistency with the current mass. A changed or refreshed potential alone cannot alter future mass: the next ordinary step recomputes the potential before evaluating growth.

The default noise seed can produce separated cellular morphology. Droplet, central blob, ring and lattice seeds explore localized matter. MICROCOSM does not import a canonical Orbium template, and its single-ring implementation is not the full multi-kernel / multi-channel Lenia system. Persistent islands or changing cellular shapes are not automatically locomoting organisms. The current evidence does not establish self-replication or biological life.

Direct convolution costs `O(width*height*radius²)`. Kernel radius therefore has a substantial cost that a palette change does not. Headless searches begin with smaller worlds and remeasure retained definitions at their actual stored dimensions.

## Trail collective

The design is inspired by [Jones, *Characteristics of Pattern Formation and Evolution in Approximations of Physarum Transport Networks* (2010)](https://doi.org/10.1162/artl.2010.16.2.16202) and [Jones, *The Emergence and Dynamical Evolution of Complex Transport Networks from Simple Low-Level Behaviours*](https://arxiv.org/abs/1503.06579). It is a simplified computational agent/field model, with explicit differences from the biological organism and the original occupancy-exclusion implementation.

Agents have continuous `(x,y)` positions and heading `theta`. Each samples the old trail in three containing lattice cells: forward and at `±sensorAngle`, all at `sensorDistance`. Projected continuous sensor coordinates are converted with `floor` and then mapped through the boundary rule; there is no bilinear interpolation or rounding to the nearest integer lattice coordinate. If forward is weaker than both side sensors, a seeded random choice turns left or right. Otherwise the stronger side wins when it exceeds forward. If forward is maximal, heading is retained. Seeded angular wander is then added, and the agent moves by `speed` cells. Multiple agents may occupy the same cell; there is no collision/exclusion rule, birth, death or variable population ecology.

All agents sense the same old field. They accumulate an integer deposit count `C` by destination, so later agents cannot see earlier agents' deposits in the same tick. The old trail first diffuses with the isotropic nine-point stencil and evaporates:

\[
\bar T=(1-\delta)(T+d_TL_0(T)).
\]

Deposits then saturate rather than grow without bound:

\[
T_{t+1}=1-(1-\bar T)(1-d_P)^C.
\]

This is equivalent to `C` identical multiplicative reinforcements in exact arithmetic. `deposit` is `dP`, `decay` is `delta`, and `trailDiffusion` is `dT`. The supported diffusion range makes the stencil mixture nonnegative. Values are bounded in the unit interval. The trail is an environmental state affecting future decisions, not a decorative rendering accumulation.

Initialization places agents uniformly, in a compact central cluster, around a ring, or on radial spokes. A small initial trail mark is deposited at their positions. Population changes preserve existing agents when possible; increases consume the deterministic RNG to initialize only the added agents. The population itself is fixed until the user changes it. No all-pairs force calculation is needed: sensing and deposition cost `O(agents)`, while diffusion costs `O(cells)`.

## Chemical gardeners

This hybrid is MICROCOSM's constructed research model. Its coupling law is specified here so it can be investigated or falsified without inferring mechanics from its appearance.

Each semantic tick has this order:

1. Agents sense the old trail and activator through `score=T+chemistrySense*v`.
2. Agents turn, move, and accumulate deposit counts as in the trail collective.
3. Trail diffusion, evaporation and saturating deposition produce the next trail.
4. Agent arrivals convert a bounded fraction of local substrate into activator.
5. Gray–Scott chemistry advances for `dt`, with feed modified by the new trail.

The chemical transfer at a cell is

\[
Q=u(1-e^{-\eta C}),\qquad u\leftarrow u-Q,\qquad v\leftarrow v+Q,
\]

where `eta=chemicalDeposit`. This coupling step conserves `u+v` locally, apart from Float32 rounding, and cannot consume more substrate than is present. The subsequent open-system reaction/feed equations do not conserve total chemical mass.

The feed becomes

\[
F(x,T)=\operatorname{clip}_{[0,0.15]}\left(F_0+g\left(\frac{2x}{W-1}-1\right)+\lambda T\right),
\]

with `lambda=trailFeed`. Positive or negative `chemistrySense` makes activator attractive or repulsive. The trail affects future chemical growth, and chemistry affects future agent paths. There is no hidden visual cross-fade between independent simulations.

Three coefficients isolate the mechanisms. Setting `chemicalDeposit=0` and `trailFeed=0` removes agents' influence on chemistry. With matching definitions and initialization, the chemical fields then reproduce standalone Gray–Scott exactly; the test suite verifies this. Setting `chemistrySense=0` removes the chemical contribution to steering while preserving trail following. Full coupling changes both trajectories and chemistry in tested runs. These ablations prove the dependencies are computationally active. They do not prove that every retained pattern is a new scientific phenomenon or that coupling improves an aesthetic score.

## Initialization and intervention

`initialization.kind`, density, parameters, dimensions and seed together define tick zero. Density is family-specific: it controls random binary occupancy for Life, continuous initial noise amplitude for Gray–Scott and continuous matter, and the number of scattered finite patches for chemical spot seeds. Certain geometrically specified seeds, such as a glider or broken wave front, deliberately do not use density. Agent population is controlled by `agentCount` rather than density.

`paint(x,y,radius,value,channel)` sets a circular region of one field to a value in `[0,1]`. Coordinates and radii are in cell units. A toroidal brush crosses edges; a reflective-domain brush is clipped at edges. Binary paint thresholds at `0.5`; cyclic paint quantizes to the nearest phase state. Painting Gray–Scott/hybrid `v` also supplies `u=1-0.5*value`, making chemical injection usable and erasure return resting substrate. Painting Barkley `u` resets local recovery to zero, providing a fresh excitation. Painting a different explicit chemical channel changes only that field. These brush side effects are deliberate experimental interventions, not parts of autonomous evolution.

`setParameter()` validates the change before applying it. Most changes affect the next step immediately. Changing a Lenia kernel rebuilds its convolution weights; changing cyclic radius rebuilds lookups; changing cyclic state count remaps existing integer states; changing population preserves the leading agents and initializes additions. Such actions are preserved in checkpoints. They are not retroactively applied to earlier ticks.

## Checkpoints and fingerprints

An experiment definition is a reproducible recipe for tick zero. A checkpoint is a versioned state for continuing a particular experiment after arbitrary evolution and intervention. It contains the source definition, current parameters, semantic tick, RNG state, every scalar field and all agent arrays. The source definition remains the tick-zero recipe; current parameter values are stored separately. A checkpoint preserves the result of interactions and the state needed for exact continuation, but not a timestamped event log that can reconstruct every earlier brush stroke or parameter edit. Scratch buffers and lookup tables are reconstructed; they do not contain independent evolving state. Cyclic integer states are reconstructed exactly from their validated normalized phase values. No external random state or rendering state is required.

Checkpoint import validates channel sets, exact array lengths, finite values, state ranges, integer phases, agent coordinate ranges and population consistency before continuation. JSON number roundtrips retain Float32 values exactly. Engine versions are checked strictly: incompatible numerical changes should receive a new engine version or an explicit migration, not silently replay an old file with different equations.

`hash()` is a pair of 32-bit rolling hashes represented by sixteen hexadecimal digits. It covers the engine identifier, family, dimensions, topology, source seed, tick, current parameters, RNG and all evolving arrays. It intentionally excludes palette, gain, labels and other descriptive metadata. It is a fast, non-cryptographic replay fingerprint; it is not a tamper-proof signature or a mathematical proof of state identity. Tests also compare complete arrays and checkpoint structures.

All current measurements use a CPU JavaScript backend. Repeatability is established within the measured runtime and, where separate qualification reports say so, across the tested runtime pair. JavaScript transcendental functions (`sin`, `cos`, `exp`) can differ in their last bits across engines. Raw Float32-byte hashes also assume matching machine endianness. Chaotic evolution may amplify tiny differences. There is no unconditional Firefox, GPU, WebGPU, native SIMD or cross-platform bit-identity guarantee.

## Qualification and limitations

`tests/engine.test.mjs` checks independent reference updates for binary and cyclic automata; Conway oscillation and toroidal glider motion; chemical rest states and homogeneous reaction equations; anisotropic propagation; radial-kernel normalization and homogeneous convolution; toroidal translation equivariance; all-family seeded determinism and step batching; complete checkpoint continuation after interventions; meaningful density controls; reciprocal hybrid dependency and decoupling; and malformed state rejection.

`tests/engine-stress.test.mjs` exercises all-minimum, all-maximum and deterministic random interior parameter vectors across the seven families, both boundary types, checkpoint continuation after these runs, the maximum supported allocation and rejection beyond resource limits. All 44 engine tests passed during this mission. The final principal qualification records the authoritative complete-suite command and result.

The code prioritizes a shared inspectable reference backend. It has no GPU compute, 3D domains, adaptive mesh, PDE convergence certificate, learned dynamics, unconstrained expression execution, physical calibration, agent reproduction or evolutionary biological fitness function. The hybrid is a specified experiment, not a validated ecological model. Long-lived, moving, splitting or repairing appearances require measured evidence at stated ticks; visual resemblance alone does not establish those claims.
