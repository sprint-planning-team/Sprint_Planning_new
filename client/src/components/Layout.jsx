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
  History,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  Plus,
  ChevronDown,
  Clock,
  KanbanSquare,
  Building2,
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
      { to: '/company/organization', label: 'Organization & People', icon: Building2 },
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
        className="relative w-9 h-9 rounded-full bg-[#FCF8F4] border border-[#E9DCD5] flex items-center justify-center text-[#55514D] hover:text-[#242321] hover:border-[#DCCDC5] transition-colors"
        aria-label="Notifications"
      >
        <Bell className="w-4 h-4" />
        {toasts.length > 0 && (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#F27645] ring-2 ring-[#FCF8F4]" />
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-[#FCF8F4] border border-[#E9DCD5] rounded-2xl shadow-card-hover z-40 overflow-hidden">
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
        className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full bg-[#FCF8F4] border border-[#E9DCD5] hover:border-[#DCCDC5] transition-colors"
      >
        <Avatar name={user?.full_name} color={user?.avatar_color} size="w-7 h-7 text-[10px]" />
        <div className="hidden md:block text-left leading-tight">
          <p className="text-xs font-semibold text-[#242321] max-w-[120px] truncate">{user?.full_name}</p>
          <p className="text-[10px] text-[#89817B]">{formatRole(user?.role)}</p>
        </div>
        <ChevronDown className="w-3.5 h-3.5 text-[#89817B] hidden md:block" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-56 bg-[#FCF8F4] border border-[#E9DCD5] rounded-2xl shadow-card-hover z-40 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E9DCD5]">
            <p className="text-xs font-bold text-[#242321] truncate">{user?.full_name}</p>
            <p className="text-[11px] text-[#89817B] truncate">{user?.email}</p>
            <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDECE4] text-[#E96335] text-[10px] font-semibold">
              <ShieldCheck className="w-3 h-3" />
              {formatRole(user?.role)} · {user?.employee_id}
            </div>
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

export function AppSidebar({
  user,
  navItems,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onCreateProject,
  onLogout,
}) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#111111]/60 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 bg-[#111111] text-[#D8D1CC] flex flex-col border-r border-[#22201E] transition-all duration-200 lg:static lg:z-auto ${
          collapsed ? 'lg:w-[78px]' : 'lg:w-[252px]'
        } w-[252px] ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Header */}
        <div className="h-[68px] px-4 flex items-center justify-between border-b border-[#22201E] shrink-0">
          <NavLink to="/" className="flex items-center gap-2.5 min-w-0 hover:opacity-90 transition-opacity" title="Go to SprintIQ Home">
            <div className="w-9 h-9 rounded-xl bg-[#F27645] flex items-center justify-center text-white shadow-pill shrink-0">
              <Zap className="w-4 h-4 fill-current" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-[15px] font-extrabold font-display text-white leading-tight tracking-tight">
                  SprintIQ
                </p>
                <p className="text-[10px] text-[#89817B] font-medium tracking-wider uppercase">
                  AI Workspace
                </p>
              </div>
            )}
          </NavLink>

          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-[#89817B] hover:text-white hover:bg-[#1F1E1C]"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:flex w-6 h-6 rounded-full bg-[#1B1A19] border border-[#2A2826] items-center justify-center text-[#89817B] hover:text-white hover:border-[#F27645]/60 transition-colors"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Prominent Create Project Action for Team Leaders */}
        {user?.role === 'TEAM_LEADER' && (
          <div className="px-3 pt-4 pb-1 shrink-0">
            <button
              type="button"
              onClick={onCreateProject}
              title="Create New Project"
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-0' : 'gap-2.5 px-3.5'
              } py-2.5 rounded-full bg-white text-[#111111] text-xs font-bold hover:bg-[#FCF8F4] transition-all group`}
            >
              <span className="w-6 h-6 rounded-full bg-[#F27645] text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              </span>
              {!collapsed && <span className="truncate">Create new project</span>}
            </button>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {!collapsed && (
            <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-[0.09em] text-[#6D6661]">
              {formatRole(user?.role)}
            </p>
          )}
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onCloseMobile}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `relative flex items-center ${
                    collapsed ? 'justify-center px-0' : 'gap-3 px-3.5'
                  } py-2.5 rounded-xl text-[13px] font-medium transition-all duration-150 ${
                    isActive
                      ? 'bg-white/[0.1] text-white shadow-sm'
                      : 'text-[#B5AEA8] hover:bg-white/[0.05] hover:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-[#F27645]" />
                    )}
                    <Icon
                      className={`w-[17px] h-[17px] shrink-0 transition-colors ${
                        isActive ? 'text-[#F27645]' : 'text-[#A8A09A]'
                      }`}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Role Scope Indicator */}
        {!collapsed && (
          <div className="px-3 pb-3">
            <div className="rounded-2xl bg-[#1A1918] border border-[#262422] p-3">
              <div className="flex items-center gap-2 text-[11px] text-white font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 text-[#78AD83] shrink-0" />
                <span className="truncate">{user?.organization?.name || formatRole(user?.role)}</span>
              </div>
              <p className="text-[10px] text-[#89817B] mt-1 leading-relaxed">
                {user?.organization?.org_code && (user?.role === 'COMPANY_HEAD' || user?.role === 'TEAM_LEADER')
                  ? `Org Code: ${user.organization.org_code}`
                  : user?.role === 'COMPANY_HEAD'
                  ? 'Isolated executive oversight across your org'
                  : user?.role === 'TEAM_LEADER'
                  ? 'Manage sprints & workload for your teams'
                  : 'Focused view of your assigned tasks'}
              </p>
            </div>
          </div>
        )}

        {/* User Footer */}
        <div className={`p-3 border-t border-[#22201E] flex items-center ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
          <Avatar name={user?.full_name} color={user?.avatar_color} size="w-9 h-9 text-xs" />
          {!collapsed && (
            <>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate">{user?.full_name}</p>
                <p className="text-[10px] text-[#89817B] truncate">{user?.employee_id}</p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                title="Sign out"
                className="p-2 rounded-lg text-[#89817B] hover:text-white hover:bg-[#1F1E1C] transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </aside>
    </>
  );
}

export function TopNavigation({
  title,
  breadcrumb,
  searchValue,
  onSearchChange,
  searchPlaceholder,
  connected,
  toasts,
  onDismissToast,
  user,
  onLogout,
  onOpenMobile,
}) {
  return (
    <header className="sticky top-0 z-20 h-[68px] bg-[#F1E7E1]/85 backdrop-blur-md border-b border-[#E9DCD5] px-4 lg:px-8 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          className="lg:hidden p-2 -ml-1 rounded-full bg-[#FCF8F4] border border-[#E9DCD5] text-[#242321]"
          onClick={onOpenMobile}
          aria-label="Open menu"
        >
          <Menu className="w-4 h-4" />
        </button>
        <div className="min-w-0">
          {breadcrumb && (
            <p className="text-[10px] font-medium text-[#89817B] truncate hidden sm:block">
              {breadcrumb}
            </p>
          )}
          <h1 className="text-base lg:text-[18px] font-bold font-display text-[#242321] truncate leading-tight">
            {title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {onSearchChange && (
          <SearchBar
            value={searchValue}
            onChange={onSearchChange}
            placeholder={searchPlaceholder || 'Search projects...'}
            className="hidden md:block w-56 xl:w-64"
          />
        )}

        <div
          className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-semibold border ${
            connected
              ? 'bg-[#ECF4EE] text-[#4F855A] border-[#CEE3D3]'
              : 'bg-[#FCF8F4] text-[#89817B] border-[#E9DCD5]'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-[#78AD83] animate-pulse' : 'bg-[#AAA19A]'}`} />
          <span>{connected ? 'Live' : 'Syncing'}</span>
        </div>

        <NotificationPanel toasts={toasts} connected={connected} onDismiss={onDismissToast} />
        <ProfileDropdown user={user} onLogout={onLogout} />
      </div>
    </header>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div className="min-w-0">
        <h2 className="text-xl lg:text-2xl font-extrabold font-display text-[#242321] tracking-tight">
          {title}
        </h2>
        {subtitle && <p className="text-xs sm:text-[13px] text-[#89817B] mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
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
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const navItems = getNavItems(user?.role);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const breadcrumb = `SprintIQ  /  ${formatRole(user?.role)}  /  ${title}`;

  return (
    <div className="min-h-screen flex bg-[#F1E7E1] text-[#55514D]">
      <AppSidebar
        user={user}
        navItems={navItems}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
        onCreateProject={() => {
          setSidebarOpen(false);
          navigate('/leader/projects/new');
        }}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopNavigation
          title={title}
          breadcrumb={breadcrumb}
          searchValue={searchValue}
          onSearchChange={onSearchChange}
          searchPlaceholder={searchPlaceholder}
          connected={connected}
          toasts={toasts}
          onDismissToast={dismissToast}
          user={user}
          onLogout={handleLogout}
          onOpenMobile={() => setSidebarOpen(true)}
        />

        <main className="flex-1 px-4 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {!hidePageHeader && (subtitle || actions) && (
            <PageHeader title={title} subtitle={subtitle} actions={actions} />
          )}
          {children}
        </main>
      </div>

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
