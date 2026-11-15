// src/features/dashboard/components/DashboardView.tsx
//
// The workspace list: what you have, its state, and the actions you need.
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import type { Workspace } from '../../workspace/types/workspace.types';
import { timeLeft } from '../../workspace/utils/expiry';
import { formatRelativeTime } from '../utils/formatRelativeTime';
import { CreateWorkspaceModal } from './CreateWorkspaceModal';
import { ConfirmDialog } from './ConfirmDialog';
import CommunityTab from './CommunityTab';

interface DashboardViewProps {
    userName: string | null;
    workspaces: Workspace[];
    isLoading: boolean;
    isError: boolean;
    onRetry: () => void;

    startingWorkspaceId?: string;
    stoppingWorkspaceId?: string;
    removingWorkspaceId?: string;

    onOpenWorkspace: (workspaceId: string) => void;
    onStartWorkspace: (workspaceId: string) => void;
    onStopWorkspace: (workspaceId: string) => void;
    onRemoveWorkspace: (workspaceId: string) => void;

    /** A guest session (no sign-in): every workspace is temporary. */
    isGuest?: boolean;
    keepingWorkspaceId?: string;
    /** Keep a temporary workspace for good (signed-in users). */
    onKeepWorkspace?: (workspaceId: string) => void;
    /** Guests: go connect a wallet or sign in. */
    onConnectWallet?: () => void;
}

export default function DashboardView({
    workspaces,
    isLoading,
    isError,
    onRetry,
    startingWorkspaceId,
    stoppingWorkspaceId,
    removingWorkspaceId,
    onOpenWorkspace,
    onStartWorkspace,
    onStopWorkspace,
    onRemoveWorkspace,
    isGuest = false,
    keepingWorkspaceId,
    onKeepWorkspace,
    onConnectWallet,
}: DashboardViewProps) {
    const [searchParams] = useSearchParams();
    const currentTab = searchParams.get('tab') || 'workspaces';

    const [isCreateOpen, setCreateOpen] = useState(false);
    const [toRemove, setToRemove] = useState<Workspace | null>(null);
    const [searchQuery, setSearchQuery] = useState('');

    const visible = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        if (!q) return workspaces;
        return workspaces.filter(
            (w) => w.name.toLowerCase().includes(q) || (w.templateId ?? '').toLowerCase().includes(q),
        );
    }, [workspaces, searchQuery]);

    if (currentTab === 'community') {
        return <CommunityTab />;
    }

    return (
        <div className="flex w-full flex-col">
            <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-space-lg px-margin py-space-xl">
                {/* Header */}
                <div className="flex flex-col justify-between gap-space-md sm:flex-row sm:items-center">
                    <div className="flex items-center gap-space-sm">
                        <h1 className="font-headline-xl text-headline-xl tracking-tight text-on-surface">Workspaces</h1>
                        {workspaces.length > 0 && (
                            <span className="rounded-full bg-surface-container-high px-2 py-0.5 font-label-sm text-label-sm text-on-surface-variant">
                                {workspaces.length}
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-space-sm">
                        <button
                            onClick={onRetry}
                            type="button"
                            title="Refresh"
                            aria-label="Refresh"
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
                        >
                            <span className="material-symbols-outlined text-[18px]">sync</span>
                        </button>
                        <button
                            id="btn-create-modal"
                            onClick={() => setCreateOpen(true)}
                            type="button"
                            className="flex items-center gap-space-xs rounded-lg bg-primary px-space-md py-1.5 font-body-sm text-body-sm font-medium text-on-primary transition-colors hover:bg-primary-fixed"
                        >
                            <span className="material-symbols-outlined text-[18px]">add</span>
                            <span>New workspace</span>
                        </button>
                    </div>
                </div>

                {isGuest && (
                    <div
                        data-testid="guest-banner"
                        className="flex flex-col gap-space-md rounded-xl border border-primary/30 bg-primary/[0.06] px-space-lg py-space-md sm:flex-row sm:items-center sm:justify-between"
                    >
                        <div className="flex flex-col gap-0.5">
                            <span className="font-body-md text-body-md font-medium text-on-surface">
                                You’re trying Corven as a guest
                            </span>
                            <span className="font-body-sm text-body-sm text-on-surface-variant">
                                Your workspaces are temporary: each is deleted 24 hours after you last use it. Connect a
                                wallet to keep them.
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={onConnectWallet}
                            className="shrink-0 rounded-lg bg-primary px-space-md py-1.5 font-body-sm text-body-sm font-medium text-on-primary transition-colors hover:bg-primary-fixed"
                        >
                            Connect wallet
                        </button>
                    </div>
                )}

                {isError ? (
                    <StateCard
                        icon="error"
                        title="Couldn’t load your workspaces."
                        action={{ label: 'Try again', onClick: onRetry }}
                    />
                ) : isLoading && workspaces.length === 0 ? (
                    <StateCard icon="progress_activity" title="Loading workspaces…" spinning />
                ) : workspaces.length === 0 ? (
                    <StateCard
                        icon="deployed_code"
                        title="Create your first workspace"
                        description="A workspace is a CKB project with its own devnet, terminal and build tools."
                        action={{ label: 'New workspace', onClick: () => setCreateOpen(true) }}
                    />
                ) : (
                    <div className="flex flex-col gap-space-sm">
                        {workspaces.length > 1 && (
                            <div className="relative w-full sm:w-72">
                                <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px] text-on-surface-variant">
                                    search
                                </span>
                                <input
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full rounded-lg border border-outline-variant/30 bg-surface-container-low py-1.5 pl-8 pr-3 font-body-sm text-body-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary/50 focus:outline-none"
                                    placeholder="Search workspaces"
                                    type="text"
                                />
                            </div>
                        )}

                        <div className="overflow-hidden rounded-xl border border-outline-variant/30 bg-surface-container-low">
                            <table className="w-full border-collapse text-left">
                                <thead>
                                    <tr className="border-b border-outline-variant/20 font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                                        <th className="px-space-lg py-space-sm font-medium">Name</th>
                                        <th className="px-space-md py-space-sm font-medium">Status</th>
                                        <th className="hidden px-space-md py-space-sm font-medium sm:table-cell">Last active</th>
                                        <th className="px-space-lg py-space-sm text-right font-medium">
                                            <span className="sr-only">Actions</span>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-outline-variant/15 font-body-sm text-body-sm">
                                    {visible.map((ws) => {
                                        const isRunning = ws.status === 'RUNNING';
                                        const isStarting = ws.status === 'PROVISIONING' || startingWorkspaceId === ws.id;
                                        const isFailed = ws.status === 'FAILED';

                                        return (
                                            <tr
                                                key={ws.id}
                                                onClick={() => onOpenWorkspace(ws.id)}
                                                className="group cursor-pointer transition-colors hover:bg-surface-container-high/40"
                                            >
                                                <td className="px-space-lg py-space-md">
                                                    <div className="flex flex-col gap-0.5">
                                                        <span className="font-medium text-on-surface group-hover:text-primary">
                                                            {ws.name}
                                                        </span>
                                                        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-code-sm text-code-sm text-on-surface-variant">
                                                            {ws.templateId && <span>{ws.templateId}</span>}
                                                            {ws.temporary && (
                                                                <span
                                                                    data-testid="temporary-badge"
                                                                    title="Deleted 24 hours after its last use"
                                                                    className="whitespace-nowrap rounded-full border border-secondary/30 bg-secondary/10 px-1.5 py-px text-[10.5px] text-secondary"
                                                                >
                                                                    Temporary · {timeLeft(ws.expiresAt)}
                                                                </span>
                                                            )}
                                                        </span>
                                                    </div>
                                                </td>

                                                <td className="px-space-md py-space-md">
                                                    <StatusPill
                                                        state={isRunning ? 'running' : isStarting ? 'starting' : isFailed ? 'failed' : 'stopped'}
                                                        title={isFailed ? ws.provisionError ?? undefined : undefined}
                                                    />
                                                </td>

                                                <td className="hidden px-space-md py-space-md font-code-sm text-code-sm text-on-surface-variant sm:table-cell">
                                                    {isRunning
                                                        ? 'Now'
                                                        : formatRelativeTime(ws.lastActivityAt ?? ws.lastStoppedAt ?? ws.createdAt).replace('Updated ', '')}
                                                </td>

                                                <td className="px-space-lg py-space-md text-right" onClick={(e) => e.stopPropagation()}>
                                                    <div className="inline-flex items-center justify-end gap-1">
                                                        {ws.temporary && (
                                                            <button
                                                                type="button"
                                                                onClick={() => (isGuest ? onConnectWallet?.() : onKeepWorkspace?.(ws.id))}
                                                                disabled={keepingWorkspaceId === ws.id}
                                                                className="h-7 rounded-md px-2 text-secondary transition-colors hover:bg-secondary/10 disabled:opacity-50"
                                                                title={isGuest ? 'Connect a wallet to keep this workspace' : 'Keep this workspace for good'}
                                                            >
                                                                Keep
                                                            </button>
                                                        )}

                                                        {isRunning ? (
                                                            <IconButton
                                                                icon="stop"
                                                                label="Stop workspace"
                                                                onClick={() => onStopWorkspace(ws.id)}
                                                                disabled={stoppingWorkspaceId === ws.id}
                                                                danger
                                                            />
                                                        ) : (
                                                            <IconButton
                                                                icon={isFailed ? 'refresh' : 'play_arrow'}
                                                                label={isFailed ? 'Retry start' : 'Start workspace'}
                                                                onClick={() => onStartWorkspace(ws.id)}
                                                                disabled={isStarting}
                                                            />
                                                        )}

                                                        <IconButton
                                                            icon="delete"
                                                            label="Delete workspace"
                                                            onClick={() => setToRemove(ws)}
                                                            disabled={removingWorkspaceId === ws.id}
                                                            danger
                                                        />

                                                        <button
                                                            type="button"
                                                            onClick={() => onOpenWorkspace(ws.id)}
                                                            className="ml-1 rounded-md bg-surface-container-high px-2.5 py-1 text-on-surface transition-colors hover:bg-primary hover:text-on-primary"
                                                            title="Open in IDE"
                                                        >
                                                            Open
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}

                                    {visible.length === 0 && (
                                        <tr>
                                            <td colSpan={4} className="px-space-lg py-space-lg text-center text-on-surface-variant">
                                                No workspaces match “{searchQuery}”.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            <CreateWorkspaceModal
                isOpen={isCreateOpen}
                onClose={() => setCreateOpen(false)}
                onCreated={(newWs) => {
                    setCreateOpen(false);
                    onOpenWorkspace(newWs.id);
                }}
            />

            <ConfirmDialog
                isOpen={Boolean(toRemove)}
                title="Delete Workspace"
                description={`Are you sure you want to delete "${toRemove?.name}"? All files, containers, and devnet state will be deleted.`}
                confirmLabel="Delete"
                variant="danger"
                onConfirm={() => {
                    if (toRemove) {
                        onRemoveWorkspace(toRemove.id);
                        setToRemove(null);
                    }
                }}
                onClose={() => setToRemove(null)}
            />
        </div>
    );
}

const STATUS = {
    running: { label: 'Running', dot: 'bg-primary', text: 'text-primary' },
    starting: { label: 'Starting…', dot: 'bg-secondary animate-pulse', text: 'text-secondary' },
    failed: { label: 'Failed', dot: 'bg-error', text: 'text-error' },
    stopped: { label: 'Stopped', dot: 'bg-outline', text: 'text-on-surface-variant' },
} as const;

function StatusPill({ state, title }: { state: keyof typeof STATUS; title?: string }) {
    const s = STATUS[state];
    return (
        <span title={title} className={`inline-flex items-center gap-1.5 font-code-sm text-code-sm ${s.text}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
            {s.label}
        </span>
    );
}

function IconButton({
    icon,
    label,
    onClick,
    disabled,
    danger,
}: {
    icon: string;
    label: string;
    onClick: () => void;
    disabled?: boolean;
    danger?: boolean;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            title={label}
            aria-label={label}
            className={`flex h-7 w-7 items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-50 ${
                danger ? 'hover:text-error' : 'hover:text-primary'
            }`}
        >
            <span className="material-symbols-outlined text-[16px]">{icon}</span>
        </button>
    );
}

function StateCard({
    icon,
    title,
    description,
    action,
    spinning,
}: {
    icon: string;
    title: string;
    description?: string;
    action?: { label: string; onClick: () => void };
    spinning?: boolean;
}) {
    return (
        <div className="flex flex-col items-center gap-space-sm rounded-xl border border-dashed border-outline-variant/40 px-space-lg py-12 text-center">
            <span className={`material-symbols-outlined text-[32px] text-on-surface-variant/60 ${spinning ? 'animate-spin' : ''}`}>
                {icon}
            </span>
            <span className="font-body-md text-body-md font-medium text-on-surface">{title}</span>
            {description && (
                <span className="max-w-sm font-body-sm text-body-sm text-on-surface-variant">{description}</span>
            )}
            {action && (
                <button
                    type="button"
                    onClick={action.onClick}
                    className="mt-space-xs rounded-lg bg-primary px-space-md py-1.5 font-body-sm text-body-sm font-medium text-on-primary transition-colors hover:bg-primary-fixed"
                >
                    {action.label}
                </button>
            )}
        </div>
    );
}
