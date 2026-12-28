import { useEffect, useRef, useState } from 'react';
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
  BarChart3,
  Bell,
  Plus,
  ChevronDown,
  Clock,
} from 'lucide-react';
import { useAuth, formatRole } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { Avatar, SearchBar } from './ui';

function getNavItems(role) {
  if (role === 'COMPANY_HEAD') {
    return [
      { to: '/company', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/company/projects', label: 'Projects', icon: FolderKanban },
      { to: '/company/teams', label: 'Teams & Reports', icon: BarChart3 },
      { to: '/company/people', label: 'People Management', icon: Users },
    ];
  }
  if (role === 'TEAM_LEADER') {
    return [
      { to: '/leader', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/leader/projects', label: 'Projects', icon: FolderKanban },
      { to: '/leader/projects/new', label: 'AI Planning Studio', icon: Sparkles },
      { to: '/leader/members', label: 'Team Management', icon: Users },
    ];
  }
  return [
    { to: '/employee', label: 'My Workspace', icon: CheckSquare, end: true },
    { to: '/employee/history', label: 'Time & History', icon: Clock },
  ];
}

export function NotificationPanel({ toasts = [], connected, onDismiss }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative w-9 h-9 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-[#E8E2DC] hover:bg-white/15 hover:text-white transition-colors"
        aria-label="Notifications"
      >
        <Bell className="w-4 h-4" />
        {toasts.length > 0 && (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#F27645] ring-2 ring-[#111111]" />
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-[#FCF8F4] border border-[#E9DCD5] rounded-2xl shadow-card-hover z-50 overflow-hidden text-[#55514D]">
          <div className="px-4 py-3 border-b border-[#E9DCD5] flex items-center justify-between">
            <span className="text-xs font-bold font-display text-[#242321]">Live Notifications</span>
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                connected
                  ? 'bg-[#ECF4EE] text-[#4F855A]'
                  : 'bg-[#F3EAE4] text-[#89817B]'
              }`}
            >
              {connected ? <Wifi className="w-2.5 h-2.5" /> : <WifiOff className="w-2.5 h-2.5" />}
              {connected ? 'Live' : 'Connecting'}
            </span>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-[#EFE4DC]">
            {toasts.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-xs font-medium text-[#242321]">All caught up</p>
                <p className="text-[11px] text-[#89817B] mt-0.5">
                  Real-time project and progress alerts appear here.
                </p>
              </div>
            ) : (
              toasts.map((t) => (
                <div key={t.id} className="px-4 py-3 flex items-start justify-between gap-2 text-xs">
                  <span className="text-[#55514D] leading-snug">{t.message}</span>
                  <button
                    type="button"
                    onClick={() => onDismiss?.(t.id)}
                    className="text-[#AAA19A] hover:text-[#242321] shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ProfileDropdown({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-white/10 border border-white/15 hover:bg-white/15 transition-colors"
      >
        <Avatar name={user?.full_name} color={user?.avatar_color} size="w-7 h-7 text-[10px]" />
        <div className="hidden xl:block text-left leading-tight">
          <p className="text-xs font-semibold text-white max-w-[110px] truncate">{user?.full_name}</p>
          <p className="text-[10px] text-[#B5AEA8]">{formatRole(user?.role)}</p>
        </div>
        <ChevronDown className="w-3.5 h-3.5 text-[#B5AEA8] hidden sm:block" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-60 bg-[#FCF8F4] border border-[#E9DCD5] rounded-2xl shadow-card-hover z-50 overflow-hidden text-[#55514D]">
          <div className="px-4 py-3 border-b border-[#E9DCD5]">
            <p className="text-xs font-bold text-[#242321] truncate">{user?.full_name}</p>
            <p className="text-[11px] text-[#89817B] truncate">{user?.email}</p>
            <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDECE4] text-[#E96335] text-[10px] font-semibold">
              <ShieldCheck className="w-3 h-3" />
              {formatRole(user?.role)} · {user?.employee_id}
            </div>
            {user?.organization?.name && (
              <p className="text-[10px] text-[#89817B] mt-1.5 truncate">
                Org: <strong className="text-[#242321]">{user.organization.name}</strong>
                {user?.organization?.org_code && (user?.role === 'COMPANY_HEAD' || user?.role === 'TEAM_LEADER')
                  ? ` (${user.organization.org_code})`
                  : ''}
              </p>
            )}
          </div>
          <div className="p-1.5">
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#C45D4D] hover:bg-[#FAEBE8] transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function PageHeader({ title, breadcrumb, subtitle, actions, searchValue, onSearchChange, searchPlaceholder }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div className="min-w-0">
        {breadcrumb && (
          <p className="text-[10px] font-medium text-[#89817B] mb-0.5 truncate">
            {breadcrumb}
          </p>
        )}
        <h2 className="text-xl lg:text-2xl font-extrabold font-display text-[#242321] tracking-tight">
          {title}
        </h2>
        {subtitle && <p className="text-xs sm:text-[13px] text-[#89817B] mt-1">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {onSearchChange && (
          <SearchBar
            value={searchValue}
            onChange={onSearchChange}
            placeholder={searchPlaceholder || 'Search projects...'}
            className="w-56 xl:w-64"
          />
        )}
        {actions}
      </div>
    </div>
  );
}

export default function Layout({
  title,
  subtitle,
  actions,
  searchValue,
  onSearchChange,
  searchPlaceholder,
  hidePageHeader = false,
  children,
}) {
  const { user, logout } = useAuth();
  const { connected, toasts, dismissToast } = useSync();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = getNavItems(user?.role);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const breadcrumb = `SprintIQ  /  ${formatRole(user?.role)}  /  ${title}`;

  return (
    <div className="min-h-screen flex flex-col bg-[#F1E7E1] text-[#55514D]">
      {/* Sticky Obsidian Top Navigation Bar (replaces left sidebar for full-width workspace) */}
      <header className="sticky top-0 z-30 bg-[#111111]/95 backdrop-blur-md border-b border-[#262422] text-white">
        <div className="max-w-[1520px] mx-auto px-4 lg:px-8 h-[64px] flex items-center justify-between gap-4">
          {/* Left: Brand + Primary Nav Links */}
          <div className="flex items-center gap-5 min-w-0">
            <NavLink
              to="/"
              className="flex items-center gap-2.5 shrink-0 hover:opacity-90 transition-opacity"
              title="Go to SprintIQ Home"
            >
              <div className="w-8 h-8 rounded-xl bg-[#F27645] flex items-center justify-center text-white shadow-pill">
                <Zap className="w-4 h-4 fill-current" />
              </div>
              <div className="leading-none">
                <p className="text-[15px] font-extrabold font-display text-white tracking-tight">
                  SprintIQ
                </p>
                {user?.organization?.name && (
                  <p className="text-[9px] text-[#89817B] font-medium max-w-[110px] truncate mt-0.5 hidden sm:block">
                    {user.organization.name}
                  </p>
                )}
              </div>
            </NavLink>

            {/* Desktop Top Navigation Links */}
            <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                        isActive
                          ? 'bg-[#F27645] text-white shadow-pill'
                          : 'text-[#B5AEA8] hover:bg-white/[0.08] hover:text-white'
                      }`
                    }
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>

          {/* Right: Create Project + Live Badge + Notifications + Profile + Mobile Toggle */}
          <div className="flex items-center gap-2.5 shrink-0">
            {user?.role === 'TEAM_LEADER' && (
              <button
                type="button"
                onClick={() => navigate('/leader/projects/new')}
                className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-[#111111] text-xs font-bold hover:bg-[#FCF8F4] transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#F27645] stroke-[2.5]" />
                New Project
              </button>
            )}

            <div
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-semibold border ${
                connected
                  ? 'bg-[#78AD83]/15 text-[#9DD0A7] border-[#78AD83]/30'
                  : 'bg-white/5 text-[#B5AEA8] border-white/15'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-[#78AD83] animate-pulse' : 'bg-[#89817B]'}`} />
              <span>{connected ? 'Live' : 'Syncing'}</span>
            </div>

            <NotificationPanel toasts={toasts} connected={connected} onDismiss={dismissToast} />
            <ProfileDropdown user={user} onLogout={handleLogout} />

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden w-9 h-9 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#262422] bg-[#151413] px-4 py-3 space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#F27645] text-white'
                        : 'text-[#D8D1CC] hover:bg-white/[0.08] hover:text-white'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
            {user?.role === 'TEAM_LEADER' && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate('/leader/projects/new');
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white text-[#111111] text-xs font-bold mt-2"
              >
                <Plus className="w-4 h-4 text-[#F27645]" />
                Create New Project
              </button>
            )}
          </div>
        )}
      </header>

      {/* Full-Width Main Workspace */}
      <main className="flex-1 px-4 lg:px-8 py-6 max-w-[1520px] w-full mx-auto">
        {!hidePageHeader && (
          <PageHeader
            title={title}
            breadcrumb={breadcrumb}
            subtitle={subtitle}
            actions={actions}
            searchValue={searchValue}
            onSearchChange={onSearchChange}
            searchPlaceholder={searchPlaceholder}
          />
        )}
        {children}
      </main>

      {/* Subtle Warm Live Sync Toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`rounded-2xl shadow-xl border px-4 py-3 text-xs font-medium flex items-start justify-between gap-3 transition-all ${
                t.variant === 'success'
                  ? 'bg-[#111111] text-[#FCF8F4] border-[#78AD83]/50'
                  : t.variant === 'error'
                  ? 'bg-[#C45D4D] text-white border-[#D97868]'
                  : 'bg-[#111111] text-[#FCF8F4] border-[#262422]'
              }`}
            >
              <span className="leading-snug">{t.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="opacity-70 hover:opacity-100 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
