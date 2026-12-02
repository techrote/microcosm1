# Renaissance numerical worlds

This candidate adds five computational families to the seven GENESIS families. The new models use the same `World`, seeded random stream, Float32 storage, definition schema, checkpoint representation and browser/headless modules. The original seven reference update laws and default trajectories remain unchanged. An optional, explicitly identified FFT convolution path is described below. The compatibility engine identifier remains `0.1.0`; additive models identify their own revision as `1` in retained specimen provenance. A change to one of these numerical laws requires a new explicit model identity or migration, not silent reinterpretation of an archive.

## Guide

- **Phase ocean** — local phase coupling, coherent regions, intrinsic frequency variation and measurable phase defects.
- **Chemical weather** — reciprocal coupling between fine reaction chemistry and a coarse finite resource.
- **Symbiotic continuous matter** — two nonlocal cellular populations, competition and growth charged to local resources.
- **Excitable memory** — excitation writes a persistent field that changes subsequent propagation.
- **Foraging garden** — agents consume nutrients, construct trails and respond to obstacles and changing resource fields.
- **Explicit FFT convolution** — a separate numerical implementation for large radial kernels, with measured limits and preserved reference paths.
- **Persistence and interventions** — authoritative state, diagnostic timing and numerical bounds.
- **Evidence and limitations** — causal controls, rejected settings and the scope of the observations.

## Phase ocean

The model is a four-neighbour Kuramoto–Sakaguchi lattice. The literature motivating the phase/frequency distinction includes Ottino-Loffler and Strogatz, [Frequency Spirals](https://arxiv.org/abs/1512.02335). Their reported frequency spirals are a particular researched phenomenon; the present Atlas is not asserted to reproduce their parameter regimes or conclusions.

Every cell stores a phase `phase` in turns, a seeded intrinsic frequency coefficient `intrinsic` in `[0,1]`, and two derived inspection channels. With phase in radians denoted by θ, the model is

\[
\dot\theta_i=\omega+H(2I_i-1)+K\sum_{j\in N_i}w_{ij}\sin(\theta_j-\theta_i-\alpha).
\]

`coupling` is K, `omega` is the common angular frequency, `heterogeneity` is H, and `phaseLag` is α. Horizontal neighbour weights are `(1+anisotropy)/4`; vertical weights are `(1-anisotropy)/4`. The weights sum to one. A phase lag is an instantaneous offset in this interaction law; it is not a delayed-state model.

The simulation caches sine and cosine arrays, then evaluates the weighted interaction without taking a separate transcendental function for each edge. Explicit Euler microsteps limit the largest possible phase increment to 0.125 turns. That bound is an integration choice, not a proof of convergence or synchronization. Phases wrap after each microstep; Float32 rounding of a value to exactly one is normalized back to zero. Painting one represents the same phase as zero.

`coherence` is the magnitude of the mean unit phasor over the centre and its four neighbours. `frequency` encodes the instantaneous angular velocity into `[0,1]` using the declared bound `omega + heterogeneity + coupling`. Both channels are recomputed from the current state after every tick and parameter/paint intervention. `intrinsic` remains a paintable environmental field.

The family-aware measurements include global order, local coherence, angular-frequency variance and signed plaquette winding counts. Winding counts are finite-grid diagnostics: a nearly π-sized neighbour jump is ambiguous under this sampling, and under-resolved patterns cannot support stronger topological claims. Ordinary scalar activity would treat a phase crossing from 0.99 to 0.01 as a large change; the additional `circularActivity` descriptor correctly uses the shorter circular distance.

Tests compare a complete tick with an independently written sine-difference equation. With coupling zero, phases advance at exactly their prescribed local velocities. A uniform phase state remains uniform and exhibits the expected `-K sin(alpha)` angular-frequency shift. Attractive coupling raises measured local coherence relative to an uncoupled, identically initialized control.

## Chemical weather

The fast `u,v` fields retain the Gray–Scott reaction law and the GENESIS nine-point diffusion stencil. [The MIT Gray–Scott model account](https://groups.csail.mit.edu/mac/projects/amorphous/GrayScott/) provides the source/sink interpretation; the present coarse feedback law is an explicitly constructed extension.

A coarse block covers `blockSize × blockSize` fine sites, with smaller partial blocks at nondivisible edges. Its resource is the mean of the authoritative fine-grid `resource` field; its activity is the mean fine-grid activator. The latter is broadcast into the derived `organization` inspection channel.

Let Rq be a block resource, Vq its mean activator, Aq its site count, and q~r a cardinal coarse adjacency. Each microstep updates

\[
\dot R_q=\rho(1-R_q)-\eta R_q V_q+
\frac{D_R}{A_q}\sum_{r\sim q}\min(A_q,A_r)(R_r-R_q).
\]

The pairwise exchange terms conserve total `sum(Aq Rq)`, including irregular edge blocks. `resourceDiffusion` is the rate of this graph exchange; it is not calibrated to a physical diffusivity or a continuum grid spacing. With `recharge=uptake=0`, resource changes only by conservative exchange, within Float32 rounding. Replenishment is an explicit external source, and uptake removes resource in response to local chemical activity. This is an environmental availability model, not a complete chemical stoichiometry or energy model.

Fine chemistry sees

\[
F_i=\operatorname{clip}_{[0,0.15]}(F_0+g_x+\lambda(R_{q(i)}-0.5)).
\]

Thus fine activity changes the slower environment and the environment changes future local reaction rates. This is numerical feedback, not colour blending. Resource and chemistry read the same old coarse state within each microstep. Their next values are published synchronously. The coarse resource update and chemistry share a conservative subdivision bound.

`blockSize` can be edited live. Existing resource values remain unchanged by the edit itself; the next step reduces them into the new partition, conservatively mixing within its blocks. Painting part of a block is likewise an explicit fine-grid intervention that becomes mixed at the next coarse update. The block map, counts and reduction scratch arrays are reconstructible caches and do not carry hidden history.

Setting `feedback=0` isolates the coarse environment from chemistry. At matching subdivision counts, all five chemical initializations reproduce the GENESIS Gray–Scott trajectory exactly; the retained unit test checks this over 80 ticks. Disabling uptake and disabling feedback separately demonstrate the two causal directions.

## Symbiotic continuous matter

[Chan, Lenia and Expanded Universe](https://arxiv.org/abs/2005.03742) motivates multichannel, multikernel continuous cellular systems. The present two-population resource model is original project code and a specified experiment, not an imported canonical Lenia organism.

Populations `a,b` evolve through separate positive normalized radial kernels. The primary radius is `radius`; the second is `round(radius × radiusRatio)`, at least two sites. Their shell peaks/widths are respectively `(0.5,0.15)` and `(0.65,0.18)` relative to support radius. Self-sites are excluded. Convolution uses the exact direct sum in a padded field with reflected or wrapped boundaries.

With UA=KA*A and UB=KB*B,

\[
G_A=2\exp[-(U_A+cU_B-\mu_A)^2/(2\sigma_A^2)]-1-\gamma B,
\]

and the analogous expression exchanges A and B. `crossCoupling` is c and `competition` is γ. The cross influence shifts a growth argument and may help or inhibit depending on the current state. The name “Symbiotic Delta” is a specimen name; it does not prove biological mutualism or a universally beneficial coupling.

Unconstrained proposals are `clip(A+dt GA,0,1)` and `clip(B+dt GB,0,1)`. Negative changes occur directly. Positive changes make simultaneous demands on the local resource. If the two demands exceed available resource, both positive increments receive the same proportional reduction. Every actually created unit of population costs `resourceCost` units of resource.

Resource first diffuses with a cardinal stencil and receives the explicit source `dt × recharge × (1-R)`. Growth then consumes it. Over a tick,

\[
R_{after}=R_{before}+R_{replenished}-R_{consumed}+\varepsilon_{Float32}
\]

after summing the whole domain. Decay does not return resource. With sources disabled, the model cannot create positive population mass from an empty resource field when `resourceCost>0`. The explicit `resourceCost=0` setting is an ideal-resource control. Resource is dimensionless availability, not a claim of physical energy conservation.

The potential channels have the same timing convention as GENESIS Lenia: after an ordinary tick, they hold the convolution that caused that update. After painting or parameter refresh they represent the then-current fields. They are saved for observable-state continuity but cannot affect the next tick independently, because the next tick recomputes them. Both are read-only in the brush interface.

Tests establish kernel normalization, homogeneous convolution, explicit accounting, starvation, live kernel edits and causal cross influence. Surviving cellular islands do not establish locomotion, agency, reproduction or an autonomous organism. In one rejected lattice setting, population B disappeared while A remained visually elaborate; that result is retained rather than described as coexistence.

## Excitable memory field

The base excitation/recovery equations follow the existing Barkley family and its [author's model description](https://www.scholarpedia.org/article/Barkley_model). A third stored field M adds a local developmental history:

\[
\dot M=\beta u(1-M)-\delta M+D_M\nabla^2M,
\qquad b_{effective}=\operatorname{clip}_{[0,0.6]}(b+\chi M).
\]

The Barkley activation equation uses `b_effective`; recovery is unchanged. Excitation writes memory, memory diffuses and fades, and subsequent excitation encounters a modified threshold. Positive feedback coefficient χ inhibits later excitation; a negative value facilitates it within the explicit threshold clamp. Memory is a persistent mathematical state, not a replayed animation trail.

The same old `u,v,M` values drive all microstep derivatives. The time subdivision includes the highest allowed effective threshold and the memory reaction/diffusion rates. All three fields are checked against the unit interval. With `memoryFeedback=0` and matching base parameters, five tested initializations reproduce the original Barkley fields exactly, while independently writing a passive memory field.

`scar` starts with an authored memory band and a travelling excitation. `archipelago` starts with authored inhibitory islands plus the ordinary broken-front seed. Those initial geometries are part of the experiment recipe, not claimed self-organization. Subsequent memory is written by the evolving waves. The useful comparison is whether those waves alter and later respond to their own stored environment.

An early presentation setting multiplied an almost saturated memory field by two, hiding its remaining variation. That image is retained as a presentation failure. The refined specimen displays activation and exposes memory separately. Persistent high memory and continued excitation can coexist; neither is evidence of biological learning.

## Foraging garden

The local trail-sensing idea is related to [Jeff Jones's computational transport-network model](https://doi.org/10.1162/artl.2010.16.2.16202). The nutrient budget, obstacles, nutrient-dependent speed and feeding-dependent trail law here are explicitly specified extensions. The agents have no inertia, collision forces, reproduction or individual metabolism. Motion is an imposed local computational rule; nutrient dependence does not turn it into a calibrated energy-powered physical mechanism.

Each fixed-population agent stores `x,y,angle` and samples the same old environment in three directions. Scores combine local trail and nutrient, with blocked cells excluded. The strongest available side changes heading; seeded angular noise and boundary reflection/wrapping follow. Local nutrient availability reduces speed according to `mobilityDependence`. Every movement is divided into segments no longer than half a cell, so agents cannot tunnel through a one-cell wall at high speed. A collision turns that agent and stops its remaining traversal for the tick.

All arrivals accumulate before field publication. Passable neighbours exchange nutrient and trail through a convex cardinal mixture. Blocked faces exchange neither field. Supply is a separately paintable spatial source coefficient. If D is the diffused nutrient and S the supply field, available nutrient is

\[
R^*=D+\rho S(1-D),\qquad C=R^*(1-\exp(-\eta N)),
\]

where N is the arrival count and C the actual consumed amount. Remaining nutrient is `R*-C`. The `intake` inspection field saves C per site, so checkpointed functional intake measurements survive restoration. The model metric `meanIntake` is the sum of that field divided by the fixed agent count: nutrient units per agent per tick, not an average over lattice sites. It is not merely a count of interesting movement.

Trail deposition uses the saturating increment `1-exp(-(deposit*N+foodTrail*C))`. Thus feeding contributes explicitly to environmental signalling. `deposit` is a separately labelled resource-independent baseline; setting it to zero makes complete starvation stop new food-dependent trail construction. Supply can be disabled with `recharge=0` to inspect a finite closed nutrient inventory.

The resource sum closes as before plus replenishment minus consumed amount, with Float32 residual. Nutrient sensing, food-dependent reinforcement, resource supply and walls have independent causal tests. Population edits initialize added agents only on passable cells. Existing agents trapped by a subsequently painted wall are not silently relocated; removing the wall restores their local freedom.

The manually selected Nutrient Archipelago is retained as a LAB control because it produces dense source-bound feeding clusters. A targeted quality-diversity search discovered more extended trail regions: Resource Braid and Parallel Gatherers preserve the exact seeds, parameters and mutation lineage of candidates 0172 and 0077. Their connectedness changes over time and often uses wrapped edges. The [three-candidate confirmation](../campaigns/renaissance-network-confirmation/confirmation.json) includes exact replay and fifteen held-out seed trajectories. In Parallel Gatherers, two held-out seeds lose all measured source-pair connectivity by tick 5,000 while feeding and motion continue. These are CANDIDATE temporal structures, not reliable transport machinery.

The [paired ablation study](../campaigns/renaissance-network-ablation/ablation.json) separates trail sensing, feeding reinforcement, nutrient sensing, supply and consumption. Turning off trail sensing can produce a broadly filled field with high thresholded connectivity, so connectivity alone is not sufficient evidence of a useful sparse network. Food-dependent reinforcement matters to the recorded braid; source removal sharply reduces actual intake. Baseline deposition and imposed movement can persist after starvation. The agents consume nutrient locally and do not carry it along a route.

## Explicit FFT convolution

Lenia and symbiotic matter retain the direct left-to-right radial sum by default. A definition may explicitly opt into a second implementation:

```json
"numerics": { "schemaVersion": 1, "convolution": "fft64-v1" }
```

This mode supports only wrapped boundaries and power-of-two width and height from 16 through 512. Unsupported families, dimensions, boundary modes and implementation names are rejected before constructing arrays. There is no timed automatic switch. The numerical mode is saved in definitions and checkpoints and included in the state fingerprint. Definitions without `numerics` retain their historical fingerprint input exactly.

Canonical FFT definitions use **experiment schema version 2**. The builder accepts an explicit opt-in with the ordinary construction arguments and normalizes the saved definition to version 2. The retained GENESIS validator rejects that version, preventing an older application from silently treating the numerical option as ignorable metadata and running the direct solver. Version 2 requires the FFT contract; ordinary direct definitions remain version 1. Checkpoint and session envelopes remain version 1, with their embedded definition carrying the new compatibility boundary.

The implementation uses an original radix-2 complex FFT with Float64 work arrays, cached twiddle factors and kernel spectra, and Float32 output. It transforms rows, transposes, transforms the other axis, multiplies by the kernel spectrum, and applies the inverse transform. Kernel offsets are negated to match the direct source-sampling convention; repeated toroidal aliases accumulate explicitly, including kernels wider than a small domain. Positive normalized kernels mathematically map unit-bounded input into the unit interval. The code permits only tiny roundoff excursions before clamping; nonfinite or materially out-of-range transform output throws.

The FFT changes floating-point association. Even a convolution that rounds identically on one input does not establish exact equivalence over arbitrary nonlinear trajectories. `tests/fft-convolution.test.mjs` compares random, impulse, uniform, checkerboard, asymmetric-tap and rectangular cases, then checks exact continuation, recorded edits, brush batching and guarded cache reconstruction within the declared FFT mode. The [long comparison receipt](../evidence/renaissance-fft-trajectories/report.json) preserves direct-versus-FFT differences rather than discarding divergent regimes. Six retained regimes had identical evolving population fields at the recorded horizons 0, 1, 10, 100, 500, 1,500 and 5,000; tiny near-zero potential differences reached approximately 2.84e-14 in an earlier sample. Every recorded FFT checkpoint continued exactly for another 101 ticks under its own numerical mode.

The [paired feasibility benchmark](../evidence/renaissance-performance/fft-feasibility.json) records warm convolution samples and plan/memory costs. Its initial 512² measurements found about 4.1× acceleration at Lenia radius 12 and 10.0× for symbiotic radii 12/24, while radius 5 was slower at about 0.58×. These are selective convolution measurements, not end-to-end frame-rate guarantees. Each 512² transform instance uses about 12 MiB of typed scratch; two independent population kernels use about 24 MiB. Small kernels and reflected worlds should use the direct reference. No GPU, external library or network connection is required.

## Persistence, boundaries and failure containment

Every new evolving or displayed field appears in the registered channel list, is saved in a complete checkpoint and contributes to its state fingerprint. New agent families use the same checkpointed three-array agent representation as GENESIS. RNG state and current parameters are saved. Kernel halos, trigonometric caches and coarse maps are rebuilt; no cache contains independently evolving authority.

Unit-bounded fields reject out-of-domain imports. Weather `u,v` preserve the GENESIS chemical bound `[0,4]`; this is a containment bound, not a guarantee that every structurally valid imported chemical state can evolve safely. The actual retained weather trajectories remain below one. A failed numerical operation still throws; the application's separate guarded-session layer supplies transactional recovery and intervention history when enabled.

Dimensions remain 16–512 in each axis. Wrap means a rectangular torus; reflect repeats edge cells with mirrored ghost coordinates. The fixed-population foraging clock advances one local update per tick. The other new numerical families advance their explicit `dt`. Live time-step edits therefore require accumulated model time, supplied by the session layer, rather than multiplication of current `dt` by tick count.

## Qualification evidence and negative findings

`tests/renaissance-worlds.test.mjs` contains independently phrased equation checks, ablations, finite-resource identities, obstacle traversal and saved-measurement checks. The existing all-family tests automatically add seed determinism, batch parity, both boundaries, parameter extremes and exact checkpoint continuation for every new family.

`tools/renaissance-worlds.mjs --record --long` records the curated definitions, observation fingerprints, exact continuation checkpoints, actual simulation images and temporal measurements through 5,000 ticks beyond each observation. A normal run reproduces the recorded fingerprints instead of silently rewriting them. Run records distinguish constructed reference specimens from search-derived results.

The original 32 Atlas fingerprints and continuation checks passed after integration, recorded in `evidence/renaissance-historical-atlas.json`. This evidence applies to the unchanged original numerical laws; it does not substitute for new-family validation or browser delivery checks.

Negative evidence remains in `evidence/renaissance-negative-results/`, the 18-case refinement campaign, and the convolution performance record. Four-way loop unrolling preserved every compared convolution bit but slowed seven of nine paired median workloads. It was rejected; neither the historical nor new direct radial kernels use it. Cloud timing is workload evidence, not a prediction for the owner's Windows machine.

All appearance and persistence claims concern finite, recorded computational trajectories. There is no claim of rigorous chaos, biological life, spontaneous reproduction, general-purpose self-healing, scientifically novel dynamics or unconditional cross-JavaScript-engine bit identity.
