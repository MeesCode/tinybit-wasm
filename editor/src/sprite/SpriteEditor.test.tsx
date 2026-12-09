import { describe, test, expect, beforeEach } from 'vitest';
import { render, fireEvent, act } from '@testing-library/react';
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
