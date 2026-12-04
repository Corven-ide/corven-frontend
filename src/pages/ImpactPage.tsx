// src/pages/ImpactPage.tsx
//
// Public impact page (/impact): how many people used Corven, what they
// built, and which workspaces deployed to CKB testnet. Data is anonymized by
// the API: account labels are keyed hashes, and no names, emails, wallet
// addresses, workspace names or file contents are ever returned.
// Filters live in the URL so a single event can be shared, e.g.
// /impact?cohort=thika-2026 or /impact?from=2026-11-20&to=2026-11-20.

import { Fragment, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';

import { impactApi, type ImpactFilters, type ImpactStats } from '../features/impact/impact.api';

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const fmtDateTime = (iso: string) =>
    new Date(iso).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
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
                    {[...new Set([...cohorts, ...(filters.cohort ? [filters.cohort] : [])])].map((c) => (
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
    const t = stats.totals;
    const testnetRows = stats.accounts.flatMap((a) =>
        a.workspaces.flatMap((w) => w.testnetDeploys.map((d) => ({ account: a.label, workspace: w.label, demo: Boolean(w.demo), ...d }))),
    );
    const demoAccounts = t.demoAccounts ?? 0;
    const demoWorkspaces = t.demoWorkspaces ?? 0;

    return (
        <>
            {(demoAccounts > 0 || demoWorkspaces > 0) && (
                <div role="note" className="mt-6 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-[13px] text-amber-300">
                    <span className="font-semibold">Includes demo data.</span>{' '}
                    {demoAccounts} of {t.accounts} accounts and {demoWorkspaces} of {t.workspaces} workspaces are sample records, not real usage.
                    They are counted in the totals below and marked <DemoBadge /> in the tables.
                </div>
            )}

            <section className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="Accounts" value={t.accounts} detail={`${t.guests} guest · ${t.users} signed in${demoAccounts ? ` · ${demoAccounts} demo` : ''}`} />
                <Stat label="Workspaces" value={t.workspaces} detail={demoWorkspaces ? `${demoWorkspaces} demo` : undefined} />
                <Stat label="Accounts that built" value={t.accountsThatBuilt} detail={`${t.accountsWithSuccessfulBuild} with a successful build · ${t.buildRuns} runs`} />
                <Stat label="Accounts that ran tests" value={t.accountsThatRanTests} detail={`${t.accountsWithPassingTests} with passing tests · ${t.testRuns} runs`} />
                <Stat label="Deployed to devnet" value={t.accountsDeployedDevnet} detail={`${t.devnetDeploys} deploys`} />
                <Stat label="Deployed to testnet" value={t.accountsDeployedTestnet} detail={`${t.testnetDeploys} deploys`} />
            </section>

            <p className="mt-3 text-[12px] text-on-surface-variant">
                {stats.activityRecordedSince
                    ? `Build and test runs have been recorded since ${fmtDateTime(stats.activityRecordedSince)}; earlier runs were not stored and are not counted.`
                    : 'Build and test runs are not recorded yet; counts start once the first one happens.'}{' '}
                Devnet and testnet deploys come from deployment records. Updated {fmtDateTime(stats.generatedAt)}.
            </p>

            {testnetRows.length > 0 && (
                <section className="mt-10">
                    <h2 className="text-[16px] font-semibold">Testnet deployments</h2>
                    <div className="mt-3 overflow-x-auto rounded-xl border border-outline-variant/30">
                        <table className="w-full min-w-[560px] text-left text-[13px]">
                            <thead className="bg-surface-container text-[12px] text-on-surface-variant">
                                <tr>
                                    <th className="px-3 py-2 font-medium">When</th>
                                    <th className="px-3 py-2 font-medium">Account</th>
                                    <th className="px-3 py-2 font-medium">Workspace</th>
                                    <th className="px-3 py-2 font-medium">Transaction</th>
                                </tr>
                            </thead>
                            <tbody>
                                {testnetRows.map((r) => (
                                    <tr key={`${r.account}-${r.txHash}`} className="border-t border-outline-variant/20">
                                        <td className="px-3 py-2 text-on-surface-variant">{fmtDateTime(r.at)}</td>
                                        <td className="px-3 py-2 font-mono text-[12px]">{r.account}</td>
                                        <td className="px-3 py-2">{r.workspace}{r.demo && <> <DemoBadge /></>}</td>
                                        <td className="px-3 py-2">
                                            <TxLink hash={r.txHash} url={r.explorerUrl} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            <section className="mt-10">
                <h2 className="text-[16px] font-semibold">Accounts and workspaces</h2>
                {stats.truncated && (
                    <p className="mt-1 text-[12px] text-on-surface-variant">Showing the first {stats.accounts.length} accounts; totals include all of them.</p>
                )}
                {stats.accounts.length === 0 ? (
                    <p className="mt-3 text-[13px] text-on-surface-variant">No accounts match these filters.</p>
                ) : (
                    <div className="mt-3 overflow-x-auto rounded-xl border border-outline-variant/30">
                        <table className="w-full min-w-[760px] text-left text-[13px]">
                            <thead className="bg-surface-container text-[12px] text-on-surface-variant">
                                <tr>
                                    <th className="px-3 py-2 font-medium">Account</th>
                                    <th className="px-3 py-2 font-medium">Signed up</th>
                                    <th className="px-3 py-2 font-medium">Workspace</th>
                                    <th className="px-3 py-2 font-medium">Template</th>
                                    <th className="px-3 py-2 font-medium">Builds (ok / runs)</th>
                                    <th className="px-3 py-2 font-medium">Tests (passed / runs)</th>
                                    <th className="px-3 py-2 font-medium">Devnet</th>
                                    <th className="px-3 py-2 font-medium">Testnet</th>
                                </tr>
                            </thead>
                            <tbody>
                                {stats.accounts.map((a) => {
                                    const rows = a.workspaces.length > 0 ? a.workspaces : [null];
                                    return (
                                        <Fragment key={a.label}>
                                            {rows.map((w, i) => (
                                                <tr key={`${a.label}-${w?.label ?? 'none'}`} className={i === 0 ? 'border-t border-outline-variant/30' : ''}>
                                                    {i === 0 && (
                                                        <>
                                                            <td rowSpan={rows.length} className="px-3 py-2 align-top">
                                                                <div className="font-mono text-[12px]">{a.label}{a.demo && <> <DemoBadge /></>}</div>
                                                                <div className="mt-0.5 text-[11px] text-on-surface-variant">
                                                                    {a.cohort ? `${a.cohort} · ` : ''}
                                                                    {a.stillExists ? '' : 'guest session expired'}
                                                                </div>
                                                            </td>
                                                            <td rowSpan={rows.length} className="px-3 py-2 align-top text-on-surface-variant">{fmtDate(a.signedUpAt)}</td>
                                                        </>
                                                    )}
                                                    {w ? (
                                                        <>
                                                            <td className="px-3 py-2">{w.label}{w.demo && !a.demo && <> <DemoBadge /></>}</td>
                                                            <td className="px-3 py-2 font-mono text-[12px]">{w.template}</td>
                                                            <td className="px-3 py-2 tabular-nums">{w.builds.runs ? `${w.builds.succeeded} / ${w.builds.runs}` : '–'}</td>
                                                            <td className="px-3 py-2 tabular-nums">{w.tests.runs ? `${w.tests.passed} / ${w.tests.runs}` : '–'}</td>
                                                            <td className="px-3 py-2 tabular-nums">{w.devnetDeploys || '–'}</td>
                                                            <td className="px-3 py-2">
                                                                {w.testnetDeploys.length === 0
                                                                    ? '–'
                                                                    : w.testnetDeploys.map((d) => <TxLink key={d.txHash} hash={d.txHash} url={d.explorerUrl} />)}
                                                            </td>
                                                        </>
                                                    ) : (
                                                        <td colSpan={6} className="px-3 py-2 text-on-surface-variant">No workspaces</td>
                                                    )}
                                                </tr>
                                            ))}
                                        </Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </>
    );
}

function DemoBadge() {
    return (
        <span className="rounded border border-amber-500/50 bg-amber-500/15 px-1 py-px align-middle font-sans text-[10px] font-semibold tracking-wide text-amber-300">
            DEMO
        </span>
    );
}

function TxLink({ hash, url }: { hash: string; url: string }) {
    return (
        <a href={url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 font-mono text-[12px] text-primary hover:underline">
            {shortHash(hash)} <ExternalLink className="h-3 w-3" />
        </a>
    );
}
