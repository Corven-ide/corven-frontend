// src/pages/AdminPage.tsx
//
// Admin dashboard: everything that happens on Corven. Opened with the admin
// password only (no Corven sign-in). The password is exchanged for an 8-hour
// admin session kept in this tab (sessionStorage); see admin.api.ts.

import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { ApiError } from '../lib/api-client';
import {
    ADMIN_RANGES,
    adminApi,
    adminKeys,
    adminSession,
    type AdminStats,
    type DailyRow,
    type RunStats,
} from '../features/admin/admin.api';

const REFRESH_MS = 60_000;

export default function AdminPage() {
    const [token, setToken] = useState(() => adminSession.get());
    const queryClient = useQueryClient();

    const lock = () => {
        adminSession.clear();
        queryClient.removeQueries({ queryKey: ['admin'] });
        setToken(null);
    };

    return (
        <div className="min-h-screen bg-surface text-on-surface">
            <header className="border-b border-outline-variant/30">
                <div className="mx-auto flex w-full max-w-[1400px] items-center justify-between px-4 py-4 sm:px-6">
                    <Link to="/" className="text-[15px] font-semibold tracking-tight text-on-surface">Corven</Link>
                    {token && (
                        <button type="button" onClick={lock} className="text-[13px] text-on-surface-variant hover:text-on-surface">
                            Lock
                        </button>
                    )}
                </div>
            </header>
            {token ? <AdminDashboard token={token} onExpired={lock} /> : <PasswordGate onUnlock={setToken} />}
        </div>
    );
}

function PasswordGate({ onUnlock }: { onUnlock: (token: string) => void }) {
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!password || busy) return;
        setBusy(true);
        setError(null);
        try {
            const session = await adminApi.login(password);
            adminSession.set(session);
            onUnlock(session.token);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not sign in.');
        } finally {
            setPassword('');
            setBusy(false);
        }
    };

    return (
        <main className="mx-auto flex w-full max-w-sm flex-col px-4 py-20">
            <h1 className="text-[22px] font-semibold tracking-tight">Admin</h1>
            <p className="mt-1 text-[13px] text-on-surface-variant">Enter the admin password to see Corven's statistics.</p>
            <form onSubmit={submit} className="mt-6 flex flex-col gap-3">
                <label className="flex flex-col gap-1.5 text-[12px] text-on-surface-variant">
                    Password
                    <input
                        type="password"
                        autoComplete="current-password"
                        autoFocus
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="rounded-lg border border-outline-variant/50 bg-surface-container-lowest px-3 py-2 text-[14px] text-on-surface outline-none focus:border-primary"
                    />
                </label>
                {error && <p role="alert" className="text-[13px] text-error">{error}</p>}
                <button
                    type="submit"
                    disabled={!password || busy}
                    className="rounded-lg bg-primary px-3 py-2 text-[13px] font-medium text-on-primary disabled:opacity-50"
                >
                    {busy ? 'Checking…' : 'Open dashboard'}
                </button>
            </form>
        </main>
    );
}

function AdminDashboard({ token, onExpired }: { token: string; onExpired: () => void }) {
    const [days, setDays] = useState(30);
    const stats = useQuery({
        queryKey: adminKeys.stats(days),
        queryFn: async () => {
            try {
                return await adminApi.stats(days, token);
            } catch (error) {
                // Expired session or changed password: back to the password screen.
                if (error instanceof ApiError && error.status === 401) onExpired();
                throw error;
            }
        },
        refetchInterval: REFRESH_MS,
        retry: (count, error) => !(error instanceof ApiError && [401, 503].includes(error.status)) && count < 2,
    });

    const data = stats.data;
    const rangeLabel = ADMIN_RANGES.find((r) => r.days === days)?.label ?? '';

    return (
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-[22px] font-semibold tracking-tight">Admin</h1>
                    <p className="mt-1 text-[13px] text-on-surface-variant">
                        Everything happening on Corven. Sample (demo) records are left out.
                        {data && <> Updated {timeAgo(data.generatedAt)}, refreshes every minute.</>}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <div role="group" aria-label="Time range" className="flex rounded-lg border border-outline-variant/40 p-0.5">
                        {ADMIN_RANGES.map((r) => (
                            <button
                                key={r.days}
                                type="button"
                                aria-pressed={r.days === days}
                                onClick={() => setDays(r.days)}
                                className={`rounded-md px-2.5 py-1 text-[12px] transition-colors ${
                                    r.days === days ? 'bg-surface-container-high text-on-surface' : 'text-on-surface-variant hover:text-on-surface'
                                }`}
                            >
                                {r.label}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        onClick={() => void stats.refetch()}
                        disabled={stats.isFetching}
                        className="rounded-lg border border-outline-variant/40 px-2.5 py-1.5 text-[12px] text-on-surface-variant hover:text-on-surface disabled:opacity-50"
                    >
                        {stats.isFetching ? 'Refreshing…' : 'Refresh'}
                    </button>
                </div>
            </div>

            {stats.isError ? (
                <Notice>Couldn't load the statistics: {(stats.error as Error).message}</Notice>
            ) : !data ? (
                <Notice>Loading…</Notice>
            ) : (
                <Dashboard data={data} rangeLabel={rangeLabel} />
            )}
        </main>
    );
}

function Dashboard({ data, rangeLabel }: { data: AdminStats; rangeLabel: string }) {
    const t = data.totals;
    const p = data.period;
    const deploysInRange = Object.values(p.deploys).reduce((a, b) => a + b, 0);

    return (
        <>
            <SectionTitle>All time</SectionTitle>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
                <Tile label="Accounts" value={t.accounts} sub="signed in" />
                <Tile label="Guest sessions" value={t.guests} />
                <Tile label="Workspaces" value={t.workspaces} sub={`${t.workspacesLive} live now`} />
                <Tile label="Builds" value={t.builds} />
                <Tile label="Tests" value={t.tests} />
                <Tile label="Deployments" value={t.deploys} />
                <Tile label="Fiber payments" value={t.fiberPayments} sub={`${t.fiberChannels} channels`} />
                <Tile label="MCP tokens" value={t.apiTokensActive} sub="active" />
            </div>

            <SectionTitle>Last {rangeLabel.toLowerCase()}</SectionTitle>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
                <Tile label="New accounts" value={p.newAccounts} />
                <Tile label="New guests" value={p.newGuests} />
                <Tile label="Active users" value={p.activeUsers} sub={`${data.activeUsers.day} today · ${data.activeUsers.week} this week`} />
                <Tile label="New workspaces" value={p.newWorkspaces} />
                <RunTile label="Builds" stats={p.builds} verb="succeeded" />
                <RunTile label="Tests" stats={p.tests} verb="passed" />
                <Tile label="Deployments" value={deploysInRange} sub={formatCounts(p.deploys) || 'none'} />
                <Tile label="Fiber" value={p.fiberPayments} sub={`payments · ${p.fiberChannels} channels`} />
            </div>

            <SectionTitle>Per day (UTC)</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <DailyChart title="Active users" rows={data.daily} field="activeUsers" summary="peak" />
                <DailyChart title="New accounts" rows={data.daily} field="accounts" />
                <DailyChart title="New guests" rows={data.daily} field="guests" />
                <DailyChart title="Workspaces created" rows={data.daily} field="workspaces" />
                <DailyChart title="Builds" rows={data.daily} field="builds" />
                <DailyChart title="Tests" rows={data.daily} field="tests" />
                <DailyChart title="Deployments" rows={data.daily} field="deploys" />
                <DailyChart title="Fiber channels and payments" rows={data.daily} field="fiber" />
            </div>

            <SectionTitle>Users</SectionTitle>
            <div className="grid gap-3 xl:grid-cols-3">
                <Card title={`Most active users (${rangeLabel.toLowerCase()})`} className="xl:col-span-2">
                    <Table
                        head={['User', 'Sign-in', 'Workspaces', 'Builds', 'Tests', 'Deploys', 'Fiber', 'Last active']}
                        rows={data.topUsers.map((u) => [
                            <span key="n">
                                <span className="text-on-surface">{u.name}</span>
                                {u.contact && <span className="block text-[11px] text-on-surface-variant">{u.contact}</span>}
                            </span>,
                            provider(u.authProvider),
                            u.workspaces,
                            u.builds,
                            u.tests,
                            u.deploys,
                            u.fiber,
                            u.lastActiveAt ? timeAgo(u.lastActiveAt) : '—',
                        ])}
                        empty="No activity in this range."
                    />
                </Card>
                <div className="grid gap-3">
                    <Card title="Accounts by sign-in method">
                        <Breakdown counts={data.accountsByProvider} label={provider} />
                    </Card>
                    <Card title={`Events and cohorts (${rangeLabel.toLowerCase()})`}>
                        <Table
                            head={['Cohort', 'Accounts', 'Workspaces', 'Builds', 'Deploys']}
                            rows={data.cohorts.map((c) => [c.cohort, c.accounts, c.workspaces, c.builds, c.deploys])}
                            empty="No cohort sign-ups in this range."
                        />
                    </Card>
                </div>
            </div>

            <SectionTitle>Workspaces and infrastructure</SectionTitle>
            <div className="grid gap-3 lg:grid-cols-3">
                <Card title="Workspaces by status">
                    <Breakdown counts={data.workspacesByStatus} label={titleCase} />
                </Card>
                <Card title="Templates (existing workspaces)">
                    <Breakdown counts={Object.fromEntries(data.workspacesByTemplate.map((t) => [t.templateId, t.count]))} />
                </Card>
                <Card title="Containers">
                    <Table
                        head={['Type', 'Status', 'Count']}
                        rows={data.containers.map((c) => [titleCase(c.type), titleCase(c.status), c.count])}
                        empty="No containers."
                    />
                </Card>
                <Card title="Hosts" className="lg:col-span-3">
                    <Table
                        head={['Host', 'Status', 'Containers running', 'Capacity', 'CPU / memory', 'Last seen', 'Last error']}
                        rows={data.hosts.map((h) => [
                            <span key="e" className="font-mono text-[12px]">{h.endpoint}</span>,
                            <HostStatus key="s" status={h.status} draining={h.draining} />,
                            h.containersRunning ?? '—',
                            `${h.maxWorkspaces} workspaces`,
                            [h.cpus ? `${h.cpus} CPU` : null, h.memoryGb ? `${h.memoryGb} GB` : null].filter(Boolean).join(' · ') || '—',
                            h.lastSeenAt ? timeAgo(h.lastSeenAt) : 'never',
                            h.lastError ? <span key="x" className="text-error">{h.lastError}</span> : '—',
                        ])}
                        empty="No hosts registered."
                    />
                </Card>
                <Card title="Failed workspaces" className="lg:col-span-3">
                    <Table
                        head={['Workspace', 'Owner', 'Error', 'When']}
                        rows={data.failedWorkspaces.map((w) => [w.name, w.owner, w.error ?? '—', timeAgo(w.at)])}
                        empty="No failed workspaces."
                    />
                </Card>
            </div>

            <SectionTitle>Features</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Card title="MCP and Claude plugin">
                    <KeyValues
                        rows={[
                            ['Active tokens', data.mcp.tokensActive],
                            ['Users with a token', data.mcp.usersWithTokens],
                            [`Tokens used (${rangeLabel.toLowerCase()})`, data.mcp.usedInRange],
                            ['Revoked', data.mcp.tokensRevoked],
                            ['Expired', data.mcp.tokensExpired],
                        ]}
                    />
                </Card>
                <Card title="Community">
                    <KeyValues
                        rows={[
                            ['Posts', data.community.posts],
                            ...Object.entries(data.community.byKind).map(([k, v]) => [`· ${titleCase(k)}`, v] as [string, number]),
                            ['Comments', data.community.comments],
                            ['Votes', data.community.votes],
                        ]}
                    />
                </Card>
                <Card title="Wallets">
                    <KeyValues
                        rows={[
                            ...Object.entries(data.wallets.byNetwork).map(([k, v]) => [`${titleCase(k)} wallets`, v] as [string, number]),
                            ['Transfers', data.wallets.transfers],
                            [`Transfers (${rangeLabel.toLowerCase()})`, data.wallets.transfersInRange],
                        ]}
                    />
                </Card>
                <Card title="Corven Connect">
                    <KeyValues
                        rows={[
                            ['Apps', data.connect.apps],
                            ['Users', data.connect.users],
                            ['Active sessions', data.connect.activeSessions],
                            ['Signatures', data.connect.signatures],
                            ...Object.entries(data.connect.eventsInRange).map(
                                ([k, v]) => [`${titleCase(k)} (${rangeLabel.toLowerCase()})`, v] as [string, number],
                            ),
                        ]}
                    />
                </Card>
            </div>

            <SectionTitle>Recent activity</SectionTitle>
            <Card title="Latest 50 events">
                <Table
                    head={['When', 'Event', 'User', 'Workspace', 'Result']}
                    rows={data.recent.map((e) => [
                        <span key="t" title={new Date(e.at).toLocaleString()}>{timeAgo(e.at)}</span>,
                        eventLabel(e.kind),
                        <span key="u">
                            {e.user}
                            {e.guest && <span className="ml-1 text-[11px] text-on-surface-variant">(guest)</span>}
                        </span>,
                        e.workspace ?? '—',
                        e.exitCode !== null ? (
                            e.exitCode === 0 ? '✓ ok' : <span key="r" className="text-error">✕ exit {e.exitCode}</span>
                        ) : e.txHash ? (
                            <span key="h" className="font-mono text-[11px]" title={e.txHash}>{e.txHash.slice(0, 10)}…</span>
                        ) : (
                            '—'
                        ),
                    ])}
                    empty="No activity yet."
                />
            </Card>
        </>
    );
}

// ---------- pieces ----------

function SectionTitle({ children }: { children: ReactNode }) {
    return <h2 className="mb-3 mt-8 text-[12px] font-medium uppercase tracking-[0.12em] text-on-surface-variant">{children}</h2>;
}

function Notice({ children }: { children: ReactNode }) {
    return <div className="mt-8 rounded-xl border border-outline-variant/40 p-6 text-[14px] text-on-surface-variant">{children}</div>;
}

function Tile({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
    return (
        <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-3">
            <div className="text-[12px] text-on-surface-variant">{label}</div>
            <div className="mt-1 text-[24px] font-semibold tabular-nums tracking-tight">{typeof value === 'number' ? value.toLocaleString() : value}</div>
            {sub && <div className="mt-0.5 truncate text-[11px] text-on-surface-variant" title={sub}>{sub}</div>}
        </div>
    );
}

function RunTile({ label, stats, verb }: { label: string; stats: RunStats; verb: string }) {
    const rate = stats.successRate === null ? null : Math.round(stats.successRate * 100);
    return <Tile label={label} value={stats.total} sub={rate === null ? 'no runs' : `${rate}% ${verb} · ${stats.failed} failed`} />;
}

function Card({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
    return (
        <section className={`min-w-0 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 ${className}`}>
            <h3 className="mb-3 text-[13px] font-medium">{title}</h3>
            {children}
        </section>
    );
}

function Table({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
    if (!rows.length) return <p className="text-[13px] text-on-surface-variant">{empty}</p>;
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
                <thead>
                    <tr className="border-b border-outline-variant/30 text-on-surface-variant">
                        {head.map((h) => (
                            <th key={h} className="whitespace-nowrap py-1.5 pr-4 font-normal">{h}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((cells, i) => (
                        <tr key={i} className="border-b border-outline-variant/15 last:border-0">
                            {cells.map((c, j) => (
                                <td key={j} className={`py-1.5 pr-4 align-top ${typeof c === 'number' ? 'tabular-nums' : ''}`}>{c}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function KeyValues({ rows }: { rows: Array<[string, number]> }) {
    return (
        <dl className="space-y-1.5 text-[13px]">
            {rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                    <dt className="text-on-surface-variant">{k}</dt>
                    <dd className="tabular-nums">{v.toLocaleString()}</dd>
                </div>
            ))}
        </dl>
    );
}

/** Horizontal bars for a small set of counts (single hue; the label names each bar). */
function Breakdown({ counts, label = (k: string) => k }: { counts: Record<string, number>; label?: (k: string) => string }) {
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (!entries.length) return <p className="text-[13px] text-on-surface-variant">Nothing yet.</p>;
    const max = Math.max(...entries.map(([, v]) => v), 1);
    return (
        <ul className="space-y-2">
            {entries.map(([k, v]) => (
                <li key={k} className="text-[12.5px]">
                    <div className="flex justify-between">
                        <span>{label(k)}</span>
                        <span className="tabular-nums text-on-surface-variant">{v.toLocaleString()}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-surface-container">
                        <div className="h-1.5 rounded-full bg-primary" style={{ width: `${(v / max) * 100}%` }} />
                    </div>
                </li>
            ))}
        </ul>
    );
}

/** One metric per chart (small multiples): bars per UTC day, hover for the value. */
function DailyChart({
    title,
    rows,
    field,
    summary = 'total',
}: {
    title: string;
    rows: DailyRow[];
    field: keyof Omit<DailyRow, 'date'>;
    /** 'peak' for per-day distinct counts (active users), which can't be summed. */
    summary?: 'total' | 'peak';
}) {
    const [hover, setHover] = useState<number | null>(null);
    const values = rows.map((r) => r[field]);
    const total = values.reduce((a, b) => a + b, 0);
    const max = Math.max(...values, 1);
    const shown = hover === null ? null : rows[hover];

    return (
        <section className="min-w-0 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4">
            <div className="flex items-baseline justify-between gap-2">
                <h3 className="truncate text-[13px] font-medium">{title}</h3>
                <span className="whitespace-nowrap text-[12px] tabular-nums text-on-surface-variant">
                    {shown
                        ? `${formatDay(shown.date)}: ${shown[field].toLocaleString()}`
                        : summary === 'peak'
                          ? `peak ${Math.max(0, ...values).toLocaleString()} a day`
                          : `${total.toLocaleString()} total`}
                </span>
            </div>
            <div className="mt-3 flex h-24 items-end gap-[2px] border-b border-outline-variant/40" onMouseLeave={() => setHover(null)}>
                {values.map((v, i) => (
                    <div
                        key={rows[i].date}
                        className="flex h-full min-w-0 flex-1 items-end"
                        onMouseEnter={() => setHover(i)}
                        title={`${formatDay(rows[i].date)}: ${v}`}
                    >
                        <div
                            className={`w-full rounded-t-[4px] ${hover === i ? 'bg-primary' : 'bg-primary/70'}`}
                            style={{ height: v ? `${Math.max((v / max) * 100, 3)}%` : 0 }}
                        />
                    </div>
                ))}
            </div>
            <div className="mt-1 flex justify-between text-[10.5px] text-on-surface-variant">
                <span>{rows[0] ? formatDay(rows[0].date) : ''}</span>
                <span>max {max === 1 && !values.some(Boolean) ? 0 : max}</span>
                <span>{rows.length ? formatDay(rows[rows.length - 1].date) : ''}</span>
            </div>
        </section>
    );
}

function HostStatus({ status, draining }: { status: string; draining: boolean }) {
    const ok = status === 'ONLINE' && !draining;
    return (
        <span className={ok ? 'text-on-surface' : 'text-error'}>
            {ok ? '● Online' : `▲ ${titleCase(status)}${draining ? ' (draining)' : ''}`}
        </span>
    );
}

// ---------- formatting ----------

const PROVIDERS: Record<string, string> = { EMAIL: 'Email', GOOGLE: 'Google', CKB_WALLET: 'CKB wallet', GUEST: 'Guest' };
const provider = (p: string) => PROVIDERS[p] ?? titleCase(p);

const EVENTS: Record<string, string> = {
    ACCOUNT_CREATED: 'Account created',
    WORKSPACE_CREATED: 'Workspace created',
    BUILD: 'Build',
    TEST: 'Test',
    DEPLOY_DEVNET: 'Deploy (devnet)',
    DEPLOY_TESTNET: 'Deploy (testnet)',
    FIBER_CHANNEL_READY: 'Fiber channel ready',
    FIBER_PAYMENT_SUCCEEDED: 'Fiber payment',
};
const eventLabel = (k: string) => EVENTS[k] ?? titleCase(k);

function titleCase(s: string): string {
    const lower = s.replace(/_/g, ' ').toLowerCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function formatCounts(counts: Record<string, number>): string {
    return Object.entries(counts)
        .map(([k, v]) => `${v} ${titleCase(k).toLowerCase()}`)
        .join(' · ');
}

function formatDay(date: string): string {
    return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function timeAgo(iso: string, now = Date.now()): string {
    const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
    if (s < 60) return 'just now';
    const m = Math.round(s / 60);
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 48) return `${h} h ago`;
    const d = Math.round(h / 24);
    return d < 60 ? `${d} days ago` : new Date(iso).toLocaleDateString();
}
