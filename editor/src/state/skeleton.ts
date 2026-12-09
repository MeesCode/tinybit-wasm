export const SKELETON_SCRIPT = `-- Welcome to TinyBit. Press ▶ Play to run.
-- Click 🎮 Gallery in the toolbar to load an example cartridge.

function _draw()
  cls()
  cursor(34, 60)
  print("hello, world")
end
`;

// Earlier builds shipped the skeleton with 4-space indentation. A browser that
// persisted that version still holds an untouched sketch, so treat it as one.
const LEGACY_SKELETON_SCRIPTS: readonly string[] = [
    SKELETON_SCRIPT.replace(/^  /gm, '    '),
];

export interface SkeletonShape {
    script: string;
    sprite: Uint8Array | null;
    cover:  Uint8Array | null;
    title:  string;
    author: string;
}

export function isUntouchedSkeleton(s: SkeletonShape): boolean {
    return (s.script === SKELETON_SCRIPT || LEGACY_SKELETON_SCRIPTS.includes(s.script))
        && s.sprite === null
        && s.cover === null
        && s.title === ''
        && s.author === '';
}
