// Minimal lossless PNG writer: 8-bit RGBA, filter type 0 on every row, IDAT
// compressed with the browser's native zlib (CompressionStream('deflate')).
//
// Why not canvas.toBlob()? Canvases store premultiplied alpha, so the colour
// of semi-transparent pixels gets rounded on the way through (measured: ~2/3
// of translucent RGBA4444 colours change by a step or more). This writer copies
// the RGBA bytes straight into the PNG, so every pixel survives exactly.
//
// Where CompressionStream is unavailable it falls back to zlib "stored"
// (uncompressed) blocks: still a valid, lossless PNG, just larger.

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const MAX_STORED_BLOCK = 0xffff;

let crcTable: Uint32Array | null = null;
function crc32(bytes: Uint8Array, start: number, end: number): number {
    if (!crcTable) {
        crcTable = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
            let c = n;
            for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
            crcTable[n] = c >>> 0;
        }
    }
    let c = 0xffffffff;
    for (let i = start; i < end; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
    let a = 1, b = 0;
    for (let i = 0; i < bytes.length; i++) {
        a = (a + bytes[i]) % 65521;
        b = (b + a) % 65521;
    }
    return ((b << 16) | a) >>> 0;
}

/** zlib stream (RFC 1950) wrapping `data` in uncompressed deflate blocks (RFC 1951 §3.2.4). */
export function zlibStored(data: Uint8Array): Uint8Array {
    const blocks = Math.max(1, Math.ceil(data.length / MAX_STORED_BLOCK));
    const out = new Uint8Array(2 + blocks * 5 + data.length + 4);
    let o = 0;
    out[o++] = 0x78; out[o++] = 0x01;          // CM=8 (deflate), 32K window, no dict, FCHECK ok
    for (let i = 0; i < blocks; i++) {
        const start = i * MAX_STORED_BLOCK;
        const len = Math.min(MAX_STORED_BLOCK, data.length - start);
        out[o++] = i === blocks - 1 ? 1 : 0;    // BFINAL on the last block, BTYPE=00 (stored)
        out[o++] = len & 0xff; out[o++] = len >>> 8;
        out[o++] = ~len & 0xff; out[o++] = (~len >>> 8) & 0xff;
        out.set(data.subarray(start, start + len), o);
        o += len;
    }
    const adler = adler32(data);
    out[o++] = adler >>> 24; out[o++] = (adler >>> 16) & 0xff; out[o++] = (adler >>> 8) & 0xff; out[o++] = adler & 0xff;
    return out;
}

async function zlibCompress(data: Uint8Array): Promise<Uint8Array> {
    if (typeof CompressionStream === 'undefined') return zlibStored(data);
    // 'deflate' is the zlib format (RFC 1950) — exactly what IDAT expects.
    const cs = new CompressionStream('deflate');
    const writer = cs.writable.getWriter();
    // Don't await the write before reading: with backpressure that would deadlock.
    void writer.write(data as Uint8Array<ArrayBuffer>);
    void writer.close();
    return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}

function chunk(type: string, data: Uint8Array): Uint8Array {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    dv.setUint32(8 + data.length, crc32(out, 4, 8 + data.length));
    return out;
}

/** Encode RGBA8 `pixels` (width × height × 4 bytes) as a PNG, bit-exact. */
export async function encodeLosslessPng(pixels: Uint8Array, width: number, height: number): Promise<Uint8Array> {
    if (pixels.length !== width * height * 4) throw new Error('pixels length does not match dimensions');

    const ihdr = new Uint8Array(13);
    const dv = new DataView(ihdr.buffer);
    dv.setUint32(0, width);
    dv.setUint32(4, height);
    ihdr[8] = 8;    // bit depth
    ihdr[9] = 6;    // colour type: RGBA
    ihdr[10] = 0;   // compression method (deflate — the only one PNG defines)
    ihdr[11] = 0;   // filter method
    ihdr[12] = 0;   // no interlace

    const stride = width * 4;
    const raw = new Uint8Array(height * (stride + 1));
    for (let y = 0; y < height; y++) {
        raw[y * (stride + 1)] = 0; // filter type None
        raw.set(pixels.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
    }

    const parts = [Uint8Array.from(PNG_SIGNATURE), chunk('IHDR', ihdr), chunk('IDAT', await zlibCompress(raw)), chunk('IEND', new Uint8Array(0))];
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
}
