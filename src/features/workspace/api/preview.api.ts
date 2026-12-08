// src/features/workspace/api/preview.api.ts
//
// Web servers running in a workspace, and links to preview them. Previews are
// served from their own origin (see the backend's docs/PREVIEW.md); a one-time
// authUrl signs the browser in to that origin for the workspace owner.
import { apiClient } from '../../../lib/api-client';

export interface WorkspacePort {
    port: number;
    /** Address the server is bound to inside the workspace, e.g. 0.0.0.0 or 127.0.0.1. */
    address: string;
    /** Command line of the process listening, when it could be read. */
    process: string | null;
    /** Stable link to the preview; opening it signs in through the IDE when needed. */
    previewUrl: string;
}

export interface PreviewLink {
    port: number;
    previewUrl: string;
    /** One-time link (about a minute) that signs the browser in and opens `path`. */
    authUrl: string;
}

export const previewApi = {
    ports(workspaceId: string): Promise<WorkspacePort[]> {
        return apiClient<{ ports: WorkspacePort[] }>(`/workspaces/${workspaceId}/ports`).then((r) => r.ports);
    },

    open(workspaceId: string, port: number, path = '/'): Promise<PreviewLink> {
        return apiClient<PreviewLink>(`/workspaces/${workspaceId}/preview`, {
            method: 'POST',
            body: JSON.stringify({ port, path }),
        });
    },
};

/** The IDE page that signs in to a preview and forwards to it (works in a new tab). */
export function previewPagePath(workspaceId: string, port: number, path = '/') {
    const query = path && path !== '/' ? `?path=${encodeURIComponent(path)}` : '';
    return `/preview/${workspaceId}/${port}${query}`;
}

/** Keeps a preview path to something that starts with a single slash. */
export function normalizePreviewPath(input: string) {
    const trimmed = input.trim();
    if (!trimmed) return '/';
    const path = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return path.replace(/^\/+/, '/');
}
