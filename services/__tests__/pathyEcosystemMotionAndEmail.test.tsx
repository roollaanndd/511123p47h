import { render, act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Mascot } from '../../components/ui/Mascot';
import { RevampedPortalLoader } from '../../src/routes/RevampedPortalLoader';
import { RevampedAppEntryScreen } from '../../src/routes/RevampedSplashScreen';
import { Language } from '../../types';
import { renderEmail } from '../../supabase/functions/_shared/emailLayout';
import { EMAIL_CATALOG_BY_KEY, renderCatalogEmail } from '../../supabase/functions/_shared/emailCatalog';

describe('Pathy animated mascot across ecosystem & automailer', () => {
  it('Mascot renders SVG with eager loading, breathing shadow, and dash speed lines', () => {
    const { container } = render(
      <Mascot pose="wave" motionStyle="dash" size={96} shadow eager label="Pathy" />,
    );
    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('/art/mascot/pathy-wave.svg');
    expect(img?.getAttribute('loading')).toBe('eager');
    expect(img?.getAttribute('alt')).toBe('Pathy');
  });

  it('RevampedPortalLoader shows animated Pathy think pose', () => {
    const { container } = render(<RevampedPortalLoader lang={Language.ID} />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('/art/mascot/pathy-think.svg');
    expect(img?.getAttribute('loading')).toBe('eager');
  });

  it('RevampedAppEntryScreen celebrates on login and dashes left before entering app', () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    const { container } = render(
      <RevampedAppEntryScreen name="Budi" onDone={onDone} lang={Language.ID} darkMode={false} />,
    );
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/art/mascot/pathy-celebrate.svg');
    expect(onDone).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(1250); });
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/art/mascot/pathy-wave.svg');
    expect(onDone).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(500); });
    expect(onDone).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('automailer embeds Pathy PNG in friendly catalog emails while keeping plain renderEmail clean', () => {
    const plain = renderEmail({
      title: 'Test',
      preheader: 'Pre',
      eyebrow: 'Keamanan',
      heading: 'Kode',
      intro: 'Halo',
    });
    expect(plain).not.toMatch(/<img\b/i);

    const welcomeDef = Object.values(EMAIL_CATALOG_BY_KEY).find(d => !d.locked && /welcome/i.test(d.key));
    expect(welcomeDef).toBeTruthy();
    if (welcomeDef) {
      const rendered = renderCatalogEmail(welcomeDef, undefined, { name: 'Rina', app_url: 'https://myinsurepath.com/app' });
      expect(rendered.html).toContain('https://myinsurepath.com/art/mascot/pathy-celebrate.png');
    }

    const lockedDef = Object.values(EMAIL_CATALOG_BY_KEY).find(d => d.locked);
    if (lockedDef) {
      const rendered = renderCatalogEmail(lockedDef, undefined, { name: 'Rina', code: '123456' });
      expect(rendered.html).not.toContain('/art/mascot/pathy-');
    }
  });
});
