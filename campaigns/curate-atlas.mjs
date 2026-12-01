import{readFile,writeFile}from'node:fs/promises';
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const sources=[...await read('atlas/candidate-review.json'),...await read('atlas/candidate-review-second.json'),...await read('atlas/candidate-review-hybrids.json'),...await read('atlas/candidate-review-lineages.json')];
const long=await read('campaigns/results/genesis-long-horizon-first.json');
const moreLong=await read('campaigns/results/genesis-long-horizon-second.json');
const hybridLong=await read('campaigns/results/genesis-long-horizon-hybrids.json');
const lineageLong=await read('campaigns/results/genesis-long-horizon-lineages.json');
const longMap=new Map([...long.results,...moreLong.results,...hybridLong.results,...lineageLong.results].map(r=>[r.id,r]));
const choices=[
['genesis-hybrid-refinement-004','repellent-tide','Repellent Tide','Agents avoid activator while depositing it and increasing feed along their trails. The resulting chemical fronts have high sampled turnover at tick 1100; their pattern changes over the 3300-tick continuation.'],
['genesis-hybrid-refinement-032','avoidance-orchard','Avoidance Orchard','Repulsive chemical sensing and negative trail/feed coupling accompany separated activator patches. Twenty-two thresholded chemical components are present at the curated observation tick.'],
['genesis-hybrid-refinement-001','chemical-confluence','Chemical Confluence','Weak attraction, strong chemical writing and negative trail/feed feedback produce a thin chemical junction network from noise. Inspect activator and trail channels separately.'],
['genesis-hybrid-lineages-040','flowing-weft','Flowing Weft','A focused hybrid search found oblique chemical lanes under repulsive sensing. The image is one phase of an active field; the continuation changes to a slower structured regime by tick 3000.'],
['genesis-chemistry-latin-039','aligned-shoals','Aligned Shoals','Short activator bands and spots develop under a mild diffusion bias and spatial feed gradient. The field remains nonuniform and changing through tick 4800.'],
['genesis-chemistry-latin-021','tidal-veil','Tidal Veil','Diffuse activator fronts reshape rapidly compared with the slower chemical plates. The soft morphology at tick 1600 is one phase of an active finite-horizon trajectory.'],
['genesis-chemistry-latin-028','lagoon-passages','Lagoon Passages','Broad activator passages connect much of the domain. Compare its high occupied fraction with the separated spots in Lacuna Reef.'],
['genesis-chemistry-latin-006','pearl-field','Pearl Field','Rounded activator patches emerge under strong diffusion anisotropy and a negative feed gradient. Their changing mixture of spots and short bands persists through tick 4800.'],
['genesis-chemistry-latin-036','held-aperture','Held Aperture','A ring seed retains one connected activator boundary at both tick 1600 and the longer horizon. A small feed gradient breaks exact radial symmetry.'],
['genesis-ecologies-novelty-037','ember-reticulum','Ember Reticulum','Short-range sensing and strong trail reinforcement produce an irregular connected reticulum. Every line is deposited by moving agents.'],
['genesis-ecologies-novelty-034','gardeners-maze','Gardeners’ Maze','Chemically attracted agents write activator while their trails reduce local feed. The coupled system develops connected chemical passages. Switch to the trail channel to inspect the moving population’s environmental trace.'],
['genesis-ecologies-novelty-019','angular-memory','Angular Memory','Very short sensing distance and slower movement produce angular trail branches. This is a distinct parameter regime from the smooth long-range networks.'],
['genesis-ecologies-novelty-025','restless-tributaries','Restless Tributaries','Short-range agents reinforce a restless network of branching trails. The state remains nonuniform and changing over the 2100-tick continuation.'],
['genesis-ecologies-novelty-031','junction-field','Junction Field','A trail network organizes into thin links and junctions around broad low-density regions. Its topology is a scalar threshold observation, not a physical tension model.'],
['genesis-waves-latin-019','ember-estuary','Ember Estuary','Wide excitation fronts bend around recovered regions. Sustained sampled activity remains at tick 1260.'],
['genesis-waves-latin-031','crescent-relay','Crescent Relay','Thin curved wave fronts cross a mostly quiescent medium. Activation occupies less of the domain at the longer observation horizon.'],
['genesis-waves-latin-024','chromatic-faults','Chromatic Faults','Sixteen discrete phases form stepped fronts and rotating defects from seeded noise. The rule continues changing through tick 1260.'],
['genesis-waves-latin-026','prism-vortices','Prism Vortices','A radius-two cyclic neighbourhood creates broad phase fronts with local defects. This is a different neighbourhood regime from Chromatic Faults.'],
['genesis-continuous-latin-018','ivory-labyrinth','Ivory Labyrinth','A continuous convolutional field develops a fine high-contrast labyrinth. At tick 1200 it remains nonuniform and changing, with 87 thresholded components.'],
['genesis-continuous-latin-027','expanding-diadem','Expanding Diadem','An initialized ring forms a fragmented boundary at tick 320, then spreads into many components by tick 1200. This is a transient growth sequence, not a persistent organism.'],
['genesis-continuous-latin-035','restless-filaments','Restless Filaments','A narrow growth response sustains high sampled turnover among short filaments and fragments through tick 1200.'],
['genesis-continuous-latin-011','slow-meander','Slow Meander','Broad continuous-field bands settle into a slowly changing meander. Its activity is much lower than the fine labyrinth despite a similar mean mass.'],
['genesis-continuous-latin-017','radial-brocade','Radial Brocade','A ring initial condition develops radial branching geometry, retaining an initial symmetry bias while the field continues to rearrange.'],
['genesis-continuous-latin-036','island-census','Island Census','Separated high-contrast islands exhibit very low sampled activity at tick 1200. Four-connected thresholding counts 111 components at that horizon.'],
];
let atlas=[];
for(const[sourceId,id,name,description]of choices){const d=sources.find(s=>s.id===sourceId);if(!d)throw Error(sourceId);const extended=longMap.get(sourceId);atlas.push({...d,id,name,description,tags:['search-discovered',d.family,d.observation.classification],provenance:{...d.provenance,origin:'automated-search',sourceCandidate:sourceId,curation:'Visual structure, finite-horizon continuation and cross-specimen diversity review.'},observation:{...d.observation,description,...(extended?{longHorizon:{tick:extended.horizon,stateHash:extended.hash,classification:extended.classification,metrics:extended.metrics}}:{})}});}
const refs=sources.filter(d=>d.provenance.origin==='manual-reference-control').map(d=>{const extended=longMap.get(d.id);return {...d,observation:{...d.observation,...(extended?{longHorizon:{tick:extended.horizon,stateHash:extended.hash,classification:extended.classification,metrics:extended.metrics}}:{})}};});
atlas=[refs.find(d=>d.id==='lacuna-reef'),...atlas,...refs.filter(d=>d.id!=='lacuna-reef')];
await writeFile('atlas/index.json',JSON.stringify(atlas,null,2)+'\n');console.log(`${atlas.length} curated Atlas specimens`);
