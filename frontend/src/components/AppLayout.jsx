import { NavLink, Outlet, Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  LayoutDashboard,
  CheckSquare,
  MessageSquare,
  Users,
  Building2,
  Settings,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useWorkspace } from '../context/useWorkspace';
import { personName } from '../lib/people';
import Avatar from './Avatar';
import Spinner from './Spinner';
import LegalLinks from './LegalLinks';
import NotificationBell from '../features/notifications/NotificationBell';
import { useNotifications } from '../features/notifications/useNotifications';
import { useSocketReconnect } from '../lib/useDataChanged';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/tasks', label: 'Tasks', icon: CheckSquare },
  { to: '/chat', label: 'Chat', icon: MessageSquare },
  { to: '/colleagues', label: 'Colleagues', icon: Users },
  { to: '/teams', label: 'Teams', icon: Building2 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function desktopNavClass({ isActive }) {
  return `group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
    isActive ? 'bg-panel text-white' : 'text-muted hover:bg-panel/60 hover:text-white'
  }`;
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const { workspaces, current, loading, error, selectWorkspace, refresh } = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();
  const notificationState = useNotifications();
  useSocketReconnect(notificationState.reload);

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-canvas">
        <Spinner />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-canvas px-4 text-center">
        <p className="text-sm font-semibold text-white">Could not load your workspaces.</p>
        <button
          type="button"
          onClick={refresh}
          className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-canvas transition-opacity hover:opacity-90"
        >
          Try again
        </button>
      </div>
    );
  }

  if (workspaces.length === 0 && location.pathname !== '/teams/new') {
    return <Navigate to="/teams/new" replace />;
  }

  const fullName = personName(user, 'Account');

  return (
    <div className="flex min-h-screen bg-canvas text-white">
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:border-r md:border-card md:bg-sidebar">
        <div className="flex items-center gap-3 px-5 py-6">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink">
            <LayoutGrid size={18} className="text-canvas" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-white">Team Pulse</p>
            <p className="code-comment truncate text-[11px] text-muted">SaaS Workspace</p>
          </div>
        </div>

        <div className="px-5 pb-4">
          <label htmlFor="workspace-switcher" className="sr-only">
            Switch team
          </label>
          <select
            id="workspace-switcher"
            value={current?.id ?? ''}
            onChange={(event) => selectWorkspace(event.target.value)}
            className="w-full rounded-lg border border-card bg-canvas px-3 py-2 text-sm text-white focus:border-primary focus:outline-none"
          >
            {workspaces.length === 0 && <option value="">No teams yet</option>}
            {workspaces.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>
                {workspace.name}
              </option>
            ))}
          </select>
        </div>

        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={desktopNavClass}>
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-primary" />
                  )}
                  <item.icon
                    size={18}
                    className={isActive ? 'text-white' : 'text-muted group-hover:text-white'}
                  />
                  {item.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto flex items-center gap-2 border-t border-card px-5 py-4">
          <Link
            to="/settings"
            className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-sm transition-colors hover:bg-panel"
          >
            <Avatar user={user} size={32} />
            <div className="min-w-0">
              <p className="truncate font-semibold text-white">{fullName}</p>
              <p className="truncate text-xs text-muted">{user?.email}</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Log out"
            title="Log out"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-panel hover:text-white"
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="hidden h-20 items-center justify-end gap-3 border-b border-card px-8 md:flex">
          <NotificationBell {...notificationState} />
          <Link
            to="/tasks"
            state={{ newTask: true }}
            className="rounded-lg bg-ink px-4 py-2.5 text-sm font-semibold text-canvas transition-opacity hover:opacity-90"
          >
            Add Task
          </Link>
        </header>

        <header className="grid h-16 shrink-0 grid-cols-3 items-center border-b border-card px-4 md:hidden">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink">
            <LayoutGrid size={16} className="text-canvas" />
          </div>
          <p className="truncate text-center text-base font-bold text-white">
            {current?.name ?? 'Workspace'}
          </p>
          <div className="flex items-center justify-end gap-2">
            <NotificationBell {...notificationState} />
            <Avatar user={user} size={30} />
          </div>
        </header>

        <main className="code-grid flex flex-1 flex-col pb-24 md:pb-8">
          <div className="flex-1">
            <Outlet />
          </div>

          <footer className="px-4 py-6">
            <LegalLinks />
          </footer>
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 flex items-stretch justify-around border-t border-card bg-sidebar py-1.5 md:hidden">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className="flex min-w-0 flex-1 flex-col items-center gap-0.5 px-0.5 py-1 text-[10px] font-medium"
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${
                    isActive ? 'bg-ink' : ''
                  }`}
                >
                  <item.icon size={18} className={isActive ? 'text-canvas' : 'text-muted'} />
                </span>
                <span className={`w-full truncate text-center ${isActive ? 'text-white' : 'text-muted'}`}>
                  {item.label}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
