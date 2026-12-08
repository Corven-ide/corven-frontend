// src/features/workspace/hooks/useShareStream.ts
//
// Live build and test output for a share-link viewer: connects to the
// terminal service's /share namespace with the link's token (no account) and
// collects the owner's build:* and test:* events.
import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';

import { terminalServiceOrigin } from '../../../config/env';

export type RunKind = 'build' | 'test';

export interface SharedRun {
    id: string;
    kind: RunKind;
    status: 'running' | 'success' | 'error' | 'cancelled';
    output: string;
    startedAt: string;
}

const MAX_RUNS = 10;
const MAX_OUTPUT = 200_000;

type Payload = { workspaceId: string; buildId?: string; runId?: string; data?: string; status?: string; exitCode?: number; startedAt?: string };

export function useShareStream(token: string, enabled: boolean) {
    const [runs, setRuns] = useState<SharedRun[]>([]);
    const [connected, setConnected] = useState(false);
    const [ended, setEnded] = useState(false);

    useEffect(() => {
        if (!enabled) return;
        const socket = io(`${terminalServiceOrigin}/share`, {
            transports: ['websocket'],
            auth: { shareToken: token },
            reconnectionAttempts: 10,
        });

        const update = (kind: RunKind, p: Payload, change: (run: SharedRun) => SharedRun) => {
            const id = (kind === 'build' ? p.buildId : p.runId) ?? 'run';
            setRuns((current) => {
                const index = current.findIndex((r) => r.id === id);
                if (index === -1) {
                    const run = change({ id, kind, status: 'running', output: '', startedAt: p.startedAt ?? new Date().toISOString() });
                    return [run, ...current].slice(0, MAX_RUNS);
                }
                const next = [...current];
                next[index] = change(next[index]);
                return next;
            });
        };

        for (const kind of ['build', 'test'] as const) {
            socket.on(`${kind}:started`, (p: Payload) => update(kind, p, (r) => ({ ...r, status: 'running' })));
            socket.on(`${kind}:output`, (p: Payload) =>
                update(kind, p, (r) => ({ ...r, output: (r.output + (p.data ?? '')).slice(-MAX_OUTPUT) })),
            );
            socket.on(`${kind}:finished`, (p: Payload) =>
                update(kind, p, (r) => ({
                    ...r,
                    status: p.status === 'success' || p.exitCode === 0 ? 'success' : 'error',
                })),
            );
            socket.on(`${kind}:cancelled`, (p: Payload) => update(kind, p, (r) => ({ ...r, status: 'cancelled' })));
        }
        socket.on('share:ready', () => setConnected(true));
        socket.on('share:ended', () => {
            setEnded(true);
            socket.disconnect();
        });
        socket.on('disconnect', () => setConnected(false));

        return () => {
            socket.disconnect();
        };
    }, [token, enabled]);

    return { runs, connected, ended };
}
