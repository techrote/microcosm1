# What does a disturbed world recover?

This GENESIS-001 experiment separates **local regrowth**, **similar summary statistics**, and **return to the same evolving configuration**. Those are three different observations. The distinction matters: a region can refill while its detailed structure and the rest of the world remain different from an undisturbed control.

The protocol is implemented in [tools/perturbation-response.mjs](../tools/perturbation-response.mjs). Complete experiment definitions, intervention coordinates, field effects, numerical measurements and replay fingerprints are retained in [perturbation-response.json](../evidence/perturbation-response.json), with a compact [CSV table](../evidence/perturbation-response.csv). The simulation equations and brush semantics are specified in [SIMULATION-MODELS.md](SIMULATION-MODELS.md).

## Question and controls

The primary question is: after erasing a small circular region, does the selected field refill, and how closely does the disturbed branch follow an evolving unperturbed branch?

The primary specimens were selected for different mechanisms: Lacuna Reef (Gray–Scott chemistry), Ivory Labyrinth and Expanding Diadem (continuous cellular matter), Radial Memory (trail-following agents) and Gardeners Maze (bidirectional chemical/agent coupling). These are computational cases, not independently replicated biological experiments. The present study uses one saved seed for each specimen, so its observations apply to those definitions and horizons.

For each case, the engine reproduces the saved recipe from tick zero to the Atlas observation tick, then creates a complete checkpoint. Two independent worlds resume that identical checkpoint. One remains untouched; the other receives a documented brush erasure. Both advance through the same tick counts with the same parameters. Their initial RNG states are identical. Agent decisions can subsequently consume different numbers of random draws after their fields diverge, which is part of the specified model response.

The primary erasure is centred at `(floor(width/2), floor(height/2))`. Radius is `max(3, round(0.08*min(width,height)))` cells. A fixed set of lattice sites satisfying the circular distance test forms the measurement region. It remains fixed in world coordinates; it does not track any particular moving structure. Field occupancy means the fraction of those sites whose raw scalar value is strictly greater than `0.1`. Palette, colour gain and display resolution are irrelevant to this measurement.

The intervention uses the actual interactive brush. Erasing Gray–Scott or hybrid activator `v` also restores `u=1` in the disc. Erasing continuous cellular matter sets `mass=0` and recomputes its derived potential. Erasing a trail sets `trail=0` but leaves agent positions and headings intact. These distinctions are recorded in `intervention.affectedChannels` and are essential to interpreting the results.

## Time and measurement units

`intervention.tick` is the absolute semantic tick where the world is split. Every sample records both `after` (ticks elapsed since intervention) and `tick = intervention.tick + after`. Measurements at `after=0` occur immediately after erasure, before either branch advances again. Subsequent samples are at 25, 100, 250, 500, 1,000 and 1,500 elapsed ticks.

A tick is one cellular update or agent step. Gray–Scott, Barkley and continuous matter additionally have the explicit model-time increment `dt` saved in their parameters; therefore 1,500 ticks need not represent the same dimensionless model time across families. The hybrid advances its agents once and chemistry by `dt` per tick. The study compares each branch against its own matched control rather than equating clocks across unrelated systems.

Local mean is the average of the selected scalar field in the circular region. It is dimensionless, not a physical concentration measurement. The global and regional mean absolute differences are respectively

\[
D_\mathrm{global}=\frac{1}{WH}\sum_{x,y}|A_\mathrm{control}-A_\mathrm{erased}|,
\qquad
D_\mathrm{region}=\frac{1}{|R|}\sum_{(x,y)\in R}|A_\mathrm{control}-A_\mathrm{erased}|.
\]

The report retains two different recovery ratios: the disturbed local mean divided by its **pre-erasure mean**, and divided by the **contemporaneous evolving control mean**. A zero denominator gives `null`, not an invented zero or infinity. Either ratio can exceed one. The first can rise simply because both worlds grow; the second asks whether the disturbed region resembles what the same region would have contained without intervention.

`controlMetrics.activity` and `disturbedMetrics.activity` are mean absolute changes since the previous recorded sample. `activityInterval` gives that interval in semantic ticks. Intervals differ through the protocol, so these values must not be compared as per-tick rates without accounting for sampling. The separate persistence study below always reports a 20-tick interval.

## The empty-centre negative result

Expanding Diadem begins this intervention protocol with an empty centre. The central erasure therefore removes no mass. Both branches later fill part of that region, but their mass fields remain identical. Calling that later filling “repair” would be an error: the autonomous state was never damaged.

Painting also refreshes the explanatory `potential` channel. At the intervention instant this derived channel may differ from its saved last-update value, even when mass is unchanged. It is recalculated by the next autonomous update and does not create a lasting branch difference. The report explicitly separates `interventionChangedState`, `interventionChangedAutonomousState`, and `meaningfulErasure`.

The null result is retained. A separate follow-up, **Expanding Diadem / rim intervention**, erases a radius-three disc around the maximum-mass cell at the same pre-intervention tick, with ties resolved by first row-major index. That region selection uses only the pre-intervention state; the resulting behaviour is then measured. It does not replace the original negative result, and it is not counted as another Atlas discovery.

## Findings

The table below is generated from the recorded protocol. Occupancy columns refer to the same fixed disc 1,500 ticks after erasure. The final difference column compares the complete selected scalar fields at that time. Similar occupancy does not establish matching geometry.

| Specimen | Erase tick / radius | Region cells | Before occupancy | Erased at +1,500 | Control at +1,500 | Global mean difference |
|---|---:|---:|---:|---:|---:|---:|
| Lacuna Reef | 1800 / 10 | 317 | 36.6% | 42.6% | 48.9% | 0.004458 |
| Ivory Labyrinth | 320 / 5 | 81 | 44.4% | 45.7% | 44.4% | 0.114121 |
| Expanding Diadem | 320 / 5 | 81 | 0.0% | 44.4% | 44.4% | 0.000000 |
| Radial Memory | 700 / 10 | 317 | 18.9% | 60.3% | 58.0% | 0.037008 |
| Gardeners’ Maze | 700 / 8 | 197 | 69.5% | 53.3% | 58.4% | 0.006878 |
| Expanding Diadem / rim intervention | 320 / 3 | 29 | 34.5% | 41.4% | 24.1% | 0.237278 |

**Lacuna Reef.** The erased region becomes populated again, but the final local occupancy remains below its evolving control and a nonzero field difference remains. The global difference is larger than immediately after erasure. This supports a finite-horizon observation of chemical regrowth, not convergence to the undisturbed trajectory.

**Ivory Labyrinth.** Local occupancy returns close to the control, while the detailed configurations differ substantially. The final regional mean absolute difference is approximately `0.492` on a field bounded by `[0,1]`, despite local occupancies differing by little more than one percentage point. Occupancy alone is a poor test of structural restoration here. The paired image makes the rearrangement visible.

![Ivory Labyrinth 1,500 ticks after intervention: unperturbed left, erased right](../evidence/perturbation-response-frames/ivory-labyrinth-after-1500.png)

**Radial Memory.** Trail occupancy rises in both branches as the network evolves. The damaged region regains substantial trail, but the paired trajectories remain distinguishable. Agents were never removed, so this measures recovery of their environmental trail after erasure rather than regeneration of an agent population.

![Radial Memory 1,500 ticks after trail erasure: unperturbed left, erased right](../evidence/perturbation-response-frames/radial-memory-after-1500.png)

**Gardeners Maze.** Activator regrows after the brush restores local substrate, but the measured branch does not reproduce the control's final local occupancy or precise field. This is a joint substrate/activator perturbation of a coupled system. It should not be described as the effect of removing only activator with all other fields fixed.

**Expanding Diadem / rim follow-up.** The selected site is (22, 0), so the radius-three disc crosses the toroidal edge. Erasure and measurement both include the full 29-cell disc, using periodic distances. The initially erased regional mean is 0.330993. Local mass regrows, but the global mean absolute difference increases from 0.002343 immediately after erasure to 0.237278 after 1,500 ticks. The final local occupancy is 41.4%, compared with 24.1% in the evolving control. This is a substantial configuration change after a small localized intervention, not restoration of the same state. The unchanged central-erasure control remains in the dataset.

![Expanding Diadem rim follow-up at 1,500 elapsed ticks: unperturbed left, erased right](../evidence/perturbation-response-frames/expanding-diadem-rim-after-1500.png)

These are **observed** responses for specific deterministic recipes. The common statement that patterned matter “self-repairs” would require a declared target of repair, controls for autonomous growth, repeated seeds, a longer horizon where appropriate, and evidence that the target is recovered. This experiment deliberately retains the weaker and more precise claims of regrowth, rearrangement, divergence or null intervention.

## Independent persistence checks for continuous matter

The same tool independently extends all six retained continuous-matter recipes to absolute tick 2,000. It samples the canonical mass field twenty ticks before each checkpoint to measure a comparable temporal difference. Every retained candidate remains finite, bounded and nonempty at that horizon. Their rates of change differ substantially: Restless Filaments remains much more active than Slow Meander or Island Census.

| Specimen | Occupancy at tick 2,000 | Components | Mean absolute change over 20 ticks |
|---|---:|---:|---:|
| Ivory Labyrinth | 43.2% | 72 | 0.027336 |
| Expanding Diadem | 38.8% | 70 | 0.003421 |
| Restless Filaments | 28.3% | 219 | 0.113031 |
| Slow Meander | 43.8% | 16 | 0.000611 |
| Radial Brocade | 42.9% | 69 | 0.007482 |
| Island Census | 32.9% | 111 | 0.000280 |

Component counts use four-connected occupied sites and respect the stored boundary topology. They are counts of thresholded regions, not counts of biological organisms. Nonzero occupancy at tick 2,000 is finite-horizon persistence. Small activity is not a proof of a fixed point, and high activity is not a proof of chaos. No locomotion, replication or evolutionary fitness is inferred from these measurements.

## Reproduce and inspect

Generate the protocol from the current Atlas:

```sh
node tools/perturbation-response.mjs
```

Replay the **embedded definitions and exact intervention regions** from the retained report, independent of later Atlas editing:

```sh
node tools/perturbation-response.mjs \
  --replay evidence/perturbation-response.json \
  --out output/perturbation-replay.json \
  --no-images
```

Replay compares each pre-intervention fingerprint and every saved control and disturbed-branch fingerprint, plus every persistence checkpoint. It exits with a nonzero status on a mismatch. The recorded replay passed **108 exact fingerprint comparisons** across six paired experiments and six persistence runs; see [perturbation-replay.json](../evidence/perturbation-replay.json). A passing replay establishes the same recorded trajectories within the tested CPU JavaScript backend. It does not establish universal cross-engine identity; the engine documentation explains the limits of transcendental functions and floating-point backends.

Images pair **unperturbed control on the left** and **erased branch on the right**. The output directory contains pairs immediately after intervention and after 500 and 1,500 elapsed ticks. Definitions are embedded in the JSON, so each image can be regenerated from equations and provenance rather than treated as opaque visual evidence.

For an interactive version, load the named Atlas specimen, pause at its saved observation tick, capture a checkpoint and pin a reference. Erase the documented disc, then advance and inspect the region. For an exact matched-control experiment, use the headless tool: a pinned still image is not an evolving counterfactual control. This distinction is the central lesson of the study.
