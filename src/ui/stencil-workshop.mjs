import { captureStencil, validateStencil, transformStencil, STENCIL_LIMITS } from '../engine/stencils.mjs';
import { colorize } from '../render/color.mjs';
import { download, slug } from './helpers.mjs';

const $ = id => document.getElementById(id);

/** Field authoring only. Numerical evolution remains in the shared world engine. */
export function createStencilWorkshop(context) {
  $('panel-controls').insertAdjacentHTML('beforeend', `<section class="inspector-section stencil-section"><p class="eyebrow">FIELD STENCILS</p><h3>Compose with living patterns</h3><p class="control-note">Drag Select over a region, then capture its writable fields. Rotations and reflections change the arrangement of field values.</p><div class="stencil-grid"><label>X<input id="stencil-x" type="number" min="0" value="0"></label><label>Y<input id="stencil-y" type="number" min="0" value="0"></label><label>Width<input id="stencil-width" type="number" min="1" max="128" value="16"></label><label>Height<input id="stencil-height" type="number" min="1" max="128" value="16"></label></div><label class="field-row"><span>Capture</span><select id="stencil-fields"><option value="all">All writable fields</option><option value="paint">Selected paint field</option></select></label><div class="button-row"><button id="stencil-select" class="button quiet small">Select region</button><button id="stencil-capture" class="button quiet small">Capture fields</button></div><canvas id="stencil-preview" aria-label="Captured field pattern" hidden></canvas><p id="stencil-summary" class="control-note">A stencil carries fields and source provenance. Agents, rules and elapsed time remain in the destination world.</p><div class="button-row"><button id="stencil-rotate" class="button quiet small" disabled>Rotate 90°</button><button id="stencil-flip" class="button quiet small" disabled>Reflect</button><button id="stencil-place" class="button accent-soft small" disabled>Place stencil</button></div><div class="button-row"><button id="stencil-save" class="button quiet small" disabled>Export stencil</button><button id="stencil-load" class="button quiet small">Import stencil</button></div><input id="stencil-file" type="file" accept=".json" hidden><p class="control-note">Up to 128 × 128 cells. Wrapped worlds wrap the placement; other worlds clip it. Every stamp is an explicit, replayable intervention.</p></section>`);
  document.querySelector('.tool-group').insertAdjacentHTML('beforeend', `<button class="tool-button" data-tool="select" aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7V3h4m6 0h4v4m0 6v4h-4m-6 0H3v-4"/></svg><span>Select</span></button><button class="tool-button" data-tool="stamp" aria-pressed="false" disabled><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 12h12v5H4Zm3 0V8a3 3 0 1 1 6 0v4M2 18h16"/></svg><span>Stamp</span></button>`);
  $('stencil-fields').closest('label').insertAdjacentHTML('beforebegin','<label class="field-row"><span>Pattern collection</span><select id="stencil-preset"><option value="">Loading source patterns…</option></select></label>');
  const state = {stencil: null, selection: null, start: null, ghost: null, collection: []};
  const guard = fn => context.safe(fn);
  const fields = ['x', 'y', 'width', 'height'];
  function region() { return Object.fromEntries(fields.map(key => [key, Number($('stencil-' + key).value)])); }
  function writeRegion() { if (state.selection) for (const key of fields) $('stencil-' + key).value = state.selection[key]; }
  function requireEditable() { if (!context.world() || context.loading()) throw new Error('Wait for the world to finish preparing.'); }
  function compatible() { const world = context.world(), stencil = state.stencil; return !!world && !!stencil && world.definition.family === stencil.family && stencil.width <= world.width && stencil.height <= world.height && (stencil.family !== 'cyclic' || stencil.encoding.states === world.parameters.states); }
  function refresh() {
    const selected=$('stencil-preset').value,available=state.collection.filter(entry=>entry.stencil.family===context.world()?.definition.family);
    $('stencil-preset').replaceChildren(new Option(available.length?'Choose a captured pattern':'No built-in pattern for this family',''),...available.map(entry=>new Option(entry.name,entry.id)));$('stencil-preset').value=available.some(entry=>entry.id===selected)?selected:'';$('stencil-preset').disabled=!available.length;
    const stencil = state.stencil;
    for (const id of ['stencil-rotate', 'stencil-flip', 'stencil-save']) $(id).disabled = !stencil;
    $('stencil-place').disabled = !compatible(); document.querySelector('[data-tool="stamp"]').disabled = !compatible();
    const preview = $('stencil-preview'); preview.hidden = !stencil;
    if (!stencil) return;
    preview.width = stencil.width; preview.height = stencil.height;
    const world = {width: stencil.width, height: stencil.height, fields: stencil.fields, field: stencil.fields[stencil.channels[0]], definition: {family: stencil.family}};
    const pixels = colorize(world, {mode: stencil.channels.length > 1 ? 'composite' : 'scalar', channels: stencil.channels.slice(0, 3), palette: 'lagoon'});
    preview.getContext('2d').putImageData(new ImageData(pixels, stencil.width, stencil.height), 0, 0);
    $('stencil-summary').textContent = `${stencil.name} · ${stencil.width} × ${stencil.height} · ${stencil.channels.join(' + ')}${stencil.source ? ' · captured at tick ' + stencil.source.tick : ''}.${compatible() ? ' Click the world to place its upper-left corner.' : ' Open a compatible family and grid to place this stencil.'}`;
    context.redraw();
  }
  function capture() {
    requireEditable(); context.pause(); const rect = region();
    const channels = $('stencil-fields').value === 'paint' ? [$('paint-channel').value] : undefined;
    state.stencil = captureStencil(context.world(), {...rect, channels, name: context.world().definition.name + ' / field patch'});
    state.selection = rect; state.start = null; refresh(); context.setTool('stamp'); return state.stencil;
  }
  function place(point) {
    requireEditable(); if (!point.inside) return;
    if (!compatible()) throw new Error('Load a stencil for this family, grid and discrete state encoding.');
    context.pause(); const result = context.session().stamp(state.stencil, Math.floor(point.x), Math.floor(point.y));
    context.changed(); context.toast(`${result.changedCells} cells changed across ${state.stencil.channels.length} recorded fields.`);
  }
  $('stencil-select').onclick = () => context.setTool('select');
  $('stencil-preset').onchange=guard(()=>{requireEditable();const entry=state.collection.find(item=>item.id===$('stencil-preset').value);if(!entry)return;state.stencil=validateStencil(entry.stencil);refresh();if(compatible())context.setTool('stamp');context.toast(compatible()?'Captured source fields loaded. Place them into this world.':'Pattern loaded. Open a compatible grid to place it.');});
  $('stencil-capture').onclick = guard(capture);
  $('stencil-rotate').onclick = guard(() => { state.stencil = transformStencil(state.stencil, {quarterTurns: 1}); refresh(); });
  $('stencil-flip').onclick = guard(() => { state.stencil = transformStencil(state.stencil, {flipX: true}); refresh(); });
  $('stencil-place').onclick = () => context.setTool('stamp');
  $('stencil-save').onclick = guard(() => download(JSON.stringify(state.stencil), slug(state.stencil.name) + '.stencil.json'));
  $('stencil-load').onclick = () => $('stencil-file').click();
  $('stencil-file').onchange = guard(async () => {
    const file = $('stencil-file').files[0]; $('stencil-file').value = ''; if (!file) return;
    if (file.size > STENCIL_LIMITS.bytes) throw new Error('Stencil files are limited to 4 MiB.');
    const next = validateStencil(await file.text()); state.stencil = next; refresh(); if (compatible()) context.setTool('stamp');
  });
  for (const key of fields) $('stencil-' + key).onchange = () => { state.selection = region(); context.redraw(); };
  const ready=(async()=>{
    if(globalThis.__MICROCOSM_OFFLINE__)state.collection=globalThis.__MICROCOSM_OFFLINE__.stencils??[];
    else{
      const base=new URL('../../atlas/stencils/',import.meta.url),response=await fetch(new URL('index.json',base));if(!response.ok)throw new Error('Pattern collection could not be loaded');const index=await response.json();
      state.collection=await Promise.all(index.entries.map(async entry=>{const response=await fetch(new URL(entry.file,base));if(!response.ok)throw new Error('Pattern file could not be loaded');return {id:entry.id,name:entry.name,stencil:validateStencil(await response.json())};}));
    }
    refresh();
  })().catch(error=>{console.warn(error.message);$('stencil-preset').replaceChildren(new Option('Import a pattern file',''));$('stencil-preset').disabled=true;});
  return {
    ready,
    get state() { return state; }, capture, refresh,
    worldChanged() { state.selection = null; state.start = null; state.ghost = null; refresh(); if (context.tool() === 'stamp' && !compatible()) context.setTool('paint'); },
    pointerDown(point) {
      if (context.tool() === 'stamp') { place(point); return true; }
      if (context.tool() !== 'select') return false;
      if (point.inside) { context.pause(); state.start = {x: Math.floor(point.x), y: Math.floor(point.y)}; state.selection = {...state.start, width: 1, height: 1}; writeRegion(); context.redraw(); }
      return true;
    },
    pointerMove(point) {
      state.ghost = point.inside ? {x: Math.floor(point.x), y: Math.floor(point.y)} : null;
      if (state.start && context.tool() === 'select') {
        const world = context.world(), x = Math.max(0, Math.min(world.width - 1, Math.floor(point.x))), y = Math.max(0, Math.min(world.height - 1, Math.floor(point.y)));
        state.selection = {x: Math.min(x, state.start.x), y: Math.min(y, state.start.y), width: Math.min(128, Math.abs(x - state.start.x) + 1), height: Math.min(128, Math.abs(y - state.start.y) + 1)}; writeRegion();
      }
      context.redraw();
    },
    pointerUp() { state.start = null; },
    drawOverlay(c, imageRect, stageRect) {
      const world = context.world(); if (!world) return;
      const sx = imageRect.width / world.width, sy = imageRect.height / world.height, left = imageRect.left - stageRect.left, top = imageRect.top - stageRect.top;
      c.save(); c.beginPath(); c.rect(left, top, imageRect.width, imageRect.height); c.clip();
      if (state.selection && context.tool() === 'select') {
        const r = state.selection; c.strokeStyle = '#eee3ab'; c.fillStyle = '#eee3ab18'; c.lineWidth = 1.5;
        c.fillRect(left + r.x * sx, top + r.y * sy, r.width * sx, r.height * sy); c.strokeRect(left + r.x * sx, top + r.y * sy, r.width * sx, r.height * sy);
      }
      if (state.ghost && context.tool() === 'stamp' && compatible()) {
        const s = state.stencil, wrap = world.definition.boundary === 'wrap'; c.globalAlpha = .55; c.imageSmoothingEnabled = false;
        for (const dx of wrap ? [-world.width, 0, world.width] : [0]) for (const dy of wrap ? [-world.height, 0, world.height] : [0]) {
          const x = left + (state.ghost.x + dx) * sx, y = top + (state.ghost.y + dy) * sy;
          c.drawImage($('stencil-preview'), x, y, s.width * sx, s.height * sy); c.strokeStyle = '#f1e4b2'; c.strokeRect(x, y, s.width * sx, s.height * sy);
        }
      }
      c.restore();
    },
  };
}
