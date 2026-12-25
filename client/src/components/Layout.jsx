import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  Users,
  Sparkles,
  CheckSquare,
  LogOut,
  Menu,
  X,
  Zap,
  ShieldCheck,
  Wifi,
  WifiOff,
  History,
  BarChart3,
} from 'lucide-react';
import { useAuth, formatRole } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { Avatar } from './ui';

function getNavItems(role) {
  if (role === 'COMPANY_HEAD') {
    return [
      { to: '/company', label: 'Executive Overview', icon: LayoutDashboard, end: true },
      { to: '/company/projects', label: 'All Projects', icon: FolderKanban },
      { to: '/company/teams', label: 'Teams & Performance', icon: BarChart3 },
    ];
  }
  if (role === 'TEAM_LEADER') {
    return [
      { to: '/leader', label: 'Team Dashboard', icon: LayoutDashboard, end: true },
      { to: '/leader/projects/new', label: 'Create AI Project', icon: Sparkles },
      { to: '/leader/projects', label: 'Team Projects', icon: FolderKanban },
      { to: '/leader/members', label: 'Members & Capacity', icon: Users },
    ];
  }
  return [
    { to: '/employee', label: 'My Workspace', icon: CheckSquare, end: true },
    { to: '/employee/history', label: 'Progress History', icon: History },
  ];
}

export default function Layout({ title, subtitle, actions, children }) {
  const { user, logout } = useAuth();
  const { connected, toasts, dismissToast } = useSync();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = getNavItems(user?.role);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-300 flex flex-col transition-transform duration-200 lg:translate-x-0 lg:static lg:z-auto ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-brand-600 flex items-center justify-center text-white shadow-sm">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-bold text-white leading-tight tracking-tight">SprintIQ</p>
              <p className="text-[10px] text-slate-400 font-medium tracking-wide uppercase">AI Project Platform</p>
            </div>
          </div>
          <button
            className="lg:hidden p-1 text-slate-400 hover:text-white"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            {formatRole(user?.role)} Menu
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Role & Security Pill */}
        <div className="px-3 pb-3">
          <div className="rounded-lg bg-slate-800/80 border border-slate-700/60 p-3">
            <div className="flex items-center gap-2 text-xs text-slate-300 font-medium">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{formatRole(user?.role)}</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {user?.role === 'COMPANY_HEAD'
                ? 'Read-only executive visibility'
                : user?.role === 'TEAM_LEADER'
                ? 'Scoped to assigned teams'
                : 'Scoped to assigned tasks'}
            </p>
          </div>
        </div>

        {/* User Footer */}
        <div className="p-3 border-t border-slate-800 flex items-center gap-3">
          <Avatar name={user?.full_name} color={user?.avatar_color} size="w-9 h-9 text-xs" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">{user?.full_name}</p>
            <p className="text-[11px] text-slate-400 truncate">{user?.employee_id}</p>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base lg:text-lg font-bold text-slate-900 truncate">{title}</h1>
              {subtitle && <p className="text-xs text-slate-500 truncate hidden sm:block">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                connected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-500 border-slate-200'
              }`}
            >
              {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              <span>{connected ? 'Live Sync' : 'Connecting'}</span>
            </div>
            {actions}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Live Sync Toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`rounded-xl shadow-lg border px-4 py-3 text-xs font-medium flex items-start justify-between gap-3 ${
                t.variant === 'success'
                  ? 'bg-emerald-900 text-emerald-50 border-emerald-700'
                  : t.variant === 'error'
                  ? 'bg-red-900 text-red-50 border-red-700'
                  : 'bg-slate-900 text-white border-slate-700'
              }`}
            >
              <span>{t.message}</span>
              <button onClick={() => dismissToast(t.id)} className="opacity-70 hover:opacity-100">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
