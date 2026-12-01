# Research sources and model scope

MICROCOSM implements original code for published mathematical ideas and documented hybrid extensions. No source code or specimen dataset from these projects is embedded. The literature motivates model choices; every retained MICROCOSM specimen must also have its own executable provenance and observed evidence.

## Primary sources

| Source | What informs this laboratory | Scope distinction |
| --- | --- | --- |
| John E. Pearson (1993), [Complex Patterns in a Simple System](https://arxiv.org/abs/patt-sol/9304003), *Science* 261, 189–192, DOI [10.1126/science.261.5118.189](https://doi.org/10.1126/science.261.5118.189) | Autocatalytic Gray–Scott reaction terms and finite perturbations as a route to diverse spatial dynamics | Our stencil, cell scale, initialization, anisotropy and feed-gradient options are explicit numerical choices; literature morphology names are not automatically labels for our results. |
| Dwight Barkley (2008), [Barkley model](https://www.scholarpedia.org/article/Barkley_model), *Scholarpedia* 3(11):1877 | Two-field activator/recovery equations and excitable wave dynamics | This implementation uses its documented explicit substepping and grid spacing, not an assertion of a quantitatively calibrated chemical medium. |
| Bert Wang-Chak Chan (2019), [Lenia: Biology of Artificial Life](https://arxiv.org/abs/1812.05433), *Complex Systems* 28(3), 251–286 | Continuous state, normalized radial convolution, smooth growth and bounded evolution | MICROCOSM's continuous cellular matter is Lenia-like, with an explicit finite radial kernel. It does not import canonical Orbium specimens or claim they have been reproduced. |
| Jeff Jones (2010), [Characteristics of Pattern Formation and Evolution in Approximations of Physarum Transport Networks](https://pubmed.ncbi.nlm.nih.gov/20067403/), *Artificial Life* 16(2), 127–153, DOI [10.1162/artl.2010.16.2.16202](https://doi.org/10.1162/artl.2010.16.2.16202) | Local trail sensing, turning, deposition, diffusion and evaporation as a route to collective patterns | Our fixed-population, synchronous-sensing computational agents are inspired by this approach. They are not a biological simulation of Physarum physiology. |
| Jean-Baptiste Mouret and Jeff Clune (2015), [Illuminating search spaces by mapping elites](https://arxiv.org/abs/1504.04909) | An archive indexed by behavioural descriptors, with quality selection within regions and mutation from retained candidates | MICROCOSM uses a small archive and family-balanced diverse selection. It is an implementable quality-diversity heuristic, not a benchmarked reproduction of the paper's experiments. |

## Research decisions

These sources offer different causal structures: local reaction kinetics, excitation/recovery, neighbourhood invasion, continuous convolution, and mobile agents altering a shared medium. This distinction drove the simulation inventory. The hybrid was selected because its interactions can be individually disabled and measured, making it possible to test whether coupling is computationally substantive.

The search system intentionally separates visual palettes from behavioural features. A recoloring cannot improve the discovery score or create a new state fingerprint. Descriptor diversity remains a limited approximation: a finite vector can miss important temporal structure, and visually different patterns can be similar numerically.

## Qualification language

- **Proven in the recorded environment:** an executable assertion such as checkpoint continuation equality or a reference stencil update.
- **Observed:** a measured pattern or response in retained finite-duration runs.
- **Hypothesised:** a possible mechanism or future experiment suggested by an observation.
- **Unverified:** a property not tested, including owner hardware throughput, universal cross-engine bit equality, biological interpretations, and claims of scientific priority.

“Discovered” means selected by this mission's computational search and then retained with provenance. It does not mean previously unknown to the scientific literature. “Life-like” is descriptive vocabulary; this project provides no test of biological life.
