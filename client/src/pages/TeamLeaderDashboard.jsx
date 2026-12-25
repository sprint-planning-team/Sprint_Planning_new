import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  FolderKanban,
  Users,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Clock,
  Eye,
  Play,
  Trash2,
} from 'lucide-react';
import Layout from '../components/Layout';
import {
  StatCard,
  Badge,
  ProgressBar,
  WorkloadBar,
  Avatar,
  Spinner,
  Alert,
  ConfirmDialog,
  EmptyState,
} from '../components/ui';
import { WorkloadComparisonChart } from '../components/charts';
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
      title={section === 'projects' ? 'Team Projects' : 'Team Leader Dashboard'}
      subtitle={
        data?.teams?.length
          ? `Managing: ${data.teams.map((t) => t.name).join(', ')}`
          : 'Monitor team capacity, active sprints, and AI-powered project planning'
      }
      actions={
        <button className="btn-primary" onClick={() => navigate('/leader/projects/new')}>
          <Sparkles className="w-4 h-4" />
          Create New Project
        </button>
      }
    >
      {error && (
        <div className="mb-4">
          <Alert variant="error" onClose={() => setError('')}>{error}</Alert>
        </div>
      )}

      {loading ? (
        <Spinner label="Loading team metrics..." />
      ) : !data ? (
        <Alert variant="error">Could not load dashboard.</Alert>
      ) : (
        <div className="space-y-6">
          {section === 'overview' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <StatCard
                  label="Team Members"
                  value={data.members.length}
                  subtitle={`Across ${data.teams.length} assigned team(s)`}
                  icon={Users}
                  accent="indigo"
                />
                <StatCard
                  label="Assigned Projects"
                  value={data.projects.length}
                  subtitle={`${data.projects.filter((p) => p.status === 'ACTIVE').length} active`}
                  icon={FolderKanban}
                  accent="teal"
                />
                <StatCard
                  label="Active Sprints"
                  value={data.activeSprints.length}
                  subtitle="Currently in flight"
                  icon={Play}
                  accent="indigo"
                />
                <StatCard
                  label="Tasks Completed"
                  value={`${data.taskStats.completed} / ${data.taskStats.total}`}
                  subtitle={`${data.taskStats.inProgress} in progress`}
                  icon={CheckCircle2}
                  accent="emerald"
                />
                <StatCard
                  label="Delayed / Blocked"
                  value={`${data.taskStats.delayed} / ${data.taskStats.blocked}`}
                  subtitle="Needs leader review"
                  icon={AlertTriangle}
                  accent="red"
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="card p-5 lg:col-span-2">
                  <div className="mb-3">
                    <h3 className="text-sm font-bold text-slate-900">Team Capacity vs Assigned Workload</h3>
                    <p className="text-xs text-slate-500">Live remaining effort hours across all active & planning projects</p>
                  </div>
                  <WorkloadComparisonChart members={data.members} />
                </div>

                <div className="card p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">Active Sprints</h3>
                  {data.activeSprints.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">No active sprints right now.</p>
                  ) : (
                    data.activeSprints.map((s) => (
                      <div
                        key={s.id}
                        className="p-3 rounded-lg border border-slate-200 hover:border-brand-300 cursor-pointer transition-colors"
                        onClick={() => openProject(s.project_id)}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[11px] font-mono font-bold text-brand-700">{s.project_code} · S{s.sprint_number}</span>
                          <Badge value={s.status} />
                        </div>
                        <p className="text-xs font-semibold text-slate-900 truncate">{s.name}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5 mb-2">
                          Ends {s.end_date} · {s.completed_tasks}/{s.task_count} tasks done
                        </p>
                        <ProgressBar value={s.completion_pct} showLabel />
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}

          {/* Projects List */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Assigned Projects</h3>
                <p className="text-xs text-slate-500">Review active delivery or finalize AI-generated sprint plans before launch.</p>
              </div>
            </div>
            {data.projects.length === 0 ? (
              <EmptyState
                icon={FolderKanban}
                title="No projects yet"
                description="Create your first AI-powered project by uploading a PDF or TXT abstract."
                action={
                  <button className="btn-primary" onClick={() => navigate('/leader/projects/new')}>
                    <Sparkles className="w-4 h-4" />
                    Create New Project
                  </button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Project</th>
                      <th className="px-4 py-3 font-semibold">Team</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Sprints / Tasks</th>
                      <th className="px-4 py-3 font-semibold">Deadline</th>
                      <th className="px-4 py-3 font-semibold w-40">Progress</th>
                      <th className="px-5 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.projects.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 mr-2">
                            {p.code}
                          </span>
                          <span className="font-semibold text-slate-900">{p.name}</span>
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">{p.team_name}</td>
                        <td className="px-4 py-3.5"><Badge value={p.status} /></td>
                        <td className="px-4 py-3.5 tabular-nums text-slate-700">
                          {p.sprint_count} sprints · {p.completed_tasks}/{p.task_count} done
                        </td>
                        <td className="px-4 py-3.5 tabular-nums text-slate-600">{p.deadline}</td>
                        <td className="px-4 py-3.5"><ProgressBar value={p.completion_pct} showLabel /></td>
                        <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                          {['DRAFT', 'PLANNING'].includes(p.status) && (
                            <>
                              <button
                                onClick={() => navigate(`/leader/projects/${p.id}/plan`)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-600 text-white hover:bg-brand-700 text-[11px] font-semibold"
                              >
                                <Sparkles className="w-3 h-3" /> Plan & Allocate
                              </button>
                              <button
                                onClick={() => setDeleteTarget(p)}
                                className="inline-flex items-center p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200"
                                title="Delete draft project"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => openProject(p.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 text-[11px] font-semibold"
                          >
                            <Eye className="w-3.5 h-3.5" /> View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {section === 'overview' && (
            <>
              {/* Employee Performance & Skills */}
              <div className="card overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Team Members & Performance</h3>
                    <p className="text-xs text-slate-500">Skills, experience level, current workload, capacity, and task throughput.</p>
                  </div>
                  <button className="btn-secondary text-xs py-1.5" onClick={() => navigate('/leader/members')}>
                    Manage Skills & Capacity
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Member</th>
                        <th className="px-4 py-3 font-semibold">Skills</th>
                        <th className="px-4 py-3 font-semibold">Done / Total</th>
                        <th className="px-4 py-3 font-semibold">Hours Logged</th>
                        <th className="px-5 py-3 font-semibold w-44">Workload / Max Capacity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.employeePerformance.map((m) => (
                        <tr key={m.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2.5">
                              <Avatar name={m.full_name} color={m.avatar_color} />
                              <div>
                                <p className="font-semibold text-slate-900">{m.full_name}</p>
                                <p className="text-[11px] text-slate-500">
                                  {m.experience_level} ({m.years_experience}y) · {m.title}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 max-w-xs">
                            <div className="flex flex-wrap gap-1">
                              {m.skills.slice(0, 4).map((s) => (
                                <span key={s.skill_name} className="px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-medium">
                                  {s.skill_name} L{s.proficiency}
                                </span>
                              ))}
                              {m.skills.length > 4 && (
                                <span className="text-[10px] text-slate-400">+{m.skills.length - 4}</span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 tabular-nums font-medium">
                            {m.completed_tasks} / {m.total_tasks}
                            {m.delayed_tasks > 0 && <span className="ml-1 text-red-600">({m.delayed_tasks} late)</span>}
                          </td>
                          <td className="px-4 py-3 tabular-nums text-slate-700">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-slate-400" />
                              {m.hours_logged}h
                            </span>
                          </td>
                          <td className="px-5 py-3">
                            <WorkloadBar current={m.current_workload} max={m.max_capacity_hours} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Delayed Tasks + Recent Daily Updates */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="card p-5">
                  <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-500" />
                    Delayed & Blocked Tasks
                  </h3>
                  {data.delayedTasks.length === 0 ? (
                    <Alert variant="success">All team tasks are currently on track with no blockers.</Alert>
                  ) : (
                    <div className="space-y-2.5">
                      {data.delayedTasks.map((t) => (
                        <div key={t.id} className="p-3 rounded-lg border border-red-200 bg-red-50/50 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-red-700">{t.project_code} · {t.task_code}</span>
                            <Badge value={t.status === 'BLOCKED' ? 'BLOCKED' : 'DELAYED'} />
                          </div>
                          <p className="font-semibold text-slate-900 mt-1">{t.title}</p>
                          <p className="text-slate-600 mt-0.5">
                            {t.assignee_name || 'Unassigned'} · Due {t.due_date} · {t.completion_pct}% done
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="card p-5">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">Latest Employee Progress Updates</h3>
                  {data.recentUpdates.length === 0 ? (
                    <p className="text-xs text-slate-400">No daily updates submitted yet.</p>
                  ) : (
                    <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                      {data.recentUpdates.map((u) => (
                        <div key={u.id} className="pb-2.5 border-b border-slate-100 last:border-0 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">{u.employee_name}</span>
                            <span className="text-[11px] font-mono text-slate-500">{u.update_date} · {u.hours_spent}h</span>
                          </div>
                          <p className="text-slate-700 mt-0.5">
                            <span className="font-mono font-semibold text-brand-700">{u.task_code}</span>: {u.work_completed}
                          </p>
                          {u.blockers && <p className="text-red-600 mt-0.5">Blocker: {u.blockers}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      <ConfirmDialog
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
