import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import { ScoreEditor } from './ScoreEditor';

function viewOf(container: HTMLElement): EditorView {
    const dom = container.querySelector('.cm-editor') as HTMLElement;
    const view = EditorView.findFromDOM(dom);
    if (!view) throw new Error('no editor view');
    return view;
}

describe('ScoreEditor external value sync', () => {
    it('keeps the cursor in place when the value changes elsewhere (e.g. a trailing newline is added)', () => {
        const { container, rerender } = render(<ScoreEditor value={'K:C\nC D E F |]'} onChange={() => {}} />);
        const view = viewOf(container);
        view.dispatch({ selection: { anchor: 6 } }); // inside "C D E F"
        rerender(<ScoreEditor value={'K:C\nC D E F |]\n'} onChange={() => {}} />);
        expect(view.state.doc.toString()).toBe('K:C\nC D E F |]\n');
        expect(view.state.selection.main.head).toBe(6);
    });

    it('keeps a cursor at the end of the text before the appended newline', () => {
        const value = 'K:C\nC D |]';
        const { container, rerender } = render(<ScoreEditor value={value} onChange={() => {}} />);
        const view = viewOf(container);
        view.dispatch({ selection: { anchor: value.length } });
        rerender(<ScoreEditor value={value + '\n'} onChange={() => {}} />);
        expect(view.state.selection.main.head).toBe(value.length);
    });

    it('still applies arbitrary external replacements', () => {
        const { container, rerender } = render(<ScoreEditor value={'abc def'} onChange={() => {}} />);
        rerender(<ScoreEditor value={'xyz'} onChange={() => {}} />);
        expect(viewOf(container).state.doc.toString()).toBe('xyz');
        rerender(<ScoreEditor value={'xyz xyz'} onChange={() => {}} />);
        expect(viewOf(container).state.doc.toString()).toBe('xyz xyz');
    });
});
