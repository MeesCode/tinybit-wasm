import { useRef, type CSSProperties, type ChangeEvent } from 'react';
import type { IconType } from 'react-icons';
import { FaPencil, FaEraser, FaFillDrip, FaEyeDropper, FaFileImport, FaFileExport } from 'react-icons/fa6';
import { useSpriteEditorStore, type Tool, type PencilSize } from '../state/spriteEditorStore';
import { nextZoom, prevZoom } from './viewport';

const ICON_SIZE = 16;
const BRAND = '#ED225D';

const SIZES: PencilSize[] = [1, 2, 3, 4, 8];

const railStyle: CSSProperties = { width: 44, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: 6, background: '#F6F6F8', borderRight: '1px solid #ECECF0', overflowY: 'auto', overflowX: 'hidden' };
const btnStyle = (active: boolean): CSSProperties => ({
    width: 32, height: 32, borderRadius: 6, border: 'none',
    background: active ? '#ED225D' : '#FFFFFF',
    color: active ? '#FFFFFF' : '#181820',
    cursor: 'pointer', fontSize: 14, lineHeight: 1,
});
const dividerStyle: CSSProperties = { width: 28, height: 1, background: '#ECECF0', margin: '4px 0' };

function nextSize(s: PencilSize): PencilSize {
    const i = SIZES.indexOf(s);
    return SIZES[Math.min(i + 1, SIZES.length - 1)];
}
function prevSize(s: PencilSize): PencilSize {
    const i = SIZES.indexOf(s);
    return SIZES[Math.max(i - 1, 0)];
}

export interface ToolRailProps {
    /** Called with the raw bytes of a file picked via the upload button. */
    onUpload?(bytes: Uint8Array, filename: string): void;
    /** Called when the user asks to download the current spritesheet. */
    onDownload?(): void;
}

export function ToolRail({ onUpload, onDownload }: ToolRailProps = {}) {
    const { tool, pencilSize, zoom, setTool, setPencilSize, setZoom } = useSpriteEditorStore();
    const fileRef = useRef<HTMLInputElement | null>(null);

    const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
        const input = e.target;
        const f = input.files?.[0];
        // Reset so picking the same file again still fires a change event.
        input.value = '';
        if (!f || !onUpload) return;
        onUpload(new Uint8Array(await f.arrayBuffer()), f.name);
    };

    const toolBtn = (id: Tool, label: string, Icon: IconType) => {
        const active = tool === id;
        return (
            <button type="button" key={id} aria-label={label} title={label} onClick={() => setTool(id)} style={btnStyle(active)}>
                <Icon size={ICON_SIZE} color={active ? '#FFFFFF' : BRAND} aria-hidden />
            </button>
        );
    };

    return (
        <div style={railStyle} role="toolbar">
            {toolBtn('pencil',     'Pencil',     FaPencil)}
            {toolBtn('eraser',     'Eraser',     FaEraser)}
            {toolBtn('fill',       'Fill',       FaFillDrip)}
            {toolBtn('eyedropper', 'Eyedropper', FaEyeDropper)}
            <div style={dividerStyle} />
            <button type="button" aria-label="Increase pencil size" onClick={() => setPencilSize(nextSize(pencilSize))} style={btnStyle(false)}>+</button>
            <div style={{ fontSize: 11, color: '#181820' }}>{pencilSize}</div>
            <button type="button" aria-label="Decrease pencil size" onClick={() => setPencilSize(prevSize(pencilSize))} style={btnStyle(false)}>−</button>
            <div style={dividerStyle} />
            <button type="button" aria-label="Zoom in"  onClick={() => setZoom(nextZoom(zoom))} style={btnStyle(false)}>+</button>
            <div style={{ fontSize: 11, color: '#181820' }}>{zoom}×</div>
            <button type="button" aria-label="Zoom out" onClick={() => setZoom(prevZoom(zoom))} style={btnStyle(false)}>−</button>
            {(onUpload || onDownload) && <div style={dividerStyle} />}
            {onUpload && (
                <>
                    <button type="button" aria-label="Upload spritesheet" title="Upload spritesheet (128×128 PNG)" onClick={() => fileRef.current?.click()} style={btnStyle(false)}>
                        <FaFileImport size={ICON_SIZE} color={BRAND} aria-hidden />
                    </button>
                    <input ref={fileRef} type="file" accept="image/png" data-testid="sprite-input" style={{ display: 'none' }} onChange={(e) => void onFile(e)} />
                </>
            )}
            {onDownload && (
                <button type="button" aria-label="Download spritesheet" title="Download spritesheet (128×128 PNG)" onClick={onDownload} style={btnStyle(false)}>
                    <FaFileExport size={ICON_SIZE} color={BRAND} aria-hidden />
                </button>
            )}
        </div>
    );
}
