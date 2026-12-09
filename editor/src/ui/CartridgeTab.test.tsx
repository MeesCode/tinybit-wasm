import { describe, test, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CartridgeTab } from './CartridgeTab';
import { useSketchStore } from '../state/sketchStore';

beforeEach(() => useSketchStore.getState().reset());

describe('CartridgeTab', () => {
    test('typing the title writes to the sketch store', async () => {
        render(<CartridgeTab />);
        const input = screen.getByLabelText(/title/i);
        await userEvent.type(input, 'flappy');
        expect(useSketchStore.getState().title).toBe('flappy');
    });

    test('no longer has a spritesheet upload slot (it lives in the spritesheet tab)', () => {
        render(<CartridgeTab />);
        expect(screen.queryByTestId('sprite-input')).toBeNull();
        expect(screen.getByTestId('cover-input')).toBeTruthy();
    });
});
