/** Optional Float64 radix-2 convolution for wrapped, power-of-two lattices.
 * A different rounding path from the direct reference: never substitute it
 * silently. Original project code with no external runtime dependency. */
const isPowerOfTwo = n => Number.isInteger(n) && n >= 16 && n <= 512 && (n & (n - 1)) === 0;

function plan1D(length) {
  const reversed = new Uint16Array(length), cosine = new Float64Array(length / 2), sine = new Float64Array(length / 2);
  const bits = Math.log2(length);
  for (let i = 0; i < length; i++) {
    let n = i, r = 0; for (let b = 0; b < bits; b++) { r = (r << 1) | (n & 1); n >>>= 1; } reversed[i] = r;
  }
  for (let i = 0; i < length / 2; i++) { const angle = 2 * Math.PI * i / length; cosine[i] = Math.cos(angle); sine[i] = Math.sin(angle); }
  return { length, reversed, cosine, sine };
}

function transformRow(real, imag, offset, plan, inverse) {
  const { length: n, reversed, cosine, sine } = plan;
  for (let i = 0; i < n; i++) {
    const j = reversed[i]; if (j <= i) continue;
    const a = offset + i, b = offset + j, r = real[a], v = imag[a];
    real[a] = real[b]; imag[a] = imag[b]; real[b] = r; imag[b] = v;
  }
  for (let span = 2; span <= n; span *= 2) {
    const half = span / 2, twiddleStep = n / span;
    for (let base = offset; base < offset + n; base += span) for (let j = 0; j < half; j++) {
      const k = j * twiddleStep, c = cosine[k], s = inverse ? sine[k] : -sine[k];
      const a = base + j, b = a + half, br = real[b], bi = imag[b];
      const tr = c * br - s * bi, ti = c * bi + s * br, ar = real[a], ai = imag[a];
      real[a] = ar + tr; imag[a] = ai + ti; real[b] = ar - tr; imag[b] = ai - ti;
    }
  }
}

export class FFTConvolution {
  constructor(width, height, kernel) {
    if (!isPowerOfTwo(width) || !isPowerOfTwo(height)) throw new RangeError('FFT convolution requires power-of-two dimensions from 16 to 512');
    this.width = width; this.height = height; this.length = width * height;
    this.rowPlan = plan1D(width); this.columnPlan = width === height ? this.rowPlan : plan1D(height);
    this.real = new Float64Array(this.length); this.imag = new Float64Array(this.length);
    this.transposeReal = new Float64Array(this.length); this.transposeImag = new Float64Array(this.length);
    this.kernelReal = new Float64Array(this.length); this.kernelImag = new Float64Array(this.length);
    this.setKernel(kernel);
  }

  _transform(real, imag, inverse) {
    const { width: w, height: h, transposeReal: tr, transposeImag: ti } = this;
    for (let y = 0; y < h; y++) transformRow(real, imag, y * w, this.rowPlan, inverse);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const from = y * w + x, to = x * h + y; tr[to] = real[from]; ti[to] = imag[from]; }
    for (let x = 0; x < w; x++) transformRow(tr, ti, x * h, this.columnPlan, inverse);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const from = x * h + y, to = y * w + x; real[to] = tr[from]; imag[to] = ti[from]; }
  }

  setKernel(kernel) {
    const { offsets, weights, stride } = kernel;
    if (!offsets || !weights || offsets.length !== weights.length || !Number.isInteger(stride) || stride < 1) throw new TypeError('FFT convolution requires explicit direct-kernel taps');
    const { width: w, height: h, kernelReal: real, kernelImag: imag } = this;
    real.fill(0); imag.fill(0); let sum = 0;
    for (let k = 0; k < offsets.length; k++) {
      const weight = weights[k]; if (!(Number.isFinite(weight) && weight >= 0)) throw new RangeError('FFT kernel weights must be finite and nonnegative');
      if (!Number.isSafeInteger(offsets[k])) throw new RangeError('FFT kernel offsets must be safe integers');
      const dy = Math.round(offsets[k] / stride), dx = offsets[k] - dy * stride;
      const x = ((-dx % w) + w) % w, y = ((-dy % h) + h) % h;
      real[y * w + x] += weight; sum += weight;
    }
    if (Math.abs(sum - 1) > 1e-12) throw new RangeError('FFT kernel must be normalized');
    this._transform(real, imag, false); return this;
  }

  convolve(source, target) {
    if (source.length !== this.length || target.length !== this.length) throw new RangeError('FFT convolution array dimensions do not match');
    const { real, imag, kernelReal: kr, kernelImag: ki, length: n } = this;
    real.set(source); imag.fill(0); this._transform(real, imag, false);
    for (let i = 0; i < n; i++) { const r = real[i], v = imag[i]; real[i] = r * kr[i] - v * ki[i]; imag[i] = r * ki[i] + v * kr[i]; }
    this._transform(real, imag, true);
    for (let i = 0; i < n; i++) {
      const value = real[i] / n;
      if (!Number.isFinite(value) || value < -1e-10 || value > 1.0000000001) throw new RangeError(`FFT convolution left finite convex bounds at cell ${i}`);
      target[i] = Math.max(0, Math.min(1, value));
    }
    return target;
  }
}
