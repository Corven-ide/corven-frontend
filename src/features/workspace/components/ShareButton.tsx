// src/features/workspace/components/ShareButton.tsx
//
// "Share" in the IDE title bar: makes a read-only link to this workspace
// that works for 30 minutes (anyone, no account needed), lists the live
// links and revokes them. While a link is live, the IDE tells viewers which
// file is open so they can follow along.
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Share2, X } from 'lucide-react';

import { sharesApi, timeLeft, type CreatedShare, type WorkspaceShare } from '../api/shares.api';

const PRESENCE_HEARTBEAT_MS = 30_000;

interface ShareButtonProps {
    workspaceId: string;
    activePath: string | null;
    line: number | null;
}

export function ShareButton({ workspaceId, activePath, line }: ShareButtonProps) {
    const [open, setOpen] = useState(false);
    const [shares, setShares] = useState<WorkspaceShare[]>([]);
    const [created, setCreated] = useState<CreatedShare | null>(null);
    const [copied, setCopied] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [now, setNow] = useState(() => Date.now());
    const popover = useRef<HTMLDivElement>(null);

    const live = shares.filter((s) => new Date(s.expiresAt).getTime() > now);
    const sharing = live.length > 0;

    const refresh = useCallback(async () => {
        try {
            setShares(await sharesApi.list(workspaceId));
        } catch {
            /* keep what we have */
        }
    }, [workspaceId]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    // Countdown, and drop links as they expire.
    useEffect(() => {
        if (!sharing && !open) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [sharing, open]);

    useEffect(() => {
        if (created && new Date(created.expiresAt).getTime() <= now) setCreated(null);
    }, [created, now]);

    // Tell viewers what's open: on change, and as a heartbeat.
    useEffect(() => {
        if (!sharing) return;
        const send = () =>
            void sharesApi
                .setPresence(workspaceId, { path: activePath, line })
                .then((r) => {
                    if (!r.sharing) void refresh();
                })
                .catch(() => undefined);
        const debounce = setTimeout(send, 400);
        const heartbeat = setInterval(send, PRESENCE_HEARTBEAT_MS);
        return () => {
            clearTimeout(debounce);
            clearInterval(heartbeat);
        };
    }, [sharing, workspaceId, activePath, line, refresh]);

    // Close on outside click / Escape.
    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => {
            if (popover.current && !popover.current.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const run = async (fn: () => Promise<unknown>) => {
        setBusy(true);
        setError(null);
        try {
            await fn();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Something went wrong');
        } finally {
            setBusy(false);
        }
    };

    const createLink = () =>
        run(async () => {
            const share = await sharesApi.create(workspaceId);
            setCreated(share);
            setCopied(false);
            await refresh();
        });

    const copy = async () => {
        if (!created) return;
        try {
            await navigator.clipboard.writeText(created.url);
            setCopied(true);
        } catch {
            setError('Copy failed; select the link and copy it.');
        }
    };

    return (
        <div className="relative" ref={popover}>
            <button
                type="button"
                onClick={() => {
                    setOpen((v) => !v);
                    void refresh();
                }}
                aria-expanded={open}
                title={sharing ? 'Sharing read-only' : 'Share a read-only link'}
                className={`mr-1 flex h-6 items-center gap-1.5 rounded-md px-2 text-[12px] transition-colors ${
                    sharing
                        ? 'bg-primary/15 text-primary hover:bg-primary/25'
                        : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                }`}
            >
                <Share2 className="h-3.5 w-3.5" />
                {sharing ? `Sharing · ${timeLeft(live[0].expiresAt, now)}` : 'Share'}
            </button>

            {open && (
                <div
                    role="dialog"
                    aria-label="Share workspace"
                    className="absolute right-0 top-8 z-50 w-[360px] rounded-lg border border-outline-variant/50 bg-surface-container p-3 text-[12px] shadow-xl"
                >
                    <p className="font-medium text-on-surface">Share read-only</p>
                    <p className="mt-1 text-on-surface-variant">
                        Anyone with the link, signed in or not, can browse your files and watch builds and tests for 30 minutes.
                        They can't edit, run commands or use your terminal. <code>.env</code> files and keys are hidden.
                    </p>

                    {created && (
                        <div className="mt-3">
                            <div className="flex items-center gap-1">
                                <input
                                    readOnly
                                    value={created.url}
                                    aria-label="Share link"
                                    onFocus={(e) => e.currentTarget.select()}
                                    className="h-7 min-w-0 flex-1 rounded-md bg-surface-container-high px-2 font-mono text-[11px] text-on-surface outline-none"
                                />
                                <button
                                    type="button"
                                    onClick={() => void copy()}
                                    className="flex h-7 items-center gap-1 rounded-md bg-primary px-2 text-on-primary"
                                >
                                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                    {copied ? 'Copied' : 'Copy'}
                                </button>
                            </div>
                            <p className="mt-1 text-on-surface-variant">Copy it now: it is only shown once.</p>
                        </div>
                    )}

                    {live.length > 0 && (
                        <ul className="mt-3 space-y-1" aria-label="Active links">
                            {live.map((s) => (
                                <li key={s.id} className="flex items-center justify-between rounded-md bg-surface-container-high px-2 py-1.5">
                                    <span className="text-on-surface">
                                        Ends in <span className="font-mono">{timeLeft(s.expiresAt, now)}</span>
                                        <span className="text-on-surface-variant"> · {s.views} {s.views === 1 ? 'view' : 'views'}</span>
                                    </span>
                                    <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                            run(async () => {
                                                await sharesApi.revoke(workspaceId, s.id);
                                                if (created?.id === s.id) setCreated(null);
                                                await refresh();
                                            })
                                        }
                                        className="flex items-center gap-1 rounded px-1.5 py-0.5 text-on-surface-variant hover:bg-surface-container hover:text-error"
                                    >
                                        <X className="h-3 w-3" /> Revoke
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}

                    {error && <p className="mt-2 text-error">{error}</p>}

                    <div className="mt-3 flex justify-between gap-2">
                        {live.length > 1 ? (
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                    run(async () => {
                                        await sharesApi.revokeAll(workspaceId);
                                        setCreated(null);
                                        await refresh();
                                    })
                                }
                                className="rounded-md px-2 py-1 text-on-surface-variant hover:text-error"
                            >
                                Stop sharing
                            </button>
                        ) : (
                            <span />
                        )}
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => void createLink()}
                            className="rounded-md bg-surface-container-high px-3 py-1 text-on-surface hover:bg-surface-container-highest disabled:opacity-50"
                        >
                            {created || live.length ? 'Create another link' : 'Create 30-minute link'}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
