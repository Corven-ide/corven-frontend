// src/features/workspace/components/PortsPanel.tsx
//
// The "Ports" tab: web servers listening in the workspace (Fiber and CKB node
// ports are left out by the backend), each openable in the preview pane or a
// new browser tab. Polls while the tab is visible.
'use client';

import { useEffect, useState } from 'react';
import { ExternalLink, PanelRight, RefreshCw } from 'lucide-react';

import { previewApi, previewPagePath, type WorkspacePort } from '../api/preview.api';

const POLL_MS = 5000;

interface PortsPanelProps {
    workspaceId: string;
    active: boolean;
    onOpenPreview: (port: number) => void;
}

export function PortsPanel({ workspaceId, active, onOpenPreview }: PortsPanelProps) {
    const [ports, setPorts] = useState<WorkspacePort[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [tick, setTick] = useState(0);

    useEffect(() => {
        if (!active) return;
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const load = async () => {
            setRefreshing(true);
            try {
                const next = await previewApi.ports(workspaceId);
                if (cancelled) return;
                setPorts(next);
                setError(null);
            } catch (e) {
                if (!cancelled) setError(e instanceof Error ? e.message : 'Could not list ports');
            } finally {
                if (!cancelled) {
                    setRefreshing(false);
                    timer = setTimeout(load, POLL_MS);
                }
            }
        };
        void load();

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [workspaceId, active, tick]);

    const openInNewTab = (port: number) => {
        window.open(previewPagePath(workspaceId, port), '_blank', 'noopener');
    };

    return (
        <div className="flex h-full min-h-0 flex-col text-[12px]">
            <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-outline-variant/30 px-3 text-on-surface-variant">
                <span>
                    Servers listening in the workspace. Bind to <code className="text-on-surface">0.0.0.0</code> and use relative URLs.
                </span>
                <button
                    type="button"
                    onClick={() => setTick((t) => t + 1)}
                    title="Refresh"
                    aria-label="Refresh ports"
                    className="flex h-6 w-6 items-center justify-center rounded-md transition hover:bg-surface-container-high hover:text-on-surface"
                >
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                </button>
            </div>

            <div className="min-h-0 flex-1 overflow-auto">
                {error && <p className="px-3 py-2 text-error">{error}</p>}
                {ports === null && !error && <p className="px-3 py-2 text-on-surface-variant">Looking for servers…</p>}
                {ports?.length === 0 && (
                    <p className="px-3 py-2 text-on-surface-variant">
                        No web servers yet. Start one in the terminal, e.g. <code className="text-on-surface">npm run dev -- --host 0.0.0.0</code>.
                    </p>
                )}
                {!!ports?.length && (
                    <table className="w-full border-collapse text-left">
                        <thead className="text-on-surface-variant">
                            <tr>
                                <th className="px-3 py-1.5 font-normal">Port</th>
                                <th className="px-3 py-1.5 font-normal">Process</th>
                                <th className="px-3 py-1.5 font-normal">Address</th>
                                <th className="px-3 py-1.5 font-normal">
                                    <span className="sr-only">Actions</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {ports.map((p) => (
                                <tr key={p.port} className="border-t border-outline-variant/20 hover:bg-surface-container">
                                    <td className="px-3 py-1.5 font-mono text-on-surface">{p.port}</td>
                                    <td className="max-w-[320px] truncate px-3 py-1.5 font-mono text-on-surface-variant" title={p.process ?? ''}>
                                        {p.process ?? '—'}
                                    </td>
                                    <td className="px-3 py-1.5 font-mono text-on-surface-variant">{p.address}</td>
                                    <td className="px-3 py-1.5">
                                        <div className="flex justify-end gap-1">
                                            <button
                                                type="button"
                                                onClick={() => onOpenPreview(p.port)}
                                                className="flex h-6 items-center gap-1 rounded-md px-2 text-on-surface-variant transition hover:bg-surface-container-high hover:text-on-surface"
                                            >
                                                <PanelRight className="h-3.5 w-3.5" /> Open in preview pane
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openInNewTab(p.port)}
                                                className="flex h-6 items-center gap-1 rounded-md px-2 text-on-surface-variant transition hover:bg-surface-container-high hover:text-on-surface"
                                            >
                                                <ExternalLink className="h-3.5 w-3.5" /> Open in new tab
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
