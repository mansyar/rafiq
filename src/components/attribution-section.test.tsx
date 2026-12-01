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
    expect(text).toContain('Abdullah Yusuf Ali');
    expect(text).toContain('ClearQuran.com');
    expect(text).toContain('Ministry of Religious Affairs');
  });
});
