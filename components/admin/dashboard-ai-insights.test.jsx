import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import insights from '@/messages/en/adminInsights.json';
import { HealthLine } from '@/components/admin/dashboard-ai-insights';

let path = '/admin/dashboard';
vi.mock('next/navigation', () => ({ usePathname: () => path }));

const wrap = (score) => render(
  <NextIntlClientProvider locale="en" messages={insights}>
    <HealthLine health={{ score, dimensions: [] }} />
  </NextIntlClientProvider>,
);

describe('HealthLine', () => {
  it.each([[80, 'healthy'], [75, 'healthy'], [72, 'fair'], [50, 'fair'], [49, 'needs attention']])(
    'score %i reads %s and links to Analytics, with no chart',
    (score, word) => {
      const { container } = wrap(score);
      expect(screen.getByText(`Learning health ${score}, ${word}`)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'See Analytics' })).toHaveAttribute('href', '/admin/analytics#health-and-risk');
      expect(container.querySelector('.recharts-wrapper')).toBeNull();
    },
  );

  it('says "See the figures" on the Analytics page itself', () => {
    path = '/admin/analytics';
    wrap(72);
    expect(screen.getByRole('link', { name: 'See the figures' })).toHaveAttribute('href', '/admin/analytics#health-and-risk');
    path = '/admin/dashboard';
  });
});
