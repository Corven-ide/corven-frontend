// src/features/fiber/fiber.api.ts
//
// Fiber (payment channels) on the workspace devnet, for the IDE's Fiber panel.
// Start/stop/status use the gateway's Fiber routes; channels, invoices and
// payments go through its Fiber RPC relay, following the same steps as the
// MCP tools (fiber_open_channel, fiber_new_invoice, fiber_pay).

import { apiClient } from '../../lib/api-client';

export const FIBER_VERSIONS = ['0.9.0', '0.10.1', '0.11.0-rc2'] as const;
export type FiberVersion = (typeof FIBER_VERSIONS)[number];

export interface FiberChannel {
    channelId: string;
    peer: string;
    state: string;
    asset: 'ckb' | 'udt';
    localBalanceCkb: string | null;
    remoteBalanceCkb: string | null;
}

export interface FiberNode {
    node: number;
    version: string;
    running: boolean;
    pubkey: string | null;
    addresses: string[];
    peers: number;
    rpcUrl: string;
    lsp?: boolean;
    channels: FiberChannel[];
}

export interface FiberStatus {
    state: 'devnet-off' | 'off' | 'running' | 'partial';
    setup: { version: string; nodes: number; lspNode?: number | null } | null;
    nodes: FiberNode[];
    hint?: string;
}

export interface FiberPayment {
    status: string;
    payment_hash?: string;
    fee?: string;
    failed_error?: string | null;
    hint?: string;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** "1.5" CKB -> "0x8f0d180" shannons (8 decimals). */
export function ckbToShannonsHex(amount: string): string {
    const match = /^(\d{1,12})(?:\.(\d{1,8}))?$/.exec(amount.trim());
    if (!match) throw new Error(`Enter an amount in CKB, e.g. 100 or 0.5`);
    const shannons = BigInt(match[1]) * 100_000_000n + BigInt((match[2] ?? '').padEnd(8, '0') || '0');
    if (shannons <= 0n) throw new Error('The amount must be more than 0');
    return `0x${shannons.toString(16)}`;
}

/** Hex shannons -> CKB string, e.g. "0x5f5e100" -> "1". */
export function shannonsHexToCkb(hex: string | undefined | null): string | null {
    if (!hex) return null;
    try {
        const value = BigInt(hex);
        const whole = value / 100_000_000n;
        const fraction = (value % 100_000_000n).toString().padStart(8, '0').replace(/0+$/, '');
        return fraction ? `${whole}.${fraction}` : String(whole);
    } catch {
        return null;
    }
}

export const fiberApi = {
    status(workspaceId: string) {
        return apiClient<FiberStatus>(`/workspaces/${workspaceId}/fiber`);
    },
    start(workspaceId: string, options: { version?: FiberVersion; nodes?: number; fresh?: boolean }) {
        return apiClient<FiberStatus>(`/workspaces/${workspaceId}/fiber/start`, { method: 'POST', body: JSON.stringify(options) });
    },
    stop(workspaceId: string) {
        return apiClient<unknown>(`/workspaces/${workspaceId}/fiber/stop`, { method: 'POST' });
    },
    /** One Fiber node JSON-RPC call; returns its result, or throws its error. */
    async rpc<T = any>(workspaceId: string, node: number, method: string, params: unknown[] = []): Promise<T> {
        const response = await apiClient<{ result?: T; error?: { message?: string } }>(`/workspaces/${workspaceId}/fiber/rpc`, {
            method: 'POST',
            body: JSON.stringify({ node, method, params }),
        });
        if (response?.error) {
            const message = String(response.error.message ?? JSON.stringify(response.error));
            const hint = /no path found|insufficient balance|outbound liquidity/i.test(message)
                ? ' A channel can only send what its sender holds, and a new channel starts with everything on the funder’s side. Pay less, or pay in the direction the channels were funded.'
                : '';
            throw new Error(`${method} failed: ${message}${hint}`);
        }
        return response?.result as T;
    },
};

/**
 * Connects two nodes and opens a CKB channel funded by `from`, then waits
 * (up to about 2 minutes) until it is ChannelReady.
 */
export async function openChannel(
    workspaceId: string,
    from: number,
    to: number,
    amountCkb: string,
    onProgress: (message: string) => void = () => undefined,
    wait = sleep,
): Promise<{ state: 'ChannelReady' | 'pending'; channelId?: string }> {
    if (from === to) throw new Error('Choose two different nodes');
    const funding = ckbToShannonsHex(amountCkb);
    const target = await fiberApi.rpc(workspaceId, to, 'node_info');
    const address = target?.addresses?.[0];
    if (!target?.pubkey || !address) throw new Error(`Node ${to} has no address yet. Is Fiber running?`);

    onProgress(`Connecting node ${from} to node ${to}…`);
    // Fails harmlessly when the nodes are already peers.
    await fiberApi.rpc(workspaceId, from, 'connect_peer', [{ pubkey: target.pubkey, address }]).catch(() => undefined);
    await wait(1_500);

    onProgress(`Opening a ${amountCkb} CKB channel…`);
    await fiberApi.rpc(workspaceId, from, 'open_channel', [{ pubkey: target.pubkey, funding_amount: funding, public: true }]);

    for (let i = 0; i < 40; i++) {
        await wait(3_000);
        const list = await fiberApi.rpc(workspaceId, from, 'list_channels', [{ pubkey: target.pubkey }]);
        const ready = (list?.channels ?? []).find((c: any) => c.state?.state_name === 'ChannelReady' && !c.funding_udt_type_script);
        if (ready) return { state: 'ChannelReady', channelId: ready.channel_id };
        onProgress(`Waiting for the funding transaction… (${(i + 1) * 3} s)`);
    }
    return { state: 'pending' };
}

/** A CKB invoice on `node`, the one that receives the payment. */
export async function newInvoice(workspaceId: string, node: number, amountCkb: string, description = 'Corven payment') {
    const result = await fiberApi.rpc(workspaceId, node, 'new_invoice', [
        {
            amount: ckbToShannonsHex(amountCkb),
            currency: 'Fibd',
            description,
            expiry: '0xe10', // 1 hour
            hash_algorithm: 'sha256',
        },
    ]);
    return { invoice: String(result?.invoice_address ?? ''), paymentHash: result?.invoice?.data?.payment_hash ?? null };
}

/** Pays an invoice from `node` and waits (up to about 40 s) for Success or Failed. */
export async function payInvoice(workspaceId: string, node: number, invoice: string, wait = sleep): Promise<FiberPayment> {
    const sent = await fiberApi.rpc(workspaceId, node, 'send_payment', [{ invoice: invoice.trim() }]);
    const hash = sent?.payment_hash;
    if (!hash) return sent;
    for (let i = 0; i < 20; i++) {
        const payment = await fiberApi.rpc<FiberPayment>(workspaceId, node, 'get_payment', [{ payment_hash: hash }]);
        if (payment?.status === 'Success' || payment?.status === 'Failed') return payment;
        await wait(2_000);
    }
    return { status: 'Inflight', payment_hash: hash, hint: 'Still in flight. Check again in a moment.' };
}
