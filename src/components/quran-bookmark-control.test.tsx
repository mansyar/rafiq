// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import { QuranBookmarkControl } from './quran-bookmark-control';

beforeAll(async () => {
  await initI18n('en');
});

function renderControl(overrides: Partial<Parameters<typeof QuranBookmarkControl>[0]> = {}) {
  const onToggleBookmark = vi.fn();
  const onEditNote = vi.fn();
  render(
    <QuranBookmarkControl
      ayah={7}
      bookmarked={false}
      hasNote={false}
      onToggleBookmark={onToggleBookmark}
      onEditNote={onEditNote}
      {...overrides}
    />,
  );
  return { onToggleBookmark, onEditNote };
}

describe('QuranBookmarkControl', () => {
  it('gives both controls ayah-specific accessible names', () => {
    renderControl();

    const bookmark = screen.getByRole('button', { name: 'Bookmark ayah 7' });
    const note = screen.getByRole('button', { name: 'Add note for ayah 7' });
    expect(bookmark).toHaveAttribute('aria-pressed', 'false');
    expect(note).toBeInTheDocument();
    expect(bookmark).not.toBe(note);
  });

  it('reflects the bookmarked state and swaps to a remove action', () => {
    renderControl({ bookmarked: true });

    const bookmark = screen.getByRole('button', { name: 'Remove bookmark for ayah 7' });
    expect(bookmark).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows a visible, non-color note indicator when a note exists', () => {
    const { rerender } = render(
      <QuranBookmarkControl
        ayah={7}
        bookmarked
        hasNote={false}
        onToggleBookmark={() => undefined}
        onEditNote={() => undefined}
      />,
    );
    expect(screen.queryByText('Note')).not.toBeInTheDocument();

    rerender(
      <QuranBookmarkControl
        ayah={7}
        bookmarked
        hasNote
        onToggleBookmark={() => undefined}
        onEditNote={() => undefined}
      />,
    );
    expect(screen.getByText('Note')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit note for ayah 7' })).toBeInTheDocument();
  });

  it('activates from the keyboard through natively focusable buttons', () => {
    const { onEditNote } = renderControl();

    const note = screen.getByRole('button', { name: 'Add note for ayah 7' });
    note.focus();
    expect(note).toHaveFocus();
    fireEvent.click(note);
    expect(onEditNote).toHaveBeenCalledTimes(1);
  });

  it('wires both actions to their callbacks', () => {
    const { onToggleBookmark, onEditNote } = renderControl();

    fireEvent.click(screen.getByRole('button', { name: 'Bookmark ayah 7' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add note for ayah 7' }));

    expect(onToggleBookmark).toHaveBeenCalledTimes(1);
    expect(onEditNote).toHaveBeenCalledTimes(1);
  });

  it('disables both controls while a mutation is pending', () => {
    renderControl({ pending: true });

    expect(screen.getByRole('button', { name: 'Bookmark ayah 7' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add note for ayah 7' })).toBeDisabled();
  });
});
