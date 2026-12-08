// src/pages/PreviewPage.tsx
//
// /preview/:workspaceId/:port?path=  signs the browser in to a workspace
// preview and forwards to it. Preview links (from the Ports tab, MCP's
// list_ports, or an expired preview session) land here. Standalone: no guest
// session is started, since a guest can't own the workspace being previewed.

import { useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';

import LoadingScreen from '../components/common/LoadingScreen';
import { useAuth } from '../features/auth/hooks/useAuth';
import { normalizePreviewPath, previewApi } from '../features/workspace/api/preview.api';
import { ApiError } from '../lib/api-client';

function messageFor(error: unknown) {
    if (error instanceof ApiError) {
        if (error.status === 409) return 'This workspace is not running. Start it in Corven, then open the preview again.';
        if (error.status === 404 || error.status === 403) return 'This preview belongs to a workspace you do not own, or the workspace no longer exists.';
        if (error.status === 400) return error.message;
    }
    return error instanceof Error ? error.message : 'Could not open the preview.';
}

export default function PreviewPage() {
    const { workspaceId = '', port: portParam = '' } = useParams();
    const [search] = useSearchParams();
    const location = useLocation();
    const { isAuthenticated, isInitializing, user } = useAuth();
    const [error, setError] = useState<string | null>(null);

    const port = Number(portParam);
    const path = normalizePreviewPath(search.get('path') ?? '/');
    const valid = /^[0-9a-f-]{36}$/i.test(workspaceId) && Number.isInteger(port) && port > 0 && port < 65536;

    useEffect(() => {
        if (!valid || isInitializing || !isAuthenticated) return;
        let cancelled = false;
        previewApi
            .open(workspaceId, port, path)
            .then((link) => {
                if (!cancelled) window.location.replace(link.authUrl);
            })
            .catch((e) => {
                if (!cancelled) setError(messageFor(e));
            });
        return () => {
            cancelled = true;
        };
    }, [valid, isInitializing, isAuthenticated, workspaceId, port, path]);

    if (!valid) return <Notice title="Not a preview link" body="This address does not point at a workspace port." />;
    if (isInitializing) return <LoadingScreen />;
    if (!isAuthenticated) {
        return (
            <Notice
                title="Sign in to open this preview"
                body="Workspace previews are private to the workspace owner."
                action={
                    <Link to="/auth" state={{ from: { pathname: location.pathname, search: location.search } }} className="text-[#3cc68a] underline">
                        Sign in to Corven
                    </Link>
                }
            />
        );
    }
    if (error) {
        return (
            <Notice
                title="Can't open this preview"
                body={user?.isGuest ? `${error} You are using a guest session; sign in with the account that owns the workspace.` : error}
                action={
                    <Link to={`/ide/${workspaceId}`} className="text-[#3cc68a] underline">
                        Go to the workspace
                    </Link>
                }
            />
        );
    }
    return <LoadingScreen label={`Opening port ${port}`} />;
}

function Notice({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
    return (
        <main className="flex min-h-screen items-center justify-center bg-[#0a0b0d] p-6 text-[#c9ccd1]">
            <div className="max-w-md text-center">
                <h1 className="text-lg text-white">{title}</h1>
                <p className="mt-2 text-sm text-[#9a9ea6]">{body}</p>
                {action && <p className="mt-4 text-sm">{action}</p>}
            </div>
        </main>
    );
}
