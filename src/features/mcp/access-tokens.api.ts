// src/features/mcp/access-tokens.api.ts
//
// Personal access tokens for the MCP endpoint (/api/mcp). The token itself
// is returned only by create(); list() never includes it.

import { env } from '../../config/env';
import { apiClient } from '../../lib/api-client';

export interface AccessToken {
    id: string;
    name: string;
    /** First characters, e.g. "cvn_pat_ab12", to tell tokens apart. */
    prefix: string;
    expiresAt: string | null;
    lastUsedAt: string | null;
    createdAt: string;
}

export interface CreatedAccessToken extends AccessToken {
    token: string;
}

export const EXPIRY_OPTIONS: Array<{ days: number | null; label: string }> = [
    { days: 7, label: '7 days' },
    { days: 30, label: '30 days' },
    { days: 90, label: '90 days' },
    { days: 365, label: '1 year' },
    { days: null, label: 'No expiry' },
];

export const accessTokenKeys = { all: ['access-tokens'] as const };

export const accessTokensApi = {
    list: () => apiClient<AccessToken[]>('/tokens'),
    create: (body: { name: string; expiresInDays: number | null }) =>
        apiClient<CreatedAccessToken>('/tokens', { method: 'POST', body: JSON.stringify(body) }),
    revoke: (id: string) => apiClient<{ revoked: boolean }>(`/tokens/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

/** Absolute MCP endpoint URL; VITE_API_URL may be relative ("/api"). */
export function mcpEndpointUrl(apiUrl = env.apiUrl, origin = globalThis.location?.origin ?? ''): string {
    const base = new URL(apiUrl.replace(/\/+$/, '') + '/', origin || undefined);
    return new URL('mcp', base).toString();
}

export function claudeCodeCommand(url: string, token: string): string {
    return `claude mcp add --transport http corven ${url} --header "Authorization: Bearer ${token}"`;
}

export function mcpJsonConfig(url: string, token: string): string {
    return JSON.stringify({ mcpServers: { corven: { url, headers: { Authorization: `Bearer ${token}` } } } }, null, 2);
}
