export const PLAYER_BUTTONS = ['up', 'down', 'left', 'right', 'a', 'b'] as const;
export type PlayerButton = typeof PLAYER_BUTTONS[number];

// Engine button indices (mirrors BUTTONS map in editor/src/engine/tinybit.ts).
// Idx 6 (Start/Enter) and 7 (Select/Backspace) are deliberately not surfaced.
export const PLAYER_BUTTON_IDX: Record<PlayerButton, number> = {
    a:     0,
    b:     1,
    up:    2,
    down:  3,
    left:  4,
    right: 5,
};

export interface Rect {
    left:   number; // %, 0..100, relative to rendered image
    top:    number; // %
    width:  number; // %
    height: number; // %
}

export interface Point { x: number; y: number; }

/** Touch zones are in the shell image's own units (its SVG viewBox), not %. */
export interface TouchZones {
    viewBox: { width: number; height: number };
    /** D-pad: one square zone; the direction is picked by angle from `center`. */
    dpad: { x: number; y: number; width: number; height: number; center: Point; deadZone: number };
    /** A/B: one zone; the nearer button centre wins, so there is no gap between them. */
    ab:   { x: number; y: number; width: number; height: number; a: Point; b: Point };
}

export interface ShellLayout {
    imageUrl:    string;
    imageAspect: number;            // intrinsic width / intrinsic height
    screen:      Rect;
    /** Painted button shapes; used to draw the pressed highlight. */
    buttons:     Record<PlayerButton, Rect>;
    /** Where touches are accepted (much larger than the painted buttons). */
    zones:       TouchZones;
}

// Coordinates correspond to editor/public/player-shell.svg (viewBox 280×480).
// To swap the shell image: replace the file (or change imageUrl) and adjust
// these rects to match the new artwork.
export const shellLayout: ShellLayout = {
    imageUrl:    '/player-shell.svg',
    imageAspect: 280 / 480,
    screen:      { left: 10,    top: 5,    width: 80,    height: 46.7 },
    buttons: {
        up:    { left: 20,    top: 69.2, width: 10,    height: 7.9 },
        down:  { left: 20,    top: 77.1, width: 10,    height: 7.9 },
        left:  { left: 11.4,  top: 74.6, width: 13.6,  height: 5.8 },
        right: { left: 25,    top: 74.6, width: 13.6,  height: 5.8 },
        a:     { left: 79.3,  top: 69.6, width: 15.7,  height: 9.2 },
        b:     { left: 63.6,  top: 75.8, width: 15.7,  height: 9.2 },
    },
    // Painted art: d-pad centred at (70, 372) with 28-px-wide arms; A at
    // (244, 356) and B at (200, 386), both r=22. The zones extend well past
    // the art but stay below the "TINYBIT" label (y≈278) and inside the case.
    zones: {
        viewBox: { width: 280, height: 480 },
        dpad: { x: 12,  y: 314, width: 116, height: 116, center: { x: 70, y: 372 }, deadZone: 6 },
        ab:   { x: 136, y: 314, width: 136, height: 116, a: { x: 244, y: 356 }, b: { x: 200, y: 386 } },
    },
};

/** Direction under (x, y) in viewBox units: 4-way by angle, null inside the dead zone. */
export function dpadButtonAt(x: number, y: number, z = shellLayout.zones.dpad): PlayerButton | null {
    const dx = x - z.center.x, dy = y - z.center.y;
    if (dx * dx + dy * dy < z.deadZone * z.deadZone) return null;
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
    return dy > 0 ? 'down' : 'up';
}

/** A or B under (x, y) in viewBox units: whichever button centre is nearer. */
export function abButtonAt(x: number, y: number, z = shellLayout.zones.ab): PlayerButton {
    const da = (x - z.a.x) ** 2 + (y - z.a.y) ** 2;
    const db = (x - z.b.x) ** 2 + (y - z.b.y) ** 2;
    return da <= db ? 'a' : 'b';
}
