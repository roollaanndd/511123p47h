// Component tests for key SurePath UI components.
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

// Mock Supabase for all component tests
vi.mock('../services/db', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(() => Promise.resolve({ data: { session: null } })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          order: vi.fn(() => ({ limit: vi.fn(() => Promise.resolve({ data: [], error: null })) })),
          single: vi.fn(() => Promise.resolve({ data: null, error: null })),
          maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
        })),
      })),
    })),
    channel: vi.fn(() => ({ on: vi.fn(() => ({ subscribe: vi.fn() })) })),
    removeChannel: vi.fn(),
    storage: { from: vi.fn(() => ({ getPublicUrl: vi.fn(() => ({ data: { publicUrl: '' } })) })) },
    rpc: vi.fn(() => Promise.resolve({ data: null, error: null })),
  },
  callGateway: vi.fn(async () => ({ data: null })),
}));

// ─── AppSelector ─────────────────────────────────────────────────────────────

import AppSelector from '../../components/AppSelector';

describe('AppSelector', () => {
  it('renders without crashing', () => {
    const { container } = render(
      <AppSelector user={{ name: 'Test', allowed_apps: ['CUSTOMER', 'AGENT'] }} onSelect={vi.fn()} onLogout={vi.fn()} />
    );
    expect(container).toBeDefined();
  });

  it('shows user greeting', () => {
    render(
      <AppSelector user={{ name: 'Roland', allowed_apps: ['CUSTOMER', 'AGENT'] }} onSelect={vi.fn()} onLogout={vi.fn()} />
    );
    expect(screen.getByText(/Roland/i)).toBeTruthy();
  });

  it('shows app cards for each allowed app', () => {
    render(
      <AppSelector user={{ name: 'Test', allowed_apps: ['CUSTOMER', 'AGENT', 'ADMIN', 'OPERATOR'] }} onSelect={vi.fn()} onLogout={vi.fn()} />
    );
    // Should show 3 app options
    expect(screen.getByText(/Customer App/i)).toBeTruthy();
    expect(screen.getByText(/Agent App/i)).toBeTruthy();
    expect(screen.getByText(/Admin CMS/i)).toBeTruthy();
    // Aplikasi Operator dilebur ke Admin: hibah lama tidak menampilkan kartu.
    expect(screen.queryByText(/Operator App/i)).toBeNull();
  });
});

// ─── OperatorLogin ───────────────────────────────────────────────────────────

import OperatorLogin from '../../components/operator/OperatorLogin';

describe('OperatorLogin', () => {
  it('renders login form', () => {
    const { container } = render(<OperatorLogin onLoginSuccess={vi.fn()} onBack={vi.fn()} />);
    expect(container).toBeDefined();
  });

  it('shows Operator Portal heading', () => {
    render(<OperatorLogin onLoginSuccess={vi.fn()} onBack={vi.fn()} />);
    // The screen carries both an "Operator Session" eyebrow and an "Operator
    // App" heading, so a bare getByText is ambiguous. Assert the heading.
    expect(screen.getByRole('heading', { name: /Operator/i })).toBeTruthy();
  });
});

// ─── InsurerLogin ────────────────────────────────────────────────────────────

import InsurerLogin from '../../components/insurer/InsurerLogin';

describe('InsurerLogin', () => {
  it('renders token entry form', () => {
    const { container } = render(<InsurerLogin onLoginSuccess={vi.fn()} onBack={vi.fn()} />);
    expect(container).toBeDefined();
  });

  it('shows Insurer Portal heading', () => {
    render(<InsurerLogin onLoginSuccess={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByRole('heading', { name: /Insurer/i })).toBeTruthy();
  });
});

// ─── UI Primitives ───────────────────────────────────────────────────────────

import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { AgentEmpty } from '../../components/agent/AgentArt';

describe('Button', () => {
  it('renders with text', () => {
    render(<Button>Click me</Button>);
    expect(screen.getByText('Click me')).toBeTruthy();
  });

  it('calls onClick when clicked', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Test</Button>);
    screen.getByText('Test').click();
    expect(onClick).toHaveBeenCalled();
  });
});

describe('Card', () => {
  it('renders children', () => {
    render(<Card>Card content</Card>);
    expect(screen.getByText('Card content')).toBeTruthy();
  });
});

// The app's empty state is AgentEmpty — used by the Agent, Operator and
// Insurer portals. The generic `ui/EmptyState` that this used to cover had no
// call sites anywhere and was removed rather than kept as a second option.
describe('AgentEmpty', () => {
  it('renders title and description', () => {
    render(<AgentEmpty title="No data" desc="Nothing here" />);
    expect(screen.getByText('No data')).toBeTruthy();
    expect(screen.getByText('Nothing here')).toBeTruthy();
  });

  it('renders without a description', () => {
    render(<AgentEmpty title="Belum ada polis" />);
    expect(screen.getByText('Belum ada polis')).toBeTruthy();
  });
});

// v2.21.0: shared branded empty state + Pathy mascot.
import { EmptyState } from '../../components/ui/EmptyState';
import { Mascot, MASCOT_POSES } from '../../components/ui/Mascot';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

describe('EmptyState + Mascot', () => {
  it('AgentEmpty shows the mascot by default, decorative to screen readers', () => {
    const { container } = render(<AgentEmpty title="Belum ada data" />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('/art/mascot/pathy-search.svg');
    expect(img?.getAttribute('alt')).toBe('');
  });

  it('EmptyState renders title, description, action and the chosen pose', () => {
    const { container } = render(
      <EmptyState title="Gagal memuat" description="Coba lagi" pose="oops" action={<button>Muat ulang</button>} />,
    );
    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.getByText('Gagal memuat')).toBeTruthy();
    expect(screen.getByText('Muat ulang')).toBeTruthy();
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/art/mascot/pathy-oops.svg');
  });

  it('a labelled mascot is exposed to assistive tech', () => {
    render(<Mascot pose="wave" label="Pathy menyapa" />);
    expect(screen.getByAltText('Pathy menyapa')).toBeTruthy();
  });

  it('every pose has its SVG on disk', () => {
    for (const pose of MASCOT_POSES) {
      expect(existsSync(join(__dirname, '../../public/art/mascot', `pathy-${pose}.svg`))).toBe(true);
    }
  });
});

describe('AgentOrderStatus status fallback', () => {
  it('known status keeps its label and icon', async () => {
    const { orderStatusView } = await import('../../components/agent/AgentOrderStatus');
    const v = orderStatusView('ISSUED');
    expect(v.id).not.toBe('ISSUED');
    expect(v.Icon).toBeTruthy();
  });
  it('unknown status does not crash and shows the raw status', async () => {
    const { orderStatusView } = await import('../../components/agent/AgentOrderStatus');
    const v = orderStatusView('SOME_NEW_STATUS');
    expect(v.id).toBe('SOME_NEW_STATUS');
    expect(v.color).toContain('bg-');
    expect(v.Icon).toBeTruthy();
  });
});
