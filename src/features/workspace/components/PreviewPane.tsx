// src/features/workspace/components/PreviewPane.tsx
//
// A browser pane beside the editor showing a web server running in the
// workspace. The frame is on the preview origin, so the IDE can't read where
// it navigated; the address bar sets the path to open.
'use client';

import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, RotateCw, X } from 'lucide-react';

import { normalizePreviewPath, previewApi, previewPagePath } from '../api/preview.api';

interface PreviewPaneProps {
    workspaceId: string;
    port: number;
    onClose: () => void;
}

export function PreviewPane({ workspaceId, port, onClose }: PreviewPaneProps) {
    const [path, setPath] = useState('/');
    const [address, setAddress] = useState('/');
    const [src, setSrc] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [frameKey, setFrameKey] = useState(0);

    const load = useCallback(
        async (target: string) => {
            setError(null);
            try {
                // A fresh one-time link each time also renews the preview session.
                const link = await previewApi.open(workspaceId, port, target);
                setSrc(link.authUrl);
                setFrameKey((k) => k + 1);
            } catch (e) {
                setSrc(null);
                setError(e instanceof Error ? e.message : 'Could not open the preview');
            }
        },
        [workspaceId, port],
    );

    useEffect(() => {
        setPath('/');
        setAddress('/');
        void load('/');
    }, [load]);

    const go = (value: string) => {
        const next = normalizePreviewPath(value);
        setPath(next);
        setAddress(next);
        void load(next);
    };

    return (
        <section className="flex h-full min-h-0 w-full flex-col bg-surface" aria-label={`Preview of port ${port}`}>
            <header className="flex h-9 shrink-0 items-center gap-1 border-b border-outline-variant/30 px-2">
                <span className="shrink-0 rounded-md bg-surface-container-high px-2 py-0.5 font-mono text-[11px] text-on-surface">:{port}</span>
                <button
                    type="button"
                    onClick={() => void load(path)}
                    title="Reload"
                    aria-label="Reload preview"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-on-surface-variant transition hover:bg-surface-container-high hover:text-on-surface"
                >
                    <RotateCw className="h-3.5 w-3.5" />
                </button>
                <form
                    className="min-w-0 flex-1"
                    onSubmit={(event) => {
                        event.preventDefault();
                        go(address);
                    }}
                >
                    <input
                        value={address}
                        onChange={(event) => setAddress(event.target.value)}
                        aria-label="Preview path"
                        spellCheck={false}
                        className="h-6 w-full rounded-md bg-surface-container px-2 font-mono text-[12px] text-on-surface outline-none focus:ring-1 focus:ring-primary"
                    />
                </form>
                <a
                    href={previewPagePath(workspaceId, port, path)}
                    target="_blank"
                    rel="noopener"
                    title="Open in new tab"
                    aria-label="Open preview in new tab"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-on-surface-variant transition hover:bg-surface-container-high hover:text-on-surface"
                >
                    <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                    type="button"
                    onClick={onClose}
                    title="Close preview"
                    aria-label="Close preview"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-on-surface-variant transition hover:bg-surface-container-high hover:text-on-surface"
                >
                    <X className="h-4 w-4" />
                </button>
            </header>

            <div className="relative min-h-0 flex-1 bg-white">
                {error ? (
                    <div className="flex h-full items-center justify-center bg-surface p-4 text-center text-[12px] text-on-surface-variant">
                        {error}
                    </div>
                ) : src ? (
                    <iframe
                        key={frameKey}
                        src={src}
                        title={`Workspace port ${port}`}
                        className="h-full w-full border-0"
                        // Its own origin, so scripts and same-origin are safe to allow.
                        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
                        allow="clipboard-read; clipboard-write"
                    />
                ) : (
                    <div className="flex h-full items-center justify-center bg-surface text-[12px] text-on-surface-variant">Opening…</div>
                )}
            </div>
        </section>
    );
}
