import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PortsPanel } from './PortsPanel';
import { normalizePreviewPath, previewPagePath } from '../api/preview.api';

const WS = '2705e754-6f4c-479a-8b70-ca90ba2b98d9';

const { ports } = vi.hoisted(() => ({ ports: vi.fn() }));
vi.mock('../api/preview.api', async (orig) => ({
    ...(await orig<typeof import('../api/preview.api')>()),
    previewApi: { ports, open: vi.fn() },
}));

afterEach(() => {
    ports.mockReset();
    vi.restoreAllMocks();
});

describe('preview links', () => {
    it('builds the IDE sign-in page path', () => {
        expect(previewPagePath(WS, 3000)).toBe(`/preview/${WS}/3000`);
        expect(previewPagePath(WS, 3000, '/api/state?x=1')).toBe(`/preview/${WS}/3000?path=%2Fapi%2Fstate%3Fx%3D1`);
    });

    it('keeps paths to a single leading slash', () => {
        expect(normalizePreviewPath('')).toBe('/');
        expect(normalizePreviewPath('dashboard')).toBe('/dashboard');
        expect(normalizePreviewPath('//evil.example/x')).toBe('/evil.example/x');
    });
});

describe('PortsPanel', () => {
    it('lists servers and opens them in the pane or a new tab', async () => {
        ports.mockResolvedValue([{ port: 3000, address: '0.0.0.0', process: 'node src/buyer.ts', previewUrl: 'x' }]);
        const onOpenPreview = vi.fn();
        const open = vi.spyOn(window, 'open').mockReturnValue(null);

        render(<PortsPanel workspaceId={WS} active onOpenPreview={onOpenPreview} />);

        expect(await screen.findByText('node src/buyer.ts')).toBeTruthy();
        expect(ports).toHaveBeenCalledWith(WS);

        fireEvent.click(screen.getByRole('button', { name: /open in preview pane/i }));
        expect(onOpenPreview).toHaveBeenCalledWith(3000);

        fireEvent.click(screen.getByRole('button', { name: /open in new tab/i }));
        expect(open).toHaveBeenCalledWith(`/preview/${WS}/3000`, '_blank', 'noopener');
    });

    it('does not poll while hidden', () => {
        render(<PortsPanel workspaceId={WS} active={false} onOpenPreview={vi.fn()} />);
        expect(ports).not.toHaveBeenCalled();
    });

    it('explains how to start a server when none are listening', async () => {
        ports.mockResolvedValue([]);
        render(<PortsPanel workspaceId={WS} active onOpenPreview={vi.fn()} />);
        expect(await screen.findByText(/no web servers yet/i)).toBeTruthy();
    });
});
