// src/features/impact/impact.api.ts
// Public, anonymized usage stats (GET /api/public/stats). No sign-in.

import { apiClient } from '../../lib/api-client';

export interface ImpactFilters {
    from?: string;
    to?: string;
    cohort?: string;
}

export interface ImpactWorkspace {
    label: string;
    /** Workspace name: sample (demo) records only; null or absent for real usage. */
    name?: string | null;
    template: string;
    createdAt: string;
    builds: { runs: number; succeeded: number };
    tests: { runs: number; passed: number };
    devnetDeploys: number;
    testnetDeploys: { txHash: string; explorerUrl: string; at: string }[];
    /** Sample record, not real usage. Older APIs omit it. */
    demo?: boolean;
}

export interface ImpactAccount {
    label: string;
    type: 'guest' | 'user';
    signedUpAt: string;
    cohort: string | null;
    stillExists: boolean;
    /** Sample account, not real usage. Older APIs omit it. */
    demo?: boolean;
    workspaces: ImpactWorkspace[];
}

export interface ImpactStats {
    generatedAt: string;
    filters: { from: string | null; to: string | null; cohort: string | null };
    activityRecordedSince: string | null;
    totals: {
        accounts: number;
        guests: number;
        users: number;
        workspaces: number;
        accountsThatBuilt: number;
        accountsWithSuccessfulBuild: number;
        buildRuns: number;
        accountsThatRanTests: number;
        accountsWithPassingTests: number;
        testRuns: number;
        accountsDeployedDevnet: number;
        devnetDeploys: number;
        accountsDeployedTestnet: number;
        testnetDeploys: number;
        demoAccounts?: number;
        demoWorkspaces?: number;
    };
    cohorts: string[];
    accounts: ImpactAccount[];
    truncated: boolean;
}

export function impactQueryString(filters: ImpactFilters): string {
    const params = new URLSearchParams();
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
    if (filters.cohort) params.set('cohort', filters.cohort);
    const qs = params.toString();
    return qs ? `?${qs}` : '';
}

export const impactApi = {
    stats(filters: ImpactFilters): Promise<ImpactStats> {
        return apiClient<ImpactStats>(`/public/stats${impactQueryString(filters)}`, { authenticated: false });
    },
};
