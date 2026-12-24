import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { FiberStatus } from './fiber.api';

const { status, start } = vi.hoisted(() => ({ status: vi.fn(), start: vi.fn() }));
vi.mock('./fiber.api', async (orig) => ({
    ...(await orig<typeof import('./fiber.api')>()),
    fiberApi: { status, start, stop: vi.fn(), rpc: vi.fn() },
}));

import { FiberPanel } from './FiberPanel';

function renderPanel(running = true) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <FiberPanel workspaceId="ws-1" running={running} />
        </QueryClientProvider>,
    );
}

const node = (n: number, channels: FiberStatus['nodes'][number]['channels'] = []) => ({
    node: n,
    version: '0.9.0',
    running: true,
    pubkey: `02${n}`,
    addresses: [],
    peers: 1,
    rpcUrl: `http://ckb-node:${31713 + n}`,
    channels,
});

afterEach(() => {
    status.mockReset();
    start.mockReset();
});

describe('FiberPanel', () => {
    it('waits for the workspace to run', () => {
        renderPanel(false);
        expect(screen.getByText(/once the workspace is running/)).toBeTruthy();
        expect(status).not.toHaveBeenCalled();
    });

    it('asks for the devnet first', async () => {
        status.mockResolvedValue({ state: 'devnet-off', setup: null, nodes: [] });
        renderPanel();
        expect(await screen.findByText(/Start the devnet first/)).toBeTruthy();
    });

    it('starts Fiber with the chosen version and node count', async () => {
        status.mockResolvedValue({ state: 'off', setup: null, nodes: [] });
        start.mockResolvedValue({ state: 'running', setup: { version: '0.10.1', nodes: 2 }, nodes: [node(1), node(2)] });
        renderPanel();

        fireEvent.change(await screen.findByLabelText('Fiber version'), { target: { value: '0.10.1' } });
        fireEvent.change(screen.getByLabelText('Node count'), { target: { value: '2' } });
        fireEvent.click(screen.getByRole('button', { name: /Start Fiber/ }));

        expect(await screen.findByText('Open channel', { selector: 'h3' })).toBeTruthy();
        expect(start).toHaveBeenCalledWith('ws-1', { version: '0.10.1', nodes: 2, fresh: false });
    });

    it('shows nodes, channel balances and the payment forms when running', async () => {
        status.mockResolvedValue({
            state: 'running',
            setup: { version: '0.9.0', nodes: 2 },
            nodes: [
                node(1, [{ channelId: '0xc', peer: '022', state: 'ChannelReady', asset: 'ckb', localBalanceCkb: '490', remoteBalanceCkb: '10' }]),
                node(2),
            ],
        });
        renderPanel();

        expect(await screen.findByText('490 / 10')).toBeTruthy();
        expect(screen.getByText('FNN 0.9.0 · 2 nodes')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Create invoice' })).toBeTruthy();
        expect((screen.getByRole('button', { name: /^Pay$/ }) as HTMLButtonElement).disabled).toBe(true);
    });
});
