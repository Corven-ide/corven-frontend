import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import AdminPage, { timeAgo } from './AdminPage';
import { ApiError } from '../lib/api-client';
import type { AdminStats } from '../features/admin/admin.api';

const { stats, login } = vi.hoisted(() => ({ stats: vi.fn(), login: vi.fn() }));
vi.mock('../features/admin/admin.api', async (orig) => ({
    ...(await orig<typeof import('../features/admin/admin.api')>()),
    adminApi: { stats, login },
}));

const SESSION = { token: 'admin-session', expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
const unlocked = () => sessionStorage.setItem('corven_admin_session', JSON.stringify(SESSION));

beforeEach(() => {
    sessionStorage.clear();
    stats.mockReset();
    login.mockReset();
});

const now = new Date().toISOString();
const data: AdminStats = {
    generatedAt: now,
    range: { days: 30, from: '2026-11-09T00:00:00.000Z' },
    totals: { accounts: 12, guests: 40, admins: 1, workspaces: 30, workspacesLive: 4, builds: 210, tests: 95, deploys: 17, fiberChannels: 6, fiberPayments: 3, apiTokensActive: 5 },
    period: {
        newAccounts: 3, newGuests: 9, newWorkspaces: 11, activeUsers: 7,
        builds: { total: 20, ok: 15, failed: 5, successRate: 0.75 },
        tests: { total: 0, ok: 0, failed: 0, successRate: null },
        deploys: { DEVNET: 4, TESTNET: 1 },
        fiberChannels: 2, fiberPayments: 1,
    },
    activeUsers: { day: 2, week: 5, month: 7 },
    daily: [
        { date: '2026-12-07', accounts: 1, guests: 2, workspaces: 3, builds: 4, tests: 0, deploys: 1, fiber: 0, activeUsers: 3 },
        { date: '2026-12-08', accounts: 2, guests: 0, workspaces: 1, builds: 6, tests: 0, deploys: 0, fiber: 2, activeUsers: 2 },
    ],
    accountsByProvider: { GUEST: 40, CKB_WALLET: 8, EMAIL: 4 },
    workspacesByStatus: { RUNNING: 4, STOPPED: 20, FAILED: 1 },
    workspacesByTemplate: [{ templateId: 'simple-udt', count: 9 }],
    containers: [{ type: 'IDE', status: 'RUNNING', count: 4 }],
    hosts: [{ id: 'h1', endpoint: 'unix:///var/run/docker.sock', status: 'ONLINE', draining: false, maxWorkspaces: 20, cpus: 4, memoryGb: 16, containersRunning: 9, lastSeenAt: now, lastError: null }],
    cohorts: [{ cohort: 'thika-2026', accounts: 2, workspaces: 3, builds: 8, deploys: 1 }],
    mcp: { tokensActive: 5, tokensRevoked: 2, tokensExpired: 0, usersWithTokens: 3, usedInRange: 4 },
    community: { posts: 6, byKind: { FEEDBACK: 4, NEWS: 2 }, byStatus: { OPEN: 6 }, comments: 10, votes: 22 },
    wallets: { byNetwork: { TESTNET: 8 }, transfers: 3, transfersInRange: 1 },
    connect: { apps: 1, users: 2, activeSessions: 1, signatures: 0, eventsInRange: {} },
    topUsers: [{ id: 'u1', name: 'Ada', contact: 'ada@example.com', authProvider: 'EMAIL', workspaces: 2, builds: 9, tests: 3, deploys: 1, fiber: 0, lastActiveAt: now }],
    failedWorkspaces: [{ id: 'w9', name: 'broken-ws', owner: 'Guest', error: 'image pull failed', at: now }],
    recent: [{ at: now, kind: 'BUILD', user: 'Ada', guest: false, workspace: 'token', exitCode: 1, txHash: null }],
};

function renderPage() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter>
                <AdminPage />
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

describe('AdminPage', () => {
    it('shows totals, period numbers, users and recent activity', async () => {
        unlocked();
        stats.mockResolvedValue(data);
        renderPage();

        expect(await screen.findByText('210')).toBeInTheDocument(); // all-time builds
        expect(screen.getByText('4 live now')).toBeInTheDocument();
        expect(screen.getByText('75% succeeded · 5 failed')).toBeInTheDocument();
        expect(screen.getByText('no runs')).toBeInTheDocument();
        expect(screen.getByText('4 devnet · 1 testnet')).toBeInTheDocument();
        expect(screen.getByText('ada@example.com')).toBeInTheDocument();
        expect(screen.getByText('image pull failed')).toBeInTheDocument();
        expect(screen.getByText('✕ exit 1')).toBeInTheDocument();
        expect(stats).toHaveBeenCalledWith(30, 'admin-session');
    });

    it('reloads for another time range', async () => {
        unlocked();
        stats.mockResolvedValue(data);
        renderPage();
        await screen.findByText('210');

        fireEvent.click(within(screen.getByRole('group', { name: 'Time range' })).getByText('7 days'));
        expect(stats).toHaveBeenLastCalledWith(7, 'admin-session');
    });

    it('asks for the password first and opens the dashboard with it', async () => {
        login.mockResolvedValue(SESSION);
        stats.mockResolvedValue(data);
        renderPage();

        expect(stats).not.toHaveBeenCalled();
        fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'the-password' } });
        fireEvent.click(screen.getByRole('button', { name: 'Open dashboard' }));

        expect(await screen.findByText('210')).toBeInTheDocument();
        expect(login).toHaveBeenCalledWith('the-password');
        expect(JSON.parse(sessionStorage.getItem('corven_admin_session')!).token).toBe('admin-session');
    });

    it('shows a wrong password and stays locked', async () => {
        login.mockRejectedValue(new ApiError('Wrong password.', 401));
        renderPage();
        fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'nope' } });
        fireEvent.click(screen.getByRole('button', { name: 'Open dashboard' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Wrong password.');
        expect(stats).not.toHaveBeenCalled();
    });

    it('locks again when the session has expired', async () => {
        unlocked();
        stats.mockRejectedValue(new ApiError('Admin session missing or expired.', 401));
        renderPage();
        expect(await screen.findByRole('button', { name: 'Open dashboard' })).toBeInTheDocument();
        await waitFor(() => expect(sessionStorage.getItem('corven_admin_session')).toBeNull());
    });

    it('Lock forgets the session', async () => {
        unlocked();
        stats.mockResolvedValue(data);
        renderPage();
        await screen.findByText('210');
        fireEvent.click(screen.getByRole('button', { name: 'Lock' }));
        expect(screen.getByRole('button', { name: 'Open dashboard' })).toBeInTheDocument();
        expect(sessionStorage.getItem('corven_admin_session')).toBeNull();
    });
});

describe('timeAgo', () => {
    it('reads naturally', () => {
        const now = Date.parse('2026-12-08T12:00:00Z');
        expect(timeAgo('2026-12-08T11:59:30Z', now)).toBe('just now');
        expect(timeAgo('2026-12-08T11:30:00Z', now)).toBe('30 min ago');
        expect(timeAgo('2026-12-08T02:00:00Z', now)).toBe('10 h ago');
        expect(timeAgo('2026-12-01T12:00:00Z', now)).toBe('7 days ago');
    });
});
