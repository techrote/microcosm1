# Using the MICROCOSM laboratory

The browser instrument and the command-line laboratory run the same CPU engine. Open the built `MICROCOSM.html` directly, or start the source checkout with `npm start` and open the printed local URL. GPU compute support, an account, a remote service and runtime package downloads are unnecessary. The standalone file also includes the complete Atlas and discovery worker.

## Observe a specimen

The Atlas opens each specimen by constructing its saved definition and advancing to its recorded observation tick. The progress overlay is the actual computation, not a video download. **Start observing now** interrupts that advance at the current tick. The Atlas images are generated from the same saved definitions and observation times.

Pause freezes semantic time. **Single step** advances exactly one tick. Speed requests 1–32 ticks per animation frame; an adaptive time budget reduces the number performed per frame when necessary without changing any numerical time step. A hidden browser tab stops interactive advancement. None of these display choices changes a seeded trajectory at a given tick. Where a family exposes `dt`, editing it changes future integration increments. The interface reports integer semantic ticks and throughput, not an accumulated model clock; it does not preserve a complete parameter-edit history. Exact checkpoints preserve the resulting state.

**Restart from seed** returns to tick zero using the loaded source definition and its original parameters. The Atlas card instead reproduces the source's curated observation tick. A changed live parameter does not silently rewrite the original definition.

The upper-right expansion button enters observation mode. Escape restores the surrounding instrument panels. Mouse wheel zooms; **Pan** or the middle/right mouse button moves the field. Double-click or **Fit view** resets the camera. Camera and colour changes do not alter simulation state.

## Change the rules and disturb the world

**Matter** provides family-specific parameter sliders and exact numeric entry. Parameters apply to subsequent ticks. Life also accepts a birth/survival rule such as `B36/S23`; the bitmask controls remain available for inspection. Changing agent population changes the live agent arrays deterministically using the world's recorded random stream.

**Paint** sets the selected field locally to a specified value, with a radius in cells. **Erase** sets it to zero. Some kernels maintain their own invariants: Gray–Scott activator painting adjusts substrate, Barkley activation resets recovery, and Lenia's potential is derived and read-only. Paint mass instead of potential. **Mutate 10%** begins a new seeded experiment with bounded rule mutations and parent provenance. **Restore values** restores original parameters while retaining the current field.

**New world** selects family, rectangular dimensions, initialization, boundary and explicit seed. Small domains make exploration more responsive. A large Lenia radius costs substantially more per tick than a local cellular rule; the interface cannot preempt a single expensive tick. If an update fails, Play and Step are disabled with a persistent halt notice. Restart from seed, load another specimen, or restore a checkpoint before continuing: an interrupted numerical tick may have partially changed state.

## Measure, compare and retain

**Observe** reports the default simulation field's descriptors. Occupancy counts cells above the metric threshold. Value entropy describes the distribution of field values; it does not by itself measure spatial arrangement. Activity is mean absolute change since the previous sample. Ordinary samples occur every 32 ticks; final observation, single-step and paint samples can have different lags. CSV exports include both `reason` and `activityInterval` so those differences remain explicit.

Up to four point probes follow the currently displayed channel. Changing channel clears probe histories. The histogram uses 32 bins over [0,1], with outlying values in the nearest end bin. The trace retains at most 4,096 measurement rows; probes show the most recent 160 samples. These are instrument measurements, not claims of life or objective aesthetic value.

**Pin reference state** captures an immutable image, descriptors and exact checkpoint. It stays visible while another specimen evolves. **Branch from reference** restores it, paused. Activity comparisons should account for the measurement interval and family; the metric is a descriptor rather than an equivalence proof.

**Record** offers two distinct exports:

- **Definition:** current rules, seed, dimensions, initialization, display mapping and provenance. Import begins a fresh seeded run at tick zero. Painted structures are not part of a definition.
- **Exact checkpoint:** current fields, agents, random state, tick and live parameters. Import restores continuation, paused. This is the correct export for a painted or otherwise interrupted world.

Imported files are bounded to 32 MiB and validated before the current world is replaced. A malformed definition or checkpoint leaves the existing world intact. Schema and engine versions are explicit. The fingerprint button hashes complete evolving engine state, independently of the optical mapping.

The session timeline retains up to six checkpoints within a 32 MiB serialized budget. These are in memory; export them before closing the page. PNG export contains the native-resolution rendered field. CSV export retains numerical measurements and their simulation ticks.

## Ask the laboratory to search

**Discover** runs the same discovery module in a dedicated browser worker. Select a family or all families, a strategy, campaign seed, 6–48 candidates, 100–1,200 ticks, and a 64–128-cell square grid. The browser interface bounds these settings; the headless CLI provides larger campaigns.

Progress reports evaluated candidates. Stop requests are checked between bounded simulation batches. Partial reports remain exportable. Retained cards are rendered by replaying their definitions in the worker. **Inspect this world** opens a candidate in the main instrument. Export the report to preserve all candidates, metrics, selection decisions and failures.

Short searches often retain transients or unremarkable patterns. A retained candidate is not automatically a discovery. Examine it over longer time windows, perturb it, compare related runs and retain a precise observation.

## Keyboard controls

| Key | Action |
| --- | --- |
| Space | Play / pause |
| S | One tick |
| R | Restart from source seed |
| B | Paint |
| E | Erase |
| I | Place probe |
| H | Pan |
| ? | Open first-experiment guide |
| Escape | Exit observation mode or close a dialog |

Shortcuts are inactive while editing text or using dialogs. Tabs in the inspector support left/right arrow navigation. Controls have labels and keyboard focus indicators. The layout adapts to narrow screens; intensive experiments remain best suited to a desktop CPU.
