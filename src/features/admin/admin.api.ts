// src/features/admin/admin.api.ts
//
// Admin dashboard data (GET /api/admin/stats). Access is by the admin
// password only: POST /api/admin/login returns an 8-hour admin session
// token, kept in sessionStorage (this tab only) and sent as a Bearer token
// instead of the user's own session. The data is not anonymized.

import { apiClient } from '../../lib/api-client';

export const ADMIN_RANGES: Array<{ days: number; label: string }> = [
    { days: 1, label: '24 hours' },
    { days: 7, label: '7 days' },
    { days: 30, label: '30 days' },
    { days: 90, label: '90 days' },
    { days: 365, label: '1 year' },
    { days: 0, label: 'All time' },
];

export interface RunStats {
    total: number;
    ok: number;
    failed: number;
    successRate: number | null;
}

export interface DailyRow {
    date: string;
    accounts: number;
    guests: number;
    workspaces: number;
    builds: number;
    tests: number;
    deploys: number;
    fiber: number;
    activeUsers: number;
}

export interface AdminStats {
    generatedAt: string;
    range: { days: number; from: string | null };
    totals: {
        accounts: number;
        guests: number;
        admins: number;
        workspaces: number;
        workspacesLive: number;
        builds: number;
        tests: number;
        deploys: number;
        fiberChannels: number;
        fiberPayments: number;
        apiTokensActive: number;
    };
    period: {
        newAccounts: number;
        newGuests: number;
        newWorkspaces: number;
        activeUsers: number;
        builds: RunStats;
        tests: RunStats;
        deploys: Record<string, number>;
        fiberChannels: number;
        fiberPayments: number;
    };
    activeUsers: { day: number; week: number; month: number };
    daily: DailyRow[];
    accountsByProvider: Record<string, number>;
    workspacesByStatus: Record<string, number>;
    workspacesByTemplate: Array<{ templateId: string; count: number }>;
    containers: Array<{ type: string; status: string; count: number }>;
    hosts: Array<{
        id: string;
        endpoint: string;
        status: string;
        draining: boolean;
        maxWorkspaces: number;
        cpus: number | null;
        memoryGb: number | null;
        containersRunning: number | null;
        lastSeenAt: string | null;
        lastError: string | null;
    }>;
    cohorts: Array<{ cohort: string; accounts: number; workspaces: number; builds: number; deploys: number }>;
    mcp: { tokensActive: number; tokensRevoked: number; tokensExpired: number; usersWithTokens: number; usedInRange: number };
    community: { posts: number; byKind: Record<string, number>; byStatus: Record<string, number>; comments: number; votes: number };
    wallets: { byNetwork: Record<string, number>; transfers: number; transfersInRange: number };
    connect: { apps: number; users: number; activeSessions: number; signatures: number; eventsInRange: Record<string, number> };
    topUsers: Array<{
        id: string;
        name: string;
        contact: string | null;
        authProvider: string;
        workspaces: number;
        builds: number;
        tests: number;
        deploys: number;
        fiber: number;
        lastActiveAt: string | null;
    }>;
    failedWorkspaces: Array<{ id: string; name: string; owner: string; error: string | null; at: string }>;
    recent: Array<{
        at: string;
        kind: string;
        user: string;
        guest: boolean;
        workspace: string | null;
        exitCode: number | null;
        txHash: string | null;
    }>;
}

export const adminKeys = {
    stats: (days: number) => ['admin', 'stats', days] as const,
};

const SESSION_KEY = 'corven_admin_session';

export const adminSession = {
    get(): string | null {
        try {
            const raw = sessionStorage.getItem(SESSION_KEY);
            if (!raw) return null;
            const { token, expiresAt } = JSON.parse(raw) as { token: string; expiresAt: string };
            if (Date.parse(expiresAt) <= Date.now()) {
                sessionStorage.removeItem(SESSION_KEY);
                return null;
            }
            return token;
        } catch {
            return null;
        }
    },
    set(session: { token: string; expiresAt: string }): void {
        try {
            sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
        } catch {
            /* storage blocked: the session lasts until reload */
        }
    },
    clear(): void {
        try {
            sessionStorage.removeItem(SESSION_KEY);
        } catch {
            /* storage blocked */
        }
    },
};

export const adminApi = {
    login: (password: string) =>
        apiClient<{ token: string; expiresAt: string }>('/admin/login', {
            method: 'POST',
            authenticated: false,
            body: JSON.stringify({ password }),
        }),
    stats: (days: number, token: string) =>
        apiClient<AdminStats>(`/admin/stats?days=${days}`, {
            authenticated: false,
            headers: { Authorization: `Bearer ${token}` },
        }),
};
