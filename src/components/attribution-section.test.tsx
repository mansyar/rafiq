// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import { initI18n } from '@/i18n';
import { AttributionSection } from './attribution-section';

beforeAll(async () => {
  await initI18n();
});

describe('AttributionSection', () => {
  it('ships the canonical credits for every Quran edition and bundled asset', () => {
    render(<AttributionSection />);

    const text = screen.getByTestId('attribution-text').textContent ?? '';
    expect(text).toContain('Tanzil Project');
    expect(text).toContain('https://tanzil.net');
    expect(text).toContain('Rowwad Translation Center');
    expect(text).toContain('QuranEnc.com');
    expect(text).toContain('Talal Itani, ClearQuran.com');
    expect(text).toContain('Ministry of Religious Affairs');
    expect(text).toContain('version 1.0.19');
    expect(text).toContain('version 1.0.1');
  });
});
