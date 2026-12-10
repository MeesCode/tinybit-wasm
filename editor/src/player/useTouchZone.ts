import { useCallback, useEffect, useRef, type HTMLAttributes, type PointerEvent } from 'react';
import type { PlayerButton } from './shellLayout';

export interface ZoneRect { x: number; y: number; width: number; height: number; }

export interface TouchZoneHandlers extends HTMLAttributes<HTMLElement> {
    onPointerDown(e: PointerEvent<HTMLElement>): void;
    onPointerMove(e: PointerEvent<HTMLElement>): void;
    onPointerUp(e: PointerEvent<HTMLElement>): void;
    onPointerCancel(e: PointerEvent<HTMLElement>): void;
    onLostPointerCapture(e: PointerEvent<HTMLElement>): void;
}

/**
 * One touch area that maps each pointer to a button via `buttonAt` (in the
 * zone's own coordinate units). Every finger is tracked separately and keeps
 * being re-classified while it moves, so sliding a thumb from one button to
 * the next switches over without lifting. Pointer capture keeps a press alive
 * when the finger drifts outside the zone. `onChange` fires once per button
 * transition, aggregated across all fingers on this zone.
 */
export function useTouchZone(
    zone: ZoneRect,
    buttonAt: (x: number, y: number) => PlayerButton | null,
    onChange: (button: PlayerButton, pressed: boolean) => void,
): TouchZoneHandlers {
    const pointers = useRef(new Map<number, PlayerButton | null>());
    const active = useRef(new Set<PlayerButton>());
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;

    const sync = useCallback(() => {
        const next = new Set<PlayerButton>();
        for (const b of pointers.current.values()) if (b) next.add(b);
        for (const b of active.current) if (!next.has(b)) onChangeRef.current(b, false);
        for (const b of next) if (!active.current.has(b)) onChangeRef.current(b, true);
        active.current = next;
    }, []);

    const classify = useCallback((e: PointerEvent<HTMLElement>) => {
        const r = e.currentTarget.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return null;
        const x = zone.x + ((e.clientX - r.left) / r.width) * zone.width;
        const y = zone.y + ((e.clientY - r.top) / r.height) * zone.height;
        return buttonAt(x, y);
    }, [zone, buttonAt]);

    const down = useCallback((e: PointerEvent<HTMLElement>) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        pointers.current.set(e.pointerId, classify(e));
        sync();
    }, [classify, sync]);

    const move = useCallback((e: PointerEvent<HTMLElement>) => {
        if (!pointers.current.has(e.pointerId)) return;
        pointers.current.set(e.pointerId, classify(e));
        sync();
    }, [classify, sync]);

    const release = useCallback((e: PointerEvent<HTMLElement>) => {
        if (!pointers.current.delete(e.pointerId)) return;
        sync();
    }, [sync]);

    // Don't leave buttons stuck down in the engine if the shell unmounts mid-press.
    useEffect(() => () => {
        pointers.current.clear();
        sync();
    }, [sync]);

    return {
        onPointerDown:        down,
        onPointerMove:        move,
        onPointerUp:          release,
        onPointerCancel:      release,
        onLostPointerCapture: release,
        style: { touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' },
    };
}
