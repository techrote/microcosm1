# Owner evaluation: MICROCOSM GENESIS-001

This guide starts with the delivered laboratory and progressively tests interaction, persistence, discovery and numerical reproducibility. Owner aesthetic judgement and physical desktop performance remain separate from cloud qualification.

## Launch

**Ready-to-run instrument:** open [distribution/MICROCOSM.html](../distribution/MICROCOSM.html) from your downloaded repository in Chromium or Firefox. If browsing GitHub, save the raw HTML file first. It contains the complete instrument, 32 Atlas specimens and offline discovery worker. No terminal, Node.js installation or network connection is required. Export files you want to keep before closing the page.

**Source checkout:** install Node.js 22 or newer and run:

```sh
npm ci --ignore-scripts
npm start
```

Open **http://127.0.0.1:4173** in Firefox or Chromium. Keep the terminal open. A browser tab does not require a GPU compute API. An ordinary Canvas display presents the CPU simulation fields.

For optional HTTP serving of the built evaluation folder, run `node launch.mjs` or use `Start-MICROCOSM.cmd` on Windows; this route requires Node.js. The launch message prints the address. If port 4173 is occupied, start the source server with `npm start -- --port 4180`.

## Five-minute tour: different kinds of matter

| Specimen | What to inspect | A useful intervention |
| --- | --- | --- |
| **Lacuna Reef** | Gray–Scott activator concentrations and curved field structure | Paint a patch, erase a channel, then restart from seed |
| **Ember Estuary** | Barkley activation/recovery and moving wave structures | Switch between `u` and `v` channels while running |
| **Chromatic Faults** | Discrete phase fronts | Pause and advance single ticks; try a different palette without changing the state |
| **Ivory Labyrinth** | Nonlocal continuous cellular growth | Inspect `mass` and derived `potential`; paint only mass |
| **Radial Memory** | Agents' evolving shared trail field | Perturb the trail and compare the subsequent development |
| **Gardeners’ Maze** | Chemical/agent feedback in a hybrid system | Compare activator and trail channels |

Atlas loading actually reproduces a world from its seed. The progress bar advances through the stored observation ticks. If you prefer to watch its formation, choose **Start observing now** while it loads, or select **Restart from seed** after opening it.

Try the expansion icon for a larger observation view. Escape returns to the full instrument. These specimens are starting points, not a claim that every family or aesthetic has the same appeal.

## Fifteen-minute laboratory test

1. Open **Lacuna Reef**, pause, and note the tick counter. Press **S** once. The counter must increase by exactly one.
2. Place two point probes at different locations. Open **Observe**. Resume and inspect their traces alongside activity and the field histogram.
3. Choose **Paint**, set a small radius, and disturb the activator. Erase another region. The response depends on the selected model and parameters; record what you actually observe.
4. Change feed rate slightly using the exact numeric field. Restore its original value with **Restore values**. The field remains evolved; restoring a parameter is distinct from resetting state.
5. Change palette, channel, mapping and gain. These change the display interpretation. They do not alter the underlying numerical world.
6. Pin a reference state. Let the current world evolve, then inspect the reference and current descriptors. Select **Branch from reference** to restore the captured state, paused.
7. Restart from seed. The original source definition and initial conditions should return at tick zero.

Metrics are descriptors. Value entropy measures the distribution of scalar values, not their arrangement. Activity is change since the previous measurement; CSV includes `activityInterval` because manual steps and interventions have different lags from the regular 32-tick sample interval.

## Thirty-minute experiment: build, save and reproduce

Choose **New world**. Create a 96 × 96 or 128 × 128 world with an explicit seed. Try continuous cellular matter, a cyclic automaton or a trail collective. Use the available initialization and boundary controls to make an intentional experiment.

Let it evolve, modify one parameter, and paint a clear intervention. Give it a useful name in **Record**. Capture a session checkpoint, then export both an **exact checkpoint** and a **definition**.

Import the checkpoint. It should return paused at the saved tick, with the intervention intact. Use **Fingerprint current state**, advance several ticks, then import the same checkpoint again. Its fingerprint should return to the saved value.

Import the definition. It starts at tick zero using current saved rules and the seed. A definition does not include painted state. This deliberate distinction lets you share either a compact seeded experiment or a complete continuation.

Advance and perturb the restored checkpoint in a different way. Keep both branches as separate checkpoint files. Export a PNG and the measurement CSV for one branch. Use filenames or notes that retain its seed, tick and reason for intervention.

Session checkpoints are temporary memory slots. Export important states before closing the browser. Up to six checkpoints are retained within the session memory budget.

## Discovery test: let the engine propose worlds

Open **Discover**. For a short initial exercise, choose:

| Setting | Initial value |
| --- | --- |
| Matter | Gray–Scott |
| Strategy | Novelty + mutation |
| Candidates | 12 |
| Ticks per candidate | 300 |
| Grid | 64 |
| Campaign seed | 831407 |

Launch the search. The independent worker simulates candidates, measures them and retains a diverse subset. Progress is actual candidate work. Results appear with rendered field previews and recorded seeds. Inspect one in the main laboratory and observe it for longer than the original search window.

Export the campaign report. It records the definitions, metric samples, scores, archive decisions and failures. Repeat with the same complete configuration to test same-backend reproducibility; change only the campaign seed to explore another sample. Compare stratified sampling with novelty/mutation.

A longer observation window often changes a candidate's apparent behaviour. A short campaign can retain a transient that later fades or saturates. These are useful negative results. The archive's heuristic score is not a declaration of life, aesthetic merit or scientific originality.

To test cancellation, launch a larger bounded campaign, select **Stop campaign**, and wait for the current batch to finish. The partial report remains exportable. Closing the dialog leaves the worker running so you can continue observing the main world.

## Scientific test: compare claims against measurements

Pin **Lacuna Reef** at a paused observation tick. Place a probe in a high-value region and another in a low-value region. Record their locations. Export numerical measurements before and after one small intervention.

Repeat from the original checkpoint without that intervention. Keep the same numerical time step and the same count of semantic ticks. Compare the measurements and rendered fields at matching ticks. Display frame rate should not define your experimental interval.

For a hybrid test, use **Gardeners’ Maze** and compare its chemical activator and trail channels. The default field metrics are taken from the family-defined scalar projection; switching optical channel does not redefine the search score. State clearly which channel a probe or image represents.

Differences in appearance are observations. Mechanisms, persistence and causality require additional controlled runs. A moving shape does not establish organism status; a split shape alone does not establish replication.

## Technical test: run the laboratory without the interface

```sh
npm test
npm run build
npm run lab -- validate atlas
npm run lab -- run lacuna-reef --out output/owner-lacuna
npm run lab -- run ember-estuary --out output/owner-estuary
npm run lab -- compare lacuna-reef ivory-labyrinth
npm run lab -- search --families gray-scott,cyclic --strategy novelty --seed 731 --candidates 12 --steps 300 --size 64 --retain 6 --out output/owner-search
npm run lab -- benchmark --families gray-scott,physarum --sizes 64,128,256 --steps 60 --repeat 3 --out output/owner-benchmark.json
npm run qualify
```

Run the same saved definition twice and compare its final state fingerprints at the same tick. Resume a saved checkpoint for a fixed number of additional ticks and compare it with uninterrupted evolution. The automated suite covers this continuation property; your owner run additionally characterizes your machine and runtime.

A benchmark should name the actual machine, JavaScript runtime, world dimensions, family, parameter configuration and tick count. The project does not substitute cloud measurements for your Windows desktop measurements.

## What to report

A useful owner observation includes specimen ID, seed, original or modified parameters, dimensions, tick, browser/version, and what you saw. Attach an exact checkpoint for a painted or modified field. Attach a definition when the original seed and rules are sufficient.

For performance issues, distinguish a slow simulation tick from a slow browser display or Atlas replay. Try a smaller world while preserving the family and parameters, and compare the measured ticks/second. For failed imports or campaigns, retain the file or report and the exact displayed error.

Read [Laboratory controls](LABORATORY.md), [Architecture](ARCHITECTURE.md), [Simulation models](SIMULATION-MODELS.md), and [Discovery](DISCOVERY.md) for detailed numerical and product semantics.
