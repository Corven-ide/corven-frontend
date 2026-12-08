// src/features/mcp/AccessTokensPanel.tsx
//
// Settings: connect AI assistants (Claude Code, Cursor, ...) to Corven over
// MCP. Creates, lists and revokes personal access tokens; a new token is
// shown once, with ready-to-paste client setup.

import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, Copy, KeyRound, Loader2, Plug, Plus, Trash2 } from 'lucide-react';

import { ConfirmDialog } from '../dashboard/components/ConfirmDialog';
import {
    accessTokenKeys,
    accessTokensApi,
    claudeCodeCommand,
    EXPIRY_OPTIONS,
    mcpEndpointUrl,
    mcpJsonConfig,
    type AccessToken,
    type CreatedAccessToken,
} from './access-tokens.api';

const TOKEN_PLACEHOLDER = 'cvn_pat_…';

function formatDate(iso: string | null): string {
    if (!iso) return 'Never';
    return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function CopyBlock({ label, text, id, copied, onCopy }: { label: string; text: string; id: string; copied: string | null; onCopy: (text: string, id: string) => void }) {
    return (
        <div>
            <div className="mb-1.5 flex items-center justify-between">
                <span className="font-mono text-[11.5px] text-on-surface-variant">{label}</span>
                <button
                    type="button"
                    onClick={() => onCopy(text, id)}
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
                    aria-label={`Copy ${label}`}
                >
                    {copied === id ? <Check className="h-3 w-3 text-primary" /> : <Copy className="h-3 w-3" />}
                    {copied === id ? 'Copied' : 'Copy'}
                </button>
            </div>
            <pre className="overflow-x-auto whitespace-pre rounded-md border border-outline-variant/30 bg-surface-container-lowest p-3 font-mono text-[11.5px] leading-relaxed text-on-surface">
                {text}
            </pre>
        </div>
    );
}

export function AccessTokensPanel({ isGuest }: { isGuest: boolean }) {
    const queryClient = useQueryClient();
    const url = mcpEndpointUrl();

    const [name, setName] = useState('');
    const [expiresInDays, setExpiresInDays] = useState<number | null>(90);
    const [created, setCreated] = useState<CreatedAccessToken | null>(null);
    const [revoking, setRevoking] = useState<AccessToken | null>(null);
    const [copied, setCopied] = useState<string | null>(null);

    const tokens = useQuery({
        queryKey: accessTokenKeys.all,
        queryFn: accessTokensApi.list,
        enabled: !isGuest,
    });

    const create = useMutation({
        mutationFn: accessTokensApi.create,
        onSuccess: (token) => {
            setCreated(token);
            setName('');
            void queryClient.invalidateQueries({ queryKey: accessTokenKeys.all });
        },
    });

    const revoke = useMutation({
        mutationFn: (id: string) => accessTokensApi.revoke(id),
        onSuccess: (_result, id) => {
            if (created?.id === id) setCreated(null);
            void queryClient.invalidateQueries({ queryKey: accessTokenKeys.all });
        },
    });

    const copy = async (text: string, id: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(id);
            setTimeout(() => setCopied((current) => (current === id ? null : current)), 1800);
        } catch {
            // Clipboard blocked: the text is still selectable.
        }
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        create.mutate({ name: name.trim() || 'MCP token', expiresInDays });
    };

    const shownToken = created?.token ?? TOKEN_PLACEHOLDER;

    return (
        <div className="space-y-6">
            <div className="rounded-lg border border-outline-variant/30 bg-surface-container p-6">
                <div className="flex items-start gap-3">
                    <Plug className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                    <div>
                        <h3 className="font-mono text-[14px] font-semibold text-on-surface">Connect AI assistants (MCP)</h3>
                        <p className="mt-1 text-[12px] text-on-surface-variant">
                            Let Claude Code, Cursor or another MCP client work in your Corven workspaces: read and edit files,
                            build, test, run commands and deploy to your devnet. Each assistant signs in with an access token.
                        </p>
                    </div>
                </div>

                <div className="mt-5">
                    <CopyBlock label="MCP endpoint" text={url} id="url" copied={copied} onCopy={copy} />
                </div>
            </div>

            {isGuest ? (
                <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-[12.5px] text-on-surface">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>Connect a wallet or sign in to create access tokens. Guest sessions can't use MCP.</span>
                </div>
            ) : (
                <>
                    {created && (
                        <div className="space-y-4 rounded-lg border border-primary/40 bg-primary/5 p-6" role="status">
                            <div className="flex items-start gap-2">
                                <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                                <div>
                                    <div className="text-[13px] font-semibold text-on-surface">Token "{created.name}" created</div>
                                    <div className="mt-0.5 text-[12px] text-on-surface-variant">
                                        Copy it now. It won't be shown again; if you lose it, revoke it and create another.
                                    </div>
                                </div>
                            </div>
                            <CopyBlock label="Access token" text={created.token} id="token" copied={copied} onCopy={copy} />
                            <button
                                type="button"
                                onClick={() => setCreated(null)}
                                className="font-mono text-[12px] text-on-surface-variant underline-offset-2 hover:text-on-surface hover:underline"
                            >
                                I've copied it, hide token
                            </button>
                        </div>
                    )}

                    <form onSubmit={submit} className="rounded-lg border border-outline-variant/30 bg-surface-container p-6">
                        <h3 className="font-mono text-[14px] font-semibold text-on-surface">New access token</h3>
                        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                            <label className="flex-1 text-[12px] text-on-surface-variant">
                                <span className="mb-1 block font-mono text-[11.5px]">Name</span>
                                <input
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    maxLength={60}
                                    placeholder="e.g. Claude Code on my laptop"
                                    className="h-9 w-full rounded-md border border-outline-variant/40 bg-surface-container-low px-3 text-[13px] text-on-surface outline-none focus:border-primary"
                                />
                            </label>
                            <label className="text-[12px] text-on-surface-variant">
                                <span className="mb-1 block font-mono text-[11.5px]">Expires</span>
                                <select
                                    value={expiresInDays === null ? 'never' : String(expiresInDays)}
                                    onChange={(e) => setExpiresInDays(e.target.value === 'never' ? null : Number(e.target.value))}
                                    className="h-9 rounded-md border border-outline-variant/40 bg-surface-container-low px-2 text-[13px] text-on-surface outline-none focus:border-primary"
                                >
                                    {EXPIRY_OPTIONS.map((o) => (
                                        <option key={o.label} value={o.days === null ? 'never' : String(o.days)}>
                                            {o.label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <button
                                type="submit"
                                disabled={create.isPending}
                                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-primary px-4 text-[12.5px] font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
                            >
                                {create.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                                Create token
                            </button>
                        </div>
                        {create.error && <p className="mt-3 text-[12px] text-rose-300">{create.error.message}</p>}
                        {expiresInDays === null && (
                            <p className="mt-3 text-[11.5px] text-amber-300">
                                A token with no expiry works until you revoke it. Prefer an expiry unless you need one.
                            </p>
                        )}
                    </form>

                    <div className="rounded-lg border border-outline-variant/30 bg-surface-container p-6">
                        <h3 className="font-mono text-[14px] font-semibold text-on-surface">Active tokens</h3>
                        {tokens.isPending ? (
                            <div className="mt-4 flex items-center gap-2 text-[12px] text-on-surface-variant">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading tokens…
                            </div>
                        ) : tokens.error ? (
                            <p className="mt-4 text-[12px] text-rose-300">{tokens.error.message}</p>
                        ) : tokens.data.length === 0 ? (
                            <p className="mt-4 text-[12px] text-on-surface-variant">No access tokens yet.</p>
                        ) : (
                            <ul className="mt-4 divide-y divide-outline-variant/15">
                                {tokens.data.map((t) => (
                                    <li key={t.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                                        <div className="min-w-0">
                                            <div className="truncate text-[13px] font-medium text-on-surface">{t.name}</div>
                                            <div className="mt-0.5 flex flex-wrap gap-x-3 font-mono text-[11.5px] text-on-surface-variant">
                                                <span>{t.prefix}…</span>
                                                <span>Created {formatDate(t.createdAt)}</span>
                                                <span>Last used {formatDate(t.lastUsedAt)}</span>
                                                <span>{t.expiresAt ? `Expires ${formatDate(t.expiresAt)}` : 'No expiry'}</span>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setRevoking(t)}
                                            disabled={revoke.isPending && revoke.variables === t.id}
                                            className="inline-flex h-8 shrink-0 items-center gap-1.5 self-start rounded-md border border-rose-500/40 px-3 font-mono text-[12px] text-rose-300 transition-colors hover:bg-rose-500/10 disabled:opacity-50 sm:self-auto"
                                            aria-label={`Revoke ${t.name}`}
                                        >
                                            <Trash2 className="h-3.5 w-3.5" /> Revoke
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {revoke.error && <p className="mt-3 text-[12px] text-rose-300">{revoke.error.message}</p>}
                    </div>
                </>
            )}

            <div className="space-y-4 rounded-lg border border-outline-variant/30 bg-surface-container p-6">
                <h3 className="font-mono text-[14px] font-semibold text-on-surface">Set up your assistant</h3>
                <CopyBlock label="Claude Code (terminal)" text={claudeCodeCommand(url, shownToken)} id="claude" copied={copied} onCopy={copy} />
                <CopyBlock label="Cursor (~/.cursor/mcp.json) and other clients" text={mcpJsonConfig(url, shownToken)} id="json" copied={copied} onCopy={copy} />
                {!created && (
                    <p className="text-[11.5px] text-on-surface-variant">Replace {TOKEN_PLACEHOLDER} with your token. Create one above to fill it in.</p>
                )}
            </div>

            <ConfirmDialog
                isOpen={revoking !== null}
                onClose={() => setRevoking(null)}
                onConfirm={() => {
                    if (revoking) revoke.mutate(revoking.id);
                    setRevoking(null);
                }}
                title={`Revoke "${revoking?.name ?? ''}"?`}
                description="Assistants using this token lose access to your workspaces immediately. This can't be undone."
                confirmLabel="Revoke token"
                variant="danger"
            />
        </div>
    );
}
