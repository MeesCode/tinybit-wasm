import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ToolRail } from './ToolRail';
import { ColorPanel } from './ColorPanel';
import { PixelCanvas, type PointerCb } from './PixelCanvas';
import { useSketchStore } from '../state/sketchStore';
import { useSpriteEditorStore, type Tool, type PencilSize } from '../state/spriteEditorStore';
import { stampBrush, drawLine, floodFill, readPixel } from './tools';
import { nextZoom, prevZoom, closestZoom, type Zoom } from './viewport';
import { encodePixelsToPng, decodePngToPixels } from './png';
import { readPngSize } from '../lib/png';
import { SpriteUploadDialog } from './SpriteUploadDialog';
import { encodeLosslessPng } from './losslessPng';

const root: CSSProperties = {
    display: 'grid',
    gridTemplateColumns: 'auto minmax(0, 1fr)',
    gridTemplateRows: 'minmax(0, 1fr) max-content',
    height: '100%',
    minHeight: 0,
    outline: 'none',
    overflow: 'hidden',
};
const railCell:   CSSProperties = { gridColumn: '1 / 2', gridRow: '1 / 2', minHeight: 0 };
const canvasCell: CSSProperties = { gridColumn: '2 / 3', gridRow: '1 / 2', minWidth: 0, minHeight: 0, overflow: 'hidden' };
const bottomCell: CSSProperties = { gridColumn: '1 / 3', gridRow: '2 / 3' };

const SIZE_LIST: PencilSize[] = [1, 2, 3, 4, 8];

export function SpriteEditor() {
    const rootRef = useRef<HTMLDivElement | null>(null);
    const canvasCellRef = useRef<HTMLDivElement | null>(null);
    const lastMoveRef = useRef<{ x: number; y: number } | null>(null);
    const baselineRef = useRef<Uint8Array | null>(null);
    const dirtyRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
    const [pendingUpload, setPendingUpload] = useState<{ bytes: Uint8Array; filename: string } | null>(null);
    const [uploadError, setUploadError] = useState<string | null>(null);

    useEffect(() => {
        const s = useSketchStore.getState();
        if (s.spritePixels) return;
        useSketchStore.setState({ spritePixels: new Uint8Array(128 * 128 * 4) });
    }, []);

    useEffect(() => {
        let t: ReturnType<typeof setTimeout> | null = null;
        const unsub = useSketchStore.subscribe((s, prev) => {
            if (s.spritePixels === prev.spritePixels) return;
            if (!s.spritePixels) return;
            if (t) clearTimeout(t);
            t = setTimeout(async () => {
                try {
                    const px = useSketchStore.getState().spritePixels;
                    if (!px) return;
                    const png = await encodePixelsToPng(px);
                    useSketchStore.getState().setSprite(png);
                } catch { /* re-encode fail — next stroke will try again */ }
            }, 500);
        });
        return () => { unsub(); if (t) clearTimeout(t); };
    }, []);

    const panStateRef = useRef<{ spaceDown: boolean; dragging: boolean; lastX: number; lastY: number }>({ spaceDown: false, dragging: false, lastX: 0, lastY: 0 });
    const wheelAccumRef = useRef(0);

    useEffect(() => {
        // Listen on the canvas cell (not the whole editor) so the tool rail and
        // colour panel keep native scrolling, and so zoom anchors are measured
        // in the same coordinate space PixelCanvas uses for hit-testing.
        const el = canvasCellRef.current;
        if (!el) return;
        const STEP = 50;
        let gestureActive = false;
        let gestureStartZoom: Zoom = useSpriteEditorStore.getState().zoom;

        const anchorAt = (clientX: number, clientY: number) => {
            const rect = el.getBoundingClientRect();
            return { sx: clientX - rect.left, sy: clientY - rect.top, canvasW: rect.width, canvasH: rect.height };
        };

        const handleWheel = (e: WheelEvent) => {
            e.preventDefault();
            // ctrlKey is also set by Chrome/Firefox/Edge for trackpad pinch-zoom.
            if (e.ctrlKey || e.metaKey) {
                // Safari reports pinch via gesture* events instead; don't double-zoom.
                if (gestureActive) return;
                wheelAccumRef.current += e.deltaY;
                while (wheelAccumRef.current <= -STEP) {
                    const ed = useSpriteEditorStore.getState();
                    const target = nextZoom(ed.zoom);
                    if (target === ed.zoom) { wheelAccumRef.current = 0; break; }
                    ed.setZoom(target, anchorAt(e.clientX, e.clientY));
                    wheelAccumRef.current += STEP;
                }
                while (wheelAccumRef.current >= STEP) {
                    const ed = useSpriteEditorStore.getState();
                    const target = prevZoom(ed.zoom);
                    if (target === ed.zoom) { wheelAccumRef.current = 0; break; }
                    ed.setZoom(target, anchorAt(e.clientX, e.clientY));
                    wheelAccumRef.current -= STEP;
                }
            } else {
                wheelAccumRef.current = 0;
                const ed = useSpriteEditorStore.getState();
                const z = ed.zoom;
                ed.setPan({ x: ed.pan.x - e.deltaX / z, y: ed.pan.y - e.deltaY / z });
            }
        };

        // Safari-only (non-standard) pinch events. Without preventDefault here
        // Safari zooms the whole page instead of the sprite.
        type GestureLike = Event & { scale: number; clientX: number; clientY: number };
        const onGestureStart = (e: Event) => {
            e.preventDefault();
            gestureActive = true;
            gestureStartZoom = useSpriteEditorStore.getState().zoom;
        };
        const onGestureChange = (e: Event) => {
            e.preventDefault();
            const g = e as GestureLike;
            const ed = useSpriteEditorStore.getState();
            const target = closestZoom(gestureStartZoom * g.scale);
            if (target !== ed.zoom) ed.setZoom(target, anchorAt(g.clientX, g.clientY));
        };
        const onGestureEnd = (e: Event) => { e.preventDefault(); gestureActive = false; };

        el.addEventListener('wheel', handleWheel, { passive: false });
        el.addEventListener('gesturestart', onGestureStart);
        el.addEventListener('gesturechange', onGestureChange);
        el.addEventListener('gestureend', onGestureEnd);
        return () => {
            el.removeEventListener('wheel', handleWheel);
            el.removeEventListener('gesturestart', onGestureStart);
            el.removeEventListener('gesturechange', onGestureChange);
            el.removeEventListener('gestureend', onGestureEnd);
        };
    }, []);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => { if (e.key === ' ') panStateRef.current.spaceDown = true; };
        const onKeyUp   = (e: KeyboardEvent) => { if (e.key === ' ') panStateRef.current.spaceDown = false; };
        const onBlur    = () => { panStateRef.current.spaceDown = false; panStateRef.current.dragging = false; };
        const onPointerMove = (e: PointerEvent) => {
            const s = panStateRef.current;
            if (!s.dragging) return;
            const dx = e.clientX - s.lastX, dy = e.clientY - s.lastY;
            s.lastX = e.clientX; s.lastY = e.clientY;
            const ed = useSpriteEditorStore.getState();
            const z = ed.zoom;
            ed.setPan({ x: ed.pan.x + dx / z, y: ed.pan.y + dy / z });
        };
        const onPointerUp = () => { panStateRef.current.dragging = false; };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup',   onKeyUp);
        window.addEventListener('blur',    onBlur);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup',   onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup',   onKeyUp);
            window.removeEventListener('blur',    onBlur);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup',   onPointerUp);
            window.removeEventListener('pointercancel', onPointerUp);
        };
    }, []);

    // Pointer (not mouse) capture-phase handler: pointerdown fires before
    // mousedown, so a mousedown-based check let the canvas start painting
    // before the pan began. Stopping propagation here keeps the stroke from
    // ever reaching PixelCanvas. Space+drag is the only drag-pan available on
    // a trackpad, which has no middle button.
    function onPointerDownCapture(e: React.PointerEvent<HTMLDivElement>) {
        const s = panStateRef.current;
        const isMiddle = e.button === 1;
        const isSpaceLeft = s.spaceDown && e.button === 0;
        if (isMiddle || isSpaceLeft) {
            s.dragging = true;
            s.lastX = e.clientX;
            s.lastY = e.clientY;
            e.preventDefault();
            e.stopPropagation();
        }
    }

    function handlePointer(...args: Parameters<PointerCb>): void {
        const [type, px, py, mods] = args;
        const sketch = useSketchStore.getState();
        const buf = sketch.spritePixels;
        if (!buf) return;
        const ed = useSpriteEditorStore.getState();

        if (type === 'down') {
            if (px < 0) return;
            // Only the left button paints. Middle drives pan; right is reserved.
            if (mods.button !== 0) return;
            baselineRef.current = new Uint8Array(buf);
            dirtyRef.current = { x: px, y: py, w: 1, h: 1 };
            applyTool(ed.tool, buf, px, py, true);
            lastMoveRef.current = { x: px, y: py };
            useSketchStore.setState({ spritePixels: new Uint8Array(buf.buffer) });
        } else if (type === 'move' && lastMoveRef.current && px >= 0) {
            if (ed.tool === 'pencil' || ed.tool === 'eraser') {
                const colour = ed.tool === 'eraser' ? 0 : ed.color;
                const r = drawLine(buf, lastMoveRef.current.x, lastMoveRef.current.y, px, py, ed.pencilSize, colour);
                growRect(dirtyRef.current!, r);
                useSketchStore.setState({ spritePixels: new Uint8Array(buf.buffer) });
            }
            lastMoveRef.current = { x: px, y: py };
        } else if (type === 'up') {
            const baseline = baselineRef.current;
            const dirty = dirtyRef.current;
            baselineRef.current = null;
            dirtyRef.current = null;
            lastMoveRef.current = null;
            if (!baseline || !dirty) return;
            if (ed.tool === 'eyedropper') return;
            const before = sliceRect(baseline, dirty);
            const after  = sliceRect(buf, dirty);
            useSpriteEditorStore.getState().pushPatch({ rect: dirty, before, after });
        }
    }

    function applyTool(tool: Tool, buf: Uint8Array, px: number, py: number, isDown: boolean) {
        const ed = useSpriteEditorStore.getState();
        if (tool === 'pencil') {
            const r = stampBrush(buf, px, py, ed.pencilSize, ed.color);
            growRect(dirtyRef.current!, r);
        } else if (tool === 'eraser') {
            const r = stampBrush(buf, px, py, ed.pencilSize, 0);
            growRect(dirtyRef.current!, r);
        } else if (tool === 'fill') {
            const r = floodFill(buf, px, py, ed.color);
            if (r) growRect(dirtyRef.current!, r);
        } else if (tool === 'eyedropper' && isDown) {
            const c = readPixel(buf, px, py);
            ed.setColor(c);
            ed.setTool('pencil');
        }
    }

    function growRect(target: { x: number; y: number; w: number; h: number }, r: { x: number; y: number; w: number; h: number }) {
        const x0 = Math.min(target.x, r.x), y0 = Math.min(target.y, r.y);
        const x1 = Math.max(target.x + target.w, r.x + r.w);
        const y1 = Math.max(target.y + target.h, r.y + r.h);
        target.x = x0; target.y = y0; target.w = x1 - x0; target.h = y1 - y0;
    }

    function sliceRect(buf: Uint8Array, rect: { x: number; y: number; w: number; h: number }): Uint8Array {
        const out = new Uint8Array(rect.w * rect.h * 4);
        let oi = 0;
        for (let y = rect.y; y < rect.y + rect.h; y++) {
            const off = (y * 128 + rect.x) * 4;
            out.set(buf.subarray(off, off + rect.w * 4), oi);
            oi += rect.w * 4;
        }
        return out;
    }

    function writePatch(buf: Uint8Array, rect: { x: number; y: number; w: number; h: number }, data: Uint8Array) {
        let si = 0;
        for (let y = rect.y; y < rect.y + rect.h; y++) {
            const off = (y * 128 + rect.x) * 4;
            buf.set(data.subarray(si, si + rect.w * 4), off);
            si += rect.w * 4;
        }
    }

    function handleUpload(bytes: Uint8Array, filename: string) {
        const size = readPngSize(bytes);
        if (!size) { setUploadError(`${filename} is not a PNG image.`); return; }
        if (size.width !== 128 || size.height !== 128) {
            setUploadError(`The spritesheet must be exactly 128×128 pixels; ${filename} is ${size.width}×${size.height}.`);
            return;
        }
        setPendingUpload({ bytes, filename });
    }

    async function confirmUpload() {
        const pending = pendingUpload;
        setPendingUpload(null);
        if (!pending) return;
        let decoded: Uint8Array;
        try {
            // Copy: decoders may hand back a view with a non-zero byteOffset, and the
            // stroke/undo code assumes spritePixels owns its whole buffer.
            decoded = new Uint8Array((await decodePngToPixels(pending.bytes)).pixels);
        } catch (e) {
            setUploadError(`Could not read ${pending.filename}: ${e instanceof Error ? e.message : String(e)}`);
            return;
        }
        const current = useSketchStore.getState().spritePixels;
        const before = current ? new Uint8Array(current) : new Uint8Array(128 * 128 * 4);
        useSpriteEditorStore.getState().pushPatch({ rect: { x: 0, y: 0, w: 128, h: 128 }, before, after: new Uint8Array(decoded) });
        useSketchStore.setState({ sprite: pending.bytes, spritePixels: decoded });
    }

    async function handleDownload() {
        const { spritePixels, title } = useSketchStore.getState();
        // Encode from the live pixel buffer so the file includes strokes the
        // debounced PNG re-encode hasn't caught up with yet.
        const png = await encodeLosslessPng(spritePixels ?? new Uint8Array(128 * 128 * 4), 128, 128);
        const safe = title.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
        const url = URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = safe ? `${safe}-spritesheet.png` : 'spritesheet.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function handleKey(e: React.KeyboardEvent<HTMLDivElement>) {
        const ed = useSpriteEditorStore.getState();
        switch (e.key) {
            case 'b': ed.setTool('pencil'); break;
            case 'e': ed.setTool('eraser'); break;
            case 'g': ed.setTool('fill'); break;
            case 'i': ed.setTool('eyedropper'); break;
            case '+': case '=': ed.setZoom(nextZoom(ed.zoom)); break;
            case '-': ed.setZoom(prevZoom(ed.zoom)); break;
            case '[': {
                const i = SIZE_LIST.indexOf(ed.pencilSize);
                if (i > 0) ed.setPencilSize(SIZE_LIST[i - 1]);
                break;
            }
            case ']': {
                const i = SIZE_LIST.indexOf(ed.pencilSize);
                if (i < SIZE_LIST.length - 1) ed.setPencilSize(SIZE_LIST[i + 1]);
                break;
            }
            case 'z':
                if (e.ctrlKey || e.metaKey) {
                    const buf = useSketchStore.getState().spritePixels;
                    if (!buf) return;
                    if (e.shiftKey) ed.redo((p) => writePatch(buf, p.rect, p.after));
                    else            ed.undo((p) => writePatch(buf, p.rect, p.before));
                    useSketchStore.setState({ spritePixels: new Uint8Array(buf.buffer) });
                }
                break;
        }
    }

    return (
        <div ref={rootRef} tabIndex={0} style={root} onKeyDown={handleKey} onPointerDownCapture={onPointerDownCapture} onContextMenu={(e) => e.preventDefault()}>
            <div style={railCell}><ToolRail onUpload={handleUpload} onDownload={() => void handleDownload()} /></div>
            <div ref={canvasCellRef} style={canvasCell}><PixelCanvas onPointer={handlePointer} /></div>
            <div style={bottomCell}><ColorPanel /></div>
            {pendingUpload && (
                <SpriteUploadDialog mode="confirm" filename={pendingUpload.filename}
                    onReplace={() => void confirmUpload()} onCancel={() => setPendingUpload(null)} />
            )}
            {uploadError && <SpriteUploadDialog mode="error" message={uploadError} onClose={() => setUploadError(null)} />}
        </div>
    );
}
