/** Pure visual interpretation: state is never changed by this module. */
export const PALETTES = Object.freeze({
  lagoon: [[5, 13, 22], [12, 48, 67], [18, 113, 126], [79, 210, 180], [220, 249, 192]],
  ember: [[12, 9, 20], [48, 23, 53], [133, 47, 63], [232, 115, 70], [255, 234, 175]],
  mineral: [[9, 11, 27], [40, 43, 84], [99, 90, 155], [184, 167, 220], [240, 237, 249]],
  mono: [[8, 13, 17], [58, 72, 78], [128, 146, 150], [202, 217, 216], [247, 251, 240]],
  phase: [[19, 23, 60], [49, 123, 153], [137, 208, 160], [243, 215, 120], [212, 99, 127], [104, 58, 133], [19, 23, 60]],
});
const tables = new Map();
function lookup(name) {
  if (tables.has(name)) return tables.get(name);
  const stops = PALETTES[name] || PALETTES.lagoon;
  const table = new Uint8ClampedArray(1024 * 3);
  for (let i = 0; i < 1024; i++) {
    const f = i / 1023 * (stops.length - 1), a = Math.floor(f), b = Math.min(a + 1, stops.length - 1), t = f - a;
    for (let c = 0; c < 3; c++) table[i * 3 + c] = Math.round(stops[a][c] * (1 - t) + stops[b][c] * t);
  }
  tables.set(name, table); return table;
}
export function colorize(world, options = {}, output) {
  const width = world.width, height = world.height, n = width * height;
  if (!Number.isSafeInteger(n) || n <= 0 || n > 512 * 512) throw new Error('Invalid render dimensions');
  const source = options.channel ? world.fields[options.channel] : world.field;
  if (!source || source.length !== n) throw new Error(`Unknown or invalid field: ${options.channel ?? 'default'}`);
  if (output && output.length !== n * 4) throw new Error('RGBA buffer has incorrect length');
  const target = output || new Uint8ClampedArray(n * 4);
  const palette = lookup(options.palette || world.definition?.render?.palette || 'lagoon');
  const gain = Number.isFinite(options.gain) ? Math.max(0.01, Math.min(20, options.gain)) : 1;
  const mode = options.mode || 'scalar';
  if (mode === 'composite') {
    const available=Object.keys(world.fields),fallback=world.definition?.family==='foraging-garden'?['resource','trail','activity']:world.definition?.family==='symbiotic-matter'?['a','b','resource']:available.slice(0,3);
    const channels=options.channels||fallback;
    if(!Array.isArray(channels)||channels.length<1||channels.length>3||channels.some(k=>!world.fields[k]||world.fields[k].length!==n))throw new Error('Composite needs one to three valid channels');
    const fields=[0,1,2].map(i=>world.fields[channels[i]||channels[0]]);
    for(let i=0;i<n;i++){
      for(let c=0;c<3;c++)target[i*4+c]=[7,12,19][c]+Math.sqrt(Math.max(0,Math.min(1,fields[c][i]*gain)))*[238,231,221][c];
      if(world.fields.barrier?.[i]>=.5){target[i*4]=88;target[i*4+1]=101;target[i*4+2]=112;}
      target[i*4+3]=255;
    }
    return target;
  }
  const wrap = world.definition?.boundary !== 'reflect';
  for (let y = 0, i = 0; y < height; y++) {
    const up = (y > 0 ? y - 1 : wrap ? height - 1 : 0) * width;
    const down = (y + 1 < height ? y + 1 : wrap ? 0 : height - 1) * width;
    const row = y * width;
    for (let x = 0; x < width; x++, i++) {
      let value = source[i];
      if (mode === 'gradient') {
        const left = row + (x > 0 ? x - 1 : wrap ? width - 1 : 0);
        const right = row + (x + 1 < width ? x + 1 : wrap ? 0 : width - 1);
        const dx = source[right] - source[left], dy = source[down + x] - source[up + x];
        value = Math.sqrt(dx * dx + dy * dy) * 2;
      }
      value = Math.min(1, Math.max(0, Number.isFinite(value) ? value * gain : 0));
      if (mode === 'contour') value = Math.abs((value * 12) % 1 - 0.5) < 0.065 ? 1 : value * 0.62;
      const p = Math.round(value * 1023) * 3, q = i * 4;
      target[q] = palette[p]; target[q + 1] = palette[p + 1]; target[q + 2] = palette[p + 2]; target[q + 3] = 255;
    }
  }
  return target;
}
