// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { initI18n } from '@/i18n';
import { ShortcutSheet } from './shortcut-sheet';

beforeAll(async () => {
  await initI18n('en');
});

const KEYS = [
  'Open command palette',
  'Show keyboard shortcuts',
  'Move between results',
  'Jump to the first or last result',
  'Run the selected command',
  'Close a dialog',
];

const BINDINGS = ['Cmd/Ctrl+K', '?', 'ArrowUp / ArrowDown', 'Home / End', 'Enter', 'Escape'];

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Opener
      </button>
      <ShortcutSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

describe('ShortcutSheet', () => {
  it('lists all six translated bindings inside an accessible dialog', () => {
    render(<ShortcutSheet open onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleName('Keyboard shortcuts');
    for (const label of [...KEYS, ...BINDINGS]) {
      expect(within(dialog).getByText(label)).toBeTruthy();
    }
  });

  it('focuses the close button, contains Tab, and restores focus on Escape', () => {
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Opener' });
    // fireEvent.click does not move focus, so do it explicitly like a real click.
    opener.focus();
    fireEvent.click(opener);

    const dialog = screen.getByRole('dialog');
    const close = within(dialog).getByRole('button', { name: 'Close' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, { key: 'Tab' });
    expect(close).toHaveFocus();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
  });

  it('calls onClose when the close button is clicked', () => {
    const onClose = vi.fn();
    render(<ShortcutSheet open onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
