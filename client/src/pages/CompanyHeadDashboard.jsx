import { useEffect, useState, useCallback } from 'react';
import {
  Users,
  FolderKanban,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Clock,
  Activity,
  Eye,
} from 'lucide-react';
import Layout from '../components/Layout';
import { StatCard, Badge, ProgressBar, WorkloadBar, Avatar, Spinner, Alert } from '../components/ui';
import { TeamPerformanceChart, StatusDonutChart } from '../components/charts';
import ProjectDetailView from '../components/ProjectDetailView';
import { api } from '../api/client';
import { useSync } from '../context/SyncContext';

export default function CompanyHeadDashboard({ section = 'overview' }) {
  const { subscribe } = useSync();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedProject, setSelectedProject] = useState(null);
  const [loadingProject, setLoadingProject] = useState(false);

  const fetchOverview = useCallback(async () => {
    try {
      const res = await api.get('/api/company/overview');
      setData(res);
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
        if (selectedProject && msg.payload?.projectId === selectedProject.id) {
          openProject(selectedProject.id);
        }
      }
    });
  }, [subscribe, fetchOverview, selectedProject, openProject]);

  if (selectedProject) {
    return (
      <Layout
        title="Executive Project Inspection"
        subtitle={`${selectedProject.code} · ${selectedProject.team_name}`}
        actions={
          <button className="btn-secondary" onClick={() => setSelectedProject(null)}>
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboard
          </button>
        }
      >
        {loadingProject ? (
          <Spinner label="Refreshing project details..." />
        ) : (
          <ProjectDetailView project={selectedProject} readOnly />
        )}
      </Layout>
    );
  }

  const titleMap = {
    overview: 'Executive Dashboard',
    projects: 'Organization Projects',
    teams: 'Teams & Employee Productivity',
  };

  return (
    <Layout
      title={titleMap[section] || 'Executive Dashboard'}
      subtitle="Read-only organizational performance and real-time delivery monitoring"
    >
      {error && (
        <div className="mb-4">
          <Alert variant="error" onClose={() => setError('')}>{error}</Alert>
        </div>
      )}

      {loading ? (
        <Spinner label="Loading executive metrics..." />
      ) : !data ? (
        <Alert variant="error">Unable to load dashboard data.</Alert>
      ) : (
        <div className="space-y-6">
          {/* KPIs */}
          {section === 'overview' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <StatCard
                  label="Total Teams"
                  value={data.kpis.totalTeams}
                  subtitle={`${data.kpis.totalEmployees} active employees`}
                  icon={Users}
                  accent="indigo"
                />
                <StatCard
                  label="Active Projects"
                  value={data.kpis.activeProjects}
                  subtitle={`${data.kpis.ongoingProjects} ongoing · ${data.kpis.planningProjects} planning`}
                  icon={FolderKanban}
                  accent="teal"
                />
                <StatCard
                  label="Overall Completion"
                  value={`${data.kpis.overallCompletionPct}%`}
                  subtitle="Across tracked projects"
                  icon={TrendingUp}
                  accent="indigo"
                />
                <StatCard
                  label="Completed Projects"
                  value={data.kpis.completedProjects}
                  subtitle="Delivered 100%"
                  icon={CheckCircle2}
                  accent="emerald"
                />
                <StatCard
                  label="Delayed Projects"
                  value={data.kpis.delayedProjects}
                  subtitle="Requires attention"
                  icon={AlertTriangle}
                  accent="red"
                />
              </div>

              {/* Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="card p-5 lg:col-span-2">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Team-Wise Performance Comparison</h3>
                      <p className="text-xs text-slate-500">Average project completion vs on-time task delivery rate</p>
                    </div>
                  </div>
                  <TeamPerformanceChart teams={data.teams} />
                </div>

                <div className="card p-5">
                  <div className="mb-3">
                    <h3 className="text-sm font-bold text-slate-900">Project Status Distribution</h3>
                    <p className="text-xs text-slate-500">{data.kpis.totalProjects} total projects tracked</p>
                  </div>
                  <StatusDonutChart data={data.statusBreakdown} />
                </div>
              </div>
            </>
          )}

          {/* Projects Directory Table */}
          {(section === 'overview' || section === 'projects') && (
            <div className="card overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">All Organization Projects</h3>
                  <p className="text-xs text-slate-500">Select any project to inspect sprints, timelines, employee progress, and delays (read-only).</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Project</th>
                      <th className="px-4 py-3 font-semibold">Team & Lead</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Sprints</th>
                      <th className="px-4 py-3 font-semibold">Tasks</th>
                      <th className="px-4 py-3 font-semibold">Deadline</th>
                      <th className="px-4 py-3 font-semibold w-40">Progress</th>
                      <th className="px-5 py-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.projects.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              {p.code}
                            </span>
                            <span className="font-semibold text-slate-900">{p.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-slate-800">{p.team_name}</p>
                          <p className="text-[11px] text-slate-400">{p.leader_name || 'Unassigned'}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge value={p.status} />
                        </td>
                        <td className="px-4 py-3.5 tabular-nums text-slate-700">
                          {p.completed_sprints} / {p.sprint_count}
                        </td>
                        <td className="px-4 py-3.5 tabular-nums">
                          <span className="text-slate-800 font-medium">{p.completed_tasks}/{p.task_count}</span>
                          {p.delayed_tasks > 0 && (
                            <span className="ml-1.5 text-red-600 font-semibold">({p.delayed_tasks} late)</span>
                          )}
                        </td>
                        <td className={`px-4 py-3.5 tabular-nums whitespace-nowrap ${p.is_delayed ? 'text-red-600 font-semibold' : 'text-slate-600'}`}>
                          {p.deadline}
                        </td>
                        <td className="px-4 py-3.5">
                          <ProgressBar value={p.completion_pct} showLabel />
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            onClick={() => openProject(p.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-brand-50 hover:text-brand-700 hover:border-brand-200 font-semibold text-[11px] transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Teams Summary + Employee Productivity */}
          {(section === 'overview' || section === 'teams') && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="card overflow-hidden lg:col-span-2">
                <div className="px-5 py-4 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900">Employee Productivity Overview</h3>
                  <p className="text-xs text-slate-500">Completed tasks, hours logged, and live workload utilization across the organization.</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Employee</th>
                        <th className="px-3 py-2.5 font-semibold">Team</th>
                        <th className="px-3 py-2.5 font-semibold">Done / Total</th>
                        <th className="px-3 py-2.5 font-semibold">Hours Logged</th>
                        <th className="px-3 py-2.5 font-semibold">Workload</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.employees.map((e) => (
                        <tr key={e.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <Avatar name={e.full_name} color={e.avatar_color} size="w-7 h-7 text-[10px]" />
                              <div>
                                <p className="font-semibold text-slate-900">{e.full_name}</p>
                                <p className="text-[10px] text-slate-500">{e.experience_level} · {e.title}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-slate-600">{e.team_names || '—'}</td>
                          <td className="px-3 py-3 tabular-nums font-medium text-slate-800">
                            {e.completed_tasks} / {e.total_assigned}
                            {e.blocked_tasks > 0 && (
                              <span className="ml-1 text-red-600">({e.blocked_tasks} blocked)</span>
                            )}
                          </td>
                          <td className="px-3 py-3 tabular-nums text-slate-700">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-slate-400" />
                              {e.hours_logged}h
                            </span>
                          </td>
                          <td className="px-3 py-3 w-36">
                            <WorkloadBar current={e.current_workload} max={e.max_capacity_hours} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card p-5">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
                  <Activity className="w-4 h-4 text-brand-600" />
                  Live Activity Stream
                </h3>
                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {data.recentActivity.length === 0 ? (
                    <p className="text-xs text-slate-400">No recent activity.</p>
                  ) : (
                    data.recentActivity.map((a) => (
                      <div key={a.id} className="text-xs pb-2.5 border-b border-slate-100 last:border-0">
                        <p className="text-slate-800 font-medium leading-snug">{a.summary}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {a.project_code ? `${a.project_code} · ` : ''}
                          {a.created_at}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {section === 'teams' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {data.teams.map((t) => (
                <div key={t.id} className="card p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{t.name}</h3>
                      <p className="text-xs text-slate-500">{t.department} · Lead: {t.leader_name || 'Unassigned'}</p>
                    </div>
                    <Badge value={t.delayed_projects > 0 ? 'DELAYED' : 'ACTIVE'} label={t.delayed_projects > 0 ? `${t.delayed_projects} Delayed` : 'Healthy'} />
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-2.5 rounded-lg bg-slate-50">
                      <p className="text-lg font-bold text-slate-900">{t.member_count}</p>
                      <p className="text-[10px] uppercase font-semibold text-slate-500">Members</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50">
                      <p className="text-lg font-bold text-slate-900">{t.completed_tasks}/{t.total_tasks}</p>
                      <p className="text-[10px] uppercase font-semibold text-slate-500">Tasks Done</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50">
                      <p className="text-lg font-bold text-emerald-600">{t.on_time_rate}%</p>
                      <p className="text-[10px] uppercase font-semibold text-slate-500">On-Time</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-slate-500 mb-1">Avg Project Completion</p>
                    <ProgressBar value={t.avg_completion_pct} showLabel />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Layout>
  );
}
