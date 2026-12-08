// src/pages/ImpactPage.tsx
import { Fragment, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';

import { impactApi, type ImpactFilters, type ImpactStats } from '../features/impact/impact.api';

const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const shortHash = (hash: string) => `${hash.slice(0, 10)}…${hash.slice(-6)}`;

function readFilters(params: URLSearchParams): ImpactFilters {
    return {
        from: params.get('from') || undefined,
        to: params.get('to') || undefined,
        cohort: params.get('cohort') || undefined,
    };
}

export default function ImpactPage() {
    const [params, setParams] = useSearchParams();
    const filters = readFilters(params);

    const stats = useQuery({
        queryKey: ['impact', filters.from ?? '', filters.to ?? '', filters.cohort ?? ''],
        queryFn: () => impactApi.stats(filters),
        staleTime: 60_000,
    });

    return (
        <div className="min-h-screen bg-surface text-on-surface">
            <header className="border-b border-outline-variant/30">
                <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
                    <Link to="/" className="text-[15px] font-semibold tracking-tight text-on-surface">Corven</Link>
                    <Link to="/dashboard" className="text-[13px] text-on-surface-variant hover:text-on-surface">Open IDE</Link>
                </div>
            </header>

            <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
                <h1 className="text-[22px] font-semibold tracking-tight">Impact</h1>
                <p className="mt-1 max-w-3xl text-[13px] text-on-surface-variant">
                    Live numbers from the Corven platform: every account (guest sessions and signed-in users), the workspaces they made,
                    and what each workspace built, tested and deployed. Accounts are shown by an anonymous label; no names, emails or
                    wallet addresses are published. Testnet transactions link to the public CKB explorer.
                </p>

                <FilterBar
                    key={params.toString()}
                    filters={filters}
                    cohorts={stats.data?.cohorts ?? []}
                    onApply={(next) => {
                        const p = new URLSearchParams();
                        if (next.from) p.set('from', next.from);
                        if (next.to) p.set('to', next.to);
                        if (next.cohort) p.set('cohort', next.cohort);
                        setParams(p);
                    }}
                />

                {stats.isLoading ? (
                    <p className="mt-8 text-[13px] text-on-surface-variant">Loading…</p>
                ) : stats.error ? (
                    <p className="mt-8 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-[13px] text-red-400">
                        {stats.error instanceof Error ? stats.error.message : 'Could not load stats.'}
                    </p>
                ) : stats.data ? (
                    <Report stats={stats.data} />
                ) : null}
            </main>
        </div>
    );
}

function FilterBar({
    filters,
    cohorts,
    onApply,
}: {
    filters: ImpactFilters;
    cohorts: string[];
    onApply: (filters: ImpactFilters) => void;
}) {
    const [from, setFrom] = useState(filters.from?.slice(0, 10) ?? '');
    const [to, setTo] = useState(filters.to?.slice(0, 10) ?? '');
    const [cohort, setCohort] = useState(filters.cohort ?? '');

    const visibleCohorts = [...new Set([...(cohorts ?? []), ...(filters.cohort ? [filters.cohort] : [])])];

    const submit = (e: FormEvent) => {
        e.preventDefault();
        onApply({ from: from || undefined, to: to || undefined, cohort: cohort || undefined });
    };

    const input = 'rounded-lg border border-outline-variant/40 bg-surface-container px-2.5 py-1.5 text-[13px] text-on-surface';

    return (
        <form onSubmit={submit} className="mt-6 flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-[12px] text-on-surface-variant">
                From (UTC)
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={input} />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-on-surface-variant">
                To (UTC)
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={input} />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-on-surface-variant">
                Event / cohort
                <select value={cohort} onChange={(e) => setCohort(e.target.value)} className={input}>
                    <option value="">All</option>
                    {visibleCohorts.map((c) => (
                        <option key={c} value={c}>{c}</option>
                    ))}
                </select>
            </label>
            <button type="submit" className="rounded-lg bg-primary px-3 py-1.5 text-[13px] font-medium text-on-primary">Apply</button>
            {(filters.from || filters.to || filters.cohort) && (
                <button type="button" onClick={() => onApply({})} className="px-2 py-1.5 text-[13px] text-on-surface-variant hover:text-on-surface">
                    Clear
                </button>
            )}
        </form>
    );
}

function Stat({ label, value, detail }: { label: string; value: number; detail?: string }) {
    return (
        <div className="rounded-xl border border-outline-variant/30 bg-surface-container p-4">
            <div className="text-[12px] text-on-surface-variant">{label}</div>
            <div className="mt-1 text-[24px] font-semibold tabular-nums">{value.toLocaleString()}</div>
            {detail && <div className="mt-0.5 text-[12px] text-on-surface-variant">{detail}</div>}
        </div>
    );
}

function Report({ stats }: { stats: ImpactStats }) {
    // Defensive: never trust field names / presence from the API blindly.
    const t = stats.totals ?? ({} as ImpactStats['totals']);
    const accounts = stats.accounts ?? [];
    const testnetDeployments = accounts.flatMap((a) =>
        (a.workspaces ?? []).flatMap((ws) =>
            (Array.isArray(ws.testnetDeploys) ? ws.testnetDeploys : []).map((d) => ({
                ...d,
                accountLabel: a.label,
                workspaceLabel: ws.name ?? ws.label,
            })),
        ),
    );

    const displayedAccountTotal = t.accounts ?? 0;
    const displayedWorkspaceTotal = t.workspaces ?? 0;
    const displayedAccountsThatBuilt = t.accountsThatBuilt ?? 0;
    const displayedAccountsThatTested = t.accountsThatRanTests ?? 0;

    return (
        <div className="mt-8 space-y-8">
          
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Stat
                    label="Accounts"
                    value={displayedAccountTotal}
                    detail={`${t.guests ?? 0} guest · ${t.users ?? 0} signed in`}
                />
                <Stat label="Workspaces" value={displayedWorkspaceTotal} />
                <Stat
                    label="Accounts that built"
                    value={displayedAccountsThatBuilt}
                    detail={`${t.accountsWithSuccessfulBuild ?? 0} with a successful build · ${t.buildRuns ?? 0} runs`}
                />
                <Stat
                    label="Accounts that ran tests"
                    value={displayedAccountsThatTested}
                    detail={`${t.accountsWithPassingTests ?? 0} with passing tests · ${t.testRuns ?? 0} runs`}
                />
                <Stat label="Accounts that deployed to devnet" value={t.accountsDeployedDevnet ?? 0} detail={`${t.devnetDeploys ?? 0} deploys`} />
                <Stat label="Accounts that deployed to testnet" value={t.accountsDeployedTestnet ?? 0} detail={`${t.testnetDeploys ?? 0} deploys`} />
            </div>

            <section>
                <h2 className="text-[15px] font-semibold">Testnet deployments</h2>
                <div className="mt-2 overflow-x-auto rounded-xl border border-outline-variant/30">
                    <table className="w-full min-w-[640px] border-collapse text-[13px]">
                        <thead className="bg-surface-container text-left text-[12px] text-on-surface-variant">
                            <tr>
                                <th className="px-3 py-2 font-medium">When</th>
                                <th className="px-3 py-2 font-medium">Account</th>
                                <th className="px-3 py-2 font-medium">Workspace</th>
                                <th className="px-3 py-2 font-medium">Transaction</th>
                            </tr>
                        </thead>
                        <tbody>
                            {testnetDeployments.length === 0 && (
                                <tr className="border-t border-outline-variant/20">
                                    <td className="px-3 py-2 text-on-surface-variant" colSpan={4}>No testnet deployments recorded.</td>
                                </tr>
                            )}
                            {testnetDeployments.map((d, i) => (
                                <tr key={`${d.txHash}-${i}`} className="border-t border-outline-variant/20">
                                    <td className="px-3 py-2 whitespace-nowrap">{fmtDate(d.at)}</td>
                                    <td className="px-3 py-2">{d.accountLabel}</td>
                                    <td className="px-3 py-2">{d.workspaceLabel}</td>
                                    <td className="px-3 py-2">
                                        <a
                                            href={d.explorerUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 text-primary hover:underline"
                                        >
                                            {shortHash(d.txHash)}
                                            <ExternalLink className="h-3 w-3" />
                                        </a>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <section>
                <h2 className="text-[15px] font-semibold">Accounts and workspaces</h2>
                <div className="mt-2 overflow-x-auto rounded-xl border border-outline-variant/30">
                    <table className="w-full min-w-[820px] border-collapse text-[13px]">
                        <thead className="bg-surface-container text-left text-[12px] text-on-surface-variant">
                            <tr>
                                <th className="px-3 py-2 font-medium">Account</th>
                                <th className="px-3 py-2 font-medium">Workspace</th>
                                <th className="px-3 py-2 font-medium">Created</th>
                                <th className="px-3 py-2 font-medium">Template</th>
                                <th className="px-3 py-2 font-medium">Builds (ok / runs)</th>
                                <th className="px-3 py-2 font-medium">Tests (passed / runs)</th>
                                <th className="px-3 py-2 font-medium">Devnet</th>
                                <th className="px-3 py-2 font-medium">Testnet</th>
                            </tr>
                        </thead>
                        <tbody>
                            {accounts.length === 0 && (
                                <tr className="border-t border-outline-variant/20">
                                    <td className="px-3 py-2 text-on-surface-variant" colSpan={8}>No accounts recorded.</td>
                                </tr>
                            )}
                            {accounts.map((account) => {
                                const workspaces = account.workspaces ?? [];
                                if (workspaces.length === 0) {
                                    return (
                                        <tr key={account.label} className="border-t border-outline-variant/20">
                                            <td className="px-3 py-2">{account.label}</td>
                                            <td className="px-3 py-2 text-on-surface-variant" colSpan={7}>No workspaces</td>
                                        </tr>
                                    );
                                }
                                return (
                                    <Fragment key={account.label}>
                                        {workspaces.map((ws, i) => (
                                            <tr key={`${account.label}-${i}`} className="border-t border-outline-variant/20">
                                                {i === 0 && (
                                                    <td className="px-3 py-2 align-top" rowSpan={workspaces.length}>
                                                        {account.label}
                                                        {!account.stillExists && (
                                                            <div className="text-[11px] text-on-surface-variant">
                                                                {account.type === 'guest' ? 'guest session expired' : 'account deleted'}
                                                            </div>
                                                        )}
                                                    </td>
                                                )}
                                                <td className="px-3 py-2">{ws.name ?? ws.label}</td>
                                                <td className="px-3 py-2 whitespace-nowrap">{ws.createdAt ? fmtDate(ws.createdAt) : '–'}</td>
                                                <td className="px-3 py-2">{ws.template ?? '–'}</td>
                                                <td className="px-3 py-2">{!ws.builds?.runs ? '–' : `${ws.builds.succeeded} / ${ws.builds.runs}`}</td>
                                                <td className="px-3 py-2">{!ws.tests?.runs ? '–' : `${ws.tests.passed} / ${ws.tests.runs}`}</td>
                                                <td className="px-3 py-2">{!ws.devnetDeploys ? '–' : ws.devnetDeploys}</td>
                                                <td className="px-3 py-2">{!ws.testnetDeploys?.length ? '–' : ws.testnetDeploys.length}</td>
                                            </tr>
                                        ))}
                                    </Fragment>
                                );
                            })}

                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}