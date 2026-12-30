import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Users,
  FolderKanban,
  ArrowLeft,
  Clock,
  Activity,
  Briefcase,
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  Building2,
  Copy,
  UserPlus,
  FileSpreadsheet,
  ArrowRight,
} from 'lucide-react';
import Layout from '../components/Layout';
import {
  KPIStatCard,
  StatusBadge,
  ProgressBar,
  WorkloadBar,
  Avatar,
  LoadingSkeleton,
  Alert,
  DateRangeFilter,
  EmptyState,
  ConfirmationDialog,
} from '../components/ui';
import {
  ProgressGauge,
  TeamPerformanceChart,
  StatusDonutChart,
  WorkloadChart,
} from '../components/charts';
import ProjectSummaryTable from '../components/ProjectSummaryTable';
import ProjectDetailView from '../components/ProjectDetailView';
import PeopleManagementSection from '../components/PeopleManagementSection';
import { api } from '../api/client';
import { useSync } from '../context/SyncContext';

function filterProjectsByDateRange(projects, range) {
  if (range === 'all') return projects;
  const now = new Date();
  now.setUTCHours(0, 0, 0, 0);
  const todayIso = now.toISOString().slice(0, 10);

  if (range === 'overdue') {
    return projects.filter((p) => p.status !== 'COMPLETED' && p.deadline && p.deadline < todayIso);
  }
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const cutoff = new Date(now.getTime() + days * 86400000).toISOString().slice(0, 10);
  return projects.filter((p) => p.deadline && p.deadline >= todayIso && p.deadline <= cutoff);
}

export default function CompanyHeadDashboard({ section = 'overview' }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { subscribe, pushToast } = useSync();
  const [data, setData] = useState(null);
  const [orgData, setOrgData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedProject, setSelectedProject] = useState(null);
  const [loadingProject, setLoadingProject] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateRange, setDateRange] = useState('all');
  const [activityFilter, setActivityFilter] = useState('ALL');
  const [peopleInitialMode, setPeopleInitialMode] = useState(
    searchParams.get('tab') || 'directory'
  );

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'import' || tab === 'manual') {
      setPeopleInitialMode(tab);
    }
  }, [searchParams]);

  const fetchOverview = useCallback(async () => {
    try {
      const [res, orgRes] = await Promise.all([
        api.get('/api/company/overview'),
        api.get('/api/company/organization'),
      ]);
      setData(res);
      setOrgData(orgRes);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const openProject = useCallback(async (projectId) => {
    setLoadingProject(true);
    try {
      const res = await api.get(`/api/projects/${projectId}`);
      setSelectedProject(res.project);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingProject(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    return subscribe((msg) => {
      if (['progress:updated', 'project:approved', 'project:updated', 'assignment:updated', 'project:deleted'].includes(msg.type)) {
        fetchOverview();
        if (selectedProject && Number(msg.payload?.projectId) === Number(selectedProject.id)) {
          if (msg.type === 'project:deleted') {
            setSelectedProject(null);
          } else {
            openProject(selectedProject.id);
          }
        }
      }
    });
  }, [subscribe, fetchOverview, selectedProject, openProject]);

  const handleDeleteProject = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.del(`/api/projects/${deleteTarget.id}`);
      pushToast(`Deleted project "${deleteTarget.name}" (${deleteTarget.code})`, 'info');
      if (selectedProject?.id === deleteTarget.id) {
        setSelectedProject(null);
      }
      setDeleteTarget(null);
      fetchOverview();
    } catch (err) {
      setError(err.message || 'Could not delete project.');
    } finally {
      setDeleting(false);
    }
  };

  const deleteConfirmDialog = (
    <ConfirmationDialog
      open={Boolean(deleteTarget)}
      title="Delete Project Permanently?"
      message={
        deleteTarget
          ? `Are you sure you want to permanently delete "${deleteTarget.name}" (${deleteTarget.code}, status: ${deleteTarget.status})? All sprints, tasks, assignments, and daily progress history for this project will be removed and assigned team capacity will be freed.`
          : ''
      }
      confirmLabel="Delete Project"
      variant="danger"
      loading={deleting}
      onConfirm={handleDeleteProject}
      onCancel={() => setDeleteTarget(null)}
    />
  );

  const filteredProjects = useMemo(
    () => filterProjectsByDateRange(data?.projects || [], dateRange),
    [data?.projects, dateRange]
  );

  const totalHoursLogged = useMemo(() => {
    const sum = (data?.employees || []).reduce((acc, e) => acc + Number(e.hours_logged || 0), 0);
    return Math.round(sum * 10) / 10;
  }, [data?.employees]);

  const filteredActivity = useMemo(() => {
    const list = data?.recentActivity || [];
    if (activityFilter === 'ALERTS') {
      return list.filter((a) => /BLOCKED|DELAYED/i.test(a.action || ''));
    }
    if (activityFilter === 'COMPLETED') {
      return list.filter((a) => /COMPLETED|APPROVED/i.test(a.action || ''));
    }
    if (activityFilter === 'UPDATES') {
      return list.filter((a) => /PROGRESS|REASSIGNED|ALLOCATED|PLAN/i.test(a.action || ''));
    }
    return list;
  }, [data?.recentActivity, activityFilter]);

  if (selectedProject) {
    return (
      <Layout
        title="Project Inspection"
        subtitle={`${selectedProject.code} · ${selectedProject.team_name}`}
        actions={
          <button className="btn-secondary" onClick={() => setSelectedProject(null)}>
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboard
          </button>
        }
      >
        {loadingProject ? (
          <LoadingSkeleton type="table" rows={6} />
        ) : (
          <ProjectDetailView
            project={selectedProject}
            readOnly
            onDelete={(p) => setDeleteTarget(p)}
          />
        )}
        {deleteConfirmDialog}
      </Layout>
    );
  }

  const titleMap = {
    overview: 'Dashboard',
    projects: 'Organization Projects',
    teams: 'Teams & Reports',
    organization: 'People Management',
  };

  const subtitleMap = {
    overview: `${data?.organization?.name || 'Organization'} — isolated executive oversight and live team workload`,
    projects: 'Organization directory — inspect sprints, timelines, delays, or delete projects at any time',
    teams: 'Team performance comparison, capacity utilization, and employee productivity',
    organization: 'Bulk-import Excel/CSV rosters, add Team Leads & Employees manually, and track invite emails',
  };

  const isOnboarding =
    searchParams.get('onboarding') === '1' ||
    (orgData?.members?.length || 0) <= 1;

  return (
    <Layout
      title={titleMap[section] || 'Dashboard'}
      subtitle={subtitleMap[section]}
      searchValue={searchTerm}
      onSearchChange={setSearchTerm}
      searchPlaceholder="Search projects or managers..."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {data?.organization?.org_code && (
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(data.organization.org_code);
                pushToast(`Copied org code: ${data.organization.org_code}`, 'success');
              }}
              className="btn-secondary text-xs font-mono"
              title="Click to copy your unique Organization Code"
            >
              <Building2 className="w-3.5 h-3.5 text-[#F27645]" />
              {data.organization.org_code}
              <Copy className="w-3 h-3 text-[#89817B]" />
            </button>
          )}
          {section !== 'organization' && (
            <DateRangeFilter value={dateRange} onChange={setDateRange} />
          )}
        </div>
      }
    >
      {error && (
        <div className="mb-5">
          <Alert variant="error" onClose={() => setError('')}>{error}</Alert>
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : !data ? (
        <Alert variant="error">Unable to load dashboard data.</Alert>
      ) : (
        <div className="space-y-6">
          {/* EXECUTIVE OVERVIEW (Promage-inspired hero layout) */}
          {section === 'overview' && (
            <>
              {/* Organization Onboarding Section for new / small orgs */}
              {isOnboarding && data?.organization && (
                <div className="rounded-[24px] bg-[#111111] text-white p-6 sm:p-7 border border-[#262422] space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5 max-w-2xl">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F27645]/20 border border-[#F27645]/30 text-[#F27645] text-[10px] font-bold uppercase tracking-wider">
                        <Building2 className="w-3 h-3" /> Organization Onboarding
                      </span>
                      <h3 className="text-xl sm:text-2xl font-extrabold font-display text-white">
                        Welcome to {data.organization.name}
                      </h3>
                      <p className="text-xs text-[#B5AEA8] leading-relaxed">
                        Your isolated workspace is ready. Next, add your Team Leads and Employees using bulk Excel/CSV import or manual entry in People Management.
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 bg-white/[0.06] border border-white/10 rounded-2xl px-4 py-2.5">
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-[#B5AEA8] font-semibold">Org Code</p>
                        <p className="font-mono text-base font-extrabold text-[#F27645] tracking-wider">
                          {data.organization.org_code}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(data.organization.org_code);
                          pushToast(`Copied org code: ${data.organization.org_code}`, 'success');
                        }}
                        className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
                        title="Copy Org Code"
                      >
                        <Copy className="w-4 h-4 text-white" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-2xl bg-[#1A1918] border border-[#2C2926] p-4 flex items-start gap-3">
                      <CheckCircle2 className="w-4 h-4 text-[#78AD83] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-white">1. Organization Created</p>
                        <p className="text-[#89817B] mt-0.5">Admin account &amp; unique code active.</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/company/people?tab=import')}
                      className="rounded-2xl bg-[#1A1918] border border-[#F27645]/40 hover:border-[#F27645] p-4 flex items-start justify-between gap-3 text-left transition-colors"
                    >
                      <div className="flex items-start gap-3">
                        <FileSpreadsheet className="w-4 h-4 text-[#F27645] shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold text-white">2. Bulk Import Excel / CSV</p>
                          <p className="text-[#89817B] mt-0.5">Auto-detect columns, preview &amp; import staff.</p>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#F27645] shrink-0 mt-0.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/company/people?tab=manual')}
                      className="rounded-2xl bg-[#1A1918] border border-[#2C2926] hover:border-[#78A6D5] p-4 flex items-start justify-between gap-3 text-left transition-colors"
                    >
                      <div className="flex items-start gap-3">
                        <UserPlus className="w-4 h-4 text-[#78A6D5] shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold text-white">3. Add Manually</p>
                          <p className="text-[#89817B] mt-0.5">Create individual Team Leads or Employees.</p>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#78A6D5] shrink-0 mt-0.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* 4 Compact KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <KPIStatCard
                  label="Total Projects"
                  value={data.kpis.totalProjects}
                  subtitle={`${data.kpis.completedProjects} completed · ${data.kpis.planningProjects} planning`}
                  icon={FolderKanban}
                  accent="lavender"
                  trend={`${data.kpis.overallCompletionPct}% avg`}
                  trendTone="positive"
                  onClick={() => navigate('/company/projects')}
                />
                <KPIStatCard
                  label="Active Projects"
                  value={data.kpis.activeProjects}
                  subtitle={`${data.kpis.ongoingProjects} ongoing · ${data.kpis.delayedProjects} delayed`}
                  icon={Briefcase}
                  accent="orange"
                  trend={data.kpis.delayedProjects > 0 ? `${data.kpis.delayedProjects} at risk` : 'On track'}
                  trendTone={data.kpis.delayedProjects > 0 ? 'negative' : 'positive'}
                  onClick={() => navigate('/company/projects?status=ACTIVE')}
                />
                <KPIStatCard
                  label="Total Hours Spent"
                  value={`${totalHoursLogged}h`}
                  subtitle="Logged from immutable daily updates"
                  icon={Clock}
                  accent="blue"
                  trend={`${data.recentActivity.length} recent logs`}
                  trendTone="neutral"
                />
                <KPIStatCard
                  label="Available Resources"
                  value={data.kpis.totalEmployees}
                  subtitle={`Across ${data.kpis.totalTeams} active teams`}
                  icon={Users}
                  accent="warning"
                  trend={`${data.kpis.totalTeams} teams`}
                  trendTone="neutral"
                  onClick={() => navigate('/company/people')}
                />
              </div>

              {/* Middle Hero Section: Project Summary (8) + Overall Progress Gauge (4) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-8 min-w-0">
                  <ProjectSummaryTable
                    projects={filteredProjects}
                    title="Project Summary"
                    subtitle={
                      dateRange === 'all'
                        ? `${filteredProjects.length} projects across the organization`
                        : `Filtered by selected deadline range (${filteredProjects.length} shown)`
                    }
                    searchTermExternal={searchTerm}
                    onInspect={(p) => openProject(p.id)}
                    onDelete={(p) => setDeleteTarget(p)}
                    allowDeleteAnyStatus
                  />
                </div>

                <div className="lg:col-span-4 card p-6 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <h3 className="text-[15px] font-bold font-display text-[#242321]">
                        Overall Progress
                      </h3>
                      <p className="text-xs text-[#89817B] mt-0.5">
                        Completion across tracked projects
                      </p>
                    </div>
                  </div>

                  <ProgressGauge
                    completionPct={data.kpis.overallCompletionPct}
                    total={data.kpis.totalProjects}
                    completed={data.kpis.completedProjects}
                    delayed={data.kpis.delayedProjects}
                    ongoing={data.kpis.ongoingProjects}
                    planning={data.kpis.planningProjects}
                    caption="Avg Completed"
                  />
                </div>
              </div>

              {/* Bottom Section: Live Activity Feed (7) + Project Workload Chart (5) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 card overflow-hidden flex flex-col">
                  <div className="px-5 pt-4 pb-3 border-b border-[#E9DCD5]">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <Activity className="w-4 h-4 text-[#F27645]" />
                        <h3 className="text-[15px] font-bold font-display text-[#242321]">
                          Live Delivery Updates
                        </h3>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F3EAE4] text-[11px] font-bold text-[#242321] tabular-nums">
                        {filteredActivity.length}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 overflow-x-auto">
                      {[
                        { id: 'ALL', label: 'All' },
                        { id: 'ALERTS', label: 'Alerts' },
                        { id: 'UPDATES', label: 'Progress' },
                        { id: 'COMPLETED', label: 'Completed' },
                      ].map((t) => {
                        const active = activityFilter === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setActivityFilter(t.id)}
                            className={`relative pb-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                              active ? 'text-[#242321]' : 'text-[#89817B] hover:text-[#242321]'
                            }`}
                          >
                            {t.label}
                            {active && (
                              <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#F27645]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="max-h-[300px] overflow-y-auto divide-y divide-[#EFE4DC]">
                    {filteredActivity.length === 0 ? (
                      <EmptyState
                        icon={Activity}
                        title="No updates match this filter"
                        description="Real-time employee and project activity appears here automatically."
                      />
                    ) : (
                      filteredActivity.map((a) => {
                        const isAlert = /BLOCKED|DELAYED/i.test(a.action || '');
                        const isDone = /COMPLETED|APPROVED/i.test(a.action || '');
                        return (
                          <div key={a.id} className="px-5 py-3 flex items-start gap-3 text-xs hover:bg-[#F6EFE9]/60 transition-colors">
                            <span className="mt-0.5 shrink-0">
                              {isAlert ? (
                                <AlertTriangle className="w-4 h-4 text-[#D97868]" />
                              ) : isDone ? (
                                <CheckCircle2 className="w-4 h-4 text-[#78AD83]" />
                              ) : (
                                <CircleDot className="w-4 h-4 text-[#78A6D5]" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-[#242321] font-medium leading-snug">{a.summary}</p>
                              <p className="text-[10px] text-[#89817B] mt-0.5">
                                {a.project_code ? `${a.project_code} · ` : ''}
                                {a.actor_name} · {String(a.created_at || '').slice(0, 16).replace('T', ' ')}
                              </p>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="lg:col-span-5 card p-5">
                  <div className="mb-3">
                    <h3 className="text-[15px] font-bold font-display text-[#242321]">
                      Project Workload
                    </h3>
                    <p className="text-xs text-[#89817B] mt-0.5">
                      Assigned effort vs remaining employee capacity (hours)
                    </p>
                  </div>
                  <WorkloadChart members={data.employees} height="h-[260px]" />
                </div>
              </div>
            </>
          )}

          {/* PROJECTS ROUTE */}
          {section === 'projects' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-8 min-w-0">
                <ProjectSummaryTable
                  projects={filteredProjects}
                  title="All Organization Projects"
                  subtitle="Click View to inspect sprints, timelines, AI analysis, and daily logs"
                  searchTermExternal={searchTerm}
                  initialStatusFilter={searchParams.get('status')?.toUpperCase() || 'ALL'}
                  onInspect={(p) => openProject(p.id)}
                  onDelete={(p) => setDeleteTarget(p)}
                  allowDeleteAnyStatus
                />
              </div>
              <div className="lg:col-span-4 card p-5">
                <h3 className="text-[15px] font-bold font-display text-[#242321] mb-1">
                  Status Distribution
                </h3>
                <p className="text-xs text-[#89817B] mb-2">
                  {data.kpis.totalProjects} projects tracked
                </p>
                <StatusDonutChart data={data.statusBreakdown} />
              </div>
            </div>
          )}

          {/* TEAMS & REPORTS ROUTE */}
          {section === 'teams' && (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-8 card p-5">
                  <div className="mb-3">
                    <h3 className="text-[15px] font-bold font-display text-[#242321]">
                      Team Performance Comparison
                    </h3>
                    <p className="text-xs text-[#89817B]">
                      Average project completion vs on-time task delivery rate
                    </p>
                  </div>
                  <TeamPerformanceChart teams={data.teams} />
                </div>
                <div className="lg:col-span-4 card p-5">
                  <h3 className="text-[15px] font-bold font-display text-[#242321] mb-1">
                    Project Mix
                  </h3>
                  <p className="text-xs text-[#89817B] mb-2">
                    Status breakdown across teams
                  </p>
                  <StatusDonutChart data={data.statusBreakdown} />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {data.teams.map((t) => (
                  <div key={t.id} className="card-interactive p-5 space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold font-display text-[#242321]">{t.name}</h3>
                        <p className="text-xs text-[#89817B]">
                          {t.department} · Lead: {t.leader_name || 'Unassigned'}
                        </p>
                      </div>
                      <StatusBadge
                        status={t.delayed_projects > 0 ? 'DELAYED' : 'COMPLETED'}
                        label={t.delayed_projects > 0 ? `${t.delayed_projects} Delayed` : 'Healthy'}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-center">
                      <div className="p-3 rounded-2xl bg-[#F6EFE9]">
                        <p className="text-lg font-bold font-display text-[#242321] tabular-nums">{t.member_count}</p>
                        <p className="text-[10px] uppercase tracking-wide font-semibold text-[#89817B]">Members</p>
                      </div>
                      <div className="p-3 rounded-2xl bg-[#F6EFE9]">
                        <p className="text-lg font-bold font-display text-[#242321] tabular-nums">
                          {t.completed_tasks}/{t.total_tasks}
                        </p>
                        <p className="text-[10px] uppercase tracking-wide font-semibold text-[#89817B]">Tasks Done</p>
                      </div>
                      <div className="p-3 rounded-2xl bg-[#ECF4EE]">
                        <p className="text-lg font-bold font-display text-[#4F855A] tabular-nums">{t.on_time_rate}%</p>
                        <p className="text-[10px] uppercase tracking-wide font-semibold text-[#5A9366]">On-Time</p>
                      </div>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-[#89817B] mb-1.5">Avg Project Completion</p>
                      <ProgressBar value={t.avg_completion_pct} showLabel />
                    </div>
                  </div>
                ))}
              </div>

              <div className="card overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E9DCD5]">
                  <h3 className="text-[15px] font-bold font-display text-[#242321]">
                    Employee Productivity & Capacity
                  </h3>
                  <p className="text-xs text-[#89817B]">
                    Completed tasks, logged hours, and live utilization across the organization
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="table-head">
                      <tr>
                        <th className="px-5 py-3">Employee</th>
                        <th className="px-4 py-3">Team</th>
                        <th className="px-4 py-3">Done / Assigned</th>
                        <th className="px-4 py-3">Hours Logged</th>
                        <th className="px-5 py-3 w-48">Workload</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE4DC]">
                      {data.employees.map((e) => (
                        <tr key={e.id} className="hover:bg-[#F6EFE9]/60 transition-colors">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <Avatar name={e.full_name} color={e.avatar_color} size="w-8 h-8 text-[11px]" />
                              <div>
                                <p className="font-semibold text-[#242321]">{e.full_name}</p>
                                <p className="text-[10px] text-[#89817B]">
                                  {e.experience_level} · {e.title}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-[#55514D]">{e.team_names || '—'}</td>
                          <td className="px-4 py-3.5 tabular-nums font-semibold text-[#242321]">
                            {e.completed_tasks} / {e.total_assigned}
                            {e.blocked_tasks > 0 && (
                              <span className="ml-1.5 text-[#C45D4D] font-semibold">({e.blocked_tasks} blocked)</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 tabular-nums text-[#55514D]">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-[#AAA19A]" />
                              {e.hours_logged}h
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            <WorkloadBar current={e.current_workload} max={e.max_capacity_hours} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
          {/* PEOPLE MANAGEMENT ROUTE */}
          {section === 'organization' && orgData && (
            <PeopleManagementSection
              orgData={orgData}
              onRefresh={fetchOverview}
              pushToast={pushToast}
              initialMode={peopleInitialMode}
              onResetInitialMode={() => setPeopleInitialMode('directory')}
            />
          )}
        </div>
      )}
      {deleteConfirmDialog}
    </Layout>
  );
}
