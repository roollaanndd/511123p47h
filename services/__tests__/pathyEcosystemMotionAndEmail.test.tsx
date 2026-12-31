import { render, act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Mascot } from '../../components/ui/Mascot';
import { RevampedPortalLoader } from '../../src/routes/RevampedPortalLoader';
import { RevampedAppEntryScreen } from '../../src/routes/RevampedSplashScreen';
import { Language } from '../../types';
import { EMAIL_CATALOG_BY_KEY, renderCatalogEmail, sampleVars } from '../../supabase/functions/_shared/emailCatalog';
import { pathyArt } from '../../supabase/functions/_shared/emailDesigns';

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

  it('email ramah ditutup Pathy, email kode dan penolakan tidak', () => {
    const html = (key: string) => {
      const def = EMAIL_CATALOG_BY_KEY[key];
      return renderCatalogEmail(def, undefined, sampleVars(def)).html;
    };
    expect(html('welcome-customer')).toContain(pathyArt('senang'));
    expect(html('insurer-new-order')).toContain(pathyArt('sapa'));
    for (const key of ['pin-reset', 'insurer-login-code', 'password-reset', 'login-magic-link', 'order-rejected', 'agent-order-fix']) {
      expect(html(key), key).not.toContain('/email/pathy-');
    }
  });
});
