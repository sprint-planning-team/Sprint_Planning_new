import { useEffect, useState, useCallback, useMemo } from 'react';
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
  Mail,
  Loader2,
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
  Modal,
  Badge,
} from '../components/ui';
import {
  ProgressGauge,
  TeamPerformanceChart,
  StatusDonutChart,
  WorkloadChart,
} from '../components/charts';
import ProjectSummaryTable from '../components/ProjectSummaryTable';
import ProjectDetailView from '../components/ProjectDetailView';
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
  const { subscribe, pushToast } = useSync();
  const [data, setData] = useState(null);
  const [orgData, setOrgData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedProject, setSelectedProject] = useState(null);
  const [loadingProject, setLoadingProject] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateRange, setDateRange] = useState('all');
  const [activityFilter, setActivityFilter] = useState('ALL');
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [memberForm, setMemberForm] = useState({
    fullName: '',
    email: '',
    role: 'EMPLOYEE',
    title: '',
    experienceLevel: 'MID',
    teamId: '',
    teamName: '',
    skills: '',
    password: '',
  });
  const [createdMemberInfo, setCreatedMemberInfo] = useState(null);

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

  const handleAddMember = async (e) => {
    e.preventDefault();
    setError('');
    setAddingMember(true);
    try {
      const res = await api.post('/api/company/members', {
        ...memberForm,
        teamId: memberForm.teamId ? Number(memberForm.teamId) : null,
      });
      setCreatedMemberInfo({
        member: res.member,
        tempPassword: res.tempPassword,
        emailDispatch: res.emailDispatch,
      });
      setMemberForm({
        fullName: '',
        email: '',
        role: 'EMPLOYEE',
        title: '',
        experienceLevel: 'MID',
        teamId: '',
        teamName: '',
        skills: '',
        password: '',
      });
      pushToast(
        res.emailDispatch?.smtpConfigured
          ? `Added ${res.member.full_name} and emailed invite.`
          : `Added ${res.member.full_name} (invite logged).`,
        'success'
      );
      fetchOverview();
    } catch (err) {
      setError(err.message);
    } finally {
      setAddingMember(false);
    }
  };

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
        if (selectedProject && msg.payload?.projectId === selectedProject.id) {
          openProject(selectedProject.id);
        }
      }
    });
  }, [subscribe, fetchOverview, selectedProject, openProject]);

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
          <ProjectDetailView project={selectedProject} readOnly />
        )}
      </Layout>
    );
  }

  const titleMap = {
    overview: 'Dashboard',
    projects: 'Organization Projects',
    teams: 'Teams & Reports',
    organization: 'Organization & People',
  };

  const subtitleMap = {
    overview: `${data?.organization?.name || 'Organization'} — isolated executive oversight and live team workload`,
    projects: 'Read-only directory strictly within your organization — inspect sprints, timelines, and delays',
    teams: 'Team performance comparison, capacity utilization, and employee productivity',
    organization: 'Manage your unique Organization Code, Team Leads, Employees, and email delivery logs',
  };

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
          {section === 'organization' ? (
            <button
              type="button"
              className="btn-primary text-xs"
              onClick={() => {
                setCreatedMemberInfo(null);
                setAddMemberOpen(true);
              }}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add Team Lead / Employee
            </button>
          ) : (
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
                />
                <KPIStatCard
                  label="Active Projects"
                  value={data.kpis.activeProjects}
                  subtitle={`${data.kpis.ongoingProjects} ongoing · ${data.kpis.delayedProjects} delayed`}
                  icon={Briefcase}
                  accent="orange"
                  trend={data.kpis.delayedProjects > 0 ? `${data.kpis.delayedProjects} at risk` : 'On track'}
                  trendTone={data.kpis.delayedProjects > 0 ? 'negative' : 'positive'}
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
                />
              </div>

              {/* Middle Hero Section: Project Summary (8) + Overall Progress Gauge (4) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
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
                  onInspect={(p) => openProject(p.id)}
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
          {/* ORGANIZATION & PEOPLE ROUTE */}
          {section === 'organization' && orgData && (
            <div className="space-y-6">
              {/* Unique Organization Code Card */}
              <div className="rounded-[22px] bg-[#111111] text-white p-6 flex flex-wrap items-center justify-between gap-4 border border-[#262422]">
                <div className="space-y-1">
                  <p className="text-[11px] uppercase tracking-wider text-[#B5AEA8] font-semibold flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#F27645]" />
                    Isolated Organization Workspace
                  </p>
                  <h3 className="text-xl font-extrabold font-display">{orgData.organization?.name}</h3>
                  <p className="text-xs text-[#89817B]">
                    Share this unique code strictly with authorized staff so they join your organization and never another company.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="px-4 py-2.5 rounded-2xl bg-white/10 border border-white/15 font-mono text-lg font-extrabold tracking-widest text-[#F27645]">
                    {orgData.organization?.org_code}
                  </div>
                  <button
                    type="button"
                    className="px-4 py-2.5 rounded-full bg-white text-[#111111] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#FCF8F4]"
                    onClick={() => {
                      navigator.clipboard?.writeText(orgData.organization?.org_code || '');
                      pushToast('Organization code copied!', 'success');
                    }}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </button>
                </div>
              </div>

              {/* Members Directory */}
              <div className="card overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E9DCD5] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[15px] font-bold font-display text-[#242321]">
                      Organization Directory ({orgData.members?.length || 0})
                    </h3>
                    <p className="text-xs text-[#89817B]">
                      All Company Heads, Team Leads, and Employees strictly inside {orgData.organization?.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-primary text-xs py-1.5"
                    onClick={() => {
                      setCreatedMemberInfo(null);
                      setAddMemberOpen(true);
                    }}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Add Member
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="table-head">
                      <tr>
                        <th className="px-5 py-3">Member</th>
                        <th className="px-4 py-3">Employee ID</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">Team(s)</th>
                        <th className="px-5 py-3">Experience</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE4DC]">
                      {(orgData.members || []).map((m) => (
                        <tr key={m.id} className="hover:bg-[#F6EFE9]/60 transition-colors">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <Avatar name={m.full_name} color={m.avatar_color} size="w-8 h-8 text-[11px]" />
                              <div>
                                <p className="font-semibold text-[#242321]">{m.full_name}</p>
                                <p className="text-[10px] text-[#89817B]">{m.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-[#55514D]">{m.employee_id}</td>
                          <td className="px-4 py-3.5">
                            <Badge value={m.role.replace('_', ' ')} />
                          </td>
                          <td className="px-4 py-3.5 text-[#55514D]">{m.team_names || '—'}</td>
                          <td className="px-5 py-3.5 text-[#55514D]">{m.experience_level} · {m.title}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Org Email Audit Log */}
              <div className="card overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E9DCD5] flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#F27645]" />
                  <div>
                    <h3 className="text-[15px] font-bold font-display text-[#242321]">
                      Email Notification Audit Log
                    </h3>
                    <p className="text-xs text-[#89817B]">
                      Tracks invite emails and Product ID/Password dispatches within your organization (passwords masked)
                    </p>
                  </div>
                </div>
                {(orgData.emailLogs || []).length === 0 ? (
                  <EmptyState
                    icon={Mail}
                    title="No emails dispatched yet"
                    description="Invites and Product ID/Password assignment emails appear here."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="table-head">
                        <tr>
                          <th className="px-5 py-3">Recipient</th>
                          <th className="px-4 py-3">Type</th>
                          <th className="px-4 py-3">Subject</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-5 py-3">Sent At</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFE4DC]">
                        {orgData.emailLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-[#F6EFE9]/60">
                            <td className="px-5 py-3 font-medium text-[#242321]">{log.recipient_email}</td>
                            <td className="px-4 py-3 text-[#55514D]">{log.email_type.replace(/_/g, ' ')}</td>
                            <td className="px-4 py-3 text-[#55514D] max-w-xs truncate">{log.subject}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  log.delivery_status === 'SENT'
                                    ? 'bg-[#ECF4EE] text-[#4F855A]'
                                    : log.delivery_status === 'FAILED'
                                    ? 'bg-[#FAEBE8] text-[#C45D4D]'
                                    : 'bg-[#FBF3E1] text-[#845E14]'
                                }`}
                              >
                                {log.delivery_status === 'QUEUED_NO_SMTP' ? 'LOGGED' : log.delivery_status}
                              </span>
                            </td>
                            <td className="px-5 py-3 font-mono text-[11px] text-[#89817B]">
                              {String(log.created_at || '').slice(0, 16).replace('T', ' ')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add Team Lead / Employee Modal */}
      <Modal
        open={addMemberOpen}
        onClose={() => setAddMemberOpen(false)}
        title="Add Team Lead or Employee"
        subtitle={`New account will be strictly scoped to ${data?.organization?.name || 'your organization'}.`}
      >
        <div className="space-y-4">
          {createdMemberInfo && (
            <div className="rounded-2xl bg-[#ECF4EE] border border-[#CEE3D3] p-4 text-xs text-[#2D5535] space-y-1">
              <p className="font-bold">Account created for {createdMemberInfo.member.full_name}!</p>
              <p className="font-mono">
                ID: <strong>{createdMemberInfo.member.employee_id}</strong> · Email: <strong>{createdMemberInfo.member.email}</strong>
              </p>
              <p className="font-mono">
                Temp Password: <strong>{createdMemberInfo.tempPassword}</strong>
              </p>
              <p className="text-[11px]">
                {createdMemberInfo.emailDispatch?.smtpConfigured
                  ? 'Invite email sent with Organization Code and temporary password.'
                  : 'Invite recorded in email log (configure SMTP in .env for live inbox delivery).'}
              </p>
            </div>
          )}

          <form onSubmit={handleAddMember} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Full Name *</label>
                <input
                  className="input text-xs"
                  placeholder="Alex Morgan"
                  value={memberForm.fullName}
                  onChange={(e) => setMemberForm({ ...memberForm, fullName: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="label">Work Email *</label>
                <input
                  type="email"
                  className="input text-xs"
                  placeholder="alex@company.com"
                  value={memberForm.email}
                  onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Role *</label>
                <select
                  className="input text-xs"
                  value={memberForm.role}
                  onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })}
                >
                  <option value="EMPLOYEE">Employee</option>
                  <option value="TEAM_LEADER">Team Lead</option>
                </select>
              </div>
              <div>
                <label className="label">Experience Level</label>
                <select
                  className="input text-xs"
                  value={memberForm.experienceLevel}
                  onChange={(e) => setMemberForm({ ...memberForm, experienceLevel: e.target.value })}
                >
                  <option value="JUNIOR">Junior</option>
                  <option value="MID">Mid-Level</option>
                  <option value="SENIOR">Senior</option>
                  <option value="LEAD">Lead</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Existing Team (optional)</label>
                <select
                  className="input text-xs"
                  value={memberForm.teamId}
                  onChange={(e) => setMemberForm({ ...memberForm, teamId: e.target.value })}
                >
                  <option value="">Or create team by name →</option>
                  {(orgData?.teams || []).map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">New Team Name (optional)</label>
                <input
                  className="input text-xs"
                  placeholder="e.g. Mobile Engineering"
                  value={memberForm.teamName}
                  onChange={(e) => setMemberForm({ ...memberForm, teamName: e.target.value })}
                  disabled={Boolean(memberForm.teamId)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Job Title (optional)</label>
                <input
                  className="input text-xs"
                  placeholder={memberForm.role === 'TEAM_LEADER' ? 'Engineering Manager' : 'Software Engineer'}
                  value={memberForm.title}
                  onChange={(e) => setMemberForm({ ...memberForm, title: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Temp Password (optional)</label>
                <input
                  type="text"
                  className="input text-xs font-mono"
                  placeholder="Auto-generated if blank"
                  value={memberForm.password}
                  onChange={(e) => setMemberForm({ ...memberForm, password: e.target.value })}
                />
              </div>
            </div>

            {memberForm.role === 'EMPLOYEE' && (
              <div>
                <label className="label">Skills (comma-separated)</label>
                <input
                  className="input text-xs"
                  placeholder="React, Node.js, PostgreSQL"
                  value={memberForm.skills}
                  onChange={(e) => setMemberForm({ ...memberForm, skills: e.target.value })}
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary text-xs" onClick={() => setAddMemberOpen(false)}>
                Close
              </button>
              <button type="submit" disabled={addingMember} className="btn-primary text-xs">
                {addingMember ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                Create &amp; Send Invite
              </button>
            </div>
          </form>
        </div>
      </Modal>
    </Layout>
  );
}
