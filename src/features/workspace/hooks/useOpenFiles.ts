// src/features/workspace/hooks/useOpenFiles.ts
//
// Editor tabs, VS Code style: several files open at once, each keeping its
// own unsaved edits, so switching tabs never loses work. Returns the same
// fields as the old single-file hook (activePath, content, save, ...) plus
// the tab list.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { WorkspaceEntry, WorkspaceFile } from '../types/workspace.types';

interface UseOpenFilesOptions {
    entries: WorkspaceEntry[];
    readFile: (path: string) => Promise<WorkspaceFile>;
    updateFile: (input: { path: string; content: string }) => Promise<WorkspaceFile>;
}

interface Buffer {
    file: WorkspaceFile;
    content: string;
    saved: string;
}

export interface OpenTab {
    path: string;
    name: string;
    dirty: boolean;
}

export function useOpenFiles({ entries, readFile, updateFile }: UseOpenFilesOptions) {
    const [tabs, setTabs] = useState<string[]>([]);
    const [activePath, setActivePath] = useState('');
    const [buffers, setBuffers] = useState<Record<string, Buffer>>({});
    const [loadingPath, setLoadingPath] = useState<string | null>(null);
    const opened = useRef(false);

    // Open the first file once the tree loads, like before.
    useEffect(() => {
        if (opened.current || tabs.length) return;
        const first = entries.find((entry) => entry.type === 'file');
        if (first) {
            opened.current = true;
            setTabs([first.path]);
            setActivePath(first.path);
        }
    }, [entries, tabs.length]);

    // Load a tab's file the first time it is shown.
    useEffect(() => {
        if (!activePath || buffers[activePath]) return;

        let cancelled = false;
        setLoadingPath(activePath);

        readFile(activePath)
            .then((file) => {
                if (cancelled) return;
                const text = file.content ?? '';
                setBuffers((current) => ({ ...current, [file.path]: { file, content: text, saved: text } }));
            })
            .catch((error) => {
                if (!cancelled) console.error('Failed to load file:', error);
            })
            .finally(() => {
                if (!cancelled) setLoadingPath(null);
            });

        return () => {
            cancelled = true;
        };
    }, [activePath, buffers, readFile]);

    // Drop tabs whose files were deleted or renamed away.
    useEffect(() => {
        if (!entries.length) return;
        const exists = new Set(entries.map((entry) => entry.path));
        setTabs((current) => {
            const next = current.filter((path) => exists.has(path));
            return next.length === current.length ? current : next;
        });
    }, [entries]);

    useEffect(() => {
        if (activePath && !tabs.includes(activePath)) setActivePath(tabs[tabs.length - 1] ?? '');
    }, [tabs, activePath]);

    const selectFile = useCallback((path: string) => {
        setTabs((current) => (current.includes(path) ? current : [...current, path]));
        setActivePath(path);
    }, []);

    const closeTab = useCallback(
        (path: string) => {
            const buffer = buffers[path];
            if (buffer && buffer.content !== buffer.saved && !window.confirm(`Close ${buffer.file.name} without saving?`)) {
                return;
            }

            setTabs((current) => {
                const index = current.indexOf(path);
                const next = current.filter((p) => p !== path);
                if (path === activePath) setActivePath(next[Math.min(index, next.length - 1)] ?? '');
                return next;
            });
            setBuffers((current) => {
                const { [path]: _removed, ...rest } = current;
                return rest;
            });
        },
        [buffers, activePath],
    );

    const active = activePath ? buffers[activePath] : undefined;

    const setContent = useCallback(
        (content: string) => {
            if (!activePath) return;
            setBuffers((current) =>
                current[activePath] ? { ...current, [activePath]: { ...current[activePath], content } } : current,
            );
        },
        [activePath],
    );

    const save = useCallback(async () => {
        if (!active) return;
        const path = active.file.path;
        const content = active.content;
        const updated = await updateFile({ path, content });
        const text = updated.content ?? content;
        setBuffers((current) =>
            current[path] ? { ...current, [path]: { file: updated, content: text, saved: text } } : current,
        );
    }, [active, updateFile]);

    const openTabs = useMemo<OpenTab[]>(
        () =>
            tabs.map((path) => {
                const buffer = buffers[path];
                return {
                    path,
                    name: buffer?.file.name ?? path.split('/').pop() ?? path,
                    dirty: Boolean(buffer && buffer.content !== buffer.saved),
                };
            }),
        [tabs, buffers],
    );

    return {
        activePath,
        activeFile: active?.file ?? null,
        content: active?.content ?? '',
        setContent,
        selectFile,
        closeTab,
        openTabs,
        save,
        isDirty: Boolean(active && active.content !== active.saved),
        isLoadingFile: loadingPath === activePath && !active,
    };
}
