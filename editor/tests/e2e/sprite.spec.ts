import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WASM_PATH = join(__dirname, '..', '..', 'public', 'tinybit_wasm.wasm');

test.describe('spritesheet editor', () => {
    test.beforeEach(async () => {
        test.skip(!existsSync(WASM_PATH), 'WASM not built — run scripts/build.sh first');
    });

    test('paint a pixel, Play, and the pixel appears on the running canvas', async ({ page }) => {
        await page.goto('/');

        // Wait for runtime to boot — the Play button is rendered before runtime is ready,
        // but the store handles only exist after the App effect runs. Wait for them.
        await page.waitForFunction(() => 'useSketchStore' in window && 'useSpriteEditorStore' in window);

        // Write a Lua script that copies sprite cell (5,5) to display pixel (5,5).
        await page.getByRole('tab', { name: /script/i }).click();
        const editor = page.locator('.cm-content');
        await editor.click();
        await page.keyboard.press('Control+A');
        // sprite(srcX, srcY, srcW, srcH, dstX, dstY, dstW, dstH) copies spritesheet → display.
        await page.keyboard.type('function _draw() cls(0x0000); sprite(5,5,1,1,5,5,1,1) end\n', { delay: 1 });

        // Initialise an empty 128x128 RGBA8 spritePixels buffer with one bright-red pixel at (5,5).
        await page.evaluate(() => {
            // @ts-expect-error — exposed via App.tsx in dev mode
            const sk = window.useSketchStore.getState();
            void sk; // referenced only to confirm the handle exists
            const pixels = new Uint8Array(128 * 128 * 4);
            const o = (5 * 128 + 5) * 4;
            pixels[o]     = 0xFF; // R
            pixels[o + 1] = 0x00; // G
            pixels[o + 2] = 0x00; // B
            pixels[o + 3] = 0xFF; // A
            // Direct setState bypasses setSpriteFromPng (we want to skip PNG round-trip here).
            // @ts-expect-error
            window.useSketchStore.setState({ spritePixels: pixels });
        });

        // Hit Play.
        await page.getByRole('button', { name: 'Play', exact: true }).click();
        await page.waitForTimeout(250);  // let a handful of frames elapse

        // Read display pixel (5,5). 128×128 canvas may be displayed at a larger CSS size,
        // so use the internal canvas resolution: query the canvas whose internal width is 128.
        const px = await page.evaluate(() => {
            const canvases = Array.from(document.querySelectorAll('canvas')) as HTMLCanvasElement[];
            // Find the player canvas (128x128 internal resolution).
            const c = canvases.find((cv) => cv.width === 128 && cv.height === 128);
            if (!c) return null;
            const ctx = c.getContext('2d');
            if (!ctx) return null;
            const d = ctx.getImageData(5, 5, 1, 1).data;
            return [d[0], d[1], d[2], d[3]];
        });
        expect(px).not.toBeNull();
        // Dominant red — channel R should be > G and > B by a clear margin.
        expect(px![0]).toBeGreaterThan(150);
        expect(px![0]).toBeGreaterThan(px![1]);
        expect(px![0]).toBeGreaterThan(px![2]);
    });
});

// Laptop (Retina) displays have devicePixelRatio 2. The pixel canvas's backing store
// is sized to CSS size × DPR; without an explicit CSS size the element grew to its
// intrinsic (2×) size, so clicks were mapped against the wrong rect and never painted.
test.describe('spritesheet editor on a 2× display', () => {
    test.use({ deviceScaleFactor: 2 });

    test.beforeEach(async () => {
        test.skip(!existsSync(WASM_PATH), 'WASM not built — run scripts/build.sh first');
    });

    test('clicking the centre of the canvas paints sprite pixel (64,64)', async ({ page }) => {
        await page.goto('/');
        await page.waitForFunction(() => 'useSketchStore' in window && 'useSpriteEditorStore' in window);
        await page.getByRole('tab', { name: /spritesheet/i }).click();

        const canvas = page.locator('canvas[style*="crosshair"]').first(); // pixel layer (overlay shares the style)
        const box = (await canvas.boundingBox())!;
        const parentBox = (await canvas.locator('..').boundingBox())!;
        // CSS size must track the container, not the DPR-scaled backing store.
        expect(Math.round(box.width)).toBe(Math.round(parentBox.width));
        expect(Math.round(box.height)).toBe(Math.round(parentBox.height));

        await page.evaluate(() => {
            // @ts-expect-error — exposed via App.tsx in dev mode
            window.useSpriteEditorStore.setState({ pan: { x: 0, y: 0 }, tool: 'pencil', pencilSize: 1, color: 0xFF0000FF });
        });
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

        const alpha = await page.evaluate(() => {
            // @ts-expect-error — exposed via App.tsx in dev mode
            const px = window.useSketchStore.getState().spritePixels as Uint8Array;
            return px[(64 * 128 + 64) * 4 + 3];
        });
        expect(alpha).toBe(0xFF);
    });
});

test.describe('spritesheet upload', () => {
    test.beforeEach(async () => {
        test.skip(!existsSync(WASM_PATH), 'WASM not built — run scripts/build.sh first');
    });

    test('upload button replaces the sheet after confirming', async ({ page }) => {
        await page.goto('/');
        await page.waitForFunction(() => 'useSketchStore' in window);
        await page.getByRole('tab', { name: /spritesheet/i }).click();

        const fixture = join(__dirname, '..', 'fixtures', 'sprite-128.png');
        await page.getByTestId('sprite-input').setInputFiles(fixture);
        const dialog = page.getByRole('dialog', { name: /replace spritesheet/i });
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button', { name: 'Replace', exact: true }).click();
        await expect(dialog).toBeHidden();

        // The dialog closes right away; decoding the PNG finishes asynchronously.
        await expect.poll(() => page.evaluate(() =>
            // @ts-expect-error — exposed via App.tsx in dev mode
            window.useSketchStore.getState().sprite !== null)).toBe(true);
    });

    test('wrong-size PNG shows an error and changes nothing', async ({ page }) => {
        await page.goto('/');
        await page.waitForFunction(() => 'useSketchStore' in window);
        await page.getByRole('tab', { name: /spritesheet/i }).click();
        // A 1×1 PNG.
        const tiny = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
        await page.getByTestId('sprite-input').setInputFiles({ name: 'tiny.png', mimeType: 'image/png', buffer: tiny });
        await expect(page.getByRole('alertdialog')).toContainText('tiny.png is 1×1');
        await expect(page.getByRole('dialog', { name: /replace spritesheet/i })).toHaveCount(0);
    });

    test('download button saves the current sheet as a lossless 128×128 PNG', async ({ page }) => {
        await page.goto('/');
        await page.waitForFunction(() => 'useSketchStore' in window);
        await page.getByRole('tab', { name: /spritesheet/i }).click();
        await page.evaluate(() => {
            const px = new Uint8Array(128 * 128 * 4);
            px.set([255, 0, 77, 255], (3 * 128 + 5) * 4); // opaque red at (5,3)
            px.set([68, 0, 0, 204], (3 * 128 + 6) * 4);   // translucent: canvas.toBlob would round this to 67
            // @ts-expect-error — exposed via App.tsx in dev mode
            window.useSketchStore.setState({ spritePixels: px, title: 'My Game' });
        });

        const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.getByRole('button', { name: 'Download spritesheet' }).click(),
        ]);
        expect(download.suggestedFilename()).toBe('My_Game-spritesheet.png');
        const bytes = readFileSync((await download.path())!);
        const { PNG } = await import('pngjs');
        const png = PNG.sync.read(bytes);
        expect([png.width, png.height]).toEqual([128, 128]);
        const o = (3 * 128 + 5) * 4;
        expect([...png.data.subarray(o, o + 4)]).toEqual([255, 0, 77, 255]);
        expect([...png.data.subarray(o + 4, o + 8)]).toEqual([68, 0, 0, 204]);
        expect(bytes.length).toBeLessThan(2000); // compressed
    });
});

