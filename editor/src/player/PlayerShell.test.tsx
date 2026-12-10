import { describe, test, expect, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { PlayerShell } from './PlayerShell';
import { PLAYER_BUTTONS, shellLayout } from './shellLayout';

const { dpad, ab } = shellLayout.zones;

// jsdom has no layout or PointerEvent: give each zone a rect in its own units
// (1 CSS px = 1 viewBox unit) and dispatch MouseEvents carrying a pointerId.
function mockRect(el: HTMLElement, w: number, h: number) {
    el.getBoundingClientRect = () => ({ left: 0, top: 0, right: w, bottom: h, width: w, height: h, x: 0, y: 0, toJSON: () => ({}) });
    el.setPointerCapture = () => {};
    return el;
}
const dpadZone = () => mockRect(screen.getByRole('group', { name: 'D-pad' }), dpad.width, dpad.height);
const abZone = () => mockRect(screen.getByRole('group', { name: 'A and B buttons' }), ab.width, ab.height);
const dpadLocal = (p: { x: number; y: number }): [number, number] => [p.x - dpad.x, p.y - dpad.y];
const abLocal = (p: { x: number; y: number }): [number, number] => [p.x - ab.x, p.y - ab.y];
function ptr(el: HTMLElement, type: string, x: number, y: number, pointerId: number) {
    const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
    Object.defineProperty(e, 'pointerId', { value: pointerId });
    act(() => { el.dispatchEvent(e); });
}

const noopProps = {
    onSetButton: () => {},
    onExit:      () => {},
    onReset:     () => {},
};

describe('PlayerShell', () => {
    test('renders the shell image, canvas, both touch zones, six button highlights, and the top-bar Reset + Close buttons', () => {
        const ref = createRef<HTMLCanvasElement>();
        render(<PlayerShell canvasRef={ref} {...noopProps} />);

        expect(screen.getByAltText(/player shell/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/tinybit display/i)).toBeInstanceOf(HTMLCanvasElement);
        for (const name of PLAYER_BUTTONS) {
            expect(screen.getByLabelText(new RegExp(`^${name} button$`, 'i'))).toBeInTheDocument();
        }
        expect(screen.getByRole('group', { name: 'D-pad' })).toBeInTheDocument();
        expect(screen.getByRole('group', { name: 'A and B buttons' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /restart launcher/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /exit player/i })).toBeInTheDocument();
    });

    test('touch zones disable browser panning/zooming so touches reach the game', () => {
        render(<PlayerShell canvasRef={createRef()} {...noopProps} />);
        expect(screen.getByRole('group', { name: 'D-pad' }).style.touchAction).toBe('none');
        expect(screen.getByRole('group', { name: 'A and B buttons' }).style.touchAction).toBe('none');
    });

    test('clicking Close fires onExit', async () => {
        const onExit = vi.fn();
        const ref = createRef<HTMLCanvasElement>();
        render(<PlayerShell canvasRef={ref} {...noopProps} onExit={onExit} />);
        await userEvent.click(screen.getByRole('button', { name: /exit player/i }));
        expect(onExit).toHaveBeenCalledOnce();
    });

    test('clicking Reset fires onReset', async () => {
        const onReset = vi.fn();
        const ref = createRef<HTMLCanvasElement>();
        render(<PlayerShell canvasRef={ref} {...noopProps} onReset={onReset} />);
        await userEvent.click(screen.getByRole('button', { name: /restart launcher/i }));
        expect(onReset).toHaveBeenCalledOnce();
    });

    test('pressing in the A/B zone over A calls onSetButton(0) true then false', () => {
        const onSet = vi.fn();
        render(<PlayerShell canvasRef={createRef()} {...noopProps} onSetButton={onSet} />);
        const zone = abZone();
        ptr(zone, 'pointerdown', ...abLocal(ab.a), 1);
        ptr(zone, 'pointerup', ...abLocal(ab.a), 1);
        expect(onSet.mock.calls).toEqual([[0, true], [0, false]]);
    });

    test('the gap between the painted A and B circles still presses a button', () => {
        const onSet = vi.fn();
        render(<PlayerShell canvasRef={createRef()} {...noopProps} onSetButton={onSet} />);
        const mid = { x: (ab.a.x + ab.b.x) / 2 + 2, y: (ab.a.y + ab.b.y) / 2 - 1 };
        ptr(abZone(), 'pointerdown', ...abLocal(mid), 1);
        expect(onSet).toHaveBeenCalledWith(0, true);
    });

    test('pressing the d-pad zone above centre presses Up (idx 2) and highlights it', () => {
        const onSet = vi.fn();
        render(<PlayerShell canvasRef={createRef()} {...noopProps} onSetButton={onSet} />);
        ptr(dpadZone(), 'pointerdown', ...dpadLocal({ x: dpad.center.x, y: dpad.center.y - 30 }), 1);
        expect(onSet).toHaveBeenCalledWith(2, true);
        expect(screen.getByLabelText(/^up button$/i).dataset.pressed).toBe('true');
    });

    test('a d-pad corner (outside the painted cross) still registers', () => {
        const onSet = vi.fn();
        render(<PlayerShell canvasRef={createRef()} {...noopProps} onSetButton={onSet} />);
        ptr(dpadZone(), 'pointerdown', 2, 60, 1); // far left edge, roughly level with the centre
        expect(onSet).toHaveBeenCalledWith(4, true); // left
    });

    test('sliding a thumb from Left to Up switches buttons without lifting', () => {
        const onSet = vi.fn();
        render(<PlayerShell canvasRef={createRef()} {...noopProps} onSetButton={onSet} />);
        const zone = dpadZone();
        ptr(zone, 'pointerdown', ...dpadLocal({ x: dpad.center.x - 30, y: dpad.center.y }), 1);
        ptr(zone, 'pointermove', ...dpadLocal({ x: dpad.center.x, y: dpad.center.y - 30 }), 1);
        expect(onSet.mock.calls).toEqual([[4, true], [4, false], [2, true]]);
    });

    test('two fingers: d-pad Right and A together; lifting one keeps the other', () => {
        const onSet = vi.fn();
        render(<PlayerShell canvasRef={createRef()} {...noopProps} onSetButton={onSet} />);
        ptr(dpadZone(), 'pointerdown', ...dpadLocal({ x: dpad.center.x + 30, y: dpad.center.y }), 1);
        ptr(abZone(), 'pointerdown', ...abLocal(ab.a), 2);
        ptr(dpadZone(), 'pointerup', 0, 0, 1);
        expect(onSet.mock.calls).toEqual([[5, true], [0, true], [5, false]]);
    });

    test('a tap in the d-pad dead zone presses nothing', () => {
        const onSet = vi.fn();
        render(<PlayerShell canvasRef={createRef()} {...noopProps} onSetButton={onSet} />);
        ptr(dpadZone(), 'pointerdown', ...dpadLocal(dpad.center), 1);
        expect(onSet).not.toHaveBeenCalled();
    });

    test('unmounting mid-press releases the button in the engine', () => {
        const onSet = vi.fn();
        const { unmount } = render(<PlayerShell canvasRef={createRef()} {...noopProps} onSetButton={onSet} />);
        ptr(abZone(), 'pointerdown', ...abLocal(ab.b), 1);
        unmount();
        expect(onSet.mock.calls).toEqual([[1, true], [1, false]]);
    });

    test('canvas is 128x128 with pixelated rendering', () => {
        const ref = createRef<HTMLCanvasElement>();
        render(<PlayerShell canvasRef={ref} {...noopProps} />);
        const canvas = screen.getByLabelText(/tinybit display/i) as HTMLCanvasElement;
        expect(canvas.width).toBe(128);
        expect(canvas.height).toBe(128);
        expect(canvas.style.imageRendering).toBe('pixelated');
    });
});
