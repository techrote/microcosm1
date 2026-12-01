# Automated discovery and measurement

MICROCOSM searches simulation rules and initial conditions, then retains a diverse set of measured outcomes. Rendering palettes do not participate in candidate quality, feature distance or duplicate rejection. A retained experiment is a reproducible computational specimen; a score is not a measure of life, beauty or scientific importance.

## Reproducible campaign interface

Use the shared browser/Node module `src/discovery/index.mjs`. The browser runs it in a dedicated worker. The standalone command is:

```sh
node tools/discover.mjs campaigns/example.json output/example-report.json
```

A campaign is an inspectable JSON object:

```json
{
  "id": "small-survey",
  "seed": 704,
  "families": ["gray-scott", "cyclic", "physarum", "hybrid"],
  "strategy": "novelty",
  "candidates": 24,
  "steps": 600,
  "width": 64,
  "height": 64,
  "retain": 8,
  "sampleEvery": 50,
  "mutationStrength": 0.12,
  "noveltyThreshold": 0.025
}
```

`ranges` can override numerical bounds by family and parameter, for example `{"gray-scott":{"feed":[0.025,0.04],"kill":[0.05,0.065]}}`. Explicit `bases` preserve specified initializations and supply parent definitions. Legal parameter limits come from the simulation metadata; default search ranges are narrower because legal values need not produce persistent structure. Seeds are unsigned 32-bit integers. The generator uses a separate Mulberry32 stream, so rendering and simulation random consumption do not alter which candidates are generated. Default agent populations scale with world area; explicit bases or population ranges override this policy.

Campaign limits are 1–512 candidates, 1–20,000 semantic ticks per candidate, 16–256 cells per side, and a maximum aggregate budget of four billion cell-ticks. This budget bounds ordinary stencil work, not wall time; direct Lenia convolution is materially more expensive. Each candidate has independent error containment. A rejected numerical run records its error and does not stop subsequent candidates. Cancellation preserves completed candidates and discards any partial candidate from selection.

The headless `lab search` and `tools/discover.mjs` commands additionally reject configurations requesting more than **32,768 metric-sample records**. The preflight counts `candidates × (1 + ceil(steps / sampleEvery))` after normalization: every candidate's tick-zero sample and any final partial interval are included, even when the candidate will not be retained. This bounds record count, not exact memory, serialized bytes or elapsed time. Increase `sampleEvery` or split the campaign; silently changing the interval would change activity descriptors and potentially search selection. Direct library calls to `runCampaign` retain their existing cell-tick bounds and require the caller to manage sample-history size. The supplied browser controls use default sampling and produce at most 672 records; the raw worker protocol has separate candidate/tick limits and is not covered by this headless cap.

Reports retain the normalized configuration, exact engine version, candidate definitions, sampled metric trajectories, state hashes, quantized scalar fingerprints, descriptor vectors, quality/novelty values, archive cells, rejected outcomes and retained definitions. No wall-clock timestamps participate in the deterministic report. Record machine and elapsed time separately when benchmarking.

## Search strategies

| Strategy | Candidate generation | Useful question |
| --- | --- | --- |
| `random` | Independent uniform draws within parameter bounds and deterministic seed draws | What behaviours occur in a bounded region? |
| `latin` | Independently shuffled strata for each numerical parameter within each family, with one jittered sample per stratum | Can the same candidate budget cover each parameter marginal more evenly? |
| `novelty` | Early random exploration followed by a mixture of random candidates and local mutations of archive elites | What different outcomes lie near already viable worlds? |
| `grid` | Cartesian product of explicit parameter value arrays; one family per sweep | How do two or more controls change morphology? |

For a grid, supply `grid`, for example `{"feed":[0.03,0.04],"kill":[0.055,0.06]}`, and set `candidates` to the number of Cartesian combinations. The first parameter varies fastest. Grid points share the campaign seed and the base initialization, isolating the parameter values from seed variation. Investigate seed effects with separate campaigns.

The novelty strategy is a modest quality-diversity implementation inspired by MAP-Elites and novelty search. It is not a claim of reproducing either published algorithm exactly. The archive has family-specific cells defined by binned occupancy, entropy and activity. A higher-quality candidate replaces the elite of its cell. Parent mutations perturb selected parameters and density, retaining parent provenance. Default mutation may explore beyond the initial sampling ranges but remains within engine validation limits; explicitly supplied range overrides also constrain mutated candidates.

Final curation first selects one high-scoring specimen per represented family where capacity permits. It then greedily selects candidates combining quality with nearest-neighbour distance from already selected members of the same family. Identical scalar fingerprints are rejected, and a descriptor-distance threshold rejects near duplicates. This guards against colour variants or tiny parameter differences inflating diversity, but descriptors can still miss important behavioural differences.

## Metric definitions

Measurements use the canonical scalar field for the simulation family. Unless specified otherwise, values are dimensionless, computed over all cells, and compare states at fixed semantic ticks.

| Metric | Definition and interpretation |
| --- | --- |
| `mean`, `variance`, `min`, `max` | Raw scalar population moments and extrema. |
| `occupancy` | Fraction of cells whose canonical scalar value exceeds 0.1. This is a generic threshold, not organism count. |
| `entropy` | Shannon entropy of a 32-bin histogram of scalar values clipped to [0,1], divided by five bits. It measures value diversity, not spatial arrangement. |
| `activity` | Mean absolute scalar change from the previous sampled field. It is change over the sampling interval, not velocity and not necessarily change per tick. |
| `edgeDensity` | Mean absolute difference along horizontal and vertical adjacent pairs. Wrapped edges are included only for periodic boundaries. |
| `boundaryDensity` | Fraction of adjacent pairs crossing the occupancy threshold. |
| `components` | Exact number of four-connected occupied components; periodic boundaries connect opposite edges. |
| `largestComponentFraction` | Fraction of occupied cells belonging to the largest thresholded component. |
| `spatialCorrelation` | Mean adjacent covariance divided by field variance, clipped to [-1,1]; zero for uniform fields. |
| `symmetry` | One minus mean absolute difference from the horizontal mirror, clipped to [0,1]. High values can arise from an empty field. |
| `centroidX`, `centroidY` | Scalar-mass centroid, normalized to the domain; circular means for periodic worlds. |
| `centroidConcentration` | Minimum circular concentration along the two axes. A low value warns that a periodic centroid is ambiguous. |
| `bounded`, `finite` | Numerical domain flags; bounded requires finite scalar values within the engine domain: [0,4] for chemical concentration, [0,1] for other canonical fields, with a small roundoff tolerance. Histogram and feature scalings still clip to [0,1]. |
| `agentCount` | Number of moving entities, where present; independent of scalar components. |

The nine-dimensional descriptor combines occupancy, histogram entropy, standard deviation, activity, edge difference, logarithmic component count, aggregation, spatial correlation and mirror symmetry. Scaling coefficients are explicit in `featureVector`; distance is root-mean-square difference between scaled components.

The quality score combines contrast, entropy, occupancy balance, activity, adjacency correlation and edge difference. Extinct or uniform states receive negligible scores. Stable nonuniform morphology can still be retained; requiring high activity would systematically exclude it. Classification labels such as `stationary`, `fragmented`, `connected` or `high-activity` are thresholded descriptors, not rigorous dynamical classifications. A finite observation cannot establish asymptotic stability or chaos.

## Limits of the current measurements

The system does not infer biological replication, identify organisms, establish Lyapunov exponents, prove periodicity, or track component identity across time. Centroid movement is not measured velocity, especially when mass splits or crosses periodic boundaries. The scalar descriptor does not fully summarize multi-field hybrid state or agent heading distributions. Inspect the world, compare trajectories, vary initial seeds and run longer horizons before making stronger claims.

## Research sources

- Jean-Baptiste Mouret and Jeff Clune, *Illuminating search spaces by mapping elites* (2015), [arXiv:1504.04909](https://arxiv.org/abs/1504.04909). Motivation: retain elites across user-selected behavioural dimensions instead of returning only one optimum.
- Joel Lehman and Kenneth O. Stanley, *Abandoning Objectives: Evolution Through the Search for Novelty Alone* (2011), *Evolutionary Computation* 19(2), 189–223, [doi:10.1162/EVCO_a_00025](https://doi.org/10.1162/EVCO_a_00025), [author institutional record](https://stars.library.ucf.edu/facultybib2010/1530/). Motivation: behavioural novelty can protect exploration from narrow objective functions.

The campaign code is an original compact implementation for this laboratory. These sources motivate the design; the repository's exact algorithms, coefficients and limitations are documented above.
