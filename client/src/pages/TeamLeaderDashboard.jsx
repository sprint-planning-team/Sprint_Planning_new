import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  FolderKanban,
  Users,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Clock,
  Activity,
  Zap,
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
} from '../components/ui';
import { ProgressGauge, WorkloadChart } from '../components/charts';
import ProjectSummaryTable from '../components/ProjectSummaryTable';
import TaskList from '../components/TaskList';
import ProjectDetailView from '../components/ProjectDetailView';
import { api } from '../api/client';
import { useSync } from '../context/SyncContext';

export default function TeamLeaderDashboard({ section = 'overview' }) {
  const navigate = useNavigate();
  const { subscribe, pushToast } = useSync();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedProject, setSelectedProject] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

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

  const openProject = useCallback(async (projectId) => {
    try {
      const res = await api.get(`/api/projects/${projectId}`);
      setSelectedProject(res.project);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    return subscribe((msg) => {
      if (['progress:updated', 'project:approved', 'project:updated', 'assignment:updated', 'project:deleted'].includes(msg.type)) {
        fetchDashboard();
        if (selectedProject && msg.payload?.projectId === selectedProject.id) {
          openProject(selectedProject.id);
        }
      }
    });
  }, [subscribe, fetchDashboard, selectedProject, openProject]);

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

  if (selectedProject) {
    return (
      <Layout
        title="Project Management"
        subtitle={`${selectedProject.code} · ${selectedProject.team_name}`}
        actions={
          <div className="flex items-center gap-2">
            {['DRAFT', 'PLANNING'].includes(selectedProject.status) && (
              <button
                className="btn-primary"
                onClick={() => navigate(`/leader/projects/${selectedProject.id}/plan`)}
              >
                <Sparkles className="w-4 h-4" />
                Edit Plan & Allocate
              </button>
            )}
            <button className="btn-secondary" onClick={() => setSelectedProject(null)}>
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
          </div>
        }
      >
        <ProjectDetailView
          project={selectedProject}
          readOnly={false}
          onOpenWizard={(id) => navigate(`/leader/projects/${id}/plan`)}
        />
      </Layout>
    );
  }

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
                />
                <KPIStatCard
                  label="Active Projects"
                  value={projectSummaryStats.ongoing + projectSummaryStats.delayed}
                  subtitle={`${projectSummaryStats.total} total · ${projectSummaryStats.planning} planning`}
                  icon={FolderKanban}
                  accent="orange"
                  trend={projectSummaryStats.delayed > 0 ? `${projectSummaryStats.delayed} delayed` : 'On track'}
                  trendTone={projectSummaryStats.delayed > 0 ? 'negative' : 'positive'}
                />
                <KPIStatCard
                  label="Tasks In Progress"
                  value={data.taskStats.inProgress}
                  subtitle={`${data.taskStats.blocked} blocked · ${data.taskStats.delayed} delayed`}
                  icon={Zap}
                  accent="blue"
                />
                <KPIStatCard
                  label="Completed Tasks"
                  value={`${data.taskStats.completed}/${data.taskStats.total}`}
                  subtitle={`${data.activeSprints.length} active sprint(s)`}
                  icon={CheckCircle2}
                  accent="success"
                />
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
                  ) : (
                    <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                      {data.activeSprints.map((s) => (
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
                    </div>
                  )}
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
                        <tr key={m.id} className="hover:bg-[#F6EFE9]/60 transition-colors">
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
