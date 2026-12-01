# GENESIS-001 research record

## Outcome and evidence scope

Six bounded campaigns evaluated **236 unique parameter/seed candidates**, producing **56 automatic research selections**. Visual and temporal review retained **24 search-derived specimens**; eight manually constructed controls bring the shipped Phenomenon Atlas to **32 worlds across seven simulation families**. The full candidate reports preserve rejected outcomes as well as successes. This mission found new combinations within its own search; it makes no claim that these parameter combinations or visible forms are new to the scientific literature.

The campaign trajectories contain 1,903,656,960 semantic cell-ticks before longer-horizon confirmation. This count is grid area times semantic updates, not a performance benchmark: numerical integration substeps, agent sensing and convolution operations are additional. Sixty-four candidate/control trajectories were extended to horizons between 1,200 and 5,400 ticks; all sampled states remained in their engine domains. Finite sampled boundedness does not establish asymptotic stability.

The machine-readable accounting is [results/summary.json](results/summary.json). Exact engine versions, definitions, seeds, hashes and metric trajectories are in the individual reports. The [Atlas guide](../docs/ATLAS.md) identifies the final specimens and their origin. The [discovery guide](../docs/DISCOVERY.md) specifies the metrics and algorithms.

## Campaign progression

| Campaign | Strategy | Families | Candidates | Grid | Ticks per candidate | Automatic selections |
| --- | --- | --- | ---: | --- | ---: | ---: |
| `genesis-chemistry-latin` | Stratified Latin sampling | Gray–Scott | 48 | 96×96 | 1,600 | 10 |
| `genesis-waves-latin` | Stratified Latin sampling | Barkley; cyclic CA | 32 | 96×96 | 420 | 10 |
| `genesis-continuous-latin` | Stratified Latin sampling | Lenia-like continuous CA | 36 | 64×64 | 320 | 8 |
| `genesis-ecologies-novelty` | Archive mutation and random exploration | Trail agents; chemical/agent hybrid | 40 | 96×96 | 700 | 12 |
| `genesis-hybrid-refinement` | Focused Latin sampling | Hybrid | 32 | 96×96 | 1,100 | 8 |
| `genesis-hybrid-lineages` | Focused archive mutation and sampling around retained bases | Hybrid | 48 | 96×96 | 1,000 | 8 |

All six final reports contain zero numerical candidate exceptions. This is a measurement of these bounded campaigns, not a statement that arbitrary legal parameter combinations are stable. Validation and containment tests separately cover malformed configurations, work limits and numerical domain checks.

The first four campaigns established broad coverage. Gray–Scott explored feed, removal, anisotropy and spatial feed variation while holding the two diffusion coefficients fixed. The wave campaign balanced sixteen excitable-media runs against sixteen cyclic automata. The continuous-automaton survey varied growth centre, growth width, radius and temporal step, while retaining a normalized radial kernel. The ecology campaign mixed field-writing agents with the bidirectional hybrid.

The ecology selection revealed a useful failure of the ranking scheme: eleven of twelve retained outcomes were trail-agent worlds, with only one hybrid. Bright connected trails scored well on a generic scalar descriptor. Reserving one initial selection per family prevented total exclusion, but did not provide balanced research coverage. The next two campaigns therefore allocated eighty additional candidates specifically to hybrid parameter space. This decision was made from observed selection bias; it was not an assertion that a larger heuristic score measures greater biological or artistic value.

The focused hybrid survey reduced population to 550–1,700 agents, explored weaker chemical deposition, positive and negative chemical sensing, and both positive and negative trail/feed feedback. Its eight automatic selections seeded a local archive-based campaign. The final four additional Atlas worlds represent active fronts, separated chemical patches, a thin junction network and oblique chemical lanes. Similar axial strands and other attractive but redundant outcomes remain in the research reports without increasing the Atlas count.

## Quantitative outcome inventory

These are heuristic labels at each campaign's final observation tick. Activity thresholds refer to the campaign's sampling interval; labels from different sampling intervals are not interchangeable dynamical classifications.

| Label | Candidates |
| --- | ---: |
| Connected | 98 |
| Structured and changing | 35 |
| Fragmented | 34 |
| High sampled activity | 30 |
| Stationary at the sampled interval | 21 |
| Extinct at the observation tick | 18 |
| Numerical exceptions | 0 |

The 18 extinct outcomes were two Gray–Scott candidates, nine Barkley candidates and seven continuous-automaton candidates. They are not erased from the record. The Barkley survey found that nine of sixteen sampled regimes had lost visible activation by tick 420 under the chosen initializations and parameter bounds. That supports using deliberate wave initializations and longer observation windows; it does not classify those entire parameter regions for all possible initial conditions.

The final Atlas contains six Gray–Scott specimens, three excitable-media specimens, two cyclic automata, six continuous-automaton specimens, six trail-agent specimens, five hybrid specimens and four binary-rule controls. These counts include controls and are not a count of distinct mathematical algorithms or biological species.

## Observations worth exploring

**Repellent Tide** arose in focused hybrid candidate `genesis-hybrid-refinement-004`. Agents have negative chemical sensing while still writing activator and positively coupling trails into feed. At tick 1,100 its mean absolute activator change over the preceding 100 ticks was approximately 0.111. The recorded appearance consists of soft moving fronts rather than a stationary chemical plate. The continuation remains structured and bounded through tick 3,300. The equation defines repulsive sensing; attributing every visible feature specifically to repulsion would require a specimen-specific paired ablation.

**Flowing Weft**, candidate `genesis-hybrid-lineages-040`, presents oblique chemical lanes at tick 1,000. It came from the focused exploration using retained hybrid bases, but this individual was a freshly sampled candidate rather than a local mutation. The distinction is preserved: it must not be presented as an evolved descendant. Its longer continuation changes into a slower structured regime by tick 3,000. The snapshot is therefore one phase of a trajectory.

**Gardeners’ Maze**, candidate `genesis-ecologies-novelty-034`, does have a recorded mutation parent: candidate 24 from the same campaign. It combines attraction to activator, chemical deposition and negative trail/feed feedback. The principal's paired four-condition experiment separately demonstrates that disabling either coupling direction changes the resulting world for its tested configuration; see [hybrid ablation](../evidence/hybrid-ablation/ablation.json). This establishes implemented two-way influence in that assay, not an evolutionary advantage.

**Expanding Diadem** begins from a ring. At the curated tick 320 it has two thresholded components and a ring-like boundary; by tick 1,200 it has seventy components and occupies substantially more of the field. It is retained as a reproducible transition from an imposed ring to a fragmented field. It is not described as a persistent organism, replication or locomotion.

**Ivory Labyrinth** and **Slow Meander** illustrate why activity and scale both matter. The former retains a fine labyrinth with visible ongoing change; the latter has broad bands and much lower sampled change. They use the same family but different growth and radius settings. **Island Census** provides a further low-activity morphology: the extended observation counts 111 thresholded components. Component counts do not identify organisms.

**Held Aperture** preserves a single connected chemical boundary at both tick 1,600 and the longer observation horizon. Its mild spatial feed gradient makes exact rotational symmetry inappropriate as an assumption. **Tidal Veil** is deliberately different: diffuse activator fronts change rapidly at the observation scale, so one screenshot does not summarize it.

The binary controls are constructed rather than discovered. Glider Convoy supplies a known travelling pattern; Acorn Ledger supplies a long transient from a small seed; Coral Rule and Seeds Field expose explicit alternative birth/survival masks. Their purpose is rule comparison and deterministic instrumentation, not a novelty claim.

## Failed hypotheses, rejected candidates and corrections

**High entropy was not enough.** Several cyclic automata retained abundant value diversity while remaining frozen or resembling unstructured speckle. Candidate `genesis-waves-latin-008` had a quality score around 0.518 despite no sampled activity. It was rejected from the curated Atlas. A nearly frozen quadrant field and duplicate stripe patterns were also rejected. The reports preserve these cases as evidence of metric limitations.

**Mixed-family quality was not calibrated.** The initial ecology archive favoured agent trails over hybrids. Dedicated family budgets corrected the experimental allocation. Future search should use family-conditional descriptors or a formal quota scheme rather than interpreting scores across different state semantics as a common scale.

**Several appealing structures were transients.** Expanding Diadem loses its simple ring appearance. Narrow excitable fronts can occupy substantially less area at a later horizon. These outcomes remain valuable when their finite-window nature is explicit; they are not promoted to asymptotic stability or persistent-organism claims.

**The continuous-automaton search did not establish canonical moving organisms.** It found reproducible labyrinths, islands, radial-memory patterns and high-activity fragmented matter. Many cells approach the state limits. A normalized ring convolution and smooth growth function alone do not imply the same travelling forms reported in canonical Lenia studies.

**Initialization density had a defect during early integration.** Gray–Scott/hybrid noise initialization initially treated density as an on/off switch. The engine was corrected to make amplitude depend continuously on density. The chemistry and mixed-ecology campaigns were rerun after that fix. Their preliminary 88 evaluations are excluded from the 236-candidate final accounting; only the corrected reports are retained as canonical campaign evidence.

**Rendering is not novelty.** Candidate scoring, fingerprints and descriptors use scalar state, not colour maps. New palettes were not counted as new worlds. Visual review could still identify duplicate behaviours that the compact descriptor missed, so automatic selections and curated Atlas entries are counted separately.

**No negative numerical failures in the final campaigns does not mean universal numerical safety.** Parameter spaces were bounded and reasonable. The simulator rejects malformed definitions, excessive allocation requests and unsupported schemas; the candidate runner contains per-candidate exceptions. More extreme domains and backend changes need new qualification.

## Reproduction commands

Run the application and tests with Node.js 22 or newer. The runtime and tests have no package dependencies.

```sh
npm test
npm run lab -- validate atlas
node tools/discover.mjs campaigns/genesis-chemistry-latin.json output/chemistry-replay.json
node tools/discover.mjs campaigns/genesis-hybrid-refinement.json output/hybrid-replay.json
node tools/discover.mjs campaigns/genesis-hybrid-lineages.json output/lineage-replay.json
npm run lab -- run repellent-tide --out output/repellent-tide
npm run lab -- render flowing-weft --out output/flowing-weft
```

To reproduce every campaign, run `tools/discover.mjs` with each of the six configuration files in the table. Each output report records enough information to re-run any individual candidate. Compare candidate state hashes rather than wall-clock duration or rendered filenames. The small complete-report determinism test also repeats an identical campaign and compares the whole result object.

The retained research records can rebuild the Atlas without rerunning the entire search:

```sh
node campaigns/reference-controls.mjs
node campaigns/rebuild-reviews.mjs
node campaigns/confirm.mjs atlas/candidate-review.json campaigns/results/genesis-long-horizon-first.json
node campaigns/confirm.mjs atlas/candidate-review-second.json campaigns/results/genesis-long-horizon-second.json
node campaigns/confirm.mjs atlas/candidate-review-hybrids.json campaigns/results/genesis-long-horizon-hybrids.json
node campaigns/confirm.mjs atlas/candidate-review-lineages.json campaigns/results/genesis-long-horizon-lineages.json
node campaigns/curate-atlas.mjs
node campaigns/summarize.mjs
node tools/render-atlas.mjs
```

These scripts overwrite only their documented derived research/Atlas files. The optional contact-sheet renderer requires Pillow; it is not needed to run the laboratory or its headless simulations.

## Recommended next experiments

Use paired seeds and fixed initialization when varying one coupling direction, then repeat across several seeds before assigning mechanisms to visible motifs. Inspect activator and trail fields independently. Extend the most active specimens through substantially longer horizons and record perturbation responses. Add descriptors for separate fields, agent orientation and component identity over time before attempting organism-level or ecological claims. A targeted search for slow coherent movement would be a distinct next objective, requiring trajectory-based descriptors rather than relying on high scalar entropy.
