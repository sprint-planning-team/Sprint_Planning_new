import { useEffect, useState, useCallback } from 'react';
import {
  FolderKanban,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Send,
  Loader2,
  History,
  Zap,
  Calendar,
} from 'lucide-react';
import Layout from '../components/Layout';
import { StatCard, Badge, ProgressBar, WorkloadBar, Spinner, Alert, EmptyState } from '../components/ui';
import { api } from '../api/client';
import { useSync } from '../context/SyncContext';

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function EmployeeDashboard({ section = 'workspace' }) {
  const { subscribe, pushToast } = useSync();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [updateForm, setUpdateForm] = useState({
    taskId: '',
    workCompleted: '',
    completionPct: 50,
    hoursSpent: 2,
    remainingWork: '',
    blockers: '',
    status: 'IN_PROGRESS',
    updateDate: todayIso(),
  });

  const fetchWorkspace = useCallback(async () => {
    try {
      const res = await api.get('/api/tasks/my-workspace');
      setData(res);
      setError('');
      setUpdateForm((prev) => {
        if (prev.taskId || !res.tasks?.length) return prev;
        const first = res.tasks.find((t) => t.status !== 'COMPLETED') || res.tasks[0];
        return {
          ...prev,
          taskId: String(first.id),
          completionPct: first.completion_pct,
          status: first.status === 'NOT_STARTED' ? 'IN_PROGRESS' : first.status,
        };
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWorkspace();
  }, [fetchWorkspace]);

  useEffect(() => {
    return subscribe((msg) => {
      if (['progress:updated', 'assignment:updated', 'project:approved'].includes(msg.type)) {
        fetchWorkspace();
      }
    });
  }, [subscribe, fetchWorkspace]);

  const handleSelectTask = (taskId) => {
    const t = data?.tasks?.find((item) => String(item.id) === String(taskId));
    setUpdateForm((prev) => ({
      ...prev,
      taskId: String(taskId),
      completionPct: t ? t.completion_pct : 0,
      status: t ? (t.status === 'NOT_STARTED' ? 'IN_PROGRESS' : t.status) : 'IN_PROGRESS',
    }));
  };

  const handleSubmitUpdate = async (e) => {
    e.preventDefault();
    setError('');
    if (!updateForm.taskId) return setError('Please select a task.');
    if (updateForm.workCompleted.trim().length < 5) {
      return setError('Please describe the work completed today (minimum 5 characters).');
    }

    setSubmitting(true);
    try {
      const res = await api.post('/api/progress', {
        taskId: Number(updateForm.taskId),
        workCompleted: updateForm.workCompleted.trim(),
        completionPct: Number(updateForm.completionPct),
        hoursSpent: Number(updateForm.hoursSpent),
        remainingWork: updateForm.remainingWork.trim(),
        blockers: updateForm.blockers.trim(),
        status: updateForm.status,
        updateDate: updateForm.updateDate,
      });
      pushToast(
        `Progress saved! Sprint now ${res.sprint?.completion_pct}% · Project ${res.project?.completion_pct}%`,
        'success'
      );
      setUpdateForm((prev) => ({
        ...prev,
        workCompleted: '',
        remainingWork: '',
        blockers: '',
      }));
      fetchWorkspace();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout
      title={section === 'history' ? 'Daily Progress History' : 'My Workspace'}
      subtitle="Track assigned sprints and submit daily updates synced live to leadership dashboards"
    >
      {error && (
        <div className="mb-4">
          <Alert variant="error" onClose={() => setError('')}>{error}</Alert>
        </div>
      )}

      {loading ? (
        <Spinner label="Loading your assigned tasks..." />
      ) : !data ? (
        <Alert variant="error">Could not load employee workspace.</Alert>
      ) : (
        <div className="space-y-6">
          {section === 'workspace' && (
            <>
              {/* KPI Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  label="My Active Projects"
                  value={data.stats.activeProjects}
                  subtitle={`${data.projects.length} total assigned`}
                  icon={FolderKanban}
                  accent="indigo"
                />
                <StatCard
                  label="Completed Tasks"
                  value={`${data.stats.completedTasks} / ${data.stats.totalTasks}`}
                  subtitle={`${data.stats.inProgressTasks} in progress`}
                  icon={CheckCircle2}
                  accent="emerald"
                />
                <StatCard
                  label="Blocked / Delayed"
                  value={`${data.stats.blockedTasks} / ${data.stats.delayedTasks}`}
                  subtitle="Flag blockers in daily update"
                  icon={AlertTriangle}
                  accent="red"
                />
                <div className="card p-5 flex flex-col justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">My Workload Capacity</p>
                  <div className="mt-2">
                    <WorkloadBar current={data.stats.currentWorkload} max={data.stats.maxCapacityHours} />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">{data.stats.remainingCapacity}h remaining capacity</p>
                </div>
              </div>

              {/* Current Sprint Banner */}
              {data.currentSprint && (
                <div className="card p-5 bg-gradient-to-r from-brand-50/80 to-white border-brand-200/70">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-700">
                          <Zap className="w-3.5 h-3.5" /> CURRENT SPRINT
                        </span>
                        <span className="text-xs font-mono font-semibold text-slate-500">
                          {data.currentSprint.project_code} · Sprint {data.currentSprint.sprint_number}
                        </span>
                        <Badge value={data.currentSprint.status} />
                      </div>
                      <h2 className="text-base font-bold text-slate-900">{data.currentSprint.name}</h2>
                      <p className="text-xs text-slate-600 mt-0.5">{data.currentSprint.objective}</p>
                    </div>
                    <div className="w-56">
                      <p className="text-[11px] text-slate-500 flex items-center gap-1 mb-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {data.currentSprint.start_date} → {data.currentSprint.end_date}
                      </p>
                      <ProgressBar value={data.currentSprint.completion_pct} showLabel />
                    </div>
                  </div>
                </div>
              )}

              {/* Main 2-Column Workspace: Tasks + Daily Update Form */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Assigned Tasks List */}
                <div className="lg:col-span-2 space-y-4">
                  <h3 className="text-sm font-bold text-slate-900">My Assigned Tasks ({data.tasks.length})</h3>
                  {data.tasks.length === 0 ? (
                    <div className="card">
                      <EmptyState
                        icon={CheckCircle2}
                        title="No tasks assigned yet"
                        description="Once your Team Leader approves a sprint plan assigning tasks to you, they will appear here."
                      />
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {data.tasks.map((t) => {
                        const selected = String(updateForm.taskId) === String(t.id);
                        return (
                          <div
                            key={t.id}
                            onClick={() => handleSelectTask(t.id)}
                            className={`card p-4 cursor-pointer transition-all ${
                              selected ? 'ring-2 ring-brand-500 border-brand-400' : 'hover:border-slate-300'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="space-y-1 min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-xs font-bold text-brand-700">{t.project_code} · {t.task_code}</span>
                                  <Badge value={t.priority} />
                                  <Badge value={t.status} />
                                  {t.is_delayed && <Badge value="DELAYED" label="Past Due" />}
                                </div>
                                <h4 className="text-sm font-bold text-slate-900">{t.title}</h4>
                                <p className="text-xs text-slate-600">{t.description}</p>
                              </div>
                              <div className="text-right text-[11px] text-slate-500 shrink-0 space-y-0.5">
                                <p className="font-semibold text-slate-700">Due: {t.due_date || t.sprint_end}</p>
                                <p className="flex items-center justify-end gap-1">
                                  <Clock className="w-3 h-3" /> {t.actual_hours}h / {t.estimated_hours}h
                                </p>
                              </div>
                            </div>
                            <div className="mt-3">
                              <ProgressBar value={t.completion_pct} showLabel />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Active Projects Mini Cards */}
                  {data.projects.length > 0 && (
                    <div className="pt-2 space-y-3">
                      <h3 className="text-sm font-bold text-slate-900">My Active Projects</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {data.projects.map((p) => (
                          <div key={p.id} className="card p-4 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-[11px] font-bold text-slate-500">{p.code}</span>
                              <Badge value={p.status} />
                            </div>
                            <p className="text-sm font-bold text-slate-900">{p.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {p.completed_tasks}/{p.my_tasks} of my tasks done · Due {p.deadline}
                            </p>
                            <ProgressBar value={p.completion_pct} showLabel />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Daily Progress Update Submission Form */}
                <div className="lg:col-span-1">
                  <div className="card p-5 sticky top-24">
                    <h3 className="text-sm font-bold text-slate-900 mb-1">Submit Daily Progress Update</h3>
                    <p className="text-xs text-slate-500 mb-4">
                      Each submission is preserved in immutable history and syncs sprint &amp; project metrics instantly.
                    </p>

                    <form onSubmit={handleSubmitUpdate} className="space-y-3.5">
                      <div>
                        <label className="label">Select Task *</label>
                        <select
                          className="input text-xs font-medium"
                          value={updateForm.taskId}
                          onChange={(e) => handleSelectTask(e.target.value)}
                          required
                        >
                          <option value="">Choose a task...</option>
                          {data.tasks.map((t) => (
                            <option key={t.id} value={t.id}>
                              [{t.task_code}] {t.title}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="label">Update Date *</label>
                          <input
                            type="date"
                            className="input text-xs"
                            value={updateForm.updateDate}
                            onChange={(e) => setUpdateForm({ ...updateForm, updateDate: e.target.value })}
                            required
                          />
                        </div>
                        <div>
                          <label className="label">Hours Spent *</label>
                          <input
                            type="number"
                            min="0"
                            max="24"
                            step="0.5"
                            className="input text-xs"
                            value={updateForm.hoursSpent}
                            onChange={(e) => setUpdateForm({ ...updateForm, hoursSpent: e.target.value })}
                            required
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="label">Task Status *</label>
                          <select
                            className="input text-xs"
                            value={updateForm.status}
                            onChange={(e) => {
                              const st = e.target.value;
                              setUpdateForm((prev) => ({
                                ...prev,
                                status: st,
                                completionPct: st === 'COMPLETED' ? 100 : st === 'NOT_STARTED' ? 0 : prev.completionPct,
                              }));
                            }}
                          >
                            <option value="NOT_STARTED">Not Started</option>
                            <option value="IN_PROGRESS">In Progress</option>
                            <option value="BLOCKED">Blocked</option>
                            <option value="COMPLETED">Completed</option>
                          </select>
                        </div>
                        <div>
                          <label className="label">Completion % ({updateForm.completionPct}%)</label>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            className="input text-xs"
                            value={updateForm.completionPct}
                            onChange={(e) => setUpdateForm({ ...updateForm, completionPct: e.target.value })}
                            required
                          />
                        </div>
                      </div>

                      <div>
                        <label className="label">Work Completed Today *</label>
                        <textarea
                          rows={3}
                          className="input text-xs resize-none"
                          placeholder="Describe concrete progress achieved today..."
                          value={updateForm.workCompleted}
                          onChange={(e) => setUpdateForm({ ...updateForm, workCompleted: e.target.value })}
                          required
                        />
                      </div>

                      <div>
                        <label className="label">Remaining Work</label>
                        <input
                          className="input text-xs"
                          placeholder="Next steps still pending"
                          value={updateForm.remainingWork}
                          onChange={(e) => setUpdateForm({ ...updateForm, remainingWork: e.target.value })}
                        />
                      </div>

                      <div>
                        <label className="label">Blockers / Challenges</label>
                        <input
                          className="input text-xs"
                          placeholder="Any impediments needing lead help"
                          value={updateForm.blockers}
                          onChange={(e) => setUpdateForm({ ...updateForm, blockers: e.target.value })}
                        />
                      </div>

                      <button type="submit" disabled={submitting || !data.tasks.length} className="btn-primary w-full py-2.5">
                        {submitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Syncing Progress...
                          </>
                        ) : (
                          <>
                            <Send className="w-4 h-4" />
                            Submit Daily Update
                          </>
                        )}
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Immutable Progress History Table */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
              <History className="w-4 h-4 text-brand-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Daily Progress History (Immutable Log)</h3>
                <p className="text-xs text-slate-500">Every submitted update is permanently recorded without overwriting prior entries.</p>
              </div>
            </div>
            {data.history.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-10">No updates logged yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Date</th>
                      <th className="px-4 py-2.5 font-semibold">Task</th>
                      <th className="px-4 py-2.5 font-semibold">Work Completed</th>
                      <th className="px-3 py-2.5 font-semibold">Blockers</th>
                      <th className="px-3 py-2.5 font-semibold">Hours</th>
                      <th className="px-3 py-2.5 font-semibold">Status</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Progress</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.history.map((h) => (
                      <tr key={h.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 whitespace-nowrap font-mono text-slate-700">{h.update_date}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="font-mono font-bold text-brand-700">{h.task_code}</span>
                          <p className="text-[10px] text-slate-500">{h.project_code}</p>
                        </td>
                        <td className="px-4 py-3 max-w-md">
                          <p className="text-slate-800">{h.work_completed}</p>
                          {h.remaining_work && <p className="text-[11px] text-slate-500 mt-0.5">Remaining: {h.remaining_work}</p>}
                        </td>
                        <td className="px-3 py-3 text-red-600 max-w-[180px]">{h.blockers || '—'}</td>
                        <td className="px-3 py-3 tabular-nums font-medium">{h.hours_spent}h</td>
                        <td className="px-3 py-3"><Badge value={h.status} /></td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">{h.completion_pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </Layout>
  );
}
