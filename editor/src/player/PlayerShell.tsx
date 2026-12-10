import { useCallback, useState, type CSSProperties, type Ref } from 'react';
import { FaArrowRotateLeft, FaXmark, FaPlay } from 'react-icons/fa6';
import { shellLayout, PLAYER_BUTTONS, PLAYER_BUTTON_IDX, dpadButtonAt, abButtonAt, type PlayerButton } from './shellLayout';
import { useTouchZone, type ZoneRect } from './useTouchZone';

export interface PlayerShellProps {
    canvasRef:   Ref<HTMLCanvasElement>;
    onSetButton(idx: number, pressed: boolean): void;
    onExit():    void;
    onReset():   void;
    /** When set, a Tap-to-play button covers the screen until pressed. */
    onStart?():  void;
}

const TOPBAR_H = 48;

const wrapStyle: CSSProperties = {
    position: 'fixed',
    inset: 0,
    width: '100vw',
    height: '100dvh',
    overflow: 'hidden',
    background: '#181820',
    touchAction: 'manipulation',
    userSelect: 'none',
    WebkitUserSelect: 'none',
    WebkitTapHighlightColor: 'transparent',
    display: 'flex',
    flexDirection: 'column',
};

const topbarStyle: CSSProperties = {
    flexShrink: 0,
    height: TOPBAR_H,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 12px',
    gap: 8,
    background: '#181820',
};

const topButtonStyle: CSSProperties = {
    background: 'rgba(255,255,255,0.10)',
    color: '#fff',
    border: 'none',
    borderRadius: 8,
    padding: '8px 14px',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
};

const contentAreaStyle: CSSProperties = {
    flex: 1,
    minHeight: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
};

const innerStyle = (aspect: number): CSSProperties => ({
    // Largest rectangle with the image's aspect that fits in the area below
    // the top bar. Width and height are clamped together so the aspect never
    // breaks, keeping hitbox %-coords aligned with the painted-on buttons.
    position: 'relative',
    width:  `min(100vw, calc((100dvh - ${TOPBAR_H}px) * ${aspect}))`,
    height: `min(calc(100dvh - ${TOPBAR_H}px), calc(100vw / ${aspect}))`,
});

const imageStyle: CSSProperties = {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    pointerEvents: 'none',
    userSelect: 'none',
    WebkitUserSelect: 'none',
    display: 'block',
};

function rectStyle(r: { left: number; top: number; width: number; height: number }): CSSProperties {
    return {
        position: 'absolute',
        left:   `${r.left}%`,
        top:    `${r.top}%`,
        width:  `${r.width}%`,
        height: `${r.height}%`,
    };
}

const VB = shellLayout.zones.viewBox;

function zoneStyle(z: ZoneRect): CSSProperties {
    return {
        position: 'absolute',
        left:   `${(z.x / VB.width) * 100}%`,
        top:    `${(z.y / VB.height) * 100}%`,
        width:  `${(z.width / VB.width) * 100}%`,
        height: `${(z.height / VB.height) * 100}%`,
    };
}

function TouchZone({ label, zone, buttonAt, onChange }: {
    label: string;
    zone: ZoneRect;
    buttonAt(x: number, y: number): PlayerButton | null;
    onChange(button: PlayerButton, pressed: boolean): void;
}) {
    const handlers = useTouchZone(zone, buttonAt, onChange);
    return (
        <div
            role="group"
            aria-label={label}
            {...handlers}
            style={{ ...zoneStyle(zone), cursor: 'pointer', ...(handlers.style ?? {}) }}
        />
    );
}

/** Visual-only pressed feedback drawn over the painted button. */
function Highlight({ name, pressed }: { name: PlayerButton; pressed: boolean }) {
    const round = name === 'a' || name === 'b';
    return (
        <div
            aria-label={`${name} button`}
            data-pressed={pressed ? 'true' : 'false'}
            style={{
                ...rectStyle(shellLayout.buttons[name]),
                background: pressed ? 'rgba(0,0,0,0.30)' : 'transparent',
                borderRadius: round ? '50%' : 4,
                pointerEvents: 'none',
            }}
        />
    );
}

export function PlayerShell({ canvasRef, onSetButton, onExit, onReset, onStart }: PlayerShellProps) {
    const [pressed, setPressed] = useState<ReadonlySet<PlayerButton>>(new Set());
    const onChange = useCallback((button: PlayerButton, isDown: boolean) => {
        setPressed((prev) => {
            const next = new Set(prev);
            if (isDown) next.add(button); else next.delete(button);
            return next;
        });
        onSetButton(PLAYER_BUTTON_IDX[button], isDown);
    }, [onSetButton]);

    return (
        <div style={wrapStyle} data-route="player">
            <div style={topbarStyle}>
                <button
                    type="button"
                    aria-label="Restart launcher"
                    onClick={onReset}
                    style={topButtonStyle}
                >
                    <FaArrowRotateLeft size={14} color="#ED225D" aria-hidden /> Reset
                </button>
                <button
                    type="button"
                    aria-label="Exit player"
                    onClick={onExit}
                    style={topButtonStyle}
                >
                    <FaXmark size={14} color="#ED225D" aria-hidden /> Close
                </button>
            </div>
            <div style={contentAreaStyle}>
                <div style={innerStyle(shellLayout.imageAspect)}>
                    <img
                        src={shellLayout.imageUrl}
                        alt="Player shell"
                        style={imageStyle}
                        draggable={false}
                    />
                    <canvas
                        ref={canvasRef}
                        width={128}
                        height={128}
                        aria-label="TinyBit display"
                        style={{
                            ...rectStyle(shellLayout.screen),
                            background: '#000',
                            imageRendering: 'pixelated',
                        }}
                    />
                    {onStart && (
                        <button
                            type="button"
                            aria-label="Tap to play"
                            onClick={onStart}
                            autoFocus
                            style={{
                                ...rectStyle(shellLayout.screen),
                                background: 'rgba(0,0,0,0.65)',
                                color: '#fff',
                                border: 'none',
                                outline: 'none', // autofocused so Enter/Space start; the ring just looks odd here
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 12,
                                fontSize: 18,
                                fontWeight: 700,
                                cursor: 'pointer',
                            }}
                        >
                            <FaPlay size={40} color="#ED225D" aria-hidden />
                            Tap to play
                        </button>
                    )}
                    {PLAYER_BUTTONS.map((name) => (
                        <Highlight key={name} name={name} pressed={pressed.has(name)} />
                    ))}
                    <TouchZone label="D-pad" zone={shellLayout.zones.dpad} buttonAt={dpadButtonAt} onChange={onChange} />
                    <TouchZone label="A and B buttons" zone={shellLayout.zones.ab} buttonAt={abButtonAt} onChange={onChange} />
                </div>
            </div>
        </div>
    );
}
