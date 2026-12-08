// src/pages/SharedWorkspacePage.tsx
//
// /share/:token  a read-only view of someone's workspace (backend
// docs/SHARING.md). No account needed and no guest session is started: the
// link itself is the access. Viewers browse the files, can follow the file
// the owner has open, and watch builds and tests live. Ends when the link
// expires (30 minutes) or the owner revokes it.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import CodeMirror, { EditorView, type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { githubDark } from '@uiw/codemirror-theme-github';
import { ChevronDown, ChevronRight, Eye, File, Folder, Radio } from 'lucide-react';

import LoadingScreen from '../components/common/LoadingScreen';
import { editorTheme } from '../features/workspace/components/EditorPanel';
import { getLanguageExtension } from '../features/workspace/utils/getLanguageExtension';
import { sharesApi, timeLeft, type SharedWorkspaceInfo } from '../features/workspace/api/shares.api';
import { useShareStream, type SharedRun } from '../features/workspace/hooks/useShareStream';
import type { WorkspaceEntry } from '../features/workspace/types/workspace.types';
import { ApiError } from '../lib/api-client';

const FILES_POLL_MS = 15_000;
const OPEN_FILE_POLL_MS = 5_000;
const PRESENCE_POLL_MS = 3_000;

interface TreeNode {
    name: string;
    path: string;
    type: 'file' | 'directory';
    children: TreeNode[];
}

/** Builds a nested tree from flat paths (directories first, then names). */
export function buildTree(entries: WorkspaceEntry[]): TreeNode[] {
    const root: TreeNode = { name: '', path: '', type: 'directory', children: [] };
    const byPath = new Map<string, TreeNode>([['', root]]);
    const sorted = [...entries].sort((a, b) => a.path.localeCompare(b.path));
    const ensureDir = (path: string): TreeNode => {
        const existing = byPath.get(path);
        if (existing) return existing;
        const index = path.lastIndexOf('/');
        const parent = ensureDir(index === -1 ? '' : path.slice(0, index));
        const node: TreeNode = { name: path.slice(index + 1), path, type: 'directory', children: [] };
        parent.children.push(node);
        byPath.set(path, node);
        return node;
    };
    for (const entry of sorted) {
        if (entry.type === 'directory') {
            ensureDir(entry.path);
            continue;
        }
        const index = entry.path.lastIndexOf('/');
        const parent = ensureDir(index === -1 ? '' : entry.path.slice(0, index));
        parent.children.push({ name: entry.name || entry.path.slice(index + 1), path: entry.path, type: 'file', children: [] });
    }
    const order = (nodes: TreeNode[]) => {
        nodes.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'directory' ? -1 : 1));
        nodes.forEach((n) => order(n.children));
    };
    order(root.children);
    return root.children;
}

function endedMessage(error: unknown) {
    if (error instanceof ApiError && error.status === 404) return 'This share link has ended or does not exist.';
    if (error instanceof ApiError && error.status === 429) return 'Too many requests for this link. Wait a minute and reload.';
    return error instanceof Error ? error.message : 'Could not open this workspace.';
}

export default function SharedWorkspacePage() {
    const { token = '' } = useParams();
    const [info, setInfo] = useState<SharedWorkspaceInfo | null>(null);
    const [ended, setEnded] = useState<string | null>(null);
    const [entries, setEntries] = useState<WorkspaceEntry[]>([]);
    const [openPath, setOpenPath] = useState<string | null>(null);
    const [content, setContent] = useState<string>('');
    const [fileError, setFileError] = useState<string | null>(null);
    const [follow, setFollow] = useState(true);
    const [ownerPath, setOwnerPath] = useState<string | null>(null);
    const [ownerLine, setOwnerLine] = useState<number | null>(null);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [now, setNow] = useState(() => Date.now());
    const [tab, setTab] = useState<'build' | 'test'>('build');
    const editorRef = useRef<ReactCodeMirrorRef>(null);

    const fail = useCallback((error: unknown) => {
        if (error instanceof ApiError && (error.status === 404 || error.status === 429)) setEnded(endedMessage(error));
    }, []);

    // Link details, once (this counts as a view).
    useEffect(() => {
        sharesApi.info(token).then(setInfo, (e) => setEnded(endedMessage(e)));
    }, [token]);

    const live = !!info && !ended;
    const stream = useShareStream(token, live);

    // Countdown; the link ends on its own at expiresAt.
    useEffect(() => {
        if (!live) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [live]);
    useEffect(() => {
        if (info && new Date(info.expiresAt).getTime() <= now) setEnded('This share link has ended.');
        if (stream.ended) setEnded('The owner stopped sharing, or the link ended.');
    }, [info, now, stream.ended]);

    // File tree.
    useEffect(() => {
        if (!live) return;
        const load = () => sharesApi.files(token).then(setEntries, fail);
        void load();
        const timer = setInterval(load, FILES_POLL_MS);
        return () => clearInterval(timer);
    }, [live, token, fail]);

    // What the owner has open.
    useEffect(() => {
        if (!live) return;
        const load = () =>
            sharesApi.presence(token).then((p) => {
                setOwnerPath(p.path);
                setOwnerLine(p.line);
            }, fail);
        void load();
        const timer = setInterval(load, PRESENCE_POLL_MS);
        return () => clearInterval(timer);
    }, [live, token, fail]);

    // Following: open the owner's file.
    useEffect(() => {
        if (follow && ownerPath && ownerPath !== openPath) setOpenPath(ownerPath);
    }, [follow, ownerPath, openPath]);

    // The open file, refreshed so edits show up.
    useEffect(() => {
        if (!live || !openPath) return;
        let cancelled = false;
        const load = () =>
            sharesApi.read(token, openPath).then(
                (file) => {
                    if (cancelled) return;
                    setContent(file.content ?? '');
                    setFileError(null);
                },
                (e) => {
                    if (cancelled) return;
                    fail(e);
                    setFileError(e instanceof Error ? e.message : 'Could not open the file');
                },
            );
        void load();
        const timer = setInterval(load, OPEN_FILE_POLL_MS);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [live, token, openPath, fail]);

    // Open the folders above the open file.
    useEffect(() => {
        if (!openPath) return;
        setExpanded((current) => {
            const next = new Set(current);
            const parts = openPath.split('/');
            for (let i = 1; i < parts.length; i++) next.add(parts.slice(0, i).join('/'));
            return next;
        });
    }, [openPath]);

    // Scroll to the owner's line while following.
    useEffect(() => {
        const view = editorRef.current?.view;
        if (!follow || !view || !ownerLine || openPath !== ownerPath) return;
        const line = Math.min(ownerLine, view.state.doc.lines);
        if (line < 1) return;
        view.dispatch({ effects: EditorView.scrollIntoView(view.state.doc.line(line).from, { y: 'center' }) });
    }, [follow, ownerLine, ownerPath, openPath, content]);

    const tree = useMemo(() => buildTree(entries), [entries]);
    const extensions = useMemo(() => {
        const language = openPath ? getLanguageExtension(openPath) : null;
        return [editorTheme, EditorView.editable.of(false), ...(language ? [language] : [])];
    }, [openPath]);

    if (ended) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-[#0a0b0d] p-6 text-center text-[#c9ccd1]">
                <div className="max-w-md">
                    <h1 className="text-lg text-white">Shared workspace</h1>
                    <p className="mt-2 text-sm text-[#9a9ea6]">{ended}</p>
                    <p className="mt-4 text-sm">
                        <Link to="/" className="text-[#3cc68a] underline">
                            Try Corven
                        </Link>
                    </p>
                </div>
            </main>
        );
    }
    if (!info) return <LoadingScreen label="Opening shared workspace" />;

    const runs = stream.runs.filter((r) => r.kind === tab);

    return (
        <div className="flex h-screen flex-col bg-surface-container-lowest text-on-surface">
            <header className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-outline-variant/30 px-3 text-[12px]">
                <div className="flex min-w-0 items-center gap-2">
                    <span className="material-symbols-outlined text-[16px] text-primary">deployed_code</span>
                    <span className="truncate font-semibold">{info.workspace.name}</span>
                    <span className="flex shrink-0 items-center gap-1 rounded bg-surface-container-high px-1.5 py-0.5 text-on-surface-variant">
                        <Eye className="h-3 w-3" /> Read-only
                    </span>
                    {info.ownerName && <span className="truncate text-on-surface-variant">shared by {info.ownerName}</span>}
                </div>
                <div className="flex shrink-0 items-center gap-3 text-on-surface-variant">
                    <label className="flex cursor-pointer items-center gap-1.5">
                        <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
                        Follow owner
                    </label>
                    <span title="When this link stops working">
                        Ends in <span className="font-mono text-on-surface">{timeLeft(info.expiresAt, now)}</span>
                    </span>
                </div>
            </header>

            <div className="flex min-h-0 flex-1">
                <nav aria-label="Files" className="w-64 shrink-0 overflow-auto border-r border-outline-variant/30 py-1 text-[12px]">
                    <Tree
                        nodes={tree}
                        depth={0}
                        expanded={expanded}
                        openPath={openPath}
                        ownerPath={ownerPath}
                        onToggle={(path) =>
                            setExpanded((current) => {
                                const next = new Set(current);
                                if (next.has(path)) next.delete(path);
                                else next.add(path);
                                return next;
                            })
                        }
                        onOpen={(path) => {
                            setFollow(path === ownerPath);
                            setOpenPath(path);
                        }}
                    />
                </nav>

                <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex h-8 shrink-0 items-center gap-2 border-b border-outline-variant/30 px-3 font-mono text-[12px] text-on-surface-variant">
                        {openPath ?? 'Pick a file'}
                        {openPath && openPath === ownerPath && (
                            <span className="flex items-center gap-1 text-primary">
                                <Radio className="h-3 w-3" /> owner is here
                            </span>
                        )}
                    </div>
                    <div className="relative min-h-0 flex-1">
                        {fileError ? (
                            <p className="p-4 text-[12px] text-on-surface-variant">{fileError}</p>
                        ) : openPath ? (
                            <CodeMirror
                                key={openPath}
                                ref={editorRef}
                                className="absolute inset-0"
                                value={content}
                                readOnly
                                editable={false}
                                extensions={extensions}
                                theme={githubDark}
                                height="100%"
                                basicSetup={{ lineNumbers: true, foldGutter: true, highlightActiveLine: false }}
                            />
                        ) : (
                            <p className="p-4 text-[12px] text-on-surface-variant">
                                {ownerPath ? 'Loading…' : 'Pick a file on the left. Tick "Follow owner" to see what they have open.'}
                            </p>
                        )}
                    </div>

                    <section aria-label="Output" className="flex h-56 shrink-0 flex-col border-t border-outline-variant/30">
                        <div className="flex h-8 shrink-0 items-center gap-1 px-2 text-[12px]">
                            {(['build', 'test'] as const).map((kind) => (
                                <button
                                    key={kind}
                                    type="button"
                                    role="tab"
                                    aria-selected={tab === kind}
                                    onClick={() => setTab(kind)}
                                    className={`h-6 rounded-md px-2.5 ${tab === kind ? 'bg-surface-container-high text-on-surface' : 'text-on-surface-variant'}`}
                                >
                                    {kind === 'build' ? 'Build' : 'Tests'}
                                </button>
                            ))}
                            <span className="ml-auto text-on-surface-variant">{stream.connected ? 'Live' : 'Connecting…'}</span>
                        </div>
                        <Output runs={runs} kind={tab} />
                    </section>
                </div>
            </div>
        </div>
    );
}

function Tree({
    nodes,
    depth,
    expanded,
    openPath,
    ownerPath,
    onToggle,
    onOpen,
}: {
    nodes: TreeNode[];
    depth: number;
    expanded: Set<string>;
    openPath: string | null;
    ownerPath: string | null;
    onToggle: (path: string) => void;
    onOpen: (path: string) => void;
}) {
    return (
        <ul>
            {nodes.map((node) => {
                const isOpen = expanded.has(node.path);
                return (
                    <li key={node.path}>
                        <button
                            type="button"
                            onClick={() => (node.type === 'directory' ? onToggle(node.path) : onOpen(node.path))}
                            style={{ paddingLeft: 8 + depth * 12 }}
                            className={`flex h-6 w-full items-center gap-1 pr-2 text-left hover:bg-surface-container ${
                                openPath === node.path ? 'bg-surface-container-high text-on-surface' : 'text-on-surface-variant'
                            }`}
                        >
                            {node.type === 'directory' ? (
                                <>
                                    {isOpen ? <ChevronDown className="h-3 w-3 shrink-0" /> : <ChevronRight className="h-3 w-3 shrink-0" />}
                                    <Folder className="h-3.5 w-3.5 shrink-0" />
                                </>
                            ) : (
                                <File className="ml-4 h-3.5 w-3.5 shrink-0" />
                            )}
                            <span className="truncate">{node.name}</span>
                            {ownerPath === node.path && <Radio className="ml-auto h-3 w-3 shrink-0 text-primary" aria-label="Owner has this open" />}
                        </button>
                        {node.type === 'directory' && isOpen && (
                            <Tree
                                nodes={node.children}
                                depth={depth + 1}
                                expanded={expanded}
                                openPath={openPath}
                                ownerPath={ownerPath}
                                onToggle={onToggle}
                                onOpen={onOpen}
                            />
                        )}
                    </li>
                );
            })}
        </ul>
    );
}

function Output({ runs, kind }: { runs: SharedRun[]; kind: 'build' | 'test' }) {
    const latest = runs[0];
    const box = useRef<HTMLPreElement>(null);
    useEffect(() => {
        if (box.current) box.current.scrollTop = box.current.scrollHeight;
    }, [latest?.output]);

    if (!latest) {
        return (
            <p className="px-3 py-2 text-[12px] text-on-surface-variant">
                No {kind === 'build' ? 'builds' : 'test runs'} yet. When the owner runs one, it shows up here live.
            </p>
        );
    }
    const label = { running: 'Running…', success: 'Succeeded', error: 'Failed', cancelled: 'Cancelled' }[latest.status];
    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <p className="px-3 text-[11px] text-on-surface-variant">
                {kind === 'build' ? 'Build' : 'Tests'} · {label}
            </p>
            <pre ref={box} className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap px-3 py-1 font-mono text-[11px] text-on-surface">
                {latest.output}
            </pre>
        </div>
    );
}
