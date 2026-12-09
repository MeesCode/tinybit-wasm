import { describe, test, expect, vi, afterEach } from 'vitest';
import { inflateSync } from 'zlib';
import { PNG } from 'pngjs';
import { encodeLosslessPng, zlibStored } from './losslessPng';

/** Every RGBA4444-snapped colour the editor can produce, including all 16 alpha levels. */
function snappedPixels(): Uint8Array {
    const px = new Uint8Array(128 * 128 * 4);
    for (let i = 0, n = 0; i < px.length; i += 4, n++) {
        px[i] = (n % 16) * 17;
        px[i + 1] = ((n >> 4) % 16) * 17;
        px[i + 2] = ((n >> 8) % 16) * 17;
        px[i + 3] = ((n * 7) % 16) * 17;
    }
    return px;
}

function noisyPixels(): Uint8Array {
    const px = new Uint8Array(128 * 128 * 4);
    let s = 12345;
    for (let i = 0; i < px.length; i++) { s = (s * 1103515245 + 12345) >>> 0; px[i] = s >>> 24; }
    return px;
}

function decode(png: Uint8Array) {
    return PNG.sync.read(Buffer.from(png));
}

afterEach(() => vi.unstubAllGlobals());

describe('encodeLosslessPng', () => {
    test('round-trips every pixel exactly, including semi-transparent ones', async () => {
        for (const px of [snappedPixels(), noisyPixels()]) {
            const decoded = decode(await encodeLosslessPng(px, 128, 128));
            expect([decoded.width, decoded.height]).toEqual([128, 128]);
            expect(Buffer.compare(decoded.data, Buffer.from(px))).toBe(0);
        }
    });

    test('IHDR is 128×128, 8-bit RGBA, not interlaced', async () => {
        const png = await encodeLosslessPng(snappedPixels(), 128, 128);
        const dv = new DataView(png.buffer, png.byteOffset);
        expect(String.fromCharCode(...png.subarray(12, 16))).toBe('IHDR');
        expect([dv.getUint32(16), dv.getUint32(20), png[24], png[25], png[28]]).toEqual([128, 128, 8, 6, 0]);
    });

    test('compresses: a blank sheet is tiny, a typical sheet is well under raw size', async () => {
        const raw = 128 * 128 * 4;
        expect((await encodeLosslessPng(new Uint8Array(raw), 128, 128)).length).toBeLessThan(1000);
        expect((await encodeLosslessPng(snappedPixels(), 128, 128)).length).toBeLessThan(raw / 2);
    });

    test('falls back to stored zlib blocks (still lossless) without CompressionStream', async () => {
        vi.stubGlobal('CompressionStream', undefined);
        const px = snappedPixels();
        const png = await encodeLosslessPng(px, 128, 128);
        // sig 8 + IHDR 25 + IDAT (12 + 2 + 2×5 + 128×513 + 4) + IEND 12
        expect(png.length).toBe(65737);
        expect(Buffer.compare(decode(png).data, Buffer.from(px))).toBe(0);
    });

    test('rejects a buffer of the wrong length', async () => {
        await expect(encodeLosslessPng(new Uint8Array(10), 128, 128)).rejects.toThrow();
    });
});

describe('zlibStored', () => {
    test('emits only BTYPE=00 blocks that inflate back to the input', () => {
        const data = noisyPixels().subarray(0, 70000);
        const z = zlibStored(data);
        expect([z[0], z[1]]).toEqual([0x78, 0x01]);
        let o = 2, final = 0, blocks = 0;
        while (!final) {
            final = z[o] & 1;
            expect((z[o] >> 1) & 3).toBe(0);
            const len = z[o + 1] | (z[o + 2] << 8);
            expect(len ^ 0xffff).toBe(z[o + 3] | (z[o + 4] << 8));
            o += 5 + len;
            blocks++;
        }
        expect(blocks).toBe(2);
        expect(o + 4).toBe(z.length);
        expect(Buffer.compare(inflateSync(Buffer.from(z)), Buffer.from(data))).toBe(0);
    });
});
