export interface ApiParam {
    name: string;
    description: string;
}

export interface ApiEntry {
    name: string;
    signature: string;
    description: string;
    params?: ApiParam[];
    example?: string;
    tip?: string;
    /** Text inserted at the script-editor cursor when the user clicks Insert. Falls back to `signature`. */
    insert?: string;
}

export interface ApiSection {
    title: string;
    items: ApiEntry[];
}

export const SCRIPT_API_SECTIONS: ApiSection[] = [
    {
        title: 'Hooks',
        items: [
            {
                name: '_draw',
                signature: 'function _draw() ... end',
                description: 'Define this function in your script. The engine calls it once per frame so you can draw the scene.',
                example: 'function _draw()\n  cls()\n  sprite(1, 60, 60)\nend',
                insert: 'function _draw()\n  -- draw your scene here\nend\n',
            },
        ],
    },
    {
        title: 'Annotations',
        items: [
            {
                name: '--@music',
                signature: '--@music[: name]',
                description: 'Editor-only marker. Place above a Lua string that holds an ABC music score; the Score tab will list it as an editable track. The optional name shows up as a chip in the Score tab.',
                example: '--@music: tune\nlocal tune = [[\nL:1/4\nK:C\nC D E F |\n]]\nmusic(tune)',
                insert: '--@music\n',
            },
            {
                name: '--@sfx',
                signature: '--@sfx[: name]',
                description: 'Editor-only marker. Place above a Lua string that holds a short ABC sound effect (up to 10 notes per voice); the Score tab will list it with the SFX cap. Optional name shows up as a chip.',
                example: '--@sfx: jump\nlocal jump = "c/4d/4e/4"\nsfx(jump)',
                insert: '--@sfx\n',
            },
        ],
    },
    {
        title: 'Drawing',
        items: [
            {
                name: 'cls',
                signature: 'cls()',
                description: 'Clear the whole display.',
                example: 'cls()',
            },
            {
                name: 'sprite (cell)',
                signature: 'sprite(n, x, y)',
                description: 'Draw one 8×8 cell from the spritesheet at (x, y). Cells are numbered from 1, starting at the top-left of the sheet.',
                params: [
                    { name: 'n', description: 'Cell number 1–256. The sheet is a 16×16 grid of 8×8 cells, counted left to right, top to bottom: n = row * 16 + col + 1 (row and col start at 0). Numbers outside 1–256 draw nothing.' },
                    { name: 'x, y', description: 'Top-left target position in pixels.' },
                ],
                example: 'sprite(1, 60, 60)',
                insert: 'sprite(n, x, y)',
            },
            {
                name: 'sprite (region)',
                signature: 'sprite(sx, sy, sw, sh, tx, ty, tw, th[, rotation])',
                description: 'Copy any rectangle from the spritesheet to any rectangle on the display, with an optional rotation. Use this for sprites bigger or smaller than one cell, or to flip and rotate.',
                params: [
                    { name: 'sx, sy', description: 'Top-left of the source rectangle on the spritesheet, in pixels.' },
                    { name: 'sw, sh', description: 'Source rectangle width and height in pixels.' },
                    { name: 'tx, ty', description: 'Top-left of the target rectangle on the display, in pixels.' },
                    { name: 'tw, th', description: 'Target rectangle width and height in pixels. Different from sw/sh stretches the sprite.' },
                    { name: 'rotation', description: 'Optional. Rotation in degrees, applied around the centre of the target rectangle.' },
                ],
                example: 'sprite(0, 0, 16, 16, 56, 56, 16, 16, 90)',
                insert: 'sprite(sx, sy, sw, sh, tx, ty, tw, th)',
            },
            {
                name: 'duplicate',
                signature: 'duplicate(sx, sy, sw, sh, tx, ty, tw, th[, rotation])',
                description: 'Copy a rectangle of the display back to the display. Handy for scrolling, slide transitions, motion trails, or repeating patterns.',
                tip: 'Source and target may overlap: unscaled copies without rotation move the pixels exactly, so you can shift most of the screen by a few pixels per frame. Fully transparent pixels (e.g. areas cleared with cls()) are not copied over what is already there.',
                example: '-- slide the whole screen 4 pixels to the right\nduplicate(0, 0, 124, 128, 4, 0, 124, 128)',
            },
            {
                name: 'line',
                signature: 'line(x1, y1, x2, y2)',
                description: 'Draw a line from (x1, y1) to (x2, y2) using the current stroke color and width.',
                example: 'stroke(1, rgb(255, 255, 255))\nline(0, 0, 127, 127)',
            },
            {
                name: 'rect',
                signature: 'rect(x, y, w, h)',
                description: 'Draw a rectangle. The outline uses the stroke color and width; the inside uses the fill color.',
                example: 'fill(rgb(255, 0, 0))\nrect(10, 10, 30, 20)',
            },
            {
                name: 'oval',
                signature: 'oval(x, y, w, h)',
                description: 'Draw an oval that fits inside the rectangle (x, y, w, h). Outlined with stroke and filled with fill.',
            },
            {
                name: 'pset',
                signature: 'pset(x, y, color)',
                description: 'Set a single pixel at (x, y) to the given color.',
                params: [
                    { name: 'x, y', description: 'Pixel position, 0–127 for both axes.' },
                    { name: 'color', description: 'A packed color value from rgb(), hsb(), or a palette color like RED.' },
                ],
            },
            {
                name: 'pget',
                signature: 'pget(x, y) -> color',
                description: 'Return the color at (x, y) as a packed color value.',
            },
            {
                name: 'sset',
                signature: 'sset(x, y, color)',
                description: 'Set a single pixel of the spritesheet at (x, y) to the given color. Sprites drawn afterwards show the change; the cartridge file itself is not modified.',
                params: [
                    { name: 'x, y', description: 'Spritesheet position, 0–127 for both axes.' },
                    { name: 'color', description: 'A packed color value from rgb(), hsb(), or a palette color like RED.' },
                ],
            },
            {
                name: 'sget',
                signature: 'sget(x, y) -> color',
                description: 'Return the color of the spritesheet pixel at (x, y) as a packed color value.',
                example: 'local c = sget(8, 0)\nsset(8, 0, alpha(c, 128)) -- make one sprite pixel see-through',
            },
            {
                name: 'poly',
                signature: 'poly(x1, y1, x2, y2, x3, y3, ...)',
                description: 'Draw a polygon through the given points, closing it back to the first point. Outlined with stroke and filled with fill.',
                params: [
                    { name: 'x1, y1, ...', description: 'The corner points as x, y pairs: at least 3 points to draw anything, at most 32.' },
                ],
                example: 'fill(RED)\npoly(64, 20, 100, 100, 28, 100) -- triangle',
                tip: 'For points worked out in code, keep them in a flat list and call poly(table.unpack(points)).',
            },
            {
                name: 'stroke',
                signature: 'stroke(width, color)',
                description: 'Set the line width (in pixels) and outline color used by line, rect, oval, and poly.',
                params: [
                    { name: 'width', description: 'Line thickness in pixels.' },
                    { name: 'color', description: 'A packed color value from rgb(), hsb(), or a palette color like RED.' },
                ],
            },
            {
                name: 'fill',
                signature: 'fill(color)',
                description: 'Set the fill color used by rect, oval, and poly.',
            },
            {
                name: 'text',
                signature: 'text(color)',
                description: 'Set the color used by print() for the text you draw.',
            },
            {
                name: 'cursor',
                signature: 'cursor(x, y)',
                description: 'Move the text cursor to (x, y). The next print() call starts here, and every "\\n" in printed text returns to this x position on the next line.',
            },
            {
                name: 'print',
                signature: 'print(...)',
                description: 'Draw text at the current text cursor position using the current text color. Accepts any number of strings and numbers, separated by a single space; other values are skipped. No newline is added, so the next print() continues on the same line — put "\\n" in the text to start a new line at the cursor() x position.',
                example: 'cursor(10, 10)\ntext(rgb(255, 255, 255))\nprint("score:", score, "\\nlives:", lives)',
                insert: 'print("")',
            },
        ],
    },
    {
        title: 'Color',
        items: [
            {
                name: 'rgb',
                signature: 'rgb(r, g, b, [a]) -> color  |  rgb(0xRRGGBBAA) -> color',
                description: 'Combine red, green, blue, and optionally alpha (each 0–255) into a packed color value. Leave out alpha for a fully opaque color; use alpha < 255 for transparency. You can also pass a single hex value like a web color, with alpha last.',
                params: [
                    { name: 'r', description: 'Red channel, 0–255.' },
                    { name: 'g', description: 'Green channel, 0–255.' },
                    { name: 'b', description: 'Blue channel, 0–255.' },
                    { name: 'a', description: 'Optional alpha, 0–255: 0 is fully transparent, 255 (the default) fully opaque.' },
                    { name: '0xRRGGBBAA', description: 'Alternative: all four channels as one hex number, e.g. 0xFF8800FF for opaque orange.' },
                ],
                example: 'local red    = rgb(255, 0, 0)\nlocal shadow = rgb(0, 0, 0, 128) -- half-transparent black\nlocal orange = rgb(0xFF8800FF)',
                tip: 'Hex values always need all 8 digits: rgb(0xFF8800) is read as 0x00FF8800, which has alpha 0 and is invisible. Add FF for an opaque color.',
                insert: 'rgb(r, g, b)',
            },
            {
                name: 'hsb',
                signature: 'hsb(h, s, b, [a]) -> color  |  hsb(0xHHSSBBAA) -> color',
                description: 'Combine hue, saturation, brightness, and optionally alpha (each 0–255) into a packed color value. Easier than rgb() for picking related colors. Leave out alpha for a fully opaque color. Also accepts a single hex value with one byte per channel, alpha last.',
                params: [
                    { name: 'h', description: 'Hue, 0–255 around the color wheel: 0 red, 43 yellow, 85 green, 128 cyan, 170 blue, 213 magenta.' },
                    { name: 's', description: 'Saturation, 0 (grey) to 255 (full color).' },
                    { name: 'b', description: 'Brightness, 0 (black) to 255 (full brightness).' },
                    { name: 'a', description: 'Optional alpha, 0–255; 255 (the default) is fully opaque.' },
                ],
                example: 'for i = 0, 15 do\n  fill(hsb(i * 16, 255, 255)) -- rainbow\n  rect(i * 8, 0, 8, 8)\nend',
                insert: 'hsb(h, s, b)',
            },
            {
                name: 'torgb',
                signature: 'torgb(color) -> r, g, b, a',
                description: 'Split a packed color value back into its red, green, blue, and alpha channels (each 0–255). The opposite of rgb(): rgb(torgb(c)) gives back c.',
                example: 'local r, g, b, a = torgb(pget(10, 10))',
                tip: 'Colors are stored with 16 levels per channel, so a channel can come back slightly different from what you passed to rgb(): rgb(100, 0, 0) gives back r = 102.',
                insert: 'torgb(color)',
            },
            {
                name: 'tohsb',
                signature: 'tohsb(color) -> h, s, b, a',
                description: 'Split a packed color value into hue, saturation, brightness, and alpha (each 0–255), on the same scale hsb() takes. Handy for shifting the hue or darkening an existing color.',
                example: 'local h, s, b, a = tohsb(ORANGE)\nfill(hsb(h, s, b // 2, a)) -- darker orange',
                insert: 'tohsb(color)',
            },
            {
                name: 'alpha',
                signature: 'alpha(color, a) -> color',
                description: 'Return the same color with its alpha (0–255) replaced: 0 is fully transparent, 255 fully opaque. Handy for see-through versions of the palette colors.',
                example: 'fill(alpha(BLACK, 128))\nrect(0, 100, 128, 28) -- dimmed panel',
                insert: 'alpha(color, a)',
            },
        ],
    },
    {
        title: 'Palette',
        items: [
            {
                name: 'Using the palette',
                signature: 'fill(RED)',
                description: 'TinyBit ships 16 named colors as all-caps globals. Each holds the same packed color value rgb() would return, so you can pass them anywhere a color is expected: stroke(), fill(), text(), pset().',
                example: 'cls()\nstroke(1, WHITE)\nfill(DARK_BLUE)\nrect(10, 10, 40, 30)\ntext(YELLOW)\ncursor(14, 20)\nprint("hi")',
                insert: 'RED',
            },
            { name: 'BLACK',       signature: 'BLACK = rgb(0, 0, 0)', description: 'Palette color: black, #000000 (0, 0, 0).' },
            { name: 'DARK_BLUE',   signature: 'DARK_BLUE = rgb(29, 43, 83)', description: 'Palette color: dark blue, #1D2B53 (29, 43, 83).' },
            { name: 'DARK_PURPLE', signature: 'DARK_PURPLE = rgb(126, 37, 83)', description: 'Palette color: dark purple, #7E2553 (126, 37, 83).' },
            { name: 'DARK_GREEN',  signature: 'DARK_GREEN = rgb(0, 135, 81)', description: 'Palette color: dark green, #008751 (0, 135, 81).' },
            { name: 'BROWN',       signature: 'BROWN = rgb(171, 82, 54)', description: 'Palette color: brown, #AB5236 (171, 82, 54).' },
            { name: 'DARK_GREY',   signature: 'DARK_GREY = rgb(95, 87, 79)', description: 'Palette color: dark grey, #5F574F (95, 87, 79).' },
            { name: 'LIGHT_GREY',  signature: 'LIGHT_GREY = rgb(194, 195, 199)', description: 'Palette color: light grey, #C2C3C7 (194, 195, 199).' },
            { name: 'WHITE',       signature: 'WHITE = rgb(255, 255, 255)', description: 'Palette color: white, #FFFFFF (255, 255, 255).' },
            { name: 'RED',         signature: 'RED = rgb(255, 0, 77)', description: 'Palette color: red, #FF004D (255, 0, 77).' },
            { name: 'ORANGE',      signature: 'ORANGE = rgb(255, 163, 0)', description: 'Palette color: orange, #FFA300 (255, 163, 0).' },
            { name: 'YELLOW',      signature: 'YELLOW = rgb(255, 236, 39)', description: 'Palette color: yellow, #FFEC27 (255, 236, 39).' },
            { name: 'GREEN',       signature: 'GREEN = rgb(0, 228, 54)', description: 'Palette color: green, #00E436 (0, 228, 54).' },
            { name: 'BLUE',        signature: 'BLUE = rgb(41, 173, 255)', description: 'Palette color: blue, #29ADFF (41, 173, 255).' },
            { name: 'LAVENDER',    signature: 'LAVENDER = rgb(131, 118, 156)', description: 'Palette color: lavender, #83769C (131, 118, 156).' },
            { name: 'PINK',        signature: 'PINK = rgb(255, 119, 168)', description: 'Palette color: pink, #FF77A8 (255, 119, 168).' },
            { name: 'LIGHT_PEACH', signature: 'LIGHT_PEACH = rgb(255, 204, 170)', description: 'Palette color: light peach, #FFCCAA (255, 204, 170).' },
            {
                name: 'TRANSPARENT',
                signature: 'TRANSPARENT = rgb(0, 0, 0, 0)',
                description: 'Fully transparent: anything drawn in this color leaves the screen untouched.',
                example: 'fill(TRANSPARENT)\nstroke(1, WHITE)\nrect(10, 10, 40, 30) -- outline only',
                tip: 'fill(TRANSPARENT) also removes the background box behind print() text.',
            },
        ],
    },
    {
        title: 'Audio',
        items: [
            {
                name: 'music',
                signature: 'music(abc_string)',
                description: 'Start a looping music track from an ABC notation string. Plays on the music channel.',
                example: 'music([[\nL:1/4\nK:C\nC D E F |\n]])',
                tip: 'You can author ABC tracks in the Score tab once you tag a string with --@music.',
            },
            {
                name: 'sfx',
                signature: 'sfx(abc_string)',
                description: 'Play a one-shot sound effect from an ABC notation string. Plays on the SFX channel.',
                example: 'sfx("c/4d/4e/4")',
            },
            {
                name: 'sfx_active',
                signature: 'sfx_active() -> bool',
                description: 'Return true while the SFX channel is still playing. Use it to wait until a sound effect finishes before starting another.',
            },
        ],
    },
    {
        title: 'Input',
        items: [
            {
                name: 'btn',
                signature: 'btn(button) -> bool',
                description: 'Return true for every frame the given button is held down.',
                params: [
                    { name: 'button', description: 'A button constant: A, B, UP, DOWN, LEFT, RIGHT, START, or SELECT.' },
                ],
                example: 'if btn(LEFT) then x = x - 1 end',
            },
            {
                name: 'btnp',
                signature: 'btnp(button) -> bool',
                description: 'Return true only on the first frame the given button was pressed. Useful for one-shot actions like jumping or shooting.',
                params: [
                    { name: 'button', description: 'A button constant: A, B, UP, DOWN, LEFT, RIGHT, START, or SELECT.' },
                ],
                example: 'if btnp(A) then sfx("c/4") end',
            },
            { name: 'A',     signature: 'A',     description: 'Button constant for the A button.' },
            { name: 'B',     signature: 'B',     description: 'Button constant for the B button.' },
            { name: 'UP',    signature: 'UP',    description: 'Button constant for the up direction.' },
            { name: 'DOWN',  signature: 'DOWN',  description: 'Button constant for the down direction.' },
            { name: 'LEFT',  signature: 'LEFT',  description: 'Button constant for the left direction.' },
            { name: 'RIGHT', signature: 'RIGHT', description: 'Button constant for the right direction.' },
            { name: 'START', signature: 'START', description: 'Button constant for the start button.' },
            { name: 'SELECT',signature: 'SELECT',description: 'Button constant for the select button.' },
        ],
    },
    {
        title: 'Misc',
        items: [
            {
                name: 'random',
                signature: 'random(min, max) -> int',
                description: 'Return a random whole number between min and max, including both ends. The order of the two bounds does not matter.',
                example: 'local roll = random(1, 6)',
            },
            {
                name: 'millis',
                signature: 'millis() -> int',
                description: 'Return the current frame time in milliseconds. Handy for timing animations.',
            },
            {
                name: 'sleep',
                signature: 'sleep(ms)',
                description: 'Skip the _draw callback for ms milliseconds. Input, audio, and rendering keep running normally — only your draw code pauses.',
            },
            {
                name: 'peek',
                signature: 'peek(addr) -> byte',
                description: 'Read one byte from the engine\'s raw memory at the given address. Advanced — most scripts will not need this.',
            },
            {
                name: 'poke',
                signature: 'poke(addr, val)',
                description: 'Write one byte (val & 0xFF) into the engine\'s raw memory at the given address. Advanced.',
            },
            {
                name: 'copy',
                signature: 'copy(dst, src, size)',
                description: 'Copy size bytes between two raw memory addresses. Advanced.',
            },
            {
                name: 'log',
                signature: 'log(...)',
                description: 'Print the arguments to the editor\'s console pane, separated by spaces. Useful while debugging.',
                example: 'log("score:", score)',
            },
        ],
    },
    {
        title: 'Constants',
        items: [
            { name: 'TB_SCREEN_WIDTH',  signature: 'TB_SCREEN_WIDTH = 128',  description: 'Display width in pixels.' },
            { name: 'TB_SCREEN_HEIGHT', signature: 'TB_SCREEN_HEIGHT = 128', description: 'Display height in pixels.' },
        ],
    },
];
