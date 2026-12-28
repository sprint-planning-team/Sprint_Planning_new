import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Sparkles,
  FolderKanban,
  Users,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Activity,
  Zap,
  Calendar,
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
  ConfirmationDialog,
  EmptyState,
  SprintPagination,
} from '../components/ui';
import { ProgressGauge, WorkloadChart } from '../components/charts';
import ProjectSummaryTable from '../components/ProjectSummaryTable';
import TaskList from '../components/TaskList';
import { api } from '../api/client';
import { useSync } from '../context/SyncContext';

export default function TeamLeaderDashboard({ section = 'overview' }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { subscribe, pushToast } = useSync();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeSprintPage, setActiveSprintPage] = useState(1);
  const ACTIVE_SPRINTS_PER_PAGE = 2;

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await api.get('/api/teams/leader-overview');
      setData(res);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const openProject = useCallback(
    (projectId) => {
      navigate(`/leader/projects/${projectId}`);
    },
    [navigate]
  );

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    return subscribe((msg) => {
      if (['progress:updated', 'project:approved', 'project:updated', 'assignment:updated', 'project:deleted'].includes(msg.type)) {
        fetchDashboard();
      }
    });
  }, [subscribe, fetchDashboard]);

  const handleDeleteDraft = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.del(`/api/projects/${deleteTarget.id}`);
      pushToast(`Deleted draft project "${deleteTarget.name}"`, 'info');
      setDeleteTarget(null);
      fetchDashboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const projectSummaryStats = useMemo(() => {
    const projects = data?.projects || [];
    const completed = projects.filter((p) => p.status === 'COMPLETED').length;
    const delayed = projects.filter((p) => p.status === 'DELAYED' || p.is_delayed === 1).length;
    const ongoing = projects.filter((p) => p.status === 'ACTIVE').length;
    const planning = projects.filter((p) => ['DRAFT', 'PLANNING'].includes(p.status)).length;
    const tracked = projects.filter((p) => p.status !== 'DRAFT');
    const avgPct =
      tracked.length > 0
        ? Math.round((tracked.reduce((s, p) => s + Number(p.completion_pct || 0), 0) / tracked.length) * 10) / 10
        : 0;
    return { total: projects.length, completed, delayed, ongoing, planning, avgPct };
  }, [data?.projects]);

  const activeProjectsList = useMemo(
    () =>
      data?.activeProjects ||
      (data?.projects || []).filter((p) => p.status === 'ACTIVE' || p.status === 'DELAYED'),
    [data]
  );

  return (
    <Layout
      title={section === 'projects' ? 'Team Projects' : 'Team Dashboard'}
      subtitle={
        data?.teams?.length
          ? `Managing: ${data.teams.map((t) => t.name).join(', ')}`
          : 'Plan sprints with AI, balance workload, and track active delivery'
      }
      searchValue={searchTerm}
      onSearchChange={setSearchTerm}
      searchPlaceholder="Search team projects..."
      actions={
        <button className="btn-primary" onClick={() => navigate('/leader/projects/new')}>
          <Sparkles className="w-4 h-4" />
          Create Project
        </button>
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
        <Alert variant="error">Could not load dashboard.</Alert>
      ) : (
        <div className="space-y-6">
          {section === 'overview' && (
            <>
              {/* 4 KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <KPIStatCard
                  label="Team Members"
                  value={data.members.length}
                  subtitle={`Across ${data.teams.length} assigned team(s)`}
                  icon={Users}
                  accent="lavender"
                  onClick={() => navigate('/leader/members')}
                />
                <KPIStatCard
                  label="Active Projects"
                  value={projectSummaryStats.ongoing + projectSummaryStats.delayed}
                  subtitle={`${projectSummaryStats.total} total · ${projectSummaryStats.planning} planning`}
                  icon={FolderKanban}
                  accent="orange"
                  trend={projectSummaryStats.delayed > 0 ? `${projectSummaryStats.delayed} delayed` : 'On track'}
                  trendTone={projectSummaryStats.delayed > 0 ? 'negative' : 'positive'}
                  onClick={() => navigate('/leader/projects?status=ACTIVE')}
                />
                <KPIStatCard
                  label="Tasks In Progress"
                  value={data.taskStats.inProgress}
                  subtitle={`${data.taskStats.blocked} blocked · ${data.taskStats.delayed} delayed`}
                  icon={Zap}
                  accent="blue"
                  onClick={() => navigate('/leader/projects?status=ACTIVE')}
                />
                <KPIStatCard
                  label="Completed Tasks"
                  value={`${data.taskStats.completed}/${data.taskStats.total}`}
                  subtitle={`${data.activeSprints.length} active sprint(s)`}
                  icon={CheckCircle2}
                  accent="success"
                  onClick={() => navigate('/leader/projects?status=COMPLETED')}
                />
              </div>

              {/* Active Projects — Clickable Cards */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[16px] font-extrabold font-display text-[#242321] flex items-center gap-2">
                      <FolderKanban className="w-4 h-4 text-[#F27645]" />
                      Active Projects ({activeProjectsList.length})
                    </h3>
                    <p className="text-xs text-[#89817B]">
                      Click any active project to inspect assigned employees, current sprint progress, and team performance.
                    </p>
                  </div>
                </div>

                {activeProjectsList.length === 0 ? (
                  <div className="card">
                    <EmptyState
                      icon={FolderKanban}
                      title="No active projects assigned yet"
                      description="Create a project with AI or approve a planning project to start tracking delivery."
                      action={
                        <button className="btn-primary text-xs" onClick={() => navigate('/leader/projects/new')}>
                          <Sparkles className="w-3.5 h-3.5" /> Create AI Project
                        </button>
                      }
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {activeProjectsList.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => openProject(p.id)}
                        className="card-interactive p-5 text-left flex flex-col justify-between gap-4 hover:border-[#F27645]/70 group transition-all"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FDECE4] text-[#E96335] border border-[#FAD5C5]">
                              {p.code}
                            </span>
                            <StatusBadge status={p.status} />
                          </div>
                          <h4 className="text-[15px] font-extrabold font-display text-[#242321] group-hover:text-[#F27645] transition-colors line-clamp-1">
                            {p.name}
                          </h4>
                          <p className="text-xs text-[#55514D] line-clamp-2 min-h-[32px]">
                            {p.description || 'No description added.'}
                          </p>
                        </div>

                        <div className="space-y-3">
                          <div className="grid grid-cols-2 gap-2 text-[11px] text-[#89817B]">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3" /> {p.start_date}
                            </span>
                            <span className={`flex items-center gap-1 justify-end ${p.is_delayed ? 'text-[#C45D4D] font-semibold' : ''}`}>
                              Due {p.deadline}
                            </span>
                          </div>

                          <ProgressBar value={p.completion_pct} showLabel />

                          <div className="pt-2.5 border-t border-[#EFE4DC] flex items-center justify-between text-[11px]">
                            <span className="text-[#55514D] font-medium">
                              {p.completed_tasks ?? 0}/{p.task_count ?? 0} tasks · {p.assigned_employee_count ?? 0} assigned
                            </span>
                            <span className="inline-flex items-center gap-1 font-bold text-[#F27645] group-hover:translate-x-0.5 transition-transform">
                              Details <ArrowRight className="w-3 h-3" />
                            </span>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Hero Row: Team Projects (8) + Overall Team Progress Gauge (4) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <div className="lg:col-span-8 min-w-0">
                  <ProjectSummaryTable
                    projects={data.projects}
                    title="Current Projects"
                    subtitle="Review active delivery or finalize AI-generated sprint plans before launch"
                    searchTermExternal={searchTerm}
                    onInspect={(p) => openProject(p.id)}
                    onPlan={(p) => navigate(`/leader/projects/${p.id}/plan`)}
                    onDelete={(p) => setDeleteTarget(p)}
                    emptyAction={
                      <button className="btn-primary" onClick={() => navigate('/leader/projects/new')}>
                        <Sparkles className="w-4 h-4" />
                        Create AI Project
                      </button>
                    }
                  />
                </div>

                <div className="lg:col-span-4 card p-6 flex flex-col justify-between">
                  <div className="mb-3">
                    <h3 className="text-[15px] font-bold font-display text-[#242321]">
                      Team Progress
                    </h3>
                    <p className="text-xs text-[#89817B] mt-0.5">
                      Completion across assigned projects
                    </p>
                  </div>
                  <ProgressGauge
                    completionPct={projectSummaryStats.avgPct}
                    total={projectSummaryStats.total}
                    completed={projectSummaryStats.completed}
                    delayed={projectSummaryStats.delayed}
                    ongoing={projectSummaryStats.ongoing}
                    planning={projectSummaryStats.planning}
                    caption="Avg Completed"
                  />
                </div>
              </div>

              {/* Middle Row: Employee Workload (7) + Active Sprints (5) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 card p-5">
                  <div className="mb-3">
                    <h3 className="text-[15px] font-bold font-display text-[#242321]">
                      Employee Workload
                    </h3>
                    <p className="text-xs text-[#89817B]">
                      Assigned hours vs available sprint capacity
                    </p>
                  </div>
                  <WorkloadChart members={data.members} />
                </div>

                <div className="lg:col-span-5 card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[15px] font-bold font-display text-[#242321]">
                      Active Sprints & Deadlines
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-[#F3EAE4] text-[10px] font-bold text-[#242321]">
                      {data.activeSprints.length}
                    </span>
                  </div>
                  {data.activeSprints.length === 0 ? (
                    <EmptyState
                      icon={Clock}
                      title="No active sprints"
                      description="Approve a planning project to launch Sprint 1."
                    />
                  ) : (() => {
                    const totalPages = Math.max(1, Math.ceil(data.activeSprints.length / ACTIVE_SPRINTS_PER_PAGE));
                    const safePage = Math.min(activeSprintPage, totalPages);
                    const start = (safePage - 1) * ACTIVE_SPRINTS_PER_PAGE;
                    const visibleSprints = data.activeSprints.slice(start, start + ACTIVE_SPRINTS_PER_PAGE);
                    return (
                      <div className="space-y-2.5">
                        {visibleSprints.map((s) => (
                          <div
                            key={s.id}
                            onClick={() => openProject(s.project_id)}
                            className="p-3.5 rounded-2xl bg-[#F6EFE9]/80 border border-[#E9DCD5] hover:border-[#F27645]/60 cursor-pointer transition-all"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="font-mono text-[10px] font-bold text-[#E96335]">
                                {s.project_code} · S{s.sprint_number}
                              </span>
                              <StatusBadge status={s.status} />
                            </div>
                            <p className="text-xs font-bold text-[#242321] truncate">{s.name}</p>
                            <p className="text-[11px] text-[#89817B] mt-0.5 mb-2">
                              Due {s.end_date} · {s.completed_tasks}/{s.task_count} tasks done
                            </p>
                            <ProgressBar value={s.completion_pct} showLabel />
                          </div>
                        ))}
                        <SprintPagination
                          page={safePage}
                          totalItems={data.activeSprints.length}
                          pageSize={ACTIVE_SPRINTS_PER_PAGE}
                          onPageChange={setActiveSprintPage}
                          itemLabel="active sprints"
                          compact
                        />
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Lower Row: Delayed / Blocked Tasks + Recent Team Activity */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6">
                  {data.delayedTasks.length === 0 ? (
                    <div className="card p-5">
                      <h3 className="text-[15px] font-bold font-display text-[#242321] mb-3 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-[#D97868]" />
                        Delayed & Blocked Tasks
                      </h3>
                      <Alert variant="success" title="Smooth Sailing">
                        All team tasks are on schedule with zero blockers.
                      </Alert>
                    </div>
                  ) : (
                    <TaskList
                      tasks={data.delayedTasks}
                      title="Delayed & Blocked Tasks"
                      subtitle="Prioritize unblocking these items"
                      onSelectTask={(t) => openProject(t.project_id)}
                    />
                  )}
                </div>

                <div className="lg:col-span-6 card overflow-hidden flex flex-col">
                  <div className="px-5 py-4 border-b border-[#E9DCD5] flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#F27645]" />
                    <h3 className="text-[15px] font-bold font-display text-[#242321]">
                      Recent Team Activity
                    </h3>
                  </div>
                  <div className="max-h-[340px] overflow-y-auto divide-y divide-[#EFE4DC]">
                    {data.recentUpdates.length === 0 ? (
                      <EmptyState
                        icon={Activity}
                        title="No updates yet"
                        description="Daily employee progress logs appear here in real time."
                      />
                    ) : (
                      data.recentUpdates.map((u) => (
                        <div key={u.id} className="px-5 py-3 text-xs hover:bg-[#F6EFE9]/60 transition-colors">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#242321]">{u.employee_name}</span>
                            <span className="text-[10px] font-mono text-[#89817B]">
                              {u.update_date} · {u.hours_spent}h
                            </span>
                          </div>
                          <p className="text-[#55514D] mt-0.5 leading-snug">
                            <span className="font-mono font-bold text-[#E96335]">{u.task_code}</span>: {u.work_completed}
                          </p>
                          {u.blockers && (
                            <p className="text-[#C45D4D] font-medium mt-0.5">Blocker: {u.blockers}</p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Team Performance Table */}
              <div className="card overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E9DCD5] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[15px] font-bold font-display text-[#242321]">
                      Team Performance & Capacity
                    </h3>
                    <p className="text-xs text-[#89817B]">
                      Skills, experience, throughput, and live capacity headroom
                    </p>
                  </div>
                  <button className="btn-secondary text-xs py-1.5" onClick={() => navigate('/leader/members')}>
                    Manage Skills & Capacity
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="table-head">
                      <tr>
                        <th className="px-5 py-3">Member</th>
                        <th className="px-4 py-3">Skills</th>
                        <th className="px-4 py-3">Done / Total</th>
                        <th className="px-4 py-3">Hours Logged</th>
                        <th className="px-5 py-3 w-48">Workload</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE4DC]">
                      {data.employeePerformance.map((m) => (
                        <tr
                          key={m.id}
                          onClick={() => navigate(`/leader/members?memberId=${m.id}`)}
                          className="hover:bg-[#F6EFE9]/80 transition-colors cursor-pointer"
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <Avatar name={m.full_name} color={m.avatar_color} size="w-8 h-8 text-[11px]" />
                              <div>
                                <p className="font-semibold text-[#242321]">{m.full_name}</p>
                                <p className="text-[10px] text-[#89817B]">
                                  {m.experience_level} ({m.years_experience}y) · {m.title}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 max-w-xs">
                            <div className="flex flex-wrap gap-1">
                              {m.skills.slice(0, 4).map((s) => (
                                <span
                                  key={s.skill_name}
                                  className="px-2 py-0.5 bg-[#F3EAE4] border border-[#E9DCD5] text-[#55514D] rounded-full text-[10px] font-medium"
                                >
                                  {s.skill_name} L{s.proficiency}
                                </span>
                              ))}
                              {m.skills.length > 4 && (
                                <span className="text-[10px] text-[#89817B]">+{m.skills.length - 4}</span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 tabular-nums font-semibold text-[#242321]">
                            {m.completed_tasks} / {m.total_tasks}
                            {m.delayed_tasks > 0 && (
                              <span className="ml-1.5 text-[#C45D4D]">({m.delayed_tasks} late)</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 tabular-nums text-[#55514D]">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-[#AAA19A]" />
                              {m.hours_logged}h
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            <WorkloadBar current={m.current_workload} max={m.max_capacity_hours} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {section === 'projects' && (
            <ProjectSummaryTable
              projects={data.projects}
              title="All Team Projects"
              subtitle="Click Plan to continue drafting or View to inspect sprints and progress"
              searchTermExternal={searchTerm}
              initialStatusFilter={searchParams.get('status')?.toUpperCase() || 'ALL'}
              onInspect={(p) => openProject(p.id)}
              onPlan={(p) => navigate(`/leader/projects/${p.id}/plan`)}
              onDelete={(p) => setDeleteTarget(p)}
              emptyAction={
                <button className="btn-primary" onClick={() => navigate('/leader/projects/new')}>
                  <Sparkles className="w-4 h-4" />
                  Create AI Project
                </button>
              }
            />
          )}
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Delete Draft Project?"
        message={`This will permanently remove "${deleteTarget?.name}" and its generated sprints.`}
        confirmLabel="Delete Draft"
        variant="danger"
        loading={deleting}
        onConfirm={handleDeleteDraft}
        onCancel={() => setDeleteTarget(null)}
      />
    </Layout>
  );
}
