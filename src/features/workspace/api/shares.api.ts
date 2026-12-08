// src/features/workspace/api/shares.api.ts
//
// Read-only share links (backend docs/SHARING.md): the owner makes a
// 30-minute link; anyone with it can browse the files and watch builds and
// tests, without an account.
import { apiClient } from '../../../lib/api-client';
import type { WorkspaceEntry, WorkspaceFile } from '../types/workspace.types';

export interface WorkspaceShare {
    id: string;
    expiresAt: string;
    createdAt: string;
    views: number;
    lastViewAt?: string | null;
}

export interface CreatedShare extends WorkspaceShare {
    /** Shown once; only its hash is stored. */
    url: string;
}

export interface SharedWorkspaceInfo {
    workspace: { name: string; status: string };
    ownerName: string | null;
    expiresAt: string;
    readOnly: true;
}

export interface OwnerPresence {
    path: string | null;
    line: number | null;
    updatedAt: string | null;
}

const shared = (token: string, path = '') => `/shared/${encodeURIComponent(token)}${path}`;

export const sharesApi = {
    // -- owner
    create(workspaceId: string): Promise<CreatedShare> {
        return apiClient<CreatedShare>(`/workspaces/${workspaceId}/shares`, { method: 'POST' });
    },
    list(workspaceId: string): Promise<WorkspaceShare[]> {
        return apiClient<{ shares: WorkspaceShare[] }>(`/workspaces/${workspaceId}/shares`).then((r) => r.shares);
    },
    revoke(workspaceId: string, shareId: string) {
        return apiClient(`/workspaces/${workspaceId}/shares/${shareId}`, { method: 'DELETE' });
    },
    revokeAll(workspaceId: string) {
        return apiClient(`/workspaces/${workspaceId}/shares`, { method: 'DELETE' });
    },
    setPresence(workspaceId: string, presence: { path: string | null; line: number | null }) {
        return apiClient<{ sharing: boolean }>(`/workspaces/${workspaceId}/shares/presence`, {
            method: 'PUT',
            body: JSON.stringify(presence),
        });
    },

    // -- viewer (no account; never sends the viewer's own session)
    info(token: string): Promise<SharedWorkspaceInfo> {
        return apiClient<SharedWorkspaceInfo>(shared(token), { authenticated: false });
    },
    files(token: string): Promise<WorkspaceEntry[]> {
        return apiClient<WorkspaceEntry[]>(shared(token, '/files'), { authenticated: false });
    },
    read(token: string, path: string): Promise<WorkspaceFile> {
        return apiClient<WorkspaceFile>(shared(token, `/files/content?${new URLSearchParams({ path })}`), { authenticated: false });
    },
    presence(token: string): Promise<OwnerPresence> {
        return apiClient<OwnerPresence>(shared(token, '/presence'), { authenticated: false });
    },
};

/** "27:05" until `expiresAt`, or "0:00". */
export function timeLeft(expiresAt: string, now = Date.now()) {
    const seconds = Math.max(0, Math.floor((new Date(expiresAt).getTime() - now) / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
