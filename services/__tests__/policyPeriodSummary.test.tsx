import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import PolicyPeriodSummary from '../../components/shared/PolicyPeriodSummary';

describe('PolicyPeriodSummary', () => {
  it('menampilkan jadwal per tahun untuk polis 3 tahun', () => {
    render(<PolicyPeriodSummary start="2026-12-18" end="2029-12-18" sumInsured={300_000_000} />);
    expect(screen.getByText(/3 tahun · multi-tahun/)).toBeTruthy();
    expect(screen.getByText('Tahun 3')).toBeTruthy();
    expect(screen.getByText('Rp 243.000.000')).toBeTruthy();
  });

  it('periode kosong ditulis jelas', () => {
    render(<PolicyPeriodSummary start={null} end={null} />);
    expect(screen.getByText('Periode belum tercatat')).toBeTruthy();
  });
});
