import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import insights from '@/messages/en/adminInsights.json';
import { ScoringRulesPanel } from '@/components/admin/scoring-rules-panel';
import { AdjustPointsDialog } from '@/components/admin/adjust-points-dialog';

const apiClient = vi.fn();
vi.mock('@/lib/api-client', () => ({ apiClient: (...a) => apiClient(...a) }));

const scoring = (over = {}) => ({
  version: null, effectiveFrom: null, savedBy: null, gamificationEnabled: true,
  locked: false, lockedBy: null, lockedAt: null,
  rules: [
    { key: 'course_completed', activity: 'Course completed', earnedBy: 'Finish a course', defaultPoints: 100, points: 100, enabled: true, pointsEditable: true },
    { key: 'journey_completed', activity: 'Path completed', earnedBy: 'Finish a path', defaultPoints: null, points: null, pointsLabel: 'set per path', enabled: true, pointsEditable: false },
  ],
  ...over,
});

const wrap = (ui) => render(<NextIntlClientProvider locale="en" messages={insights}>{ui}</NextIntlClientProvider>);

beforeEach(() => apiClient.mockReset());

describe('ScoringRulesPanel', () => {
  it('shows the rules, saves a changed value after the confirm sentence', async () => {
    apiClient.mockResolvedValueOnce({ scoring: scoring() });
    wrap(<ScoringRulesPanel />);
    const input = await screen.findByLabelText('Points for Course completed');
    expect(input).toHaveValue('100');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    fireEvent.change(input, { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Points already earned are not changed. New values apply from now on.')).toBeInTheDocument();

    apiClient.mockResolvedValueOnce({ scoring: scoring({ version: 1, rules: [{ ...scoring().rules[0], points: 120 }, scoring().rules[1]] }), changed: [{ key: 'course_completed' }], gamificationChanged: false });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.getByText('Scoring rules saved')).toBeInTheDocument());
    const put = apiClient.mock.calls[1];
    expect(put[0]).toBe('/api/admin/scoring/rules');
    expect(put[1].body.rules).toEqual([
      { key: 'course_completed', points: 120, enabled: true },
      { key: 'journey_completed', enabled: true },
    ]);
  });

  it('blocks an out-of-range value', async () => {
    apiClient.mockResolvedValueOnce({ scoring: scoring() });
    wrap(<ScoringRulesPanel />);
    const input = await screen.findByLabelText('Points for Course completed');
    fireEvent.change(input, { target: { value: '1001' } });
    expect(screen.getAllByText('Use 1000 or less').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('disables editing and offers Unlock when locked', async () => {
    apiClient.mockResolvedValueOnce({ scoring: scoring({ locked: true, lockedBy: { id: 1, name: 'Asha' }, lockedAt: '2026-12-07T10:00:00Z' }) });
    wrap(<ScoringRulesPanel />);
    expect(await screen.findByText('Scoring rules are locked')).toBeInTheDocument();
    expect(screen.getByLabelText('Points for Course completed')).toBeDisabled();
    expect(screen.getByRole('button', { name: /Unlock to edit/ })).toBeEnabled();
  });
});

describe('AdjustPointsDialog', () => {
  it('previews the new total and posts the adjustment', async () => {
    const onDone = vi.fn();
    apiClient.mockResolvedValueOnce({ adjustment: {}, total: 130 });
    wrap(<AdjustPointsDialog learner={{ id: 5, name: 'Ravi K' }} currentTotal={80} open onClose={() => {}} onDone={onDone} />);
    fireEvent.change(screen.getByLabelText('Points to add or remove'), { target: { value: '50' } });
    expect(screen.getByText('New total: 130 points')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Great mentoring' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save adjustment' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(apiClient).toHaveBeenCalledWith('/api/admin/scoring/adjustments', {
      method: 'POST', body: { userId: 5, mode: 'add', points: 50, reason: 'Great mentoring' },
    });
  });

  it('refuses a removal below zero without calling the API', async () => {
    wrap(<AdjustPointsDialog learner={{ id: 5, name: 'Ravi K' }} currentTotal={10} open onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Points to add or remove'), { target: { value: '-20' } });
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Correction' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save adjustment' }));
    expect(screen.getByText('This would take the total below 0')).toBeInTheDocument();
    expect(apiClient).not.toHaveBeenCalled();
  });
});
