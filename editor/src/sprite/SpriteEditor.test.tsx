import { describe, test, expect, beforeEach, vi } from 'vitest';
import { render, fireEvent, act, screen } from '@testing-library/react';
import { encodePixelsToPng } from './png';
import { SpriteEditor } from './SpriteEditor';
import { useSketchStore } from '../state/sketchStore';
import { useSpriteEditorStore } from '../state/spriteEditorStore';

beforeEach(() => {
    useSketchStore.getState().reset();
    useSpriteEditorStore.getState().reset();
});

describe('<SpriteEditor>', () => {
    test('renders the three subcomponents', () => {
        const { container } = render(<SpriteEditor />);
        expect(container.querySelector('[role="toolbar"]')).toBeTruthy();
        expect(container.querySelectorAll('canvas').length).toBe(2);
        expect(container.querySelector('[role="region"]')).toBeTruthy();
    });

    test('keyboard b/e/g/i switches tools', () => {
        const { container } = render(<SpriteEditor />);
        const root = container.firstChild as HTMLElement;
        root.focus();
        fireEvent.keyDown(root, { key: 'e' });
        expect(useSpriteEditorStore.getState().tool).toBe('eraser');
        fireEvent.keyDown(root, { key: 'g' });
        expect(useSpriteEditorStore.getState().tool).toBe('fill');
        fireEvent.keyDown(root, { key: 'i' });
        expect(useSpriteEditorStore.getState().tool).toBe('eyedropper');
        fireEvent.keyDown(root, { key: 'b' });
        expect(useSpriteEditorStore.getState().tool).toBe('pencil');
    });

    test('keyboard + / - zooms', () => {
        useSpriteEditorStore.setState({ zoom: 4 });
        const { container } = render(<SpriteEditor />);
        const root = container.firstChild as HTMLElement;
        root.focus();
        fireEvent.keyDown(root, { key: '+' });
        expect(useSpriteEditorStore.getState().zoom).toBe(8);
        fireEvent.keyDown(root, { key: '-' });
        expect(useSpriteEditorStore.getState().zoom).toBe(4);
    });

    test('space + drag pans without painting (trackpad drag-pan)', () => {
        useSpriteEditorStore.setState({ zoom: 4, pan: { x: 0, y: 0 } });
        const { container } = render(<SpriteEditor />);
        const canvas = container.querySelector('canvas') as HTMLCanvasElement;
        canvas.getBoundingClientRect = () => ({ left: 0, top: 0, right: 512, bottom: 512, width: 512, height: 512, x: 0, y: 0, toJSON: () => ({}) });
        canvas.setPointerCapture = () => {};
        // jsdom has no PointerEvent; a MouseEvent with a pointer* type carries button/clientX.
        const ptr = (target: EventTarget, type: string, x: number) =>
            act(() => { target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 256, button: 0 })); });
        fireEvent.keyDown(window, { key: ' ' });
        ptr(canvas, 'pointerdown', 256);
        ptr(window, 'pointermove', 296);
        ptr(window, 'pointerup', 296);
        fireEvent.keyUp(window, { key: ' ' });
        const px = useSketchStore.getState().spritePixels!;
        expect(px.some((b) => b !== 0)).toBe(false);
        expect(useSpriteEditorStore.getState().pan.x).toBe(10);
    });

    test('ctrl+wheel (trackpad pinch) zooms anchored to the canvas, not the whole editor', () => {
        useSpriteEditorStore.setState({ zoom: 4, pan: { x: 0, y: 0 } });
        const { container } = render(<SpriteEditor />);
        const cell = container.querySelector('canvas')!.parentElement!.parentElement as HTMLElement;
        // Canvas cell offset 100px right of the editor root (tool rail width).
        cell.getBoundingClientRect = () => ({ left: 100, top: 0, right: 612, bottom: 512, width: 512, height: 512, x: 100, y: 0, toJSON: () => ({}) });
        // Cursor on the exact centre of the canvas → zoom must not shift pan.
        fireEvent.wheel(cell, { deltaY: -60, ctrlKey: true, clientX: 356, clientY: 256 });
        const st = useSpriteEditorStore.getState();
        expect(st.zoom).toBe(8);
        expect(st.pan.x).toBeCloseTo(0);
        expect(st.pan.y).toBeCloseTo(0);
    });

    test('plain wheel (two-finger scroll) pans', () => {
        useSpriteEditorStore.setState({ zoom: 4, pan: { x: 0, y: 0 } });
        const { container } = render(<SpriteEditor />);
        const cell = container.querySelector('canvas')!.parentElement!.parentElement as HTMLElement;
        fireEvent.wheel(cell, { deltaX: 40, deltaY: -20 });
        expect(useSpriteEditorStore.getState().pan).toEqual({ x: -10, y: 5 });
    });
});

// Minimal IHDR-only PNG: readPngSize sees the dimensions; nothing else is valid.
function ihdrOnlyPngBytes(w: number, h: number): Uint8Array {
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    const ihdr = [0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52];
    const wb = [(w >>> 24) & 0xff, (w >>> 16) & 0xff, (w >>> 8) & 0xff, w & 0xff];
    const hb = [(h >>> 24) & 0xff, (h >>> 16) & 0xff, (h >>> 8) & 0xff, h & 0xff];
    return Uint8Array.from([...sig, ...ihdr, ...wb, ...hb, 8, 6, 0, 0, 0, 0, 0, 0, 0]);
}

function fileFrom(bytes: Uint8Array, name: string): File {
    // pngjs output can be a Buffer-pool view with a non-zero byteOffset; copy to a fresh buffer.
    const ab = bytes.slice().buffer;
    const f = new File([new Uint8Array(ab) as BlobPart], name, { type: 'image/png' });
    Object.defineProperty(f, 'arrayBuffer', { value: () => Promise.resolve(ab) });
    return f;
}

async function solidPng(r: number, g: number, b: number): Promise<Uint8Array> {
    const px = new Uint8Array(128 * 128 * 4);
    for (let i = 0; i < px.length; i += 4) { px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255; }
    return encodePixelsToPng(px);
}

describe('<SpriteEditor> spritesheet upload', () => {
    test('a valid 128×128 PNG asks for confirmation, then replaces the sheet', async () => {
        const { container } = render(<SpriteEditor />);
        const input = container.querySelector('[data-testid="sprite-input"]') as HTMLInputElement;
        fireEvent.change(input, { target: { files: [fileFrom(await solidPng(255, 0, 0), 'red.png')] } });

        await screen.findByRole('dialog', { name: /replace spritesheet/i });
        expect(useSketchStore.getState().spritePixels!.some((b) => b !== 0)).toBe(false);

        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Replace' })); });
        await vi.waitFor(() => {
            const px = useSketchStore.getState().spritePixels!;
            expect([px[0], px[1], px[2], px[3]]).toEqual([255, 0, 0, 255]);
        });
        expect(useSketchStore.getState().sprite).not.toBeNull();
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    test('Cancel leaves the current sheet untouched', async () => {
        const { container } = render(<SpriteEditor />);
        const input = container.querySelector('[data-testid="sprite-input"]') as HTMLInputElement;
        fireEvent.change(input, { target: { files: [fileFrom(await solidPng(0, 255, 0), 'green.png')] } });
        await screen.findByRole('dialog', { name: /replace spritesheet/i });
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(useSketchStore.getState().spritePixels!.some((b) => b !== 0)).toBe(false);
        expect(useSketchStore.getState().sprite).toBeNull();
    });

    test('the replacement can be undone with Ctrl+Z', async () => {
        const { container } = render(<SpriteEditor />);
        const root = container.firstChild as HTMLElement;
        const input = container.querySelector('[data-testid="sprite-input"]') as HTMLInputElement;
        fireEvent.change(input, { target: { files: [fileFrom(await solidPng(0, 0, 255), 'blue.png')] } });
        await screen.findByRole('dialog', { name: /replace spritesheet/i });
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Replace' })); });
        await vi.waitFor(() => expect(useSketchStore.getState().spritePixels![2]).toBe(255));

        fireEvent.keyDown(root, { key: 'z', ctrlKey: true });
        expect(useSketchStore.getState().spritePixels!.some((b) => b !== 0)).toBe(false);
    });

    test('a 64×64 PNG is rejected with an error and no confirmation', async () => {
        const { container } = render(<SpriteEditor />);
        const input = container.querySelector('[data-testid="sprite-input"]') as HTMLInputElement;
        fireEvent.change(input, { target: { files: [fileFrom(ihdrOnlyPngBytes(64, 64), 'small.png')] } });
        await screen.findByText(/must be exactly 128×128 pixels; small\.png is 64×64/i);
        expect(screen.queryByRole('dialog', { name: /replace spritesheet/i })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'OK' }));
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(useSketchStore.getState().sprite).toBeNull();
    });

    test('a non-PNG file is rejected', async () => {
        const { container } = render(<SpriteEditor />);
        const input = container.querySelector('[data-testid="sprite-input"]') as HTMLInputElement;
        fireEvent.change(input, { target: { files: [fileFrom(new TextEncoder().encode('hello'), 'notes.txt')] } });
        await screen.findByText(/notes\.txt is not a PNG image/i);
    });
});

