import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import ImpactPage from './ImpactPage';
import type { ImpactStats } from '../features/impact/impact.api';

const TX = '0x' + 'ab'.repeat(32);
const fmt = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

const stats = vi.hoisted(() => vi.fn());
vi.mock('../features/impact/impact.api', async (orig) => ({
    ...(await orig<typeof import('../features/impact/impact.api')>()),
    impactApi: { stats },
}));

const data: ImpactStats = {
    generatedAt: '2026-12-01T00:00:00.000Z',
    filters: { from: null, to: null, cohort: 'thika-2026' },
    activityRecordedSince: '2026-12-01T00:00:00.000Z',
    totals: {
        accounts: 2, guests: 1, users: 1, workspaces: 2,
        accountsThatBuilt: 1, accountsWithSuccessfulBuild: 1, buildRuns: 2,
        accountsThatRanTests: 1, accountsWithPassingTests: 0, testRuns: 1,
        accountsDeployedDevnet: 0, devnetDeploys: 0, accountsDeployedTestnet: 1, testnetDeploys: 1,
    },
    cohorts: ['thika-2026'],
    truncated: false,
    accounts: [
        {
            label: 'Guest a1b2c3', type: 'guest', signedUpAt: '2026-11-20T08:00:00.000Z', cohort: 'thika-2026', stillExists: false,
            workspaces: [{ label: 'Workspace 1', template: 'hello-world', createdAt: '2026-11-20T08:00:00.000Z', builds: { runs: 2, succeeded: 1 }, tests: { runs: 1, passed: 0 }, devnetDeploys: 0, testnetDeploys: [] }],
        },
        {
            label: 'User d4e5f6', type: 'user', signedUpAt: '2026-11-20T09:00:00.000Z', cohort: 'thika-2026', stillExists: true,
            workspaces: [{ label: 'Workspace 1', template: 'simple-udt', createdAt: '2026-11-20T09:00:00.000Z', builds: { runs: 0, succeeded: 0 }, tests: { runs: 0, passed: 0 }, devnetDeploys: 0, testnetDeploys: [{ txHash: TX, explorerUrl: `https://testnet.explorer.nervos.org/transaction/${TX}`, at: '2026-11-20T10:00:00.000Z' }] }],
        },
    ],
};

describe('ImpactPage', () => {
    it('loads stats for the URL filters and links testnet deploys to the explorer', async () => {
        stats.mockResolvedValue(data);

        render(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <MemoryRouter initialEntries={['/impact?cohort=thika-2026']}>
                    <ImpactPage />
                </MemoryRouter>
            </QueryClientProvider>,
        );

        expect(await screen.findByText('Guest a1b2c3')).toBeInTheDocument();
        expect(stats).toHaveBeenCalledWith({ from: undefined, to: undefined, cohort: 'thika-2026' });
        expect(screen.getByText('1 guest · 1 signed in')).toBeInTheDocument();
        expect(screen.getByText(/guest session expired/)).toBeInTheDocument();

        const links = screen.getAllByRole('link', { name: /0xabababab/ });
        expect(links[0]).toHaveAttribute('href', `https://testnet.explorer.nervos.org/transaction/${TX}`);
        expect(links[0]).toHaveAttribute('rel', expect.stringContaining('noopener'));
    });

    it('marks sample accounts with DEMO and says how many there are', async () => {
        stats.mockResolvedValue({
            ...data,
            totals: { ...data.totals, demoAccounts: 1, demoWorkspaces: 1 },
            accounts: [data.accounts[0], { ...data.accounts[1], demo: true, workspaces: data.accounts[1].workspaces.map((w) => ({ ...w, demo: true, name: 'token-vault' })) }],
        });

        render(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <MemoryRouter initialEntries={['/impact']}>
                    <ImpactPage />
                </MemoryRouter>
            </QueryClientProvider>,
        );

        expect(await screen.findByText(/1 sample account and 1 sample/)).toBeInTheDocument();
        // Notice + accounts table + testnet deployments table.
        expect(screen.getAllByText('DEMO')).toHaveLength(3);
        expect(screen.queryByText(/Manually added/)).not.toBeInTheDocument();
        // Sample workspaces show their name (accounts table + testnet table) and the created date.
        expect(screen.getAllByText('token-vault')).toHaveLength(2);
        expect(screen.getAllByText(fmt('2026-11-20T09:00:00.000Z')).length).toBeGreaterThan(0);
    });
});
