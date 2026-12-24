'use client';

// The IDE, laid out like VS Code:
//
//   ┌──────────────── title bar (command centre, layout toggles) ───────────────┐
//   │ activity │ sidebar  │ editor tabs / breadcrumb / editor            │ Claude │
//   │   bar    │(explorer │──────────────────────────────────────────────│        │
//   │          │ /devnet) │ panel: terminal, build, tests, …             │        │
//   └──────────────────────────────── status bar ────────────────────────────────┘

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactCodeMirrorRef } from '@uiw/react-codemirror';

import type { IdePanel } from '../types/workspace.types';

import { FileExplorerPanel } from './FileExplorerPanel';
import { EditorPanel, languageLabel } from './EditorPanel';
import { AIPanel, type EditorContext } from './AIPanel';
import { AssistantBridgeContext, type AssistantRequest } from '../../ai/assistant-bridge';
import { WorkspaceBottomPanel } from './WorkspaceBottomPanel';
import { PreviewPane } from './PreviewPane';
import { ShareButton } from './ShareButton';
import { FiberPanel } from '../../fiber/FiberPanel';
import { ActivityBar, StatusBar, TitleBar, type BottomPanelTab, type SidebarView } from './IdeChrome';

import { useWorkspaceFiles } from '../hooks/useWorkspaceFiles';
import { moleculeApi, type MoleculeLanguage } from '../api/molecule.api';
import { useOpenFiles } from '../hooks/useOpenFiles';
import { useResizablePanel } from '../hooks/useResizablePanel';
import { ResizeHandle } from './ResizeHandle';
import { useWorkspaceRuntime } from './WorkspaceStartup';
import { getIndentSize } from '../utils/getLanguageExtension';


/** A bordered section of the IDE (sidebar, editor, panel, Claude). */
const CARD = 'h-full min-h-0 flex-col overflow-hidden rounded-lg border border-outline-variant/40';

interface WorkspaceIdeProps {
    workspaceId: string;
    activePanel: IdePanel;
}

export function WorkspaceIde({
    workspaceId,
    activePanel: _activePanel,
}: WorkspaceIdeProps) {
    const [sidebarVisible, setSidebarVisible] = useState(true);
    const [sidebarView, setSidebarView] = useState<SidebarView>('explorer');
    const [panelVisible, setPanelVisible] = useState(true);
    const [panelTab, setPanelTab] = useState<BottomPanelTab>('terminal');
    const [panelMaximized, setPanelMaximized] = useState(false);
    const [aiPanelVisible, setAiPanelVisible] = useState(true);
    const [previewPort, setPreviewPort] = useState<number | null>(null);
    const [quickOpen, setQuickOpen] = useState(false);
    const [cursor, setCursor] = useState<{ line: number; column: number } | null>(null);

    const files = useWorkspaceFiles(workspaceId);
    const runtime = useWorkspaceRuntime();
    const workspaceName = runtime.name || 'Workspace';

    const editor = useOpenFiles({
        entries: files.entries,
        readFile: files.readFile,
        updateFile: files.updateFile,
    });

    useEffect(() => setCursor(null), [editor.activePath]);

    // -- Molecule -------------------------------------------------------------
    const generateBindings = useCallback(
        async (language: MoleculeLanguage) => {
            const path = editor.activeFile?.path;
            if (!path) throw new Error('Open a .mol schema first.');
            // moleculec reads the file from the workspace, so save edits first.
            if (editor.isDirty) await editor.save();
            const result = await moleculeApi.generate(workspaceId, path, language);
            void files.refreshFiles();
            return result;
        },
        [editor, files, workspaceId],
    );

    // -- Claude ---------------------------------------------------------------
    const editorRef = useRef<ReactCodeMirrorRef>(null);
    const [assistantRequest, setAssistantRequest] = useState<AssistantRequest | null>(null);

    // Read at send time, so the latest edits and selection are used.
    const editorStateRef = useRef({ path: '', content: '' });
    editorStateRef.current = { path: editor.activeFile?.path ?? '', content: editor.content };

    const getEditorContext = useCallback((): EditorContext | null => {
        const { path, content } = editorStateRef.current;
        if (!path) return null;

        const view = editorRef.current?.view;
        const selection = view
            ? view.state.selection.ranges
                  .filter((range) => !range.empty)
                  .map((range) => view.state.sliceDoc(range.from, range.to))
                  .join('\n')
            : '';

        return { path, content, selection };
    }, []);

    const insertCode = useCallback((code: string) => {
        const view = editorRef.current?.view;
        if (!view) return;

        const { from, to } = view.state.selection.main;
        view.dispatch({
            changes: { from, to, insert: code },
            selection: { anchor: from + code.length },
            scrollIntoView: true,
        });
        view.focus();
    }, []);

    const assistantBridge = useMemo(
        () => ({
            ask: (request: Omit<AssistantRequest, 'id'>) => {
                setAiPanelVisible(true);
                setAssistantRequest({ ...request, id: Date.now() });
            },
        }),
        [],
    );

    // -- Layout ---------------------------------------------------------------
    const sidebar = useResizablePanel({
        axis: 'horizontal',
        initialSize: 260,
        minSize: 180,
        maxSize: 480,
        storageKey: 'fiberdev.ide.sidebarWidth',
    });

    // Bottom panel: drag its top edge; growing downward shrinks it.
    const panel = useResizablePanel({
        axis: 'vertical',
        initialSize: 280,
        minSize: 120,
        maxSize: 720,
        reverse: true,
        storageKey: 'fiberdev.ide.terminalHeight',
    });

    // Preview pane beside the editor: drag its left edge.
    const previewPanel = useResizablePanel({
        axis: 'horizontal',
        initialSize: 480,
        minSize: 280,
        maxSize: 1200,
        reverse: true,
        storageKey: 'fiberdev.ide.previewWidth',
    });

    const aiPanel = useResizablePanel({
        axis: 'horizontal',
        initialSize: 340,
        minSize: 240,
        maxSize: 560,
        reverse: true,
        storageKey: 'fiberdev.ide.aiPanelWidth',
    });

    // Clicking the active view's icon hides the sidebar, as in VS Code.
    const selectView = (view: SidebarView) => {
        if (sidebarVisible && sidebarView === view) {
            setSidebarVisible(false);
        } else {
            setSidebarView(view);
            setSidebarVisible(true);
        }
    };

    const openPanel = (tab: BottomPanelTab) => {
        if (panelVisible && panelTab === tab) {
            setPanelVisible(false);
        } else {
            setPanelTab(tab);
            setPanelVisible(true);
        }
    };

    // VS Code shortcuts: ⌘/Ctrl+B sidebar, +J panel, +` terminal, +P go to file.
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
            const key = event.key.toLowerCase();

            if (key === 'b') setSidebarVisible((visible) => !visible);
            else if (key === 'j') setPanelVisible((visible) => !visible);
            else if (key === '`') {
                setPanelTab('terminal');
                setPanelVisible(true);
            } else if (key === 'p') setQuickOpen(true);
            else return;

            event.preventDefault();
        };

        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    const showEditorGroup = !(panelVisible && panelMaximized);

    const isResizing =
        sidebar.isDragging || panel.isDragging || aiPanel.isDragging || previewPanel.isDragging;

    const filePaths = useMemo(
        () => files.entries.filter((entry) => entry.type === 'file').map((entry) => entry.path),
        [files.entries],
    );

    return (
        <div
            className="flex h-full w-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface text-on-surface select-none"
            style={isResizing ? { userSelect: 'none', cursor: 'inherit' } : undefined}
        >
            <TitleBar
                workspaceName={workspaceName}
                sidebarVisible={sidebarVisible}
                panelVisible={panelVisible}
                assistantVisible={aiPanelVisible}
                onToggleSidebar={() => setSidebarVisible((visible) => !visible)}
                onTogglePanel={() => setPanelVisible((visible) => !visible)}
                onToggleAssistant={() => setAiPanelVisible((visible) => !visible)}
                onOpenCommand={() => setQuickOpen(true)}
                actions={
                    <ShareButton
                        workspaceId={workspaceId}
                        activePath={editor.activeFile?.path ?? null}
                        line={cursor?.line ?? null}
                    />
                }
            />

            <div className="flex min-h-0 flex-1 overflow-hidden bg-surface-container-lowest">
                <ActivityBar
                    sidebarView={sidebarView}
                    sidebarVisible={sidebarVisible}
                    panelTab={panelTab}
                    panelVisible={panelVisible}
                    assistantVisible={aiPanelVisible}
                    onSelectView={selectView}
                    onOpenPanel={openPanel}
                    onToggleAssistant={() => setAiPanelVisible((visible) => !visible)}
                />

                {/* Each section is its own bordered card; the gaps between
                    them are the resize handles. */}
                <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden p-1.5">
                    {/* Primary sidebar */}
                    {sidebarVisible && (
                        <>
                            <aside
                                className={`${CARD} flex shrink-0 bg-surface-container-low`}
                                style={{ width: sidebar.size }}
                            >
                                {sidebarView === 'explorer' ? (
                                    <FileExplorerPanel
                                        rootName={workspaceName}
                                        entries={files.entries}
                                        activePath={editor.activePath}
                                        isRefreshing={files.isRefreshing}
                                        onSelectFile={editor.selectFile}
                                        onRefresh={() => {
                                            void files.refreshFiles();
                                        }}
                                        onCreateFile={async (path) => {
                                            const created = await files.createFile({ path, content: '' });
                                            editor.selectFile(created.path);
                                        }}
                                        onCreateDirectory={async (path) => {
                                            await files.createDirectory({ path });
                                        }}
                                        onDelete={async (path) => {
                                            await files.deleteFile(path);
                                        }}
                                    />
                                ) : sidebarView === 'fiber' ? (
                                    <FiberPanel workspaceId={workspaceId} running={runtime.ready} />
                                ) : (
                                    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                                        <div className="flex h-9 shrink-0 items-center px-5 text-[11px] font-medium uppercase tracking-wider text-on-surface-variant">
                                            Devnet
                                        </div>
                                        {runtime.devnet ?? (
                                            <p className="px-5 text-[12px] text-on-surface-variant">
                                                The devnet is available once the workspace is running.
                                            </p>
                                        )}
                                    </div>
                                )}
                            </aside>

                            <ResizeHandle gap axis="horizontal" isDragging={sidebar.isDragging} onPointerDown={sidebar.onPointerDown} />
                        </>
                    )}

                    {/* Editor card over panel card */}
                    <div className="flex min-w-[240px] flex-1 h-full min-h-0 flex-col overflow-hidden">
                        {/* min-h-[120px]: the panel can never squeeze the editor away. */}
                        <div className={`min-h-[120px] flex-1 min-w-0 flex-row ${showEditorGroup ? 'flex' : 'hidden'}`}>
                        <div className={`${CARD} flex min-w-[200px] flex-1 bg-surface`}>
                            <EditorPanel
                                file={editor.activeFile}
                                content={editor.content}
                                isDirty={editor.isDirty}
                                isSaving={files.isSaving}
                                isLoading={editor.isLoadingFile}
                                tabs={editor.openTabs}
                                activePath={editor.activePath}
                                onSelectTab={editor.selectFile}
                                onCloseTab={editor.closeTab}
                                onChange={editor.setContent}
                                onSave={editor.save}
                                onCursorChange={setCursor}
                                editorRef={editorRef}
                                onGenerateBindings={runtime.ready ? generateBindings : undefined}
                            />
                        </div>
                        {previewPort !== null && runtime.ready && (
                            <>
                                <ResizeHandle gap axis="horizontal" isDragging={previewPanel.isDragging} onPointerDown={previewPanel.onPointerDown} />
                                <div
                                    className={`${CARD} flex shrink-0`}
                                    // Never wider than leaves the editor 200px.
                                    style={{ width: previewPanel.size, maxWidth: 'calc(100% - 206px)' }}
                                >
                                    <PreviewPane workspaceId={workspaceId} port={previewPort} onClose={() => setPreviewPort(null)} />
                                </div>
                            </>
                        )}
                        </div>

                        {/* The panel stays mounted while hidden so the terminal keeps its session. */}
                        {panelVisible && showEditorGroup && (
                            <ResizeHandle gap axis="vertical" isDragging={panel.isDragging} onPointerDown={panel.onPointerDown} />
                        )}
                        <div
                            className={`${CARD} bg-surface-container-lowest ${
                                panelVisible ? (panelMaximized ? 'flex flex-1' : 'flex shrink-0') : 'hidden'
                            }`}
                            // The dragged height, but never more than leaves the editor 120px.
                            style={
                                panelVisible && !panelMaximized
                                    ? { height: panel.size, maxHeight: 'calc(100% - 126px)' }
                                    : undefined
                            }
                        >
                            {runtime.ready ? (
                                <AssistantBridgeContext.Provider value={assistantBridge}>
                                    <WorkspaceBottomPanel
                                        workspaceId={workspaceId}
                                        activeTab={panelTab}
                                        onTabChange={setPanelTab}
                                        maximized={panelMaximized}
                                        onToggleMaximize={() => setPanelMaximized((value) => !value)}
                                        onClose={() => {
                                            setPanelVisible(false);
                                            setPanelMaximized(false);
                                        }}
                                        onOpenPreview={(port) => {
                                            setPreviewPort(port);
                                            setPanelMaximized(false);
                                        }}
                                    />
                                </AssistantBridgeContext.Provider>
                            ) : (
                                <div className="flex h-full items-center justify-center text-[12px] text-on-surface-variant">
                                    The terminal, build and tests connect when the workspace is running.
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Claude assistant (secondary sidebar) */}
                    {aiPanelVisible && (
                        <>
                            <ResizeHandle gap axis="horizontal" isDragging={aiPanel.isDragging} onPointerDown={aiPanel.onPointerDown} />
                            <aside
                                className={`${CARD} flex shrink-0 bg-surface-container`}
                                style={{ width: aiPanel.size }}
                            >
                                <AIPanel
                                    workspaceId={workspaceId}
                                    onCollapse={() => setAiPanelVisible(false)}
                                    getEditorContext={getEditorContext}
                                    onInsertCode={editor.activeFile ? insertCode : undefined}
                                    request={assistantRequest}
                                    onRequestHandled={() => setAssistantRequest(null)}
                                />
                            </aside>
                        </>
                    )}
                </div>
            </div>

            <StatusBar
                workspaceName={workspaceName}
                running={runtime.ready}
                cursor={editor.activeFile ? cursor ?? { line: 1, column: 1 } : null}
                indent={editor.activeFile ? getIndentSize(editor.activeFile.name) : null}
                language={editor.activeFile ? languageLabel(editor.activeFile.name) : null}
                dirtyCount={editor.openTabs.filter((tab) => tab.dirty).length}
                onOpenTerminal={() => openPanel('terminal')}
            />

            {quickOpen && (
                <QuickOpen
                    paths={filePaths}
                    onPick={(path) => {
                        editor.selectFile(path);
                        setQuickOpen(false);
                    }}
                    onClose={() => setQuickOpen(false)}
                />
            )}
        </div>
    );
}

/** ⌘/Ctrl+P: type part of a path, Enter opens it. */
function QuickOpen({
    paths,
    onPick,
    onClose,
}: {
    paths: string[];
    onPick: (path: string) => void;
    onClose: () => void;
}) {
    const [query, setQuery] = useState('');
    const [index, setIndex] = useState(0);

    const matches = useMemo(() => {
        const q = query.trim().toLowerCase();
        const list = q ? paths.filter((path) => path.toLowerCase().includes(q)) : paths;
        // File-name matches first.
        return [...list]
            .sort((a, b) => {
                const an = a.split('/').pop()!.toLowerCase().includes(q) ? 0 : 1;
                const bn = b.split('/').pop()!.toLowerCase().includes(q) ? 0 : 1;
                return an - bn || a.length - b.length;
            })
            .slice(0, 50);
    }, [paths, query]);

    useEffect(() => setIndex(0), [query]);

    return (
        <div className="fixed inset-0 z-[80]" onMouseDown={onClose}>
            <div
                role="dialog"
                aria-label="Go to file"
                onMouseDown={(event) => event.stopPropagation()}
                className="absolute left-1/2 top-11 w-[min(600px,92vw)] -translate-x-1/2 overflow-hidden rounded-lg border border-outline-variant/50 bg-surface-container shadow-2xl"
            >
                <input
                    autoFocus
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === 'Escape') onClose();
                        else if (event.key === 'ArrowDown') {
                            event.preventDefault();
                            setIndex((i) => Math.min(i + 1, matches.length - 1));
                        } else if (event.key === 'ArrowUp') {
                            event.preventDefault();
                            setIndex((i) => Math.max(i - 1, 0));
                        } else if (event.key === 'Enter' && matches[index]) onPick(matches[index]);
                    }}
                    placeholder="Search files by name"
                    className="w-full border-b border-outline-variant/40 bg-surface-container-low px-3 py-2 text-[13px] text-on-surface outline-none placeholder:text-on-surface-variant/60"
                />
                <ul role="listbox" className="max-h-80 overflow-y-auto py-1">
                    {matches.length === 0 && (
                        <li className="px-3 py-2 text-[12.5px] text-on-surface-variant">No matching files</li>
                    )}
                    {matches.map((path, i) => {
                        const name = path.split('/').pop();
                        const folder = path.slice(0, path.length - (name?.length ?? 0)).replace(/\/$/, '');
                        return (
                            <li
                                key={path}
                                role="option"
                                aria-selected={i === index}
                                onMouseEnter={() => setIndex(i)}
                                onClick={() => onPick(path)}
                                className={`flex cursor-pointer items-baseline gap-2 px-3 py-1 text-[13px] ${
                                    i === index ? 'bg-primary/15 text-on-surface' : 'text-on-surface-variant'
                                }`}
                            >
                                <span className="text-on-surface">{name}</span>
                                <span className="truncate text-[11.5px] opacity-70">{folder}</span>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </div>
    );
}
