import { useEffect, useState, useCallback } from 'react';
import {
  FolderKanban,
  CheckCircle2,
  AlertTriangle,
  Send,
  Loader2,
  History,
  Zap,
  Calendar,
  Gauge,
} from 'lucide-react';
import Layout from '../components/Layout';
import {
  KPIStatCard,
  StatusBadge,
  ProgressBar,
  WorkloadBar,
  LoadingSkeleton,
  Alert,
  EmptyState,
} from '../components/ui';
import TaskList from '../components/TaskList';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function EmployeeDashboard({ section = 'workspace' }) {
  const { user } = useAuth();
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

  const handleSelectTask = (taskOrId) => {
    const id = typeof taskOrId === 'object' ? taskOrId.id : taskOrId;
    const t = data?.tasks?.find((item) => String(item.id) === String(id));
    setUpdateForm((prev) => ({
      ...prev,
      taskId: String(id),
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

  const firstName = (user?.full_name || 'there').split(' ')[0];
  const completionPct =
    data?.stats?.totalTasks > 0
      ? Math.round((data.stats.completedTasks / data.stats.totalTasks) * 100)
      : 0;

  return (
    <Layout
      title={section === 'history' ? 'Time & History' : `Welcome back, ${firstName}`}
      subtitle={
        section === 'history'
          ? 'Immutable record of every daily progress entry and logged hours'
          : 'Your assigned sprints, deadlines, and daily progress updates synced live'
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
        <Alert variant="error">Could not load employee workspace.</Alert>
      ) : (
        <div className="space-y-6">
          {section === 'workspace' && (
            <>
              {/* 4 KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <KPIStatCard
                  label="Assigned Projects"
                  value={data.stats.activeProjects}
                  subtitle={`${data.projects.length} total assigned`}
                  icon={FolderKanban}
                  accent="lavender"
                />
                <KPIStatCard
                  label="Tasks Completed"
                  value={`${data.stats.completedTasks}/${data.stats.totalTasks}`}
                  subtitle={`${data.stats.inProgressTasks} in progress`}
                  icon={CheckCircle2}
                  accent="success"
                  trend={`${completionPct}% done`}
                  trendTone="positive"
                />
                <KPIStatCard
                  label="Blocked / Delayed"
                  value={`${data.stats.blockedTasks}/${data.stats.delayedTasks}`}
                  subtitle="Flag blockers in daily updates"
                  icon={AlertTriangle}
                  accent="danger"
                  trend={data.stats.blockedTasks > 0 ? 'Action needed' : 'Clear'}
                  trendTone={data.stats.blockedTasks > 0 ? 'negative' : 'positive'}
                />
                <div className="card-interactive p-5 flex flex-col justify-between gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#FDECE4] text-[#F27645] ring-4 ring-[#F27645]/10 flex items-center justify-center">
                    <Gauge className="w-[18px] h-[18px]" />
                  </div>
                  <div>
                    <p className="text-[12px] font-medium text-[#89817B] mb-1.5">My Workload Capacity</p>
                    <WorkloadBar current={data.stats.currentWorkload} max={data.stats.maxCapacityHours} />
                    <p className="mt-1.5 text-[11px] text-[#89817B]">
                      {data.stats.remainingCapacity}h available
                    </p>
                  </div>
                </div>
              </div>

              {/* Current Sprint Dark Contrast Banner */}
              {data.currentSprint && (
                <div className="rounded-[22px] bg-[#111111] text-white p-6 border border-[#262422] relative overflow-hidden">
                  <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-[#F27645]/15 blur-3xl pointer-events-none" />
                  <div className="relative flex flex-wrap items-center justify-between gap-5">
                    <div className="min-w-0 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F27645] text-white text-[10px] font-bold uppercase tracking-wider">
                          <Zap className="w-3 h-3 fill-current" /> Current Sprint
                        </span>
                        <span className="text-xs font-mono text-[#B5AEA8]">
                          {data.currentSprint.project_code} · Sprint {data.currentSprint.sprint_number}
                        </span>
                        <StatusBadge status={data.currentSprint.status} />
                      </div>
                      <h2 className="text-lg font-bold font-display text-white">
                        {data.currentSprint.name}
                      </h2>
                      <p className="text-xs text-[#B5AEA8] mt-1">{data.currentSprint.objective}</p>
                    </div>
                    <div className="w-full sm:w-60 shrink-0">
                      <p className="text-[11px] text-[#B5AEA8] flex items-center gap-1.5 mb-2">
                        <Calendar className="w-3.5 h-3.5 text-[#F27645]" />
                        {data.currentSprint.start_date} → {data.currentSprint.end_date}
                      </p>
                      <div className="flex items-center gap-2.5">
                        <div className="flex-1 h-2 bg-white/15 rounded-full overflow-hidden">
                          <div
                            className="h-2 bg-[#F27645] rounded-full transition-all duration-500"
                            style={{ width: `${Math.min(100, data.currentSprint.completion_pct || 0)}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold tabular-nums text-white">
                          {Math.round(data.currentSprint.completion_pct || 0)}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Main 2-Column Workspace: Task List + Daily Update Form */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 space-y-5">
                  <TaskList
                    tasks={data.tasks}
                    title="Today's Tasks"
                    subtitle="Select any task below to prefill your daily progress update"
                    selectedTaskId={updateForm.taskId}
                    onSelectTask={handleSelectTask}
                    maxHeight="max-h-[420px]"
                  />

                  {data.projects.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="text-[15px] font-bold font-display text-[#242321]">
                        Assigned Projects
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {data.projects.map((p) => (
                          <div key={p.id} className="card-interactive p-5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F3EAE4] text-[#55514D] border border-[#E9DCD5]">
                                {p.code}
                              </span>
                              <StatusBadge status={p.status} />
                            </div>
                            <p className="text-sm font-bold font-display text-[#242321]">{p.name}</p>
                            <p className="text-[11px] text-[#89817B]">
                              {p.completed_tasks}/{p.my_tasks} of my tasks done · Due {p.deadline}
                            </p>
                            <ProgressBar value={p.completion_pct} showLabel />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Sticky Daily Progress Form */}
                <div className="lg:col-span-5">
                  <div className="card p-6 lg:sticky lg:top-[88px]">
                    <h3 className="text-[15px] font-bold font-display text-[#242321]">
                      Daily Progress Update
                    </h3>
                    <p className="text-xs text-[#89817B] mt-0.5 mb-5">
                      Each entry appends to immutable history and syncs sprint progress live.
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
                          <label className="label">Date *</label>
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
                          <label className="label">Status *</label>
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
                          <label className="label">Completion %</label>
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
                          placeholder="Next steps pending"
                          value={updateForm.remainingWork}
                          onChange={(e) => setUpdateForm({ ...updateForm, remainingWork: e.target.value })}
                        />
                      </div>

                      <div>
                        <label className="label">Blockers / Impediments</label>
                        <input
                          className="input text-xs"
                          placeholder="Anything slowing progress"
                          value={updateForm.blockers}
                          onChange={(e) => setUpdateForm({ ...updateForm, blockers: e.target.value })}
                        />
                      </div>

                      <button type="submit" disabled={submitting || !data.tasks.length} className="btn-primary w-full py-2.5 mt-1">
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
            <div className="px-5 py-4 border-b border-[#E9DCD5] flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#FDECE4] text-[#F27645] flex items-center justify-center shrink-0">
                <History className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-[15px] font-bold font-display text-[#242321]">
                  Daily Progress History
                </h3>
                <p className="text-xs text-[#89817B]">
                  Immutable log of every submitted entry
                </p>
              </div>
            </div>
            {data.history.length === 0 ? (
              <EmptyState
                icon={History}
                title="No updates logged yet"
                description="Submit your first daily progress update from My Workspace."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="table-head">
                    <tr>
                      <th className="px-5 py-3">Date</th>
                      <th className="px-4 py-3">Task</th>
                      <th className="px-4 py-3">Work Completed</th>
                      <th className="px-3 py-3">Blockers</th>
                      <th className="px-3 py-3">Hours</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Progress</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE4DC]">
                    {data.history.map((h) => (
                      <tr key={h.id} className="hover:bg-[#F6EFE9]/60 transition-colors">
                        <td className="px-5 py-3.5 whitespace-nowrap font-mono text-[#55514D]">{h.update_date}</td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="font-mono font-bold text-[#E96335]">{h.task_code}</span>
                          <p className="text-[10px] text-[#89817B]">{h.project_code}</p>
                        </td>
                        <td className="px-4 py-3.5 max-w-md">
                          <p className="text-[#242321]">{h.work_completed}</p>
                          {h.remaining_work && (
                            <p className="text-[11px] text-[#89817B] mt-0.5">Remaining: {h.remaining_work}</p>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-[#C45D4D] max-w-[180px]">{h.blockers || '—'}</td>
                        <td className="px-3 py-3.5 tabular-nums font-semibold text-[#242321]">{h.hours_spent}h</td>
                        <td className="px-3 py-3.5"><StatusBadge status={h.status} /></td>
                        <td className="px-5 py-3.5 text-right font-bold tabular-nums text-[#242321]">{h.completion_pct}%</td>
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
