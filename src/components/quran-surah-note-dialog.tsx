import { useTranslation } from 'react-i18next';
import { SURAH_NOTE_MAX_CHARS } from '@/lib/quran-notes';
import { NoteEditorDialog } from './quran-note-dialog';

export interface QuranSurahNoteDialogProps {
  open: boolean;
  surahName: string;
  note: string | null;
  loading?: boolean;
  loadError?: string | null;
  pending?: boolean;
  error?: string | null;
  onSave: (note: string) => void;
  onClear: () => void;
  onCancel: () => void;
}

/** Surah study-note editor with the 2,000-character limit. */
export function QuranSurahNoteDialog({
  open,
  surahName,
  note,
  loading = false,
  loadError = null,
  pending = false,
  error = null,
  onSave,
  onClear,
  onCancel,
}: QuranSurahNoteDialogProps) {
  const { t } = useTranslation();

  return (
    <NoteEditorDialog
      open={open}
      title={t('quran.notes.surahTitle', { surah: surahName })}
      description={t('quran.notes.surahDescription')}
      initialNote={note}
      maxLength={SURAH_NOTE_MAX_CHARS}
      loading={loading}
      loadError={loadError}
      pending={pending}
      error={error}
      testId="quran-surah-note-dialog"
      onSave={onSave}
      onClear={onClear}
      onCancel={onCancel}
    />
  );
}
