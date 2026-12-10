import { describe, test, expect } from 'vitest';
import { shellLayout, PLAYER_BUTTONS, dpadButtonAt, abButtonAt } from './shellLayout';

describe('shellLayout', () => {
    test('has an imageUrl and positive intrinsic aspect', () => {
        expect(typeof shellLayout.imageUrl).toBe('string');
        expect(shellLayout.imageUrl.length).toBeGreaterThan(0);
        expect(shellLayout.imageAspect).toBeGreaterThan(0);
    });

    test('screen rect is within 0..100', () => {
        const r = shellLayout.screen;
        expect(r.left).toBeGreaterThanOrEqual(0);
        expect(r.top).toBeGreaterThanOrEqual(0);
        expect(r.left + r.width).toBeLessThanOrEqual(100);
        expect(r.top + r.height).toBeLessThanOrEqual(100);
    });

    test('all six buttons configured with in-bounds rects', () => {
        for (const name of PLAYER_BUTTONS) {
            const rect = shellLayout.buttons[name];
            expect(rect, `button ${name}`).toBeDefined();
            expect(rect.left).toBeGreaterThanOrEqual(0);
            expect(rect.top).toBeGreaterThanOrEqual(0);
            expect(rect.left + rect.width).toBeLessThanOrEqual(100);
            expect(rect.top + rect.height).toBeLessThanOrEqual(100);
        }
    });

    test('PLAYER_BUTTONS lists exactly the six expected names', () => {
        expect(PLAYER_BUTTONS).toEqual(['up', 'down', 'left', 'right', 'a', 'b']);
    });

    describe('touch zones', () => {
        const { dpad, ab, viewBox } = shellLayout.zones;
        const inside = (z: { x: number; y: number; width: number; height: number }, x: number, y: number) =>
            x >= z.x && x <= z.x + z.width && y >= z.y && y <= z.y + z.height;

        test('zones sit inside the case, below the TINYBIT label, and do not overlap', () => {
            for (const z of [dpad, ab]) {
                expect(z.x).toBeGreaterThanOrEqual(4);
                expect(z.x + z.width).toBeLessThanOrEqual(viewBox.width - 4);
                expect(z.y).toBeGreaterThan(280);
                expect(z.y + z.height).toBeLessThanOrEqual(viewBox.height - 4);
            }
            expect(dpad.x + dpad.width).toBeLessThan(ab.x);
        });

        test('the painted buttons lie fully inside their zones', () => {
            // d-pad cross spans x 32..108, y 332..408; A/B circles r=22
            expect(inside(dpad, 32, 332) && inside(dpad, 108, 408)).toBe(true);
            for (const c of [ab.a, ab.b]) expect(inside(ab, c.x - 22, c.y - 22) && inside(ab, c.x + 22, c.y + 22)).toBe(true);
        });

        test('every point of the d-pad zone outside the dead zone maps to a direction (no gaps)', () => {
            const seen = new Set<string>();
            for (let y = dpad.y; y <= dpad.y + dpad.height; y += 2) {
                for (let x = dpad.x; x <= dpad.x + dpad.width; x += 2) {
                    const b = dpadButtonAt(x, y);
                    const d = Math.hypot(x - dpad.center.x, y - dpad.center.y);
                    if (d >= dpad.deadZone) expect(b, `(${x},${y})`).not.toBeNull();
                    if (b) seen.add(b);
                }
            }
            expect([...seen].sort()).toEqual(['down', 'left', 'right', 'up']);
        });

        test('d-pad picks the dominant axis and ignores the centre dead zone', () => {
            const { x, y } = dpad.center;
            expect(dpadButtonAt(x, y)).toBeNull();
            expect(dpadButtonAt(x, y - 30)).toBe('up');
            expect(dpadButtonAt(x, y + 30)).toBe('down');
            expect(dpadButtonAt(x - 30, y)).toBe('left');
            expect(dpadButtonAt(x + 30, y + 10)).toBe('right');
        });

        test('A/B: nearest centre wins, including the gap between the painted circles', () => {
            expect(abButtonAt(ab.a.x, ab.a.y)).toBe('a');
            expect(abButtonAt(ab.b.x, ab.b.y)).toBe('b');
            const mid = { x: (ab.a.x + ab.b.x) / 2, y: (ab.a.y + ab.b.y) / 2 };
            expect(['a', 'b']).toContain(abButtonAt(mid.x, mid.y));
            expect(abButtonAt(mid.x + 3, mid.y - 2)).toBe('a');
            expect(abButtonAt(mid.x - 3, mid.y + 2)).toBe('b');
        });
    });
});

