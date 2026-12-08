// src/features/workspace/components/WorkspaceBottomPanel.tsx
//
// The panel under the editor (VS Code's "panel"): terminal, build, tests,
// deploy, debug and ports. The open tab is controlled by the IDE
// so the activity bar can switch to it.
'use client';

import { ChevronDown, ChevronUp, X } from 'lucide-react';

import { TerminalPanel } from './TerminalPanel';
import { TestsPanel } from './TestsPanel';
import { BuildPanel } from './BuildPanel';
import { DeployPanel } from '../../deploy/DeployPanel';
import { DebugPanel } from '../../debugger/DebugPanel';
import { PortsPanel } from './PortsPanel';
import type { BottomPanelTab } from './IdeChrome';

const TABS: { id: BottomPanelTab; label: string }[] = [
    { id: 'terminal', label: 'Terminal' },
    { id: 'build', label: 'Build' },
    { id: 'tests', label: 'Tests' },
    { id: 'debug', label: 'Debug Console' },
    { id: 'deploy', label: 'Deploy' },
    { id: 'ports', label: 'Ports' },
];

interface WorkspaceBottomPanelProps {
    workspaceId: string;
    activeTab: BottomPanelTab;
    onTabChange: (tab: BottomPanelTab) => void;
    maximized: boolean;
    onToggleMaximize: () => void;
    onClose: () => void;
    onOpenPreview: (port: number) => void;
}

export function WorkspaceBottomPanel({
    workspaceId,
    activeTab,
    onTabChange,
    maximized,
    onToggleMaximize,
    onClose,
    onOpenPreview,
}: WorkspaceBottomPanelProps) {
    return (
        <section className="flex h-full min-h-0 flex-col bg-surface-container-lowest">
            <header className="flex h-9 shrink-0 items-center justify-between gap-2 px-2">
                <div role="tablist" aria-label="Panel" className="flex min-w-0 items-center gap-0.5 overflow-x-auto">
                    {TABS.map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={activeTab === tab.id}
                            onClick={() => onTabChange(tab.id)}
                            className={`h-6 shrink-0 whitespace-nowrap rounded-md px-2.5 text-[12px] transition-colors ${
                                activeTab === tab.id
                                    ? 'bg-surface-container-high text-on-surface'
                                    : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                <div className="flex shrink-0 items-center gap-0.5">
                    <button
                        type="button"
                        onClick={onToggleMaximize}
                        title={maximized ? 'Restore panel size' : 'Maximize panel size'}
                        aria-label={maximized ? 'Restore panel size' : 'Maximize panel size'}
                        className="flex h-6 w-6 items-center justify-center rounded-md text-on-surface-variant transition hover:bg-surface-container-high hover:text-on-surface"
                    >
                        {maximized ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        title="Hide panel"
                        aria-label="Hide panel"
                        className="flex h-6 w-6 items-center justify-center rounded-md text-on-surface-variant transition hover:bg-surface-container-high hover:text-on-surface"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
            </header>

            {/* Every tab stays mounted so the terminal session survives switching. */}
            <div className="min-h-0 flex-1 overflow-hidden">
                <div className={activeTab === 'terminal' ? 'h-full' : 'hidden'}>
                    <TerminalPanel workspaceId={workspaceId} embedded />
                </div>
                <div className={activeTab === 'tests' ? 'h-full' : 'hidden'}>
                    <TestsPanel workspaceId={workspaceId} />
                </div>
                <div className={activeTab === 'build' ? 'h-full' : 'hidden'}>
                    <BuildPanel workspaceId={workspaceId} />
                </div>
                <div className={activeTab === 'deploy' ? 'h-full' : 'hidden'}>
                    <DeployPanel workspaceId={workspaceId} active={activeTab === 'deploy'} />
                </div>
                <div className={activeTab === 'debug' ? 'h-full' : 'hidden'}>
                    <DebugPanel workspaceId={workspaceId} active={activeTab === 'debug'} />
                </div>
                <div className={activeTab === 'ports' ? 'h-full' : 'hidden'}>
                    <PortsPanel workspaceId={workspaceId} active={activeTab === 'ports'} onOpenPreview={onOpenPreview} />
                </div>
            </div>
        </section>
    );
}
