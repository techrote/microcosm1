/** Visualization-independent descriptors; not claims of life or objective beauty. */
const clamp01 = value => Math.max(0, Math.min(1, value));
const circularCache = new Map();
function circularLookup(size) {
  if (!circularCache.has(size)) {
    if(circularCache.size>=16)circularCache.delete(circularCache.keys().next().value);
    circularCache.set(size, {sin:Float64Array.from({length:size},(_,i)=>Math.sin(2*Math.PI*i/size)), cos:Float64Array.from({length:size},(_,i)=>Math.cos(2*Math.PI*i/size))});
  }
  return circularCache.get(size);
}

function countComponents(mask, width, height, wrap) {
  const seen = new Uint8Array(mask.length), queue = new Int32Array(mask.length);
  let components = 0, largest = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || seen[i]) continue;
    components++;
    let first = 0, last = 1; queue[0] = i; seen[i] = 1;
    while (first < last) {
      const p = queue[first++], x = p % width, y = (p / width) | 0;
      const neighbors = [x > 0 ? p - 1 : wrap ? p + width - 1 : -1,
        x < width - 1 ? p + 1 : wrap ? p - width + 1 : -1,
        y > 0 ? p - width : wrap ? p + width * (height - 1) : -1,
        y < height - 1 ? p + width : wrap ? x : -1];
      for (const n of neighbors) if (n >= 0 && mask[n] && !seen[n]) { seen[n] = 1; queue[last++] = n; }
    }
    largest = Math.max(largest, last);
  }
  return { components, largestComponent: largest };
}

export function measureWorld(world, previousField) {
  const field = world.field, { width, height } = world;
  if (!field || field.length !== width * height || !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) throw new TypeError('A world with a valid canonical scalar field is required.');
  if (previousField && previousField.length !== field.length) throw new RangeError('Previous field dimensions differ.');
  const trigX = circularLookup(width), trigY = circularLookup(height);
  const n = field.length, histogram = new Uint32Array(32), mask = new Uint8Array(n);
  let sum = 0, sum2 = 0, minimum = Infinity, maximum = -Infinity;
  let occupancy = 0, activity = 0, nonFinite = 0, negative = 0, saturated = 0;
  let cx = 0, cy = 0, mass = 0, sineX = 0, cosineX = 0, sineY = 0, cosineY = 0;
  for (let i = 0; i < n; i++) {
    const raw = field[i]; if (!Number.isFinite(raw)) { nonFinite++; continue; }
    const v = clamp01(raw), x = i % width, y = (i / width) | 0;
    sum += raw; sum2 += raw * raw; minimum = Math.min(minimum, raw); maximum = Math.max(maximum, raw);
    histogram[Math.min(31, (v * 32) | 0)]++;
    if (raw > 0.1) { occupancy++; mask[i] = 1; }
    if (raw < 0) negative++; if (raw >= 0.999) saturated++;
    if (previousField) activity += Math.abs(raw - previousField[i]);
    mass += v; cx += x * v; cy += y * v;
    sineX += trigX.sin[x] * v; cosineX += trigX.cos[x] * v;
    sineY += trigY.sin[y] * v; cosineY += trigY.cos[y] * v;
  }
  let entropy = 0;
  for (const count of histogram) if (count) { const p = count / n; entropy -= p * Math.log2(p) / 5; }
  const mean = sum / n, variance = Math.max(0, sum2 / n - mean * mean);
  let edges = 0, binaryEdges = 0, symmetry = 0, covariance = 0, edgeCount = 0;
  const wrap = world.definition?.boundary === 'wrap';
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x, v = Number.isFinite(field[i]) ? field[i] : 0;
    for (const j of [x < width - 1 ? i + 1 : wrap ? y * width : -1, y < height - 1 ? i + width : wrap ? x : -1]) {
      if (j < 0) continue;
      const b = Number.isFinite(field[j]) ? field[j] : 0;
      edges += Math.abs(v - b); binaryEdges += mask[i] !== mask[j] ? 1 : 0;
      covariance += (v - mean) * (b - mean); edgeCount++;
    }
    symmetry += Math.abs(v - field[y * width + width - 1 - x]);
  }
  const componentMetrics = countComponents(mask, width, height, wrap);
  const circularX = ((Math.atan2(sineX, cosineX) / (2 * Math.PI) + 1) % 1);
  const circularY = ((Math.atan2(sineY, cosineY) / (2 * Math.PI) + 1) % 1);
  return {
    mean, variance, min: Number.isFinite(minimum) ? minimum : 0, max: Number.isFinite(maximum) ? maximum : 0,
    occupancy: occupancy / n, entropy, activity: previousField ? activity / n : 0,
    edgeDensity: edgeCount ? edges / edgeCount : 0, boundaryDensity: edgeCount ? binaryEdges / edgeCount : 0,
    components: componentMetrics.components, largestComponent: componentMetrics.largestComponent,
    largestComponentFraction: occupancy ? componentMetrics.largestComponent / occupancy : 0, componentDensity: componentMetrics.components / n,
    spatialCorrelation: variance > 1e-15 ? Math.max(-1, Math.min(1, covariance / (edgeCount * variance))) : 0,
    symmetry: Number.isFinite(symmetry) ? clamp01(1 - symmetry / n) : 0,
    centroidX: mass ? (wrap ? circularX : cx / mass / Math.max(1, width - 1)) : 0.5,
    centroidY: mass ? (wrap ? circularY : cy / mass / Math.max(1, height - 1)) : 0.5,
    centroidConcentration: mass ? Math.min(Math.hypot(sineX, cosineX), Math.hypot(sineY, cosineY)) / mass : 0,
    mass, saturated: saturated / n, negative: negative / n, nonFinite,
    bounded: nonFinite === 0 && minimum >= -1e-5 && maximum <= ((world.definition?.family === 'gray-scott' || world.definition?.family === 'hybrid') ? 4.00001 : 1.00001) ? 1 : 0,
    finite: nonFinite === 0 ? 1 : 0, agentCount: world.agents?.x?.length ?? 0,
  };
}

export const FEATURE_NAMES = Object.freeze(['occupancy', 'entropy', 'variation', 'activity', 'edge', 'components', 'aggregation', 'spatialCorrelation', 'symmetry']);
export function featureVector(metrics) {
  return [clamp01(metrics.occupancy), clamp01(metrics.entropy), clamp01(Math.sqrt(Math.max(0, metrics.variance)) * 3),
    clamp01(Math.sqrt(Math.max(0, metrics.activity)) * 2), clamp01(metrics.edgeDensity * 4),
    clamp01(Math.log1p(metrics.components) / 8), clamp01(metrics.largestComponentFraction),
    clamp01((metrics.spatialCorrelation + 1) / 2), clamp01(metrics.symmetry)];
}
export function featureDistance(a, b) {
  if (a.length !== b.length || !a.length) throw new RangeError('Feature vectors must have equal, nonzero dimensions.');
  let distance = 0; for (let i = 0; i < a.length; i++) distance += (a[i] - b[i]) ** 2;
  return Math.sqrt(distance / a.length);
}
export function interestScore(metrics) {
  if (!metrics.finite || !metrics.bounded) return 0;
  const contrast = clamp01(Math.sqrt(metrics.variance) * 8);
  const balance = Math.sqrt(Math.max(0, 4 * metrics.occupancy * (1 - metrics.occupancy)));
  const dynamics = clamp01(Math.sqrt(metrics.activity) * 5), structure = clamp01((metrics.spatialCorrelation + 1) / 2);
  return contrast * (0.3 * metrics.entropy + 0.22 * balance + 0.2 * dynamics + 0.18 * structure + 0.1 * clamp01(metrics.edgeDensity * 6));
}
export function classifyMetrics(metrics) {
  if (!metrics.finite || !metrics.bounded) return 'unbounded';
  if (metrics.max < 0.005) return 'extinct'; if (metrics.variance < 1e-7) return 'uniform';
  if (metrics.activity < 1e-6) return 'stationary'; if (metrics.activity > 0.08) return 'high-activity';
  if (metrics.components > 20 && metrics.occupancy < 0.5) return 'fragmented';
  if (metrics.largestComponentFraction > 0.8) return 'connected';
  return 'structured-dynamic';
}
