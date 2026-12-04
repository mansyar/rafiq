// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import { QuranNoteDialog } from './quran-note-dialog';
import { QuranSurahNoteDialog } from './quran-surah-note-dialog';

beforeAll(async () => {
  await initI18n('en');
});

describe('QuranNoteDialog', () => {
  function open(initialNote: string | null = null) {
    const onSave = vi.fn();
    const onClear = vi.fn();
    const onCancel = vi.fn();
    render(
      <QuranNoteDialog
        open
        ayah={7}
        initialNote={initialNote}
        onSave={onSave}
        onClear={onClear}
        onCancel={onCancel}
      />,
    );
    return { onSave, onClear, onCancel };
  }

  it('is a labelled modal that takes focus and cancels on Escape', () => {
    const { onCancel } = open();
    const dialog = screen.getByRole('dialog', { name: 'Note for ayah 7' });
    const textarea = screen.getByRole('textbox', { name: 'Note for ayah 7' });

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(textarea).toHaveFocus();
    expect(textarea).toHaveAttribute('maxLength', '1000');
    expect(screen.getByText('0 / 500 characters')).toBeInTheDocument();

    fireEvent.keyDown(textarea, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('holds focus in the editor and swallows Tab while a save is pending', () => {
    const onCancel = vi.fn();
    render(
      <QuranNoteDialog
        open
        ayah={7}
        initialNote="Themes"
        pending
        onSave={vi.fn()}
        onClear={vi.fn()}
        onCancel={onCancel}
      />,
    );
    const textarea = screen.getByRole('textbox', { name: 'Note for ayah 7' });
    // The confirming controls are disabled while saving, so focus must stay put.
    expect(textarea).toHaveFocus();
    fireEvent.keyDown(textarea, { key: 'Tab' });
    expect(textarea).toHaveFocus();
    // Escape still cancels mid-save.
    fireEvent.keyDown(textarea, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('keeps Save disabled until the trimmed note changes', () => {
    const { onSave } = open();
    const textarea = screen.getByRole('textbox', { name: 'Note for ayah 7' });
    const save = screen.getByRole('button', { name: 'Save note' });
    expect(save).toBeDisabled();

    fireEvent.change(textarea, { target: { value: '   ' } });
    expect(save).toBeDisabled();

    fireEvent.change(textarea, { target: { value: '  A reflection  ' } });
    expect(save).toBeEnabled();
    expect(screen.getByText('16 / 500 characters')).toBeInTheDocument();

    fireEvent.click(save);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('passes the raw draft to Save', () => {
    const { onSave } = open();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '  keep spaces  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    expect(onSave).toHaveBeenCalledWith('  keep spaces  ');
  });

  it('counts astral characters as code points at the 500 limit', () => {
    const { onSave } = open();
    const textarea = screen.getByRole('textbox', { name: 'Note for ayah 7' });
    const astral = '🌙'.repeat(500);

    fireEvent.change(textarea, { target: { value: astral } });
    expect(screen.getByText('500 / 500 characters')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save note' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    expect(onSave).toHaveBeenCalledWith(astral);
  });

  it('only offers Clear when a stored note exists', () => {
    const { rerender } = render(
      <QuranNoteDialog
        open
        ayah={7}
        initialNote={null}
        onSave={() => undefined}
        onClear={() => undefined}
        onCancel={() => undefined}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Clear note' })).not.toBeInTheDocument();

    rerender(
      <QuranNoteDialog
        open
        ayah={7}
        initialNote="existing"
        onSave={() => undefined}
        onClear={() => undefined}
        onCancel={() => undefined}
      />,
    );
    expect(screen.getByRole('button', { name: 'Clear note' })).toBeEnabled();
  });

  it('calls onClear for a stored note and cancels on Cancel', () => {
    const { onClear, onCancel } = open('existing');
    fireEvent.click(screen.getByRole('button', { name: 'Clear note' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('renders mutation errors as alerts', () => {
    render(
      <QuranNoteDialog
        open
        ayah={7}
        initialNote={null}
        error="Couldn’t save: offline"
        onSave={() => undefined}
        onClear={() => undefined}
        onCancel={() => undefined}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t save: offline');
  });

  it('renders nothing when closed', () => {
    render(
      <QuranNoteDialog
        open={false}
        ayah={7}
        initialNote={null}
        onSave={() => undefined}
        onClear={() => undefined}
        onCancel={() => undefined}
      />,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('QuranSurahNoteDialog', () => {
  it('uses the 2,000-character limit and shows the loading state', () => {
    const { rerender } = render(
      <QuranSurahNoteDialog
        open
        surahName="Al-Fatihah"
        note={null}
        loading
        onSave={() => undefined}
        onClear={() => undefined}
        onCancel={() => undefined}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading note…');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    rerender(
      <QuranSurahNoteDialog
        open
        surahName="Al-Fatihah"
        note={null}
        onSave={() => undefined}
        onClear={() => undefined}
        onCancel={() => undefined}
      />,
    );
    const textarea = screen.getByRole('textbox', { name: 'Note for Al-Fatihah' });
    expect(textarea).toHaveAttribute('maxLength', '4000');
    expect(screen.getByText('0 / 2000 characters')).toBeInTheDocument();
  });

  it('renders query errors as alerts and hides the editor', () => {
    render(
      <QuranSurahNoteDialog
        open
        surahName="Al-Fatihah"
        note={null}
        loadError="Couldn’t load the note: offline"
        onSave={() => undefined}
        onClear={() => undefined}
        onCancel={() => undefined}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load the note: offline');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('seeds a note that arrives while the dialog is open and untouched', () => {
    const props = {
      open: true,
      surahName: 'Al-Fatihah',
      onSave: () => undefined,
      onClear: () => undefined,
      onCancel: () => undefined,
    };
    const { rerender } = render(<QuranSurahNoteDialog {...props} note={null} loading />);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    rerender(<QuranSurahNoteDialog {...props} note="Loaded note" />);
    expect(screen.getByRole('textbox', { name: 'Note for Al-Fatihah' })).toHaveValue('Loaded note');
  });

  it('does not replace typed text when a pending note resolves', () => {
    const props = {
      open: true,
      surahName: 'Al-Fatihah',
      onSave: () => undefined,
      onClear: () => undefined,
      onCancel: () => undefined,
    };
    const { rerender } = render(<QuranSurahNoteDialog {...props} note={null} />);
    const textarea = screen.getByRole('textbox', { name: 'Note for Al-Fatihah' });
    fireEvent.change(textarea, { target: { value: 'My reflection' } });

    rerender(<QuranSurahNoteDialog {...props} note="Stored later" />);
    expect(screen.getByRole('textbox', { name: 'Note for Al-Fatihah' })).toHaveValue(
      'My reflection',
    );
  });

  it('keeps focus inside the dialog when a loading note becomes ready', () => {
    const props = {
      open: true,
      surahName: 'Al-Fatihah',
      note: null,
      onSave: () => undefined,
      onClear: () => undefined,
      onCancel: () => undefined,
    };
    const { rerender } = render(<QuranSurahNoteDialog {...props} loading />);
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    cancel.focus();
    fireEvent.keyDown(cancel, { key: 'Tab' });
    expect(cancel).toHaveFocus();

    rerender(<QuranSurahNoteDialog {...props} />);
    const textarea = screen.getByRole('textbox', { name: 'Note for Al-Fatihah' });
    expect(screen.getByRole('dialog')).toContainElement(textarea);
    expect(textarea).toHaveFocus();
  });

  it('saves and clears with the same mutation surface', () => {
    const onSave = vi.fn();
    const onClear = vi.fn();
    render(
      <QuranSurahNoteDialog
        open
        surahName="Al-Fatihah"
        note="Themes"
        onSave={onSave}
        onClear={onClear}
        onCancel={() => undefined}
      />,
    );
    const textarea = screen.getByRole('textbox', { name: 'Note for Al-Fatihah' });
    expect(screen.getByRole('button', { name: 'Save note' })).toBeDisabled();
    expect(textarea).toHaveValue('Themes');

    fireEvent.change(textarea, { target: { value: 'Themes and mercy' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    expect(onSave).toHaveBeenCalledWith('Themes and mercy');

    fireEvent.click(screen.getByRole('button', { name: 'Clear note' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
