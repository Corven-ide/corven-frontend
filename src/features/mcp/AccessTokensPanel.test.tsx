import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AccessTokensPanel } from './AccessTokensPanel';
import { claudeCodeCommand, mcpEndpointUrl } from './access-tokens.api';

const api = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), revoke: vi.fn() }));
vi.mock('./access-tokens.api', async (orig) => ({
    ...(await orig<typeof import('./access-tokens.api')>()),
    accessTokensApi: api,
}));

const existing = {
    id: 't1',
    name: 'Cursor',
    prefix: 'cvn_pat_Ab12',
    expiresAt: '2027-03-01T00:00:00.000Z',
    lastUsedAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
};

function renderPanel(isGuest = false) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <AccessTokensPanel isGuest={isGuest} />
        </QueryClientProvider>,
    );
}

describe('mcp helpers', () => {
    it('builds an absolute endpoint from a relative or absolute API url', () => {
        expect(mcpEndpointUrl('/api', 'https://ide.example.com')).toBe('https://ide.example.com/api/mcp');
        expect(mcpEndpointUrl('https://api.example.com/api/', 'https://ide.example.com')).toBe('https://api.example.com/api/mcp');
        expect(claudeCodeCommand('https://x/api/mcp', 'cvn_pat_x')).toBe(
            'claude mcp add --transport http corven https://x/api/mcp --header "Authorization: Bearer cvn_pat_x"',
        );
    });
});

describe('AccessTokensPanel', () => {
    beforeEach(() => vi.clearAllMocks());

    it('lists tokens without their secret', async () => {
        api.list.mockResolvedValue([existing]);
        renderPanel();

        expect(await screen.findByText('Cursor')).toBeTruthy();
        expect(screen.getByText('cvn_pat_Ab12…')).toBeTruthy();
        expect(screen.getByText('Last used Never')).toBeTruthy();
    });

    it('creates a token, shows it once with setup filled in, then hides it', async () => {
        api.list.mockResolvedValue([]);
        api.create.mockResolvedValue({ ...existing, id: 't2', name: 'Laptop', token: 'cvn_pat_SECRET123' });
        renderPanel();

        fireEvent.change(screen.getByPlaceholderText(/Claude Code on my laptop/), { target: { value: 'Laptop' } });
        fireEvent.change(screen.getByDisplayValue('90 days'), { target: { value: '30' } });
        fireEvent.click(screen.getByRole('button', { name: /Create token/ }));

        await waitFor(() => expect(api.create).toHaveBeenCalled());
        expect(api.create.mock.calls[0][0]).toEqual({ name: 'Laptop', expiresInDays: 30 });

        const status = await screen.findByRole('status');
        expect(within(status).getByText('cvn_pat_SECRET123')).toBeTruthy();
        expect(screen.getByText(/claude mcp add .*cvn_pat_SECRET123/)).toBeTruthy();

        fireEvent.click(screen.getByText(/hide token/));
        expect(screen.queryByText(/cvn_pat_SECRET123/)).toBeNull();
    });

    it('revokes after confirmation', async () => {
        api.list.mockResolvedValue([existing]);
        api.revoke.mockResolvedValue({ revoked: true });
        renderPanel();

        fireEvent.click(await screen.findByRole('button', { name: 'Revoke Cursor' }));
        expect(api.revoke).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Revoke token' }));

        await waitFor(() => expect(api.revoke).toHaveBeenCalled());
        expect(api.revoke.mock.calls[0][0]).toBe('t1');
    });

    it('tells guests to sign in and does not call the API', () => {
        renderPanel(true);

        expect(screen.getByText(/Guest sessions can't use MCP/)).toBeTruthy();
        expect(api.list).not.toHaveBeenCalled();
        expect(screen.queryByRole('button', { name: /Create token/ })).toBeNull();
    });
});
