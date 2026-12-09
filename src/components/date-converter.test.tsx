// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import { hijriFromGregorian, hijriToGregorian } from '@/lib/hijri';

vi.mock('@/lib/hijri', () => ({
  hijriFromGregorian: vi.fn(),
  hijriToGregorian: vi.fn(),
}));

import { DateConverter } from './date-converter';

beforeAll(async () => {
  await initI18n('en');
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(hijriFromGregorian).mockResolvedValue({ year: 1447, month: 9, day: 1 });
  vi.mocked(hijriToGregorian).mockResolvedValue({ year: 2026, month: 3, day: 10, weekday: 2 });
});

describe('DateConverter', () => {
  it('converts a Gregorian date to Hijri', async () => {
    render(<DateConverter />);
    fireEvent.change(screen.getByLabelText('Gregorian date'), {
      target: { value: '2026-09-18' },
    });
    expect(await screen.findByText(/Ramadan 1447/)).toBeInTheDocument();
    expect(hijriFromGregorian).toHaveBeenCalledWith(2026, 9, 18);
  });

  it('shows the error when the Gregorian conversion fails', async () => {
    vi.mocked(hijriFromGregorian).mockRejectedValue(new Error('out of range'));
    render(<DateConverter />);
    fireEvent.change(screen.getByLabelText('Gregorian date'), {
      target: { value: '2026-09-18' },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid date: out of range');
  });

  it('clears the Hijri result when the Gregorian date is emptied', async () => {
    render(<DateConverter />);
    const input = screen.getByLabelText('Gregorian date');
    fireEvent.change(input, { target: { value: '2026-09-18' } });
    expect(await screen.findByText(/Ramadan 1447/)).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '' } });
    await waitFor(() => expect(screen.queryByText(/Ramadan 1447/)).not.toBeInTheDocument());
  });

  it('converts a complete Hijri date to Gregorian', async () => {
    render(<DateConverter />);
    fireEvent.change(screen.getByLabelText('Hijri year'), { target: { value: '1447' } });
    fireEvent.change(screen.getByLabelText('Hijri month'), { target: { value: '9' } });
    fireEvent.change(screen.getByLabelText('Hijri day'), { target: { value: '1' } });
    expect(await screen.findByText(/10 Mar 2026/)).toBeInTheDocument();
    expect(hijriToGregorian).toHaveBeenCalledWith(1447, 9, 1);
  });

  it('shows the error when the Hijri conversion fails', async () => {
    vi.mocked(hijriToGregorian).mockRejectedValue(new Error('no such month'));
    render(<DateConverter />);
    fireEvent.change(screen.getByLabelText('Hijri year'), { target: { value: '1447' } });
    fireEvent.change(screen.getByLabelText('Hijri month'), { target: { value: '13' } });
    fireEvent.change(screen.getByLabelText('Hijri day'), { target: { value: '1' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid date: no such month');
  });

  it('clears the Gregorian result when a Hijri field is emptied', async () => {
    render(<DateConverter />);
    const year = screen.getByLabelText('Hijri year');
    fireEvent.change(year, { target: { value: '1447' } });
    fireEvent.change(screen.getByLabelText('Hijri month'), { target: { value: '9' } });
    fireEvent.change(screen.getByLabelText('Hijri day'), { target: { value: '1' } });
    expect(await screen.findByText(/10 Mar 2026/)).toBeInTheDocument();
    fireEvent.change(year, { target: { value: '' } });
    await waitFor(() => expect(screen.queryByText(/10 Mar 2026/)).not.toBeInTheDocument());
  });
});
