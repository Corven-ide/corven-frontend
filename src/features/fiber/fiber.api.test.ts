import { afterEach, describe, expect, it, vi } from 'vitest';

const { apiClient } = vi.hoisted(() => ({ apiClient: vi.fn() }));
vi.mock('../../lib/api-client', () => ({ apiClient }));

import { ckbToShannonsHex, newInvoice, openChannel, payInvoice, shannonsHexToCkb } from './fiber.api';

const WS = 'ws-1';
const noWait = () => Promise.resolve();

/** Answers Fiber RPC calls by method; anything else is an empty result. */
function rpcReplies(replies: Record<string, (params: any, node: number) => unknown>) {
    apiClient.mockImplementation(async (_path: string, options: { body: string }) => {
        const { node, method, params } = JSON.parse(options.body);
        const reply = replies[method];
        return reply ? reply(params, node) : { result: null };
    });
}

afterEach(() => apiClient.mockReset());

describe('CKB amounts', () => {
    it('converts CKB to hex shannons', () => {
        expect(ckbToShannonsHex('1')).toBe('0x5f5e100');
        expect(ckbToShannonsHex('1.5')).toBe('0x8f0d180');
        expect(ckbToShannonsHex(' 500 ')).toBe('0xba43b7400');
        expect(ckbToShannonsHex('0.00000001')).toBe('0x1');
    });

    it('refuses amounts that are not positive CKB numbers', () => {
        expect(() => ckbToShannonsHex('0')).toThrow(/more than 0/);
        expect(() => ckbToShannonsHex('-1')).toThrow(/amount in CKB/);
        expect(() => ckbToShannonsHex('1.123456789')).toThrow(/amount in CKB/);
        expect(() => ckbToShannonsHex('abc')).toThrow(/amount in CKB/);
    });

    it('converts hex shannons back to CKB', () => {
        expect(shannonsHexToCkb('0x5f5e100')).toBe('1');
        expect(shannonsHexToCkb('0x8f0d180')).toBe('1.5');
        expect(shannonsHexToCkb('0x4c4b40')).toBe('0.05');
        expect(shannonsHexToCkb(undefined)).toBeNull();
        expect(shannonsHexToCkb('nope')).toBeNull();
    });
});

describe('openChannel', () => {
    it('connects to the peer, funds the channel and waits until it is ready', async () => {
        let polls = 0;
        const calls: string[] = [];
        rpcReplies({
            node_info: (_p, node) => (calls.push(`node_info@${node}`), { result: { pubkey: '02ab', addresses: ['/ip4/1.2.3.4/tcp/8345/p2p/Qm'] } }),
            connect_peer: (_p, node) => (calls.push(`connect_peer@${node}`), { result: null }),
            open_channel: (params, node) => {
                calls.push(`open_channel@${node}`);
                expect(params[0]).toEqual({ pubkey: '02ab', funding_amount: '0xba43b7400', public: true });
                return { result: { temporary_channel_id: '0x1' } };
            },
            list_channels: () => ({
                result: { channels: ++polls < 2 ? [{ state: { state_name: 'NegotiatingFunding' } }] : [{ channel_id: '0xc1', state: { state_name: 'ChannelReady' } }] },
            }),
        });

        const progress: string[] = [];
        const result = await openChannel(WS, 1, 2, '500', (m) => progress.push(m), noWait);

        expect(result).toEqual({ state: 'ChannelReady', channelId: '0xc1' });
        expect(calls).toEqual(['node_info@2', 'connect_peer@1', 'open_channel@1']);
        expect(progress[0]).toMatch(/Connecting node 1 to node 2/);
    });

    it('ignores a ready UDT channel to the same peer', async () => {
        rpcReplies({
            node_info: () => ({ result: { pubkey: '02ab', addresses: ['/ip4/x'] } }),
            list_channels: () => ({ result: { channels: [{ channel_id: '0xu', state: { state_name: 'ChannelReady' }, funding_udt_type_script: {} }] } }),
        });
        await expect(openChannel(WS, 1, 2, '500', undefined, noWait)).resolves.toEqual({ state: 'pending' });
    });

    it('refuses the same node on both ends', async () => {
        await expect(openChannel(WS, 2, 2, '500')).rejects.toThrow(/two different nodes/);
        expect(apiClient).not.toHaveBeenCalled();
    });
});

describe('invoices and payments', () => {
    it('creates a CKB invoice on the receiving node', async () => {
        rpcReplies({
            new_invoice: (params, node) => {
                expect(node).toBe(2);
                expect(params[0]).toMatchObject({ amount: '0x3b9aca00', currency: 'Fibd', hash_algorithm: 'sha256' });
                return { result: { invoice_address: 'fibd1...', invoice: { data: { payment_hash: '0xph' } } } };
            },
        });
        await expect(newInvoice(WS, 2, '10')).resolves.toEqual({ invoice: 'fibd1...', paymentHash: '0xph' });
    });

    it('pays and waits for the payment to finish', async () => {
        let polls = 0;
        rpcReplies({
            send_payment: (params) => (expect(params[0]).toEqual({ invoice: 'fibd1abc' }), { result: { payment_hash: '0xph', status: 'Created' } }),
            get_payment: () => ({ result: ++polls < 3 ? { status: 'Inflight' } : { status: 'Success', fee: '0x0' } }),
        });
        await expect(payInvoice(WS, 1, '  fibd1abc ', noWait)).resolves.toEqual({ status: 'Success', fee: '0x0' });
        expect(polls).toBe(3);
    });

    it('explains a route failure', async () => {
        rpcReplies({ send_payment: () => ({ error: { message: 'Send payment error: Failed to build route, no path found' } }) });
        await expect(payInvoice(WS, 1, 'fibd1abc', noWait)).rejects.toThrow(/no path found.*pay in the direction/);
    });
});
