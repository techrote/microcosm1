import { deflateSync } from 'node:zlib';
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) { let c = i; for (let j = 0; j < 8; j++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTable[i] = c >>> 0; }
function crc32(buffer) { let c = 0xffffffff; for (const b of buffer) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, -4)), b.length - 4); return b; }
/** PNG encoder uses lossless RGBA and no external dependencies. */
export function encodePNG(width, height, rgba, scale = 1) {
  if (![width, height, scale].every(Number.isSafeInteger) || width < 1 || height < 1 || scale < 1 || scale > 8 || width * height > 512 * 512 || rgba.length !== width * height * 4) throw new Error('Invalid PNG dimensions or buffer');
  const w = width * scale, h = height * scale, scan = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const src = (Math.floor(y / scale) * width + Math.floor(x / scale)) * 4;
    const dst = y * (w * 4 + 1) + 1 + x * 4;
    scan[dst] = rgba[src]; scan[dst + 1] = rgba[src + 1]; scan[dst + 2] = rgba[src + 2]; scan[dst + 3] = rgba[src + 3];
  }
  const header = Buffer.alloc(13); header.writeUInt32BE(w, 0); header.writeUInt32BE(h, 4); header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header), chunk('IDAT', deflateSync(scan, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
