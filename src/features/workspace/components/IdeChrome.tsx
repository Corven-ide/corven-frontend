// src/features/workspace/components/IdeChrome.tsx
//
// The frame around the IDE, laid out like VS Code: a title bar with a
// command centre, an activity bar on the left, and a status bar along the
// bottom. WorkspaceIde places the sidebar, editor and panels inside it.

import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
    ArrowLeft,
    Bell,
    Boxes,
    Bug,
    CircleUser,
    Files,
    FlaskConical,
    Hammer,
    PanelBottom,
    PanelLeft,
    PanelRight,
    Radio,
    Rocket,
    Search,
    Settings,
    Sparkles,
    Zap,
} from 'lucide-react';

import { useAuth } from '../../auth/hooks/useAuth';
import { UserMenu } from '../../../components/layout/UserMenu';

export type SidebarView = 'explorer' | 'devnet' | 'fiber';
export type BottomPanelTab = 'terminal' | 'tests' | 'build' | 'deploy' | 'debug' | 'ports';

// ---------------------------------------------------------------- Title bar

interface TitleBarProps {
    workspaceName: string;
    sidebarVisible: boolean;
    panelVisible: boolean;
    assistantVisible: boolean;
    onToggleSidebar: () => void;
    onTogglePanel: () => void;
    onToggleAssistant: () => void;
    onOpenCommand: () => void;
    /** Shown before the layout toggles, e.g. the Share button. */
    actions?: ReactNode;
}

export function TitleBar({
    workspaceName,
    sidebarVisible,
    panelVisible,
    assistantVisible,
    onToggleSidebar,
    onTogglePanel,
    onToggleAssistant,
    onOpenCommand,
    actions,
}: TitleBarProps) {
    const { user, isGuest, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    return (
        <header className="relative flex h-9 shrink-0 items-center justify-between gap-2 border-b border-outline-variant/30 bg-surface-container-lowest px-2">
            <div className="flex min-w-0 items-center gap-1">
                <Link
                    to="/dashboard"
                    title="Back to workspaces"
                    className="flex h-7 items-center gap-1.5 rounded-md px-1.5 text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span className="material-symbols-outlined text-[16px] text-primary">deployed_code</span>
                    <span className="hidden text-[12px] font-semibold text-on-surface sm:inline">Corven</span>
                </Link>
            </div>

            {/* Command centre: the workspace name, like VS Code's search box. */}
            <button
                type="button"
                onClick={onOpenCommand}
                title="Go to file"
                className="absolute left-1/2 flex h-6 w-[min(440px,45vw)] -translate-x-1/2 items-center justify-center gap-2 rounded-md border border-outline-variant/40 bg-surface-container px-3 text-[12px] text-on-surface-variant transition-colors hover:border-outline-variant hover:text-on-surface"
            >
                <Search className="h-3 w-3 shrink-0" />
                <span className="truncate">{workspaceName}</span>
            </button>

            <div className="flex shrink-0 items-center gap-0.5">
                {actions}
                <IconToggle label="Toggle primary sidebar" active={sidebarVisible} onClick={onToggleSidebar}>
                    <PanelLeft className="h-4 w-4" />
                </IconToggle>
                <IconToggle label="Toggle panel" active={panelVisible} onClick={onTogglePanel}>
                    <PanelBottom className="h-4 w-4" />
                </IconToggle>
                <IconToggle label="Toggle Claude assistant" active={assistantVisible} onClick={onToggleAssistant}>
                    <PanelRight className="h-4 w-4" />
                </IconToggle>

                <span className="mx-1.5 h-4 w-px bg-outline-variant/40" />

                {isGuest ? (
                    <button
                        type="button"
                        onClick={() => navigate('/auth', { state: { from: location } })}
                        className="h-6 whitespace-nowrap rounded-md bg-primary px-2.5 text-[12px] font-medium text-on-primary transition-colors hover:bg-primary-fixed"
                        title="Connect a wallet to keep this workspace"
                    >
                        Connect wallet
                    </button>
                ) : user ? (
                    <UserMenu
                        user={user}
                        onSignOut={() =>
                            void logout().then(() => navigate('/auth', { replace: true }))
                        }
                    />
                ) : null}
            </div>
        </header>
    );
}

function IconToggle({
    label,
    active,
    onClick,
    children,
}: {
    label: string;
    active: boolean;
    onClick: () => void;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={active}
            onClick={onClick}
            className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-surface-container ${
                active ? 'text-on-surface' : 'text-on-surface-variant/60'
            }`}
        >
            {children}
        </button>
    );
}

// ------------------------------------------------------------- Activity bar

interface ActivityBarProps {
    sidebarView: SidebarView;
    sidebarVisible: boolean;
    panelTab: BottomPanelTab;
    panelVisible: boolean;
    assistantVisible: boolean;
    onSelectView: (view: SidebarView) => void;
    onOpenPanel: (tab: BottomPanelTab) => void;
    onToggleAssistant: () => void;
}

export function ActivityBar({
    sidebarView,
    sidebarVisible,
    panelTab,
    panelVisible,
    assistantVisible,
    onSelectView,
    onOpenPanel,
    onToggleAssistant,
}: ActivityBarProps) {
    const viewActive = (view: SidebarView) => sidebarVisible && sidebarView === view;
    const panelActive = (tab: BottomPanelTab) => panelVisible && panelTab === tab;

    return (
        <nav
            aria-label="Activity bar"
            className="flex h-full w-12 shrink-0 flex-col items-center justify-between border-r border-outline-variant/30 bg-surface-container-lowest py-1"
        >
            <div className="flex flex-col items-center">
                <ActivityButton label="Explorer" active={viewActive('explorer')} onClick={() => onSelectView('explorer')}>
                    <Files className="h-[22px] w-[22px]" />
                </ActivityButton>
                <ActivityButton label="Devnet" active={viewActive('devnet')} onClick={() => onSelectView('devnet')}>
                    <Boxes className="h-[22px] w-[22px]" />
                </ActivityButton>
                <ActivityButton label="Fiber" active={viewActive('fiber')} onClick={() => onSelectView('fiber')}>
                    <Zap className="h-[22px] w-[22px]" />
                </ActivityButton>
                <ActivityButton label="Build" active={panelActive('build')} onClick={() => onOpenPanel('build')}>
                    <Hammer className="h-[22px] w-[22px]" />
                </ActivityButton>
                <ActivityButton label="Tests" active={panelActive('tests')} onClick={() => onOpenPanel('tests')}>
                    <FlaskConical className="h-[22px] w-[22px]" />
                </ActivityButton>
                <ActivityButton label="Run and Debug" active={panelActive('debug')} onClick={() => onOpenPanel('debug')}>
                    <Bug className="h-[22px] w-[22px]" />
                </ActivityButton>
                <ActivityButton label="Deploy" active={panelActive('deploy')} onClick={() => onOpenPanel('deploy')}>
                    <Rocket className="h-[22px] w-[22px]" />
                </ActivityButton>
                <ActivityButton label="Claude assistant" active={assistantVisible} onClick={onToggleAssistant}>
                    <Sparkles className="h-[22px] w-[22px]" />
                </ActivityButton>
            </div>

            <div className="flex flex-col items-center">
                <ActivityLink label="Account" to="/settings">
                    <CircleUser className="h-[22px] w-[22px]" />
                </ActivityLink>
                <ActivityLink label="Settings" to="/settings">
                    <Settings className="h-[22px] w-[22px]" />
                </ActivityLink>
            </div>
        </nav>
    );
}

const activityClass = (active: boolean) =>
    `relative flex h-12 w-12 items-center justify-center transition-colors ${
        active
            ? 'text-on-surface before:absolute before:left-0 before:top-2 before:bottom-2 before:w-0.5 before:rounded-r before:bg-primary'
            : 'text-on-surface-variant/70 hover:text-on-surface'
    }`;

function ActivityButton({
    label,
    active,
    onClick,
    children,
}: {
    label: string;
    active: boolean;
    onClick: () => void;
    children: ReactNode;
}) {
    return (
        <button type="button" title={label} aria-label={label} aria-pressed={active} onClick={onClick} className={activityClass(active)}>
            {children}
        </button>
    );
}

function ActivityLink({ label, to, children }: { label: string; to: string; children: ReactNode }) {
    return (
        <Link to={to} title={label} aria-label={label} className={activityClass(false)}>
            {children}
        </Link>
    );
}

// --------------------------------------------------------------- Status bar

interface StatusBarProps {
    workspaceName: string;
    running: boolean;
    cursor: { line: number; column: number } | null;
    indent: number | null;
    language: string | null;
    dirtyCount: number;
    onOpenTerminal: () => void;
}

export function StatusBar({
    workspaceName,
    running,
    cursor,
    indent,
    language,
    dirtyCount,
    onOpenTerminal,
}: StatusBarProps) {
    return (
        <footer className="flex h-6 shrink-0 items-center justify-between border-t border-outline-variant/30 bg-surface-container-lowest text-[11.5px] text-on-surface-variant">
            <div className="flex h-full min-w-0 items-center">
                <span
                    className={`flex h-full items-center gap-1.5 px-2.5 font-medium ${
                        running ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-on-surface-variant'
                    }`}
                    title={running ? 'Workspace running' : 'Workspace starting'}
                >
                    <Radio className="h-3 w-3" />
                    <span className="max-w-[180px] truncate">{workspaceName}</span>
                </span>
                <StatusItem onClick={onOpenTerminal} title="Open terminal">
                    {running ? 'Running' : 'Starting…'}
                </StatusItem>
                {dirtyCount > 0 && (
                    <StatusItem title="Files with unsaved changes">
                        {dirtyCount} unsaved
                    </StatusItem>
                )}
            </div>

            <div className="flex h-full items-center">
                {cursor && <StatusItem title="Line and column">Ln {cursor.line}, Col {cursor.column}</StatusItem>}
                {indent !== null && <StatusItem title="Indentation">Spaces: {indent}</StatusItem>}
                {language && (
                    <>
                        <StatusItem title="Encoding">UTF-8</StatusItem>
                        <StatusItem title="Line endings">LF</StatusItem>
                        <StatusItem title="Language">{language}</StatusItem>
                    </>
                )}
                <StatusItem title="Notifications">
                    <Bell className="h-3 w-3" />
                </StatusItem>
            </div>
        </footer>
    );
}

function StatusItem({ children, title, onClick }: { children: ReactNode; title: string; onClick?: () => void }) {
    const className = 'flex h-full items-center gap-1 whitespace-nowrap px-2';
    return onClick ? (
        <button type="button" title={title} onClick={onClick} className={`${className} hover:bg-surface-container hover:text-on-surface`}>
            {children}
        </button>
    ) : (
        <span title={title} className={className}>
            {children}
        </span>
    );
}
