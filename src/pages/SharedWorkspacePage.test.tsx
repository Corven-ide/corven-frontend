import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import SharedWorkspacePage, { buildTree } from './SharedWorkspacePage';
import { ApiError } from '../lib/api-client';

const api = vi.hoisted(() => ({
    info: vi.fn(),
    files: vi.fn(),
    read: vi.fn(),
    presence: vi.fn(),
}));
vi.mock('../features/workspace/api/shares.api', async (orig) => ({
    ...(await orig<typeof import('../features/workspace/api/shares.api')>()),
    sharesApi: api,
}));

const stream = vi.hoisted(() => ({ value: { runs: [] as any[], connected: true, ended: false } }));
vi.mock('../features/workspace/hooks/useShareStream', () => ({ useShareStream: () => stream.value }));

const TOKEN = 'cvs_' + 'a'.repeat(43);

function renderPage() {
    return render(
        <MemoryRouter initialEntries={[`/share/${TOKEN}`]}>
            <Routes>
                <Route path="/share/:token" element={<SharedWorkspacePage />} />
            </Routes>
        </MemoryRouter>,
    );
}

beforeEach(() => {
    api.info.mockResolvedValue({
        workspace: { name: 'agent-market', status: 'RUNNING' },
        ownerName: 'Leston',
        expiresAt: new Date(Date.now() + 20 * 60_000).toISOString(),
        readOnly: true,
    });
    api.files.mockResolvedValue([
        { name: 'agent-market', path: 'agent-market', type: 'directory' },
        { name: 'buyer.ts', path: 'agent-market/src/buyer.ts', type: 'file' },
        { name: 'README.md', path: 'agent-market/README.md', type: 'file' },
    ]);
    api.presence.mockResolvedValue({ path: 'agent-market/src/buyer.ts', line: 2, updatedAt: 'now' });
    api.read.mockImplementation(async (_t: string, path: string) => ({ path, content: `// ${path}\nconst x = 1;` }));
    stream.value = { runs: [], connected: true, ended: false };
});
afterEach(() => vi.clearAllMocks());

describe('buildTree', () => {
    it('nests files under folders, folders first', () => {
        const tree = buildTree([
            { name: 'b.rs', path: 'p/b.rs', type: 'file' },
            { name: 'src', path: 'p/src', type: 'directory' },
            { name: 'a.rs', path: 'p/src/a.rs', type: 'file' },
        ]);
        expect(tree).toHaveLength(1);
        expect(tree[0].children.map((c) => c.name)).toEqual(['src', 'b.rs']);
        expect(tree[0].children[0].children.map((c) => c.path)).toEqual(['p/src/a.rs']);
    });
});

describe('SharedWorkspacePage', () => {
    it('shows the workspace read-only and follows the owner', async () => {
        renderPage();
        expect(await screen.findByText('agent-market', { selector: 'span' })).toBeTruthy();
        expect(screen.getByText('Read-only')).toBeTruthy();
        expect(screen.getByText('shared by Leston')).toBeTruthy();
        expect(api.info).toHaveBeenCalledWith(TOKEN);

        // Follows the owner's open file and opens its folders.
        await waitFor(() => expect(api.read).toHaveBeenCalledWith(TOKEN, 'agent-market/src/buyer.ts'));
        expect(await screen.findByText('owner is here')).toBeTruthy();
        expect(screen.getByRole('button', { name: /buyer\.ts/ })).toBeTruthy();
        expect(document.querySelector('.cm-content')?.getAttribute('contenteditable')).toBe('false');
    });

    it('lets the viewer open another file, which stops following', async () => {
        renderPage();
        fireEvent.click(await screen.findByRole('button', { name: 'README.md' }));
        await waitFor(() => expect(api.read).toHaveBeenCalledWith(TOKEN, 'agent-market/README.md'));
        expect((screen.getByLabelText('Follow owner') as HTMLInputElement).checked).toBe(false);
    });

    it('shows live build output', async () => {
        stream.value = {
            connected: true,
            ended: false,
            runs: [{ id: 'b1', kind: 'build', status: 'running', output: 'Compiling agent-market', startedAt: 'now' }],
        };
        renderPage();
        expect(await screen.findByText('Compiling agent-market')).toBeTruthy();
        expect(screen.getByText(/Build · Running/)).toBeTruthy();
    });

    it('says when the link has ended', async () => {
        api.info.mockRejectedValue(new ApiError('This share link has ended or does not exist', 404));
        renderPage();
        expect(await screen.findByText('This share link has ended or does not exist.')).toBeTruthy();
        expect(api.files).not.toHaveBeenCalled();
    });

    it('ends when the owner revokes the link', async () => {
        const { rerender } = renderPage();
        await screen.findByText('Read-only');
        stream.value = { runs: [], connected: false, ended: true };
        rerender(
            <MemoryRouter initialEntries={[`/share/${TOKEN}`]}>
                <Routes>
                    <Route path="/share/:token" element={<SharedWorkspacePage />} />
                </Routes>
            </MemoryRouter>,
        );
        expect(await screen.findByText(/owner stopped sharing/)).toBeTruthy();
    });
});
