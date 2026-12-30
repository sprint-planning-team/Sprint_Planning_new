import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FolderKanban,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  History,
  Zap,
  Calendar,
  Gauge,
  Lock,
  KeyRound,
  ShieldCheck,
  Clock,
  BarChart3,
  ArrowRight,
  Award,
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
  Modal,
  Badge,
} from '../components/ui';
import TaskList from '../components/TaskList';
import { StatusDonutChart } from '../components/charts';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { unlockStorageKey } from './EmployeeUpdateSheet';

export default function EmployeeDashboard({ section = 'workspace' }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { subscribe, pushToast } = useSync();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Project Unlock Gate Modal state
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [gateProjectCode, setGateProjectCode] = useState('');
  const [gatePassword, setGatePassword] = useState('');
  const [gateError, setGateError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const fetchWorkspace = useCallback(async () => {
    try {
      const res = await api.get('/api/tasks/my-workspace');
      setData(res);
      setError('');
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
      if (['progress:updated', 'assignment:updated', 'project:approved', 'project:deleted'].includes(msg.type)) {
        fetchWorkspace();
      }
    });
  }, [subscribe, fetchWorkspace]);

  const openUnlockModal = (prefillCode = '') => {
    setGateProjectCode(prefillCode);
    setGatePassword('');
    setGateError('');
    setUnlockModalOpen(true);
  };

  const handleUnlockProject = async (e) => {
    e.preventDefault();
    setGateError('');
    if (!gateProjectCode.trim() || !gatePassword) {
      setGateError('Please enter both the Project ID and project password.');
      return;
    }
    setVerifying(true);
    try {
      const res = await api.post('/api/progress/verify-project', {
        projectCode: gateProjectCode.trim().toUpperCase(),
        password: gatePassword,
      });
      sessionStorage.setItem(unlockStorageKey(res.project.id), res.unlockToken);
      setUnlockModalOpen(false);
      pushToast(`Verified ${res.project.code} — opening update sheet`, 'success');
      navigate(`/employee/update/${res.project.id}`, { state: { unlockedSheet: res } });
    } catch (err) {
      setGateError(err.message || 'Invalid Project ID or password.');
    } finally {
      setVerifying(false);
    }
  };

  const firstName = (user?.full_name || 'there').split(' ')[0];
  const pendingTasks = (data?.tasks || []).filter((t) => t.status !== 'COMPLETED');
  const completionPct =
    data?.stats?.totalTasks > 0
      ? Math.round((data.stats.completedTasks / data.stats.totalTasks) * 100)
      : 0;

  const statusChartData = data
    ? [
        { name: 'Completed', value: data.stats.completedTasks, color: '#78AD83' },
        { name: 'In Progress', value: data.stats.inProgressTasks, color: '#F27645' },
        { name: 'Not Started', value: data.stats.notStartedTasks || 0, color: '#78A6D5' },
        { name: 'Blocked', value: data.stats.blockedTasks, color: '#D97868' },
      ].filter((d) => d.value > 0)
    : [];

  return (
    <Layout
      title={section === 'history' ? 'Time & History' : `Welcome back, ${firstName}`}
      subtitle={
        section === 'history'
          ? 'Immutable record of every daily progress entry and logged hours'
          : 'Your pending work, available time, and personal performance analysis'
      }
      actions={
        <button type="button" className="btn-primary" onClick={() => openUnlockModal('')}>
          <Lock className="w-4 h-4" />
          Open Update Sheet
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
        <Alert variant="error">Could not load employee workspace.</Alert>
      ) : (
        <div className="space-y-6">
          {section === 'workspace' && (
            <>
              {/* 4 KPI Cards: Pending Work, Completion, Blockers, Available Time */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <KPIStatCard
                  label="Pending Work"
                  value={data.stats.pendingTasks ?? pendingTasks.length}
                  subtitle={`${data.stats.inProgressTasks} in progress · ${data.stats.activeProjects} active project(s)`}
                  icon={FolderKanban}
                  accent="lavender"
                />
                <KPIStatCard
                  label="Tasks Completed"
                  value={`${data.stats.completedTasks}/${data.stats.totalTasks}`}
                  subtitle={`${data.stats.totalHoursLogged || 0}h logged total`}
                  icon={CheckCircle2}
                  accent="success"
                  trend={`${completionPct}% done`}
                  trendTone="positive"
                />
                <KPIStatCard
                  label="Blocked / Delayed"
                  value={`${data.stats.blockedTasks}/${data.stats.delayedTasks}`}
                  subtitle="Review blockers before updating"
                  icon={AlertTriangle}
                  accent="danger"
                  trend={data.stats.blockedTasks > 0 ? 'Action needed' : 'Clear'}
                  trendTone={data.stats.blockedTasks > 0 ? 'negative' : 'positive'}
                />
                <div className="card-interactive p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-full bg-[#FDECE4] text-[#F27645] ring-4 ring-[#F27645]/10 flex items-center justify-center">
                      <Gauge className="w-[18px] h-[18px]" />
                    </div>
                    <span className="text-[11px] font-bold text-[#4F855A] bg-[#ECF4EE] px-2.5 py-0.5 rounded-full">
                      {data.stats.remainingCapacity}h free
                    </span>
                  </div>
                  <div>
                    <p className="text-[12px] font-medium text-[#89817B] mb-1.5">Available Time</p>
                    <WorkloadBar current={data.stats.currentWorkload} max={data.stats.maxCapacityHours} />
                    <p className="mt-1.5 text-[11px] text-[#89817B] flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {data.stats.hoursPerDay || 8}h/day · {data.stats.workingDaysPerWeek || 5}d/week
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
                    <div className="w-full sm:w-64 shrink-0 space-y-2">
                      <p className="text-[11px] text-[#B5AEA8] flex items-center gap-1.5">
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

              {/* Pending Work + Personal Analysis Grid (No Update Sheet here) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 space-y-5">
                  <TaskList
                    tasks={pendingTasks}
                    title="Current Work Pendings"
                    subtitle="Click Open Update Sheet and verify your Project ID & password to log progress"
                    maxHeight="max-h-[420px]"
                  />

                  {data.projects.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="text-[15px] font-bold font-display text-[#242321]">
                        Assigned Projects
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {data.projects.map((p) => (
                          <div key={p.id} className="card-interactive p-5 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F3EAE4] text-[#55514D] border border-[#E9DCD5]">
                                {p.code}
                              </span>
                              <StatusBadge status={p.status} />
                            </div>
                            <div>
                              <p className="text-sm font-bold font-display text-[#242321]">{p.name}</p>
                              <p className="text-[11px] text-[#89817B] mt-0.5">
                                {p.completed_tasks}/{p.my_tasks} tasks done · Due {p.deadline}
                              </p>
                            </div>
                            <ProgressBar value={p.completion_pct} showLabel />
                            <button
                              type="button"
                              onClick={() => openUnlockModal(p.code)}
                              className="w-full btn-secondary text-xs py-2 justify-center"
                            >
                              <Lock className="w-3.5 h-3.5 text-[#F27645]" />
                              Update Progress ({p.code})
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Personal Analysis Column */}
                <div className="lg:col-span-5 space-y-5">
                  {/* Locked Update Sheet Callout */}
                  <div className="rounded-[22px] bg-[#FDECE4] border border-[#FAD5C5] p-5 flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#111111] text-[#F27645] flex items-center justify-center shrink-0">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div className="space-y-2">
                      <div>
                        <h3 className="text-sm font-bold font-display text-[#242321]">
                          Daily Update Sheet is Locked
                        </h3>
                        <p className="text-xs text-[#6B4A3A] mt-0.5 leading-relaxed">
                          Enter the Product ID and Password emailed to you when assigned to this sprint or task.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openUnlockModal('')}
                        className="btn-primary text-xs px-4 py-2"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Enter Project ID &amp; Password
                      </button>
                    </div>
                  </div>

                  {/* Personal Performance Analysis Card */}
                  <div className="card p-6 space-y-5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-[#EBF2F9] text-[#4C7BB0] flex items-center justify-center shrink-0">
                        <BarChart3 className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-[15px] font-bold font-display text-[#242321]">
                          My Work Analysis
                        </h3>
                        <p className="text-xs text-[#89817B]">Task breakdown &amp; sprint readiness</p>
                      </div>
                    </div>

                    {statusChartData.length > 0 ? (
                      <StatusDonutChart data={statusChartData} />
                    ) : (
                      <p className="text-xs text-[#89817B] py-6 text-center">
                        No assigned tasks to analyze yet.
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#E9DCD5]">
                      <div className="rounded-xl bg-[#F6EFE9]/80 border border-[#E9DCD5] p-3">
                        <p className="text-[#89817B]">Completion Rate</p>
                        <p className="text-lg font-extrabold font-display text-[#242321] mt-0.5">
                          {completionPct}%
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#F6EFE9]/80 border border-[#E9DCD5] p-3">
                        <p className="text-[#89817B]">Remaining Load</p>
                        <p className="text-lg font-extrabold font-display text-[#242321] mt-0.5">
                          {data.stats.currentWorkload}h
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Skill Profile Card */}
                  {data.skills?.length > 0 && (
                    <div className="card p-5 space-y-3">
                      <div className="flex items-center gap-2">
                        <Award className="w-4 h-4 text-[#F27645]" />
                        <h3 className="text-sm font-bold font-display text-[#242321]">
                          My Skills Profile
                        </h3>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {data.skills.map((sk) => (
                          <Badge
                            key={sk.skill_name}
                            value={`${sk.skill_name} · L${sk.proficiency}`}
                          />
                        ))}
                      </div>
                    </div>
                  )}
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
                <p className="text-xs text-[#89817B]">Immutable log of every submitted entry</p>
              </div>
            </div>
            {data.history.length === 0 ? (
              <EmptyState
                icon={History}
                title="No updates logged yet"
                description="Click Open Update Sheet and verify your Project ID & password to submit progress."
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
                        <td className="px-5 py-3.5 whitespace-nowrap font-mono text-[#55514D]">
                          {h.update_date}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="font-mono font-bold text-[#E96335]">{h.task_code}</span>
                          <p className="text-[10px] text-[#89817B]">{h.project_code}</p>
                        </td>
                        <td className="px-4 py-3.5 max-w-md">
                          <p className="text-[#242321]">{h.work_completed}</p>
                          {h.remaining_work && (
                            <p className="text-[11px] text-[#89817B] mt-0.5">
                              Remaining: {h.remaining_work}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-[#C45D4D] max-w-[180px]">{h.blockers || '—'}</td>
                        <td className="px-3 py-3.5 tabular-nums font-semibold text-[#242321]">
                          {h.hours_spent}h
                        </td>
                        <td className="px-3 py-3.5">
                          <StatusBadge status={h.status} />
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold tabular-nums text-[#242321]">
                          {h.completion_pct}%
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

      {/* Unlock Project Update Sheet Modal */}
      <Modal
        open={unlockModalOpen}
        onClose={() => setUnlockModalOpen(false)}
        title="Unlock Project Update Sheet"
      >
        <form onSubmit={handleUnlockProject} className="space-y-4">
          <p className="text-xs text-[#55514D] leading-relaxed">
            Enter the <strong>Product / Project ID</strong> and <strong>Product Password</strong> sent to your email when you were assigned to this task or sprint.
          </p>

          {gateError && (
            <Alert variant="error" onClose={() => setGateError('')}>{gateError}</Alert>
          )}

          <div>
            <label className="label">Product / Project ID *</label>
            <input
              className="input font-mono uppercase"
              placeholder="e.g. EBP-401"
              value={gateProjectCode}
              onChange={(e) => setGateProjectCode(e.target.value.toUpperCase())}
              autoFocus
              required
            />
          </div>

          <div>
            <label className="label">Product / Project Password *</label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#AAA19A] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                className="input pl-10"
                placeholder="Enter project update password"
                value={gatePassword}
                onChange={(e) => setGatePassword(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setUnlockModalOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" disabled={verifying} className="btn-primary">
              {verifying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  Verify &amp; Open Sheet
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  );
}
