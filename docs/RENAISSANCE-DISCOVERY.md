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

Foraging also has two explicit path objectives. `resource-network` measures
four-neighbour connectivity between source patches at trail thresholds 0.12,
0.25 and 0.4, with penalties for broad trail coverage and little remote traffic.
`persistent-resource-network` instead archives minimum connectivity and maximum
coverage over the final half of the observation window; at least three late
observations are required. Minimum remote traffic and mean feeding also affect
quality. These are descriptors of connected trail regions, not measurements of
food being carried along a network. `measureForagingNetwork(world,
{wrapEdges:false})` removes graph edges across the image seams without changing
the simulated state, exposing the contribution of toroidal topology.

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
node tools/qd-discover.mjs campaigns/renaissance-interior-paths.json my-run.json.gz --stop-file STOP
```

SIGINT/SIGTERM request a stop between bounded numerical batches. Creating the
optional stop file requests the same operation on every supported platform.
An execution host can terminate a process without delivering its signal handler;
in that case only the last durable boundary is recoverable. The retained
interruption receipts distinguish that event from graceful mid-candidate pause.
Real child-process tests exercise stop-file interruption and exact continuation.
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
`mutateQualityCandidate`, `evaluateQualityCandidate` and `archiveDefinitions`.
The exact evaluator reproduces a selected definition without sampling parameters;
its paused return contains an ordinary campaign continuation. An optional
numerical implementation in `definition.numerics` participates in candidate
identity and survives mutation, archive export and replay. Direct numerical
definitions keep their original identities. An incompatible base grid or boundary
is rejected before the campaign starts.

`runQualityDiversity` accepts `shouldStop`, `onProgress`, `onCheckpoint` and
`maxEvaluations` hooks, plus a `checkpointEvery` boundary interval. Its
`microcosm/quality-diversity` version-one document
retains every accepted and rejected evaluation, explicit mutations, parentage,
sampled metrics, descriptors and archive history. `archiveDefinitions` exports
ordinary experiment definitions that the owner can load, edit, branch and compare.
Admission reconstructs the complete archive replacement history and checks
candidate IDs, family axes, measured sample histories, and paired-world
definitions. These consistency checks do not replace independent numerical replay
or establish authenticity of an externally edited report.

Completed full populations are also stored as `.json.gz` with SHA-256 manifests.
The storage envelope changes no JSON schema or scientific result. Both CLI input
and output accept gzip, with a 128 MiB decompressed limit. The archive utility
independently decompresses and compares every byte before recording verification.
The small `campaigns/renaissance-archive-io.mjs` utility is original code copied
independently into both projects; there is no cross-repository runtime dependency.

`src/discovery/perturbation.mjs` supplies `runPerturbationStudy` for standalone
paired studies and their exact continuation. Experiment definitions, numerical
checkpoints, authored interventions and search archives retain separate purposes.

## Evidence and interpretation

The first four completed Renaissance populations contain 960 distinct candidate
identities within their campaigns, with no numerical failures:

| Campaign | Evaluations | Occupied cells | Rejected outcomes |
| --- | ---: | ---: | ---: |
| Four new mathematical families | 256 | 43 | 16 |
| Five families with perturbation selection | 320 | 64 | 35 |
| Source-linked foraging, MAP-Elites | 192 | 54 | 0 |
| Matched source-linked foraging, random sampling | 192 | 44 | 0 |

The matched foraging comparison favours archive breadth, not every scalar result.
MAP-Elites occupies 54 cells versus random sampling's 44, but random sampling has
the higher best quality (0.462635 versus 0.439859) and higher mean quality
(0.200496 versus 0.188328). Both find 179 candidates with some source-pair
connectivity. One seed and one budget do not establish general superiority.

Three selected trajectories replay exactly, and fifteen additional seed runs
extend them to 5,000 ticks. Candidate 0172 connects all source pairs at tick 1,200
on the torus, but only 0.444 of the threshold-averaged pairs remain when seam
edges are removed. At tick 2,400 both graphs score 0.778: the visible branching
region connects within the image. By tick 5,000 the values are 0.333 and zero.
Candidate 0077 maintains feeding and visible lanes, but two of five held-out
seeds lose all source-pair connectivity. These are useful, seed-sensitive temporal
compositions, not robust or optimized transport networks. Complete threshold,
intake, traffic, resource-budget and ablation receipts remain available.

A fifth population contains 128 reflective-boundary candidates selected over a
late observation window, giving 1,088 evaluations across the five populations.
It has no failed or rejected evaluations and occupies 29 cells. Its strongest
sampled candidate, 0052, forms an interior rounded loop at tick 2,400. Across
eleven observations from 1,200 to 2,400, connectivity never falls below 0.778,
mean connectivity is 0.980, and middle-threshold coverage stays below 18.6%.
The loop opens into a three-way junction: connectivity is 0.333 at 4,800 and
7,200. Four of five held-out seeds retain one connected source pair at 7,200;
all five still feed. This specimen supports a measured persistence window,
not indefinite topology preservation. Ablations can preserve connected trails
while starving intake, and removing food-dependent trail reinforcement can
increase connectivity. Those results directly show why trail structure and
resource function must be measured separately.

The paired symbiotic wound study erases both populations in an occupied disk,
then compares intact, wounded, resource-starved and wounded-starved branches.
After 2,000 additional ticks, local mass returns to 96.6% of the intact Delta
and 99.9% of the intact Garden. Their occupancy intersection-over-union values
are only 0.408 and 0.468. The empty, starved wounds do not regrow. This demonstrates
resource-dependent repopulation with changed internal shape, not exact repair.

Campaign inputs and result histories are in `campaigns/renaissance-*`. Confirmation
receipts reproduce selected candidates and extend them on explicitly stated
holdout seeds and horizons. Tests in `tests/quality-diversity.test.mjs` cover fair
family budgets, exact world replay, bounded mutation, ordinary and challenge-stage
resume, archive consistency, real paired perturbations and model-aware descriptors.

Search output is a candidate population for investigation. An elite is the best
observed candidate in one heuristic cell under one recorded budget, not a proof
that the family is globally optimized. The original GENESIS campaigns, Atlas,
source identities and numerical histories remain available independently.
