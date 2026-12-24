// src/features/fiber/FiberPanel.tsx
//
// The IDE's Fiber sidebar: start Fiber nodes on the workspace devnet, open
// channels, create invoices and pay them, without leaving the browser.

import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Loader2, Play, Square, Zap } from 'lucide-react';

import {
    FIBER_VERSIONS,
    fiberApi,
    newInvoice,
    openChannel,
    payInvoice,
    shannonsHexToCkb,
    type FiberNode,
    type FiberStatus,
    type FiberVersion,
} from './fiber.api';

const fiberKey = (workspaceId: string) => ['workspace', workspaceId, 'fiber'] as const;

const INPUT =
    'w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-2 py-1 text-[11.5px] text-on-surface focus:border-primary focus:outline-none';
const BUTTON =
    'inline-flex items-center justify-center gap-1.5 rounded bg-primary px-2.5 py-1 text-[11.5px] font-medium text-on-primary hover:opacity-90 disabled:opacity-50';
const SECONDARY =
    'inline-flex items-center justify-center gap-1.5 rounded border border-outline-variant/40 px-2.5 py-1 text-[11.5px] text-on-surface hover:bg-surface-container-high disabled:opacity-50';

function message(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="border-t border-outline-variant/20 px-5 py-3">
            <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wider text-on-surface-variant">{title}</h3>
            {children}
        </section>
    );
}

function NodeSelect({ label, value, onChange, nodes }: { label: string; value: number; onChange: (n: number) => void; nodes: FiberNode[] }) {
    return (
        <label className="flex flex-1 flex-col gap-0.5 text-[10.5px] text-on-surface-variant">
            {label}
            <select aria-label={label} className={INPUT} value={value} onChange={(e) => onChange(Number(e.target.value))}>
                {nodes.map((n) => (
                    <option key={n.node} value={n.node}>
                        Node {n.node}
                    </option>
                ))}
            </select>
        </label>
    );
}

function Result({ ok, children }: { ok: boolean; children: ReactNode }) {
    return (
        <div
            role="status"
            className={`mt-2 break-words rounded px-2 py-1.5 text-[11px] ${ok ? 'bg-emerald-500/10 text-emerald-300' : 'bg-red-500/10 text-red-300'}`}
        >
            {children}
        </div>
    );
}

function StartForm({ workspaceId, status }: { workspaceId: string; status: FiberStatus }) {
    const queryClient = useQueryClient();
    const [version, setVersion] = useState<FiberVersion>((status.setup?.version as FiberVersion) ?? '0.9.0');
    const [nodes, setNodes] = useState(status.setup?.nodes ?? 3);
    const changed = !!status.setup && (status.setup.version !== version || status.setup.nodes !== nodes);
    const start = useMutation({
        mutationFn: () => fiberApi.start(workspaceId, { version, nodes, fresh: changed }),
        onSuccess: (next) => queryClient.setQueryData(fiberKey(workspaceId), next),
    });

    return (
        <div className="flex flex-col gap-2">
            <div className="flex gap-2">
                <label className="flex flex-1 flex-col gap-0.5 text-[10.5px] text-on-surface-variant">
                    Version
                    <select aria-label="Fiber version" className={INPUT} value={version} onChange={(e) => setVersion(e.target.value as FiberVersion)}>
                        {FIBER_VERSIONS.map((v) => (
                            <option key={v} value={v}>
                                FNN {v}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="flex w-20 flex-col gap-0.5 text-[10.5px] text-on-surface-variant">
                    Nodes
                    <select aria-label="Node count" className={INPUT} value={nodes} onChange={(e) => setNodes(Number(e.target.value))}>
                        {[2, 3, 4, 5, 6].map((n) => (
                            <option key={n} value={n}>
                                {n}
                            </option>
                        ))}
                    </select>
                </label>
            </div>
            {changed && (
                <p className="text-[10.5px] text-amber-300">Changing the version or node count rebuilds Fiber and deletes its channels.</p>
            )}
            <button type="button" className={BUTTON} disabled={start.isPending} onClick={() => start.mutate()}>
                {start.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                {start.isPending ? 'Starting Fiber… (up to a few minutes)' : 'Start Fiber'}
            </button>
            {start.isError && <Result ok={false}>{message(start.error)}</Result>}
        </div>
    );
}

function NodesList({ nodes }: { nodes: FiberNode[] }) {
    return (
        <ul className="flex flex-col gap-2">
            {nodes.map((n) => (
                <li key={n.node} className="rounded border border-outline-variant/20 bg-surface-container-lowest px-2 py-1.5 text-[11px]">
                    <div className="flex items-center justify-between">
                        <span className="font-medium text-on-surface">
                            Node {n.node}
                            {n.lsp ? ' · LSP' : ''}
                        </span>
                        <span className={n.running ? 'text-emerald-300' : 'text-on-surface-variant'}>{n.running ? 'running' : 'stopped'}</span>
                    </div>
                    {n.pubkey && <div className="truncate font-mono text-[10px] text-on-surface-variant" title={n.pubkey}>{n.pubkey}</div>}
                    {n.channels.length > 0 ? (
                        <ul className="mt-1 flex flex-col gap-0.5">
                            {n.channels.map((c) => (
                                <li key={c.channelId} className="flex justify-between gap-2 text-[10.5px] text-on-surface-variant">
                                    <span className="truncate" title={c.peer}>
                                        {c.state === 'ChannelReady' ? 'Channel' : c.state} · {c.asset.toUpperCase()}
                                    </span>
                                    {c.asset === 'ckb' && (
                                        <span className="shrink-0 font-mono">
                                            {c.localBalanceCkb} / {c.remoteBalanceCkb}
                                        </span>
                                    )}
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <div className="text-[10.5px] text-on-surface-variant">No channels</div>
                    )}
                </li>
            ))}
            <li className="text-[10px] text-on-surface-variant">Balances: this node / the other side, in CKB.</li>
        </ul>
    );
}

function ChannelForm({ workspaceId, nodes }: { workspaceId: string; nodes: FiberNode[] }) {
    const queryClient = useQueryClient();
    const [from, setFrom] = useState(1);
    const [to, setTo] = useState(2);
    const [amount, setAmount] = useState('500');
    const [progress, setProgress] = useState('');
    const open = useMutation({
        mutationFn: () => openChannel(workspaceId, from, to, amount, setProgress),
        onSettled: () => {
            setProgress('');
            void queryClient.invalidateQueries({ queryKey: fiberKey(workspaceId) });
        },
    });
    return (
        <div className="flex flex-col gap-2">
            <div className="flex gap-2">
                <NodeSelect label="From" value={from} onChange={setFrom} nodes={nodes} />
                <NodeSelect label="To" value={to} onChange={setTo} nodes={nodes} />
            </div>
            <label className="flex flex-col gap-0.5 text-[10.5px] text-on-surface-variant">
                Funding (CKB, at least 200)
                <input aria-label="Channel funding in CKB" className={INPUT} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </label>
            <button type="button" className={BUTTON} disabled={open.isPending} onClick={() => open.mutate()}>
                {open.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Open channel
            </button>
            {open.isPending && progress && <p className="text-[10.5px] text-on-surface-variant">{progress}</p>}
            {open.isSuccess && (
                <Result ok={open.data.state === 'ChannelReady'}>
                    {open.data.state === 'ChannelReady'
                        ? `Channel ready: node ${from} → node ${to}, ${amount} CKB.`
                        : 'Still opening. It will show under Nodes once ready.'}
                </Result>
            )}
            {open.isError && <Result ok={false}>{message(open.error)}</Result>}
        </div>
    );
}

function PaymentForms({ workspaceId, nodes }: { workspaceId: string; nodes: FiberNode[] }) {
    const queryClient = useQueryClient();
    const [receiver, setReceiver] = useState(Math.min(2, nodes.length));
    const [amount, setAmount] = useState('10');
    const [payer, setPayer] = useState(1);
    const [invoice, setInvoice] = useState('');
    const [copied, setCopied] = useState(false);

    const create = useMutation({
        mutationFn: () => newInvoice(workspaceId, receiver, amount),
        onSuccess: (result) => setInvoice(result.invoice),
    });
    const pay = useMutation({
        mutationFn: () => payInvoice(workspaceId, payer, invoice),
        onSettled: () => void queryClient.invalidateQueries({ queryKey: fiberKey(workspaceId) }),
    });

    return (
        <>
            <Section title="Create invoice">
                <div className="flex flex-col gap-2">
                    <div className="flex gap-2">
                        <NodeSelect label="Receiving node" value={receiver} onChange={setReceiver} nodes={nodes} />
                        <label className="flex flex-1 flex-col gap-0.5 text-[10.5px] text-on-surface-variant">
                            Amount (CKB)
                            <input aria-label="Invoice amount in CKB" className={INPUT} value={amount} onChange={(e) => setAmount(e.target.value)} />
                        </label>
                    </div>
                    <button type="button" className={SECONDARY} disabled={create.isPending} onClick={() => create.mutate()}>
                        {create.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Create invoice
                    </button>
                    {create.isError && <Result ok={false}>{message(create.error)}</Result>}
                </div>
            </Section>
            <Section title="Pay invoice">
                <div className="flex flex-col gap-2">
                    <NodeSelect label="Paying node" value={payer} onChange={setPayer} nodes={nodes} />
                    <div className="relative">
                        <textarea
                            aria-label="Invoice"
                            className={`${INPUT} h-16 resize-none pr-7 font-mono text-[10px]`}
                            placeholder="Paste an invoice, or create one above"
                            value={invoice}
                            onChange={(e) => setInvoice(e.target.value)}
                        />
                        {invoice && (
                            <button
                                type="button"
                                aria-label="Copy invoice"
                                className="absolute right-1.5 top-1.5 text-on-surface-variant hover:text-on-surface"
                                onClick={() => {
                                    void navigator.clipboard?.writeText(invoice);
                                    setCopied(true);
                                    setTimeout(() => setCopied(false), 1500);
                                }}
                            >
                                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                            </button>
                        )}
                    </div>
                    <button type="button" className={BUTTON} disabled={pay.isPending || invoice.trim().length < 10} onClick={() => pay.mutate()}>
                        {pay.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                        Pay
                    </button>
                    {pay.isSuccess && (
                        <Result ok={pay.data.status === 'Success'}>
                            {pay.data.status === 'Success'
                                ? `Paid${shannonsHexToCkb(pay.data.fee) ? `, fee ${shannonsHexToCkb(pay.data.fee)} CKB` : ''}.`
                                : pay.data.status === 'Failed'
                                  ? `Payment failed${pay.data.failed_error ? `: ${pay.data.failed_error}` : ''}.`
                                  : pay.data.hint ?? `Payment ${pay.data.status}.`}
                        </Result>
                    )}
                    {pay.isError && <Result ok={false}>{message(pay.error)}</Result>}
                </div>
            </Section>
        </>
    );
}

export function FiberPanel({ workspaceId, running }: { workspaceId: string; running: boolean }) {
    const queryClient = useQueryClient();
    const status = useQuery({
        queryKey: fiberKey(workspaceId),
        queryFn: () => fiberApi.status(workspaceId),
        enabled: running,
        refetchInterval: 10_000,
    });
    const stop = useMutation({
        mutationFn: () => fiberApi.stop(workspaceId),
        onSettled: () => void queryClient.invalidateQueries({ queryKey: fiberKey(workspaceId) }),
    });

    const header = (
        <div className="flex h-9 shrink-0 items-center px-5 text-[11px] font-medium uppercase tracking-wider text-on-surface-variant">
            Fiber
        </div>
    );

    if (!running) {
        return (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                {header}
                <p className="px-5 text-[12px] text-on-surface-variant">Fiber is available once the workspace is running.</p>
            </div>
        );
    }

    const data = status.data;
    const runningNodes = data?.nodes.filter((n) => n.running) ?? [];
    const live = data?.state === 'running' || data?.state === 'partial';

    return (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" data-testid="fiber-panel">
            {header}
            <div className="px-5 pb-3 text-[11.5px] text-on-surface-variant">
                Payment channel nodes on this workspace’s devnet. Test funds only.
            </div>

            {status.isLoading && (
                <p className="flex items-center gap-1.5 px-5 text-[12px] text-on-surface-variant">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking Fiber…
                </p>
            )}
            {status.isError && <div className="px-5"><Result ok={false}>{message(status.error)}</Result></div>}

            {data?.state === 'devnet-off' && (
                <p className="px-5 text-[12px] text-on-surface-variant">Start the devnet first (Devnet panel), then start Fiber here.</p>
            )}

            {data && data.state !== 'devnet-off' && (
                <Section title={live ? 'Nodes' : 'Start Fiber'}>
                    {live ? (
                        <>
                            <NodesList nodes={data.nodes} />
                            <div className="mt-2 flex gap-2">
                                <button type="button" className={SECONDARY} disabled={stop.isPending} onClick={() => stop.mutate()}>
                                    <Square className="h-3 w-3" /> Stop
                                </button>
                                <span className="self-center text-[10.5px] text-on-surface-variant">
                                    FNN {data.setup?.version} · {data.setup?.nodes} nodes
                                </span>
                            </div>
                        </>
                    ) : (
                        <StartForm workspaceId={workspaceId} status={data} />
                    )}
                </Section>
            )}

            {live && runningNodes.length >= 2 && (
                <>
                    <Section title="Open channel">
                        <ChannelForm workspaceId={workspaceId} nodes={runningNodes} />
                    </Section>
                    <PaymentForms workspaceId={workspaceId} nodes={runningNodes} />
                </>
            )}
        </div>
    );
}
