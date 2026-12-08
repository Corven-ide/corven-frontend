// src/features/workspace/components/EditorPanel.tsx
//
// The editor group, laid out like VS Code: a row of file tabs with the
// editor actions on the right, a breadcrumb, then CodeMirror.
import { useEffect, useMemo, useState, type ReactNode, type Ref } from 'react';
import {
    Check,
    ChevronRight,
    FileCode,
    Loader2,
    Save,
    Wand2,
    X,
} from 'lucide-react';
import CodeMirror, {
    type ReactCodeMirrorRef,
    type ViewUpdate,
} from '@uiw/react-codemirror';
import { githubDark } from '@uiw/codemirror-theme-github';
import { EditorView, keymap } from '@codemirror/view';
import { Prec } from '@codemirror/state';
import { indentUnit } from '@codemirror/language';
import { indentWithTab } from '@codemirror/commands';
import { lintGutter } from '@codemirror/lint';

import type { WorkspaceFile } from '../types/workspace.types';
import type { OpenTab } from '../hooks/useOpenFiles';
import {
    getLanguageExtension,
    getIndentSize,
} from '../utils/getLanguageExtension';
import { syntaxErrorLinter } from '../utils/syntaxErrorLinter';
import type { MoleculeLanguage, MoleculeResult } from '../api/molecule.api';

interface EditorPanelProps {
    file: WorkspaceFile | null;
    content: string;
    isDirty: boolean;
    isSaving: boolean;
    isLoading: boolean;

    tabs: OpenTab[];
    activePath: string;
    onSelectTab: (path: string) => void;
    onCloseTab: (path: string) => void;

    onChange: (content: string) => void;
    onSave: () => Promise<void>;

    /** Line and column of the cursor, for the status bar. */
    onCursorChange?: (cursor: { line: number; column: number }) => void;

    /** Access to the CodeMirror view (selection, inserting code). */
    editorRef?: Ref<ReactCodeMirrorRef>;

    /** Molecule schemas: generate bindings next to the open .mol file. */
    onGenerateBindings?: (language: MoleculeLanguage) => Promise<MoleculeResult>;
}

type BindingsStatus =
    | { state: 'idle' }
    | { state: 'running'; language: MoleculeLanguage }
    | { state: 'done'; result: MoleculeResult }
    | { state: 'error'; message: string };

const LANGUAGES: Record<string, string> = {
    rs: 'Rust',
    c: 'C',
    h: 'C',
    ts: 'TypeScript',
    tsx: 'TypeScript JSX',
    js: 'JavaScript',
    jsx: 'JavaScript JSX',
    json: 'JSON',
    toml: 'TOML',
    md: 'Markdown',
    mol: 'Molecule',
    html: 'HTML',
    css: 'CSS',
    py: 'Python',
    sh: 'Shell Script',
    yaml: 'YAML',
    yml: 'YAML',
    lock: 'Lockfile',
};

/** Language name for the status bar, from the file name. */
export function languageLabel(fileName: string): string {
    if (fileName === 'Makefile') return 'Makefile';
    if (fileName === 'Dockerfile') return 'Dockerfile';
    const extension = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : '';
    return LANGUAGES[extension] ?? 'Plain Text';
}

// Tweaks the bundled github-dark theme so it matches this app's palette.
export const editorTheme = EditorView.theme({
    '&': {
        height: '100%',
        backgroundColor: '#101419',
        fontSize: '13px',
    },
    '.cm-scroller': {
        fontFamily:
            '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
        lineHeight: '1.6',
    },
    '.cm-gutters': {
        backgroundColor: '#101419',
        border: 'none',
        color: '#5c6670',
    },
    '.cm-lineNumbers .cm-gutterElement': {
        padding: '0 12px 0 20px',
    },
    '.cm-activeLine': {
        backgroundColor: 'rgba(255, 255, 255, 0.035)',
    },
    '.cm-activeLineGutter': {
        backgroundColor: 'transparent',
        color: '#d7dde3',
    },
    '&.cm-focused': {
        outline: 'none',
    },
});

export function EditorPanel({
    file,
    content,
    isDirty,
    isSaving,
    isLoading,
    tabs,
    activePath,
    onSelectTab,
    onCloseTab,
    onChange,
    onSave,
    onCursorChange,
    editorRef,
    onGenerateBindings,
}: EditorPanelProps) {
    const [bindings, setBindings] = useState<BindingsStatus>({ state: 'idle' });
    useEffect(() => setBindings({ state: 'idle' }), [file?.path]);

    const isSchema = Boolean(file?.name.toLowerCase().endsWith('.mol') && onGenerateBindings);

    const generateBindings = async (language: MoleculeLanguage) => {
        if (!onGenerateBindings) return;
        setBindings({ state: 'running', language });
        try {
            setBindings({ state: 'done', result: await onGenerateBindings(language) });
        } catch (error) {
            setBindings({ state: 'error', message: error instanceof Error ? error.message : String(error) });
        }
    };

    // Recompute the language extension only when the open file changes,
    // not on every keystroke.
    const languageExtension = useMemo(
        () => getLanguageExtension(file?.name ?? ''),
        [file?.name],
    );

    const indentSize = useMemo(
        () => getIndentSize(file?.name ?? ''),
        [file?.name],
    );

    const extensions = useMemo(() => {
        const base = [
            editorTheme,
            indentUnit.of(' '.repeat(indentSize)),
            // Tab/Shift-Tab indent or dedent the current line/selection
            // instead of moving focus off the editor.
            Prec.highest(keymap.of([indentWithTab])),
            // High precedence so Mod-s is caught before the browser's
            // "Save Page" shortcut.
            Prec.highest(
                keymap.of([
                    {
                        key: 'Mod-s',
                        run: () => {
                            void onSave();
                            return true;
                        },
                    },
                ]),
            ),
            lintGutter(),
            syntaxErrorLinter,
        ];

        return languageExtension
            ? [...base, languageExtension]
            : base;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [languageExtension, indentSize]);

    const reportCursor = (update: ViewUpdate) => {
        if (!onCursorChange || !(update.selectionSet || update.docChanged || update.focusChanged)) return;
        const head = update.state.selection.main.head;
        const line = update.state.doc.lineAt(head);
        onCursorChange({ line: line.number, column: head - line.from + 1 });
    };

    const segments = file ? file.path.split('/').filter(Boolean) : [];

    return (
        <section className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-surface">
            {/* Tabs, with the editor actions on the right */}
            {tabs.length > 0 && (
                <div className="flex h-9 shrink-0 items-stretch border-b border-outline-variant/30 bg-surface-container-low">
                    <div role="tablist" aria-label="Open editors" className="flex min-w-0 flex-1 items-stretch overflow-x-auto [scrollbar-width:none]">
                        {tabs.map((tab) => {
                            const active = tab.path === activePath;
                            return (
                                <div
                                    key={tab.path}
                                    role="tab"
                                    aria-selected={active}
                                    title={tab.path}
                                    onClick={() => onSelectTab(tab.path)}
                                    onAuxClick={(event) => {
                                        // Middle click closes, as in VS Code.
                                        if (event.button === 1) onCloseTab(tab.path);
                                    }}
                                    className={`group flex shrink-0 cursor-pointer items-center gap-1.5 border-r border-outline-variant/20 pl-3 pr-1.5 text-[12.5px] ${
                                        active
                                            ? 'border-t border-t-primary bg-surface text-on-surface'
                                            : 'border-t border-t-transparent text-on-surface-variant hover:bg-surface-container'
                                    }`}
                                >
                                    <FileCode className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-primary' : ''}`} />
                                    <span>{tab.name}</span>
                                    <button
                                        type="button"
                                        aria-label={`Close ${tab.name}`}
                                        title="Close"
                                        onClick={(event) => {
                                            event.stopPropagation();
                                            onCloseTab(tab.path);
                                        }}
                                        className="group/close relative ml-0.5 flex h-5 w-5 items-center justify-center rounded hover:bg-surface-container-highest"
                                    >
                                        {/* Unsaved: a dot that turns into the close button on hover. */}
                                        {tab.dirty && (
                                            <span className="absolute h-2 w-2 rounded-full bg-on-surface-variant group-hover/close:hidden" />
                                        )}
                                        <X
                                            className={`h-3.5 w-3.5 ${
                                                tab.dirty
                                                    ? 'invisible group-hover/close:visible'
                                                    : active
                                                      ? ''
                                                      : 'invisible group-hover:visible'
                                            }`}
                                        />
                                    </button>
                                </div>
                            );
                        })}
                    </div>

                    {file && (
                        <div className="flex shrink-0 items-center gap-1 px-2">
                            {isSchema && (['rust', 'c'] as const).map((language) => (
                                <button
                                    key={language}
                                    type="button"
                                    disabled={bindings.state === 'running'}
                                    onClick={() => void generateBindings(language)}
                                    title={`Run moleculec and write ${file.name.replace(/\.mol$/i, language === 'rust' ? '.rs' : '.h')} next to this schema`}
                                    className="flex h-6 items-center gap-1 rounded-md px-2 text-[11.5px] text-secondary hover:bg-surface-container-high disabled:opacity-50"
                                >
                                    {bindings.state === 'running' && bindings.language === language ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                        <Wand2 className="h-3 w-3" />
                                    )}
                                    {language === 'rust' ? 'Rust bindings' : 'C header'}
                                </button>
                            ))}

                            <EditorAction
                                title={isSaving ? 'Saving…' : isDirty ? 'Save (⌘S)' : 'Saved'}
                                onClick={() => void onSave()}
                                disabled={!isDirty || isSaving}
                                highlight={isDirty}
                            >
                                {isSaving ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : isDirty ? (
                                    <Save className="h-3.5 w-3.5" />
                                ) : (
                                    <Check className="h-3.5 w-3.5" />
                                )}
                            </EditorAction>
                        </div>
                    )}
                </div>
            )}

            {/* Breadcrumb */}
            {file && (
                <nav
                    aria-label="Breadcrumb"
                    className="flex h-6 shrink-0 items-center gap-0.5 overflow-hidden whitespace-nowrap bg-surface px-4 text-[12px] text-on-surface-variant"
                >
                    {segments.map((segment, index) => {
                        const last = index === segments.length - 1;
                        return (
                            <span key={`${index}-${segment}`} className="flex items-center gap-0.5">
                                {index > 0 && <ChevronRight className="h-3 w-3 opacity-60" />}
                                {last && <FileCode className="mr-0.5 h-3 w-3 text-primary" />}
                                <span className={last ? 'text-on-surface' : ''}>{segment}</span>
                            </span>
                        );
                    })}
                </nav>
            )}

            {isSchema && (bindings.state === 'done' || bindings.state === 'error') && (
                <div
                    role="status"
                    className={`flex items-start justify-between gap-3 border-b px-4 py-1 font-mono text-[11px] ${
                        bindings.state === 'done'
                            ? 'border-primary/20 bg-primary/5 text-primary'
                            : 'border-error/20 bg-error/5 text-error'
                    }`}
                >
                    <span className="min-w-0 break-words">
                        {bindings.state === 'done'
                            ? `Wrote ${bindings.result.outputPath} (${(bindings.result.bytes / 1024).toFixed(1)} KB).`
                            : bindings.message}
                    </span>
                    <button
                        type="button"
                        onClick={() => setBindings({ state: 'idle' })}
                        className="shrink-0 text-on-surface-variant hover:text-on-surface"
                        aria-label="Dismiss"
                    >
                        ×
                    </button>
                </div>
            )}

            {/* The editor is pinned to this box (absolute inset-0) so CodeMirror
                scrolls inside it. Without a fixed height it grows to the whole
                file and the overflow is clipped, so nothing scrolls. */}
            <div className="relative min-h-0 flex-1 overflow-hidden">
                {isLoading ? (
                    <div className="flex h-full items-center justify-center text-[12px] text-on-surface-variant">
                        Loading file…
                    </div>
                ) : file ? (
                    <CodeMirror
                        // One editor per file: switching tabs mounts the right
                        // text instead of relying on the wrapper's value sync,
                        // which skips updates for a moment after typing.
                        key={file.path}
                        className="absolute inset-0"
                        ref={editorRef}
                        value={content}
                        onChange={onChange}
                        onUpdate={reportCursor}
                        extensions={extensions}
                        theme={githubDark}
                        height="100%"
                        basicSetup={{
                            lineNumbers: true,
                            foldGutter: true,
                            highlightActiveLine: true,
                            highlightActiveLineGutter: true,
                            autocompletion: true,
                            bracketMatching: true,
                            closeBrackets: true,
                            indentOnInput: true,
                        }}
                    />
                ) : (
                    <EmptyEditor />
                )}
            </div>
        </section>
    );
}

function EditorAction({
    title,
    onClick,
    disabled,
    highlight,
    children,
}: {
    title: string;
    onClick: () => void;
    disabled?: boolean;
    highlight?: boolean;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            title={title}
            aria-label={title}
            disabled={disabled}
            onClick={onClick}
            className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-surface-container-high disabled:hover:bg-transparent ${
                highlight ? 'text-primary' : 'text-on-surface-variant'
            }`}
        >
            {children}
        </button>
    );
}

/** No file open: VS Code's watermark with the useful shortcuts. */
function EmptyEditor() {
    const mod = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform) ? '⌘' : 'Ctrl';
    return (
        <div className="flex h-full flex-col items-center justify-center gap-6 text-on-surface-variant">
            <span className="material-symbols-outlined text-[72px] text-outline-variant/40">deployed_code</span>
            <dl className="grid grid-cols-[auto_auto] gap-x-6 gap-y-2 text-[12.5px]">
                <dt>Go to file</dt>
                <dd><Kbd>{mod}</Kbd> <Kbd>P</Kbd></dd>
                <dt>Save</dt>
                <dd><Kbd>{mod}</Kbd> <Kbd>S</Kbd></dd>
                <dt>Toggle panel</dt>
                <dd><Kbd>{mod}</Kbd> <Kbd>J</Kbd></dd>
                <dt>Toggle sidebar</dt>
                <dd><Kbd>{mod}</Kbd> <Kbd>B</Kbd></dd>
            </dl>
        </div>
    );
}

function Kbd({ children }: { children: ReactNode }) {
    return (
        <kbd className="rounded border border-outline-variant/40 bg-surface-container px-1.5 py-0.5 font-mono text-[11px] text-on-surface">
            {children}
        </kbd>
    );
}
