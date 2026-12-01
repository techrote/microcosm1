# Measured performance and capacity

These are **cloud CPU measurements of the actual shared engine**, not owner hardware results or browser frames per second. The raw measurements, individual samples, state fingerprints and environment are retained in [benchmark-grid.json](../evidence/benchmark-grid.json), [benchmark-agents.json](../evidence/benchmark-agents.json) and [benchmark-protocol.json](../evidence/benchmark-protocol.json).

## Environment and method

The final runs used Node **24.22.3** on Linux x64, reporting an **AMD EPYC 9V74 80-Core Processor**, nine visible logical CPUs and 10,451,427,328 bytes of visible memory. A visible processor count is not a reservation of those cores. Each command used one Node process, with configurations and repetitions executed sequentially on a shared host.

Every repetition constructed the same seeded world, ran **50 untimed warmup ticks**, and then timed one `world.step(...)` batch. Grid measurements used 200 timed ticks; agent-population measurements used 150. Each configuration has three repetitions. Tables show the median wall-clock rate. The records also contain user-plus-system process CPU time and independently calculated CPU-time medians. Construction, warmup, measurement extraction, final fingerprint calculation and rendering are outside the timed interval.

Seed is **429**, boundary is periodic, and all parameters use engine 0.1.0 defaults except the dimensions and explicitly varied agent count. Gray–Scott and hybrid initialization is `spots`; Barkley uses `spiral`; the other families use `noise`. Default density is 0.28. The benchmark protocol records SHA256 values for the runner and numerical source files.

These are finite measurements with particular initial conditions and warmup history. They are not worst-case bounds or a proof of steady-state JIT performance. The individual timing samples are retained so that scheduling variation and outliers remain visible.

## Grid scaling

**Median semantic ticks per wall-clock second; higher is faster.** A semantic tick is the model's documented update and can contain multiple integration substeps. Comparing two families' numbers does not compare equal arithmetic workloads.

| Family | 64×64 | 128×128 | 256×256 | Relevant default workload |
| --- | ---: | ---: | ---: | --- |
| Gray–Scott | 3,507.3 | 901.1 | 194.8 | Two chemicals; diffusion coefficients 1 and 0.5; semantic `dt=1` |
| Barkley | 2,573.4 | 604.0 | 142.3 | Activator/recovery; `epsilon=0.04`, `dx=0.5`, `dt=0.04` |
| Cyclic automaton | 7,616.8 | 1,439.7 | 348.9 | Twelve states; radius one; threshold one |
| Outer-totalistic Life | 33,794.3 | 8,717.2 | 2,091.3 | `B3/S23` |
| Continuous cellular matter | 2,089.7 | 584.2 | 114.3 | Direct normalized radial convolution; radius five |
| Trail collective | 490.4 | 460.6 | 431.4 | Fixed 5,000 agents at every grid size |
| Chemical gardeners | 479.2 | 316.2 | 120.3 | Fixed 3,500 agents plus two chemical fields |

The local field models show the expected strong cost increase with area in these runs. The trail collective changes less with grid size because its population stays fixed and agent sensing/steering is a large part of the work. The hybrid pays both field and agent costs. This is an interpretation of these measurements, not an extrapolated guarantee for all parameter combinations.

At 128², independently measured CPU-time rates were 898.3 Gray–Scott ticks/s, 604.0 Barkley, 1,439.6 cyclic, 8,713.5 Life, 584.4 continuous cellular, 460.8 trail collective and 316.2 hybrid. Wall and process CPU rates are close for these final configurations. CPU time may include runtime helper work and is not a substitute for the wall-clock response that a user experiences.

The direct convolution's radius matters substantially: a radius-five timing does not qualify radius-twelve performance. The final Atlas uses modest grids to keep real interaction useful, and the continuous-cellular specimens use 64² worlds. Changes in model timestep can also alter internal chemical/excitable substep counts; dimensions alone do not define a workload.

## Agent population scaling

**Median semantic ticks per wall-clock second at 128×128.** Each cell is an independent three-repetition measurement with 150 timed ticks after 50 warmup ticks.

| Agents | Trail collective | Chemical gardeners |
| ---: | ---: | ---: |
| 250 | 2,012.6 | 602.8 |
| 1,000 | 2,171.3 | 404.2 |
| 5,000 | 591.4 | 259.7 |
| 15,000 | 191.1 | 140.4 |
| 32,768 | 89.7 | 64.1 |

The two smallest trail-population medians are not monotonic. The 250-agent wall samples were 46.43, 74.53 and 79.66 ms, whereas the 1,000-agent samples were 67.57, 69.08 and 70.57 ms. Fixed field cost, execution history and shared-host variation limit interpretation of small differences; the table preserves the measured values rather than forcing a scaling curve.

The 5,000-agent result differs from the grid sweep because these are different measured runs with different timed horizons and execution histories. The records should not be combined as if they were repeated samples of one controlled configuration. At high populations, the observed cost increases materially with population. There are no pairwise all-agent forces: each agent samples a small fixed set of field locations, so a spatial neighbour structure is not required for this model.

## What the capacity envelope means

The engine permits **16–512 cells per side** and **32–32,768 agents**. The automated stress suite exercises maximum dimensions and populations, but those are accepted-input and containment limits. They do not guarantee a comfortable display refresh rate at every parameter setting. The discovery engine limits searches to at most 256 cells per side and caps aggregate semantic cell-ticks.

A reasonable first interactive experiment uses the Atlas's own scales: 64² continuous cellular matter and 96² or 128² chemistry, waves and trail systems. Increase dimensions only after observing responsiveness on the actual machine. Keep semantic ticks separate from display frames: a speed setting may perform multiple ticks before rendering, and field measurements, probes, overlays and image conversion add work beyond the kernel benchmark.

The browser discovery worker runs independently of the main UI task. Main-world simulation remains on the UI thread; a sufficiently expensive batch can delay interaction. Moving main-world updates into a worker would be a useful extension for larger worlds. No owner browser, phone, GPU, thermal behaviour or battery use was measured during this cloud mission.

## Implementation decisions that affect throughput

Typed field arrays and reusable update buffers avoid allocating a new full grid for every numerical substep. Boundary lookup tables avoid repeatedly deriving topology in tight loops. Radial kernels are normalized and precomputed. Agent models use fixed-size coordinate/heading arrays and read shared environmental fields, rather than allocating objects or computing all pairs. Rendering remains outside numerical evolution and is not required by the headless path.

Direct radial convolution is intentionally simple and inspectable. FFT or WebAssembly acceleration is a strong follow-up for larger radii or domains, provided new implementations are compared against this reference. A GPU backend needs its own numerical and performance qualification on available hardware. This report does not infer GPU speed from CPU timings.

## Reproduce the measurements

The recorded runner hash describes the code used for these measurements. A later headless-search preflight added a metric-history budget to `tools/lab.mjs`; it does not change its benchmark path, any numerical kernel or these historical timing records. The original measured hash is deliberately preserved.

```sh
node tools/lab.mjs benchmark --sizes 64,128,256 --steps 200 --repeat 3 --out output/benchmark-grid.json
node tools/lab.mjs benchmark --sizes 128 --families physarum,hybrid --counts 250,1000,5000,15000,32768 --steps 150 --repeat 3 --out output/benchmark-agents.json
```

Run them sequentially without another deliberate heavy workload if practical. Record the generated environment and raw sample arrays. A longer campaign should choose repeat counts and warmup according to its measurement objective rather than treating these three samples as a statistical characterization of every machine.

Early measurements encountered substantial shared-host contention and lacked the final CPU-time accounting. Those reports are retained under [evidence/exploratory](../evidence/exploratory/) as an experimental record. Temporary filesystem exhaustion and execution-environment interruption are documented in the mission report; they are not numerical model failures or evidence of an owner-side requirement.
