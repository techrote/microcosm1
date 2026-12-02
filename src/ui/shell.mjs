import {icon,button as b} from './icons.mjs';
export function shell(){return `
<header class="masthead">
<a class="brand" href="./">
<span class="brand-mark" aria-hidden="true">
<i>
</i>
</span>
<span>MICROCOSM<span class="brand-subtitle">COMPUTATIONAL PHENOMENA LABORATORY</span>
</span>
</a>
<div class="header-center">
<span class="status-dot">
</span> FIELD NOTES / <span>RENAISSANCE 001</span>
</div>
<nav class="header-actions" aria-label="Laboratory actions">${b('new-experiment','New world','plus')}${b('open-discovery','Discover','spark','accent-soft')}${b('open-help','First experiment guide','book','icon-button')}</nav>
</header>
<main class="laboratory">
<aside class="atlas-sidebar" aria-label="Phenomenon Atlas">
<div class="section-heading">
<div>
<p class="eyebrow">THE COLLECTION</p>
<h1>Phenomenon Atlas</h1>
</div>
<span class="count-badge" id="atlas-count">—</span>
</div>
<p class="sidebar-intro">Small worlds.<br>Unexpected behaviour.</p>
<label class="search-field">${icon('search')}<input id="atlas-search" type="search" placeholder="Find a phenomenon…" aria-label="Search Atlas">
</label>
<label class="filter-label">
<span>Family</span>
<select id="atlas-family">
<option value="all">All computational matter</option>
</select>
</label>
<div class="atlas-list" id="atlas-list">
<p class="empty-state">Preparing the collection…</p>
</div>
<div class="atlas-foot">
<span class="small-orbit">
</span>
<p>Every world has a seed.<br>Every observation has a history.</p>
</div>
</aside>
<section class="workspace" aria-label="World observation">
<div class="world-heading">
<div class="world-title-group">
<p class="eyebrow">
<span id="specimen-code">SPECIMEN —</span>
<span class="heading-rule">
</span>
<span id="family-label">INITIALIZING</span>
</p>
<h2 id="world-name">A world is taking shape.</h2>
<p id="world-description">Preparing the simulation instrument.</p>
</div>
<div class="world-heading-actions">${b('pin-world','Pin reference state','pin','icon-button')}${b('export-image','Export field PNG','download','icon-button')}${b('fullscreen','Enter observation mode','expand','icon-button')}</div>
</div>
<div class="observation-box" id="observation-box">
<div class="scope-stage" id="scope-stage" tabindex="0" role="application" aria-label="Simulation field. Paint, erase, probe or pan. Space pauses. Mouse wheel zooms.">
<div class="scope-grid">
</div>
<canvas id="world-canvas" width="192" height="192" aria-label="Live simulation field">
</canvas>
<canvas id="overlay-canvas" class="overlay-canvas" aria-hidden="true">
</canvas>
<div class="scope-corner top-left">
<span class="status-dot" id="run-dot">
</span>
<span id="run-state">PREPARING</span>
</div>
<div class="scope-corner top-right">
<span id="dimensions-label">192 × 192</span>
<span class="dim-unit">CELLS</span>
</div>
<div class="scope-corner bottom-left">
<span id="channel-label">FIELD V</span>
<span>0</span>
<div id="color-legend" class="color-legend">
</div>
<span>1</span>
</div>
<div class="scope-corner bottom-right">
<span id="pointer-position">x — / y —</span>
<span id="zoom-label">1.0×</span>
</div>
<div id="loading-overlay" class="loading-overlay">
<span class="loading-orbit">
</span>
<strong id="loading-title">Preparing world</strong>
<span id="loading-detail">Building initial conditions…</span>
<progress id="loading-progress" max="1" value="0">
</progress>${b('cancel-loading','Start observing now',null,'quiet small')}</div>
<div id="brush-cursor" class="brush-cursor" hidden>
</div>
</div>
<div class="transport">
<div class="transport-play">
<button id="play-toggle" class="play-button" aria-label="Pause simulation" title="Play / pause (Space)">${icon('pause')}</button>${b('step-world','Advance one tick (S)','step','icon-button')}${b('reset-world','Restart from seed (R)','reset','icon-button')}</div>
<div class="tick-counter">
<span class="eyebrow">SIMULATION TICK</span>
<strong id="tick-counter">000000</strong>
</div>
<label class="speed-control">
<span>Speed</span>
<select id="speed-select" aria-label="Ticks per animation frame">
<option value="1">1 tick / frame</option>
<option value="2">2 ticks / frame</option>
<option value="4" selected>4 ticks / frame</option>
<option value="8">8 ticks / frame</option>
<option value="16">16 ticks / frame</option>
<option value="32">32 ticks / frame</option>
</select>
</label>
<span id="throughput" class="throughput">— ticks/s</span>
</div>
<div class="interaction-bar">
<div class="tool-group" role="group" aria-label="Interaction tool">${[['paint','Paint','brush'],['erase','Erase','erase'],['probe','Probe','probe'],['pan','Pan','pan']].map(([v,l,i])=>`<button class="tool-button ${v==='paint'?'active':''}" data-tool="${v}" aria-pressed="${v==='paint'}">${icon(i)}<span>${l}</span>
</button>`).join('')}</div>
<label class="brush-size">Radius <input id="brush-radius" type="range" min="1" max="30" value="6">
<output id="brush-radius-value">6</output>
</label>${b('fit-view','Fit view',null,'quiet small')}</div>
</div>
<div class="instrument-strip" aria-label="Live measurements">${[['occupancy','OCCUPANCY','above threshold'],['entropy','VALUE ENTROPY','value distribution'],['activity','ACTIVITY','sample-to-sample change']].map(([id,t,c])=>`<div class="strip-metric">
<span class="eyebrow">${t}</span>
<strong id="metric-${id}">—</strong>
<span class="metric-caption">${c}</span>
</div>`).join('')}<div class="strip-chart">
<div>
<span class="eyebrow">ACTIVITY TRACE</span>
<span id="sample-count">0 samples</span>
</div>
<canvas id="activity-chart" width="360" height="55" aria-label="Recent activity measurements">
</canvas>
</div>
</div>
<div class="comparison-panel" id="comparison-panel" hidden>
<div class="comparison-title">${icon('pin')}<div>
<strong>Reference state</strong>
<p id="comparison-label">Pinned observation</p>
</div>${b('close-comparison','Close comparison','close','icon-button')}</div>
<div class="comparison-body">
<canvas id="comparison-canvas" width="192" height="192" aria-label="Pinned reference state">
</canvas>
<div id="comparison-metrics">
</div>
</div><label class="checkbox-row"><input id="comparison-sync" type="checkbox">Evolve reference with this world</label><p id="comparison-delta" class="control-note"></p>${b('restore-comparison','Branch from reference',null,'quiet small')}</div>
<footer class="workspace-foot">
<span id="boundary-label">TOROIDAL BOUNDARY</span>
<span id="seed-label">SEED —</span>
<span id="engine-label">CPU / FIXED STEP</span><span id="model-time-label">t 0.00</span>
<span id="world-modified" hidden>MODIFIED</span>
</footer>
</section>
<aside class="inspector" aria-label="Experiment inspector">
<div class="inspector-tabs" role="tablist">${[['controls','Matter'],['observe','Observe'],['record','Record']].map(([id,t])=>`<button class="inspector-tab ${id==='controls'?'active':''}" role="tab" id="tab-${id}" data-panel="${id}" aria-selected="${id==='controls'}" aria-controls="panel-${id}" tabindex="${id==='controls'?'0':'-1'}">${t}</button>`).join('')}</div>
<div class="inspector-panel" role="tabpanel" id="panel-controls" aria-labelledby="tab-controls">
<section class="inspector-section">
<p class="eyebrow">RULES OF THIS WORLD</p>
<h3 id="model-name">Reaction–diffusion</h3>
<p class="model-summary" id="model-description">Explicit computational rules govern this field.</p>
<div id="parameter-controls" class="parameter-controls">
</div>
<div class="control-note">
<span class="status-dot">
</span>Parameters take effect on the next tick.</div>
<div class="button-row">${b('mutate-world','Mutate 10%','spark','quiet small')}${b('restore-parameters','Restore values',null,'quiet small')}</div>
</section>
<section class="inspector-section">
<p class="eyebrow">OPTICS</p>
<label class="field-row">
<span>Palette</span>
<select id="palette-select">${['lagoon','ember','mineral','mono','phase'].map(p=>`<option value="${p}">${p[0].toUpperCase()+p.slice(1)}</option>`).join('')}</select>
</label>
<label class="field-row">
<span>Channel</span>
<select id="channel-select">
</select>
</label>
<label class="field-row">
<span>Mapping</span>
<select id="mapping-select">
<option value="scalar">Scalar field</option>
<option value="gradient">Gradient magnitude</option>
<option value="contour">Contours</option><option value="composite">RGB field composition</option>
</select>
</label>
<div id="composite-controls" hidden><label class="field-row"><span>Red field</span><select id="composite-0"></select></label><label class="field-row"><span>Green field</span><select id="composite-1"></select></label><label class="field-row"><span>Blue field</span><select id="composite-2"></select></label></div><label class="checkbox-row"><input id="agent-overlay" type="checkbox">Agent headings (up to 1,200)</label><label class="field-row">
<span>Gain <output id="gain-value">1.0</output>
</span>
<input id="gain-range" type="range" min="0.1" max="20" step="0.05" value="1">
</label>
<label class="checkbox-row">
<input id="smooth-display" type="checkbox" checked> Smooth display scaling</label>
<p class="control-note">Colour interprets state. It does not change the simulation.</p>
</section>
<section class="inspector-section">
<p class="eyebrow">INTERVENTION</p><label class="field-row"><span>Paint field</span><select id="paint-channel"></select></label>
<label class="field-row">
<span>Paint value</span>
<input id="paint-value" type="number" min="0" max="1" step="0.05" value="1">
</label>
<p class="control-note">Choose a writable field independently of the view. Erase sets it to zero. Sessions retain the ordered intervention history.</p>
</section>
</div>
<div class="inspector-panel" role="tabpanel" id="panel-observe" aria-labelledby="tab-observe" hidden>
<section class="inspector-section">
<p class="eyebrow">FIELD INSTRUMENTATION</p>
<h3>Read the world</h3>
<div id="metrics-table" class="metric-table">
</div>
<p class="control-note">Descriptors of the default simulation field. Heuristics do not measure life or aesthetic value.</p>${b('export-metrics','Export measurements CSV','download','quiet small')}</section>
<section class="inspector-section">
<div class="heading-row">
<p class="eyebrow">POINT PROBES</p>
<button id="clear-probes" class="text-button">Clear</button>
</div>
<div id="probe-list">
<p class="control-note">Choose Probe, then click the world. Up to four probes follow the selected channel.</p>
</div>
<canvas id="probe-chart" width="260" height="100" aria-label="Point probe traces">
</canvas>
</section>
<section class="inspector-section">
<p class="eyebrow">VALUE DISTRIBUTION</p>
<canvas id="histogram-chart" width="260" height="100" aria-label="Field value histogram">
</canvas>
<p class="control-note">32 bins over [0, 1]. Outlying values accumulate at the nearest end.</p>
</section>
</div>
<div class="inspector-panel" role="tabpanel" id="panel-record" aria-labelledby="tab-record" hidden>
<section class="inspector-section">
<p class="eyebrow">REPRODUCIBLE EXPERIMENT</p>
<h3>Keep a field note</h3>
<label class="stacked-field">
<span>Name</span>
<input id="experiment-name" maxlength="120">
</label>
<div class="record-actions">${b('save-definition','Export definition','download')}${b('save-checkpoint','Export exact checkpoint','save','accent-soft')}${b('save-session','Export session + history','save')}${b('import-experiment','Import JSON','upload')}</div>
<input id="import-file" type="file" accept=".json,application/json" hidden>
<p class="control-note">
<strong>Definition:</strong> current rules + seed, for a fresh run.<br>
<strong>Checkpoint:</strong> exact evolving state, including paint and random stream, for continuation.</p>
</section>
<section class="inspector-section">
<p class="eyebrow">SESSION TIMELINE</p><label class="checkbox-row"><input id="guarded-stepping" type="checkbox" checked>Restore valid state on failed steps</label><p id="session-status" class="control-note"></p><div class="button-row"><button id="verify-history" class="button quiet small">Verify replay</button><button id="rebase-history" class="button quiet small">New recording here</button></div><p id="replay-status" class="control-note" role="status"></p><ol id="intervention-list" class="intervention-list"></ol>${b('capture-checkpoint','Capture checkpoint','plus','quiet small')}<div id="checkpoint-list" class="checkpoint-list">
<p class="control-note">Keep six states in memory. Restore one to branch your experiment. Export to retain after closing.</p>
</div>
</section>
<section class="inspector-section">
<p class="eyebrow">PROVENANCE</p>
<dl id="provenance-details" class="provenance-details">
</dl>
<details class="raw-provenance">
<summary>Inspect source provenance</summary>
<pre id="provenance-json">
</pre>
</details>${b('hash-world','Fingerprint current state',null,'quiet small')}<output id="world-hash" class="hash-output">
</output>
</section>
</div>
<div class="inspector-foot">
<span class="status-dot">
</span>
<span id="health-status">Deterministic CPU engine</span>
</div>
</aside>
</main>
<dialog id="new-dialog" class="modal new-modal">
<form id="new-form">
<div class="modal-heading">
<div>
<p class="eyebrow">INITIAL CONDITIONS</p>
<h2>Begin a new world.</h2>
</div>
<button type="button" class="button icon-button" data-close="new-dialog" aria-label="Close new world dialog">${icon('close')}</button>
</div>
<p class="modal-description">Choose the matter, set its scale, give it a seed. The rules will do the rest.</p>
<label class="stacked-field">
<span>Simulation family</span>
<select id="new-family">
</select>
</label>
<p id="new-family-description" class="control-note">
</p>
<div class="form-grid">${['width','height'].map(d=>`<label class="stacked-field">
<span>World ${d}</span>
<select id="new-${d}">${[64,96,128,192,256,384,512].map(v=>`<option ${v===192?'selected':''}>${v}</option>`).join('')}</select>
</label>`).join('')}<label class="stacked-field">
<span>Initialization</span>
<select id="new-initialization">
</select>
</label>
<label class="stacked-field">
<span>Boundary</span>
<select id="new-boundary">
<option value="wrap">Wrap / torus</option>
<option value="reflect">Reflecting edge</option>
</select>
</label>
<label class="stacked-field">
<span>Seed</span>
<input id="new-seed" type="number" min="0" max="4294967295" step="1" value="20261201" required>
</label>
<label class="stacked-field">
<span>Initial density</span>
<input id="new-density" type="number" min="0" max="1" step="0.01" value="0.2" required>
</label>
</div>
<label class="stacked-field"><span>Convolution implementation</span><select id="new-convolution"><option value="direct">Direct reference</option><option value="fft64-v1">FFT · explicit alternative</option></select></label>
<p id="new-convolution-note" class="control-note">Direct reference preserves historical trajectories.</p>
<p class="control-note">Larger worlds and broad convolution kernels require more CPU. 128–192 cells per side is a useful starting point.</p>
<div class="modal-footer">
<button type="button" id="random-seed" class="button quiet">Another seed</button>
<button type="submit" class="button primary">Create world${icon('arrow')}</button>
</div>
</form>
</dialog>
<dialog id="discovery-dialog" class="modal discovery-modal">
<div class="modal-heading">
<div>
<p class="eyebrow">AUTOMATED EXPLORATION</p>
<h2>Ask the laboratory to wander.</h2>
</div>
<button class="button icon-button" data-close="discovery-dialog" aria-label="Close discovery dialog">${icon('close')}</button>
</div>
<p class="modal-description">Search the space of rules. Retain candidates with different measured structures and activity. Every result keeps its definition and seed.</p>
<form id="discovery-form">
<details id="discovery-settings" open><summary>Search configuration</summary>
<div class="discovery-config">
<label class="stacked-field">
<span>Matter</span>
<select id="discovery-family">
<option value="all">All families</option>
</select>
</label>
<label class="stacked-field">
<span>Strategy</span>
<select id="discovery-strategy">
<option value="map-elites" selected>Family map-elites</option><option value="novelty">Novelty + mutation</option>
<option value="latin">Stratified sampling</option>
<option value="random">Random sampling</option>
</select>
</label>
<label class="stacked-field">
<span>Quality objective</span><select id="discovery-objective"><option value="dynamic-structure">Dynamic structure</option><option value="persistent-structure">Persistent structure</option><option value="perturbation-resilience">Disturbance resilience</option><option value="resource-network">Source-linked foraging paths</option><option value="persistent-resource-network">Persistent source-linked paths</option></select></label><label class="stacked-field"><span>Candidates</span>
<select id="discovery-candidates">
<option>6</option>
<option selected>12</option>
<option>24</option>
<option>48</option>
</select>
</label>
<label class="stacked-field">
<span>Ticks / candidate</span>
<select id="discovery-steps">
<option>100</option>
<option selected>300</option>
<option>600</option>
<option>1200</option>
</select>
</label>
<label class="stacked-field">
<span>Grid</span>
<select id="discovery-size">
<option selected>64</option>
<option>96</option>
<option>128</option>
</select>
</label>
<label class="stacked-field">
<span>Campaign seed</span>
<input id="discovery-seed" type="number" min="0" max="4294967295" step="1" value="831407" required>
</label>
</div>
</details><div class="discovery-run-row">
<button id="run-discovery" class="button primary" type="submit">${icon('spark')}Launch search</button>
<button id="stop-discovery" class="button quiet" type="button" hidden>Stop campaign</button>
<button id="export-campaign" class="button quiet" type="button" disabled>${icon('download')}Export report</button>
<button id="resume-discovery" class="button quiet" type="button" hidden>Resume archive</button><button id="import-campaign" class="button quiet" type="button">Import archive</button><input id="campaign-file" type="file" accept=".json,.gz" hidden><span id="discovery-status">Ready. Runs in a separate worker.</span>
</div>
<progress id="discovery-progress" max="1" value="0">
</progress>
</form>
<div id="archive-controls" class="archive-controls" hidden><label>Archive family<select id="archive-family"><option value="all">All families · balanced view</option></select></label><button id="archive-previous" class="button quiet small" type="button">← Previous</button><span id="archive-page" class="control-note"></span><button id="archive-next" class="button quiet small" type="button">Next →</button><button id="archive-clear-selection" class="button quiet small" type="button" hidden>All retained cells</button></div><div id="archive-map-box" hidden><p id="archive-axes" class="control-note"></p><canvas id="archive-map" width="320" height="200" aria-label="Behavioural archive cells. Select an occupied cell to inspect its specimen."></canvas></div><div id="discovery-results" class="discovery-results">
<div class="discovery-empty">
<span class="large-orbit">
</span>
<h3>Interestingness has no single number.</h3>
<p>MICROCOSM compares occupancy, variation, spatial structure and temporal change. The archive encourages diversity; your observation gives it meaning.</p>
</div>
</div>
<p class="control-note">Search outcomes are heuristic candidates. Short-lived transients and extinct states are useful negative results, not discoveries of biological life.</p>
</dialog>
<dialog id="help-dialog" class="modal help-modal">
<div class="modal-heading">
<div>
<p class="eyebrow">YOUR FIRST EXPERIMENT</p>
<h2>A small guide to worlds.</h2>
</div>
<button class="button icon-button" data-close="help-dialog" aria-label="Close guide">${icon('close')}</button>
</div>
<div class="guide-steps">${[['Observe before you intervene.','Choose a specimen in the Atlas. It opens at its recorded observation tick. Pause and advance one tick to see the rule at work.'],['Disturb the world.','Paint or erase a small patch. Adjust a parameter. Watch the response, then restart from its seed to recover the starting experiment.'],['Make a measurement.','Place probes, open Observe, and compare traces. Pin a reference state beside your evolving world.'],['Keep what you find.','Record exports a definition for a fresh seeded run or a checkpoint for exact continuation. Discover searches new rules in a separate worker.']].map(([h,p],i)=>`<article>
<span>0${i+1}</span>
<div>
<h3>${h}</h3>
<p>${p}</p>
</div>
</article>`).join('')}</div>
<div class="shortcut-grid">${[['Space','Play / pause'],['S','Single tick'],['R','Restart seed'],['B','Paint'],['E','Erase'],['I','Probe'],['H','Pan'],['?','This guide']].map(([k,a])=>`<span>
<kbd>${k}</kbd>${a}</span>`).join('')}</div>
<p class="control-note">Mouse wheel zooms. Drag with Pan or middle/right button. Double-click to fit. Regular traces sample every 32 ticks; manual steps and interventions record their actual intervals. Editing dt changes future increments. The session clock accumulates the increments actually executed; older checkpoints begin a relative clock. Session files retain ordered edits for explicit replay verification.</p>
<div class="modal-footer">
<span class="control-note">Small worlds reward patient attention.</span>
<button class="button primary" data-close="help-dialog">Begin observing${icon('arrow')}</button>
</div>
</dialog>`;}
