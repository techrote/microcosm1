# Renaissance quality-diversity laboratory

The additive Renaissance discovery API retains the original GENESIS search and
all original Atlas definitions. It adds family-stratified descriptor archives,
explicit parentage and mutation operations, paired perturbation studies, exact
partial-candidate continuation, and browser-consumable candidate definitions.

## Family-aware measurement

Every family receives an equal round-robin evaluation budget. Each family owns
its own fixed descriptor grid; quality scores never decide which numerical family
receives the next evaluation. This addresses cross-family selection bias directly
instead of assuming that one scalar score means the same thing in every model.

| Family | Descriptor axes | Additional recorded evidence |
| --- | --- | --- |
| GENESIS families | Occupancy, late temporal change | Variance, spatial correlation, components, scalar activity |
| Phase ocean | Local phase coherence, plaquette defect density | Circular activity, global order, angular-frequency variance |
| Chemical weather | Coarse-resource contrast, coarse activity organization | Activity/resource covariance and resource scale |
| Symbiotic matter | Population coexistence, combined mass | Each population's mass, overlap and resource variance |
| Excitable memory | Stored history, history contrast | Excitation/history covariance and recovery |
| Foraging garden | Feeding fraction, occupied agent sites | Intake, barrier fraction, trail/resource covariance |

A phase histogram depends on where one cuts the circle. Phase selection therefore
uses circular measurements, not an ordinary scalar histogram. The other axes
measure numerical state rather than rendering. Colour palettes and render gain do
not enter the archive. All quality formulas remain declared heuristics, not proofs
of life, agency, chaos, mathematical optimality or objective visual interest.

The method follows the basic repertoire idea in
[MAP-Elites (Mouret and Clune, 2015)](https://arxiv.org/abs/1504.04909): a candidate
occupies a behavioural cell and replaces an incumbent only when its quality is
higher. Implementation is independent, small and dependency-free. An optional
`strategy: "random"` disables elite-parent selection for comparison. Optional
`varyInitializations: true` explores and mutates the family's supported initial
conditions; explicit base definitions preserve controlled initializations.

## Perturbation is a measured experiment

A candidate can be cloned at its observation horizon into an intact continuation
and an intervened continuation. A recorded circular paint operation alters the
writable canonical field. Both worlds then run the same number of additional
ticks. Results record scalar distance, changed fraction, occupancy retention,
variance retention and exact hashes. Phase distance is circular.

`scalarContraction = 1 - finalDistance / initialDistance` measures approach toward
the intact continuation. A negative value means the disturbance spread or
amplified. A value near one can also result from convergence to a simple attractor;
it does not itself establish useful repair. If the intervention changes no scalar
state, contraction is `null`. Extinct and uniform candidates remain explicit
rejections rather than being relabelled resilient organisms.

The study preserves both outcomes and makes its limits visible. A morphology may
retain mass while changing its trajectory, or recover a scalar appearance while
other fields differ. Complete world checkpoints remain available for inspection.

## Exact continuation and bounded work

```sh
node tools/qd-discover.mjs campaigns/renaissance-emergence-qd.json campaigns/renaissance-results/my-run.json
node tools/qd-discover.mjs --resume campaigns/renaissance-results/my-run.json
node tools/qd-discover.mjs --export campaigns/renaissance-results/my-run.json discovered-atlas.json
```

SIGINT/SIGTERM stop between bounded numerical batches and save a continuation.
The checkpoint includes configuration identity, algorithm and engine versions,
search RNG, completed candidates, archive evolution, current experiment, last
measurement field, pending samples and—during a challenge—both continuation worlds.
Interrupted and uninterrupted runs produce identical final reports. No wall-clock
time or rendering state participates in candidate identity or selection.

Campaigns are bounded by candidates, dimensions, steps, per-batch ticks and a
declared total cell-tick budget. Direct nonlocal kernels still cost more per
cell-tick than short stencils; the budget is a bound on experiment size, not a
prediction of equal runtime. World checkpoints are generated on interruption and
at requested durable boundaries, not on every numerical tick.

## Browser and headless API

`src/discovery/quality-diversity.mjs` exports `createQualityDiversity`,
`runQualityDiversity`, `validateQualityDiversityCheckpoint`,
`mutateQualityCandidate` and `archiveDefinitions`.

`runQualityDiversity` accepts `shouldStop`, `onProgress`, `onCheckpoint` and
`maxEvaluations` hooks. Its `microcosm/quality-diversity` version-one document
retains every accepted and rejected evaluation, explicit mutations, parentage,
sampled metrics, descriptors and archive history. `archiveDefinitions` exports
ordinary experiment definitions that the owner can load, edit, branch and compare.

`src/discovery/perturbation.mjs` supplies `runPerturbationStudy` for standalone
paired studies and their exact continuation. Experiment definitions, numerical
checkpoints, authored interventions and search archives retain separate purposes.

## Evidence and interpretation

Campaign inputs and result histories are in `campaigns/renaissance-*`. Confirmation
receipts reproduce selected candidates and extend them on explicitly stated
holdout seeds and horizons. Tests in `tests/quality-diversity.test.mjs` cover fair
family budgets, exact world replay, bounded mutation, ordinary and challenge-stage
resume, archive consistency, real paired perturbations and model-aware descriptors.

Search output is a candidate population for investigation. An elite is the best
observed candidate in one heuristic cell under one recorded budget, not a proof
that the family is globally optimized. The original GENESIS campaigns, Atlas,
source identities and numerical histories remain available independently.
