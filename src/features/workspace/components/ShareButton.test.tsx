import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ShareButton } from './ShareButton';
import { timeLeft } from '../api/shares.api';

const api = vi.hoisted(() => ({
    create: vi.fn(),
    list: vi.fn(),
    revoke: vi.fn(),
    revokeAll: vi.fn(),
    setPresence: vi.fn(),
}));
vi.mock('../api/shares.api', async (orig) => ({
    ...(await orig<typeof import('../api/shares.api')>()),
    sharesApi: api,
}));

const in30 = () => new Date(Date.now() + 30 * 60_000).toISOString();
const URL = 'https://corvanide.space/share/cvs_abc';

beforeEach(() => {
    api.list.mockResolvedValue([]);
    api.setPresence.mockResolvedValue({ sharing: true });
});
afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
});

describe('timeLeft', () => {
    it('counts down minutes and seconds', () => {
        expect(timeLeft(new Date(65_000).toISOString(), 0)).toBe('1:05');
        expect(timeLeft(new Date(0).toISOString(), 5_000)).toBe('0:00');
    });
});

describe('ShareButton', () => {
    it('creates a link, shows it once and lets you copy it', async () => {
        const expiresAt = in30();
        api.create.mockResolvedValue({ id: 's1', url: URL, expiresAt, createdAt: 'now', views: 0 });
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.assign(navigator, { clipboard: { writeText } });

        render(<ShareButton workspaceId="ws1" activePath="a/main.rs" line={3} />);
        fireEvent.click(screen.getByRole('button', { name: /^share$/i }));
        expect(screen.getByRole('dialog', { name: /share workspace/i })).toBeTruthy();

        api.list.mockResolvedValue([{ id: 's1', expiresAt, createdAt: 'now', views: 0 }]);
        fireEvent.click(screen.getByRole('button', { name: /create 30-minute link/i }));

        const input = (await screen.findByLabelText('Share link')) as HTMLInputElement;
        expect(input.value).toBe(URL);
        expect(api.create).toHaveBeenCalledWith('ws1');

        fireEvent.click(screen.getByRole('button', { name: /copy/i }));
        await waitFor(() => expect(writeText).toHaveBeenCalledWith(URL));
        expect(await screen.findByText(/sharing · 29:5\d|sharing · 30:00/i)).toBeTruthy();
    });

    it('tells viewers which file is open while sharing', async () => {
        api.list.mockResolvedValue([{ id: 's1', expiresAt: in30(), createdAt: 'now', views: 2 }]);
        render(<ShareButton workspaceId="ws1" activePath="a/main.rs" line={7} />);
        await waitFor(() => expect(api.setPresence).toHaveBeenCalledWith('ws1', { path: 'a/main.rs', line: 7 }), { timeout: 2000 });
    });

    it('does not report the open file when nothing is shared', async () => {
        render(<ShareButton workspaceId="ws1" activePath="a/main.rs" line={7} />);
        await act(() => new Promise((r) => setTimeout(r, 600)));
        expect(api.setPresence).not.toHaveBeenCalled();
    });

    it('revokes a link', async () => {
        api.list.mockResolvedValue([{ id: 's1', expiresAt: in30(), createdAt: 'now', views: 1 }]);
        api.revoke.mockResolvedValue({ revoked: true });
        render(<ShareButton workspaceId="ws1" activePath={null} line={null} />);
        fireEvent.click(await screen.findByRole('button', { name: /sharing/i }));
        expect(await screen.findByText('1 view', { exact: false })).toBeTruthy();

        api.list.mockResolvedValue([]);
        fireEvent.click(screen.getByRole('button', { name: /revoke/i }));
        await waitFor(() => expect(api.revoke).toHaveBeenCalledWith('ws1', 's1'));
        expect(await screen.findByRole('button', { name: /create 30-minute link/i })).toBeTruthy();
    });

    it('shows why a link could not be made', async () => {
        api.create.mockRejectedValue(new Error('This workspace already has 5 active share links. Revoke one first.'));
        render(<ShareButton workspaceId="ws1" activePath={null} line={null} />);
        fireEvent.click(screen.getByRole('button', { name: /^share$/i }));
        fireEvent.click(screen.getByRole('button', { name: /create 30-minute link/i }));
        expect(await screen.findByText(/already has 5 active share links/)).toBeTruthy();
    });
});
