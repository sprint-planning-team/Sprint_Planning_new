import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Lock,
  ShieldCheck,
  Send,
  Loader2,
  History,
  KeyRound,
  LogOut,
  CheckCircle2,
} from 'lucide-react';
import Layout from '../components/Layout';
import {
  StatusBadge,
  ProgressBar,
  Alert,
  Spinner,
  EmptyState,
} from '../components/ui';
import TaskList from '../components/TaskList';
import { api, apiRequest } from '../api/client';
import { useSync } from '../context/SyncContext';

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function unlockStorageKey(projectId) {
  return `sprintiq_unlock_${projectId}`;
}

export default function EmployeeUpdateSheet() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { subscribe, pushToast } = useSync();

  const initialNavSheet =
    location.state?.unlockedSheet &&
    String(location.state.unlockedSheet.project?.id) === String(projectId)
      ? location.state.unlockedSheet
      : null;

  const [unlockToken, setUnlockToken] = useState(
    () => initialNavSheet?.unlockToken || sessionStorage.getItem(unlockStorageKey(projectId)) || ''
  );
  const skipNextFetchRef = useRef(Boolean(initialNavSheet));
  const [sheet, setSheet] = useState(initialNavSheet);
  const [loading, setLoading] = useState(!initialNavSheet);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Fallback gate state if opened directly without an unlock session
  const [gateProjectCode, setGateProjectCode] = useState('');
  const [gatePassword, setGatePassword] = useState('');
  const [verifying, setVerifying] = useState(false);

  const [updateForm, setUpdateForm] = useState(() => {
    const first =
      initialNavSheet?.tasks?.find((t) => t.status !== 'COMPLETED') || initialNavSheet?.tasks?.[0];
    return {
      taskId: first ? String(first.id) : '',
      workCompleted: '',
      completionPct: first ? first.completion_pct : 50,
      hoursSpent: 2,
      remainingWork: '',
      blockers: '',
      status: first ? (first.status === 'NOT_STARTED' ? 'IN_PROGRESS' : first.status) : 'IN_PROGRESS',
      updateDate: todayIso(),
    };
  });

  const loadSheet = useCallback(
    async (tokenToUse) => {
      if (!tokenToUse) {
        setSheet(null);
        setLoading(false);
        return;
      }
      try {
        const res = await apiRequest(`/api/progress/sheet/${projectId}`, {
          method: 'GET',
          headers: { 'x-project-unlock-token': tokenToUse },
        });
        setSheet(res);
        setError('');
        setUpdateForm((prev) => {
          if (prev.taskId && res.tasks?.some((t) => String(t.id) === String(prev.taskId))) {
            return prev;
          }
          const first = res.tasks?.find((t) => t.status !== 'COMPLETED') || res.tasks?.[0];
          if (!first) return prev;
          return {
            ...prev,
            taskId: String(first.id),
            completionPct: first.completion_pct,
            status: first.status === 'NOT_STARTED' ? 'IN_PROGRESS' : first.status,
          };
        });
      } catch (err) {
        if (err.status === 401 || err.status === 403 || err.status === 404) {
          sessionStorage.removeItem(unlockStorageKey(projectId));
          setUnlockToken('');
          setSheet(null);
        }
        setError(
          err.message ||
            'Please verify the Product ID and password to unlock this update sheet.'
        );
      } finally {
        setLoading(false);
      }
    },
    [projectId]
  );

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      setLoading(false);
      return;
    }
    loadSheet(unlockToken);
  }, [unlockToken, loadSheet]);

  useEffect(() => {
    if (!unlockToken) return undefined;
    return subscribe((msg) => {
      if (msg.type === 'project:deleted' && Number(msg.payload?.projectId) === Number(projectId)) {
        sessionStorage.removeItem(unlockStorageKey(projectId));
        pushToast('This project was deleted by your Company Head.', 'info');
        navigate('/employee', { replace: true });
        return;
      }
      if (['progress:updated', 'assignment:updated'].includes(msg.type)) {
        loadSheet(unlockToken);
      }
    });
  }, [subscribe, unlockToken, loadSheet, projectId, navigate, pushToast]);

  const handleUnlockHere = async (e) => {
    e.preventDefault();
    setError('');
    if (!gateProjectCode.trim() || !gatePassword) {
      return setError('Please enter both the Project ID and project password.');
    }
    setVerifying(true);
    try {
      const res = await api.post('/api/progress/verify-project', {
        projectCode: gateProjectCode.trim().toUpperCase(),
        password: gatePassword,
      });
      if (String(res.project.id) !== String(projectId)) {
        setError(`Those credentials unlock ${res.project.code}. Opening that project sheet...`);
        sessionStorage.setItem(unlockStorageKey(res.project.id), res.unlockToken);
        navigate(`/employee/update/${res.project.id}`, { replace: true });
        return;
      }
      sessionStorage.setItem(unlockStorageKey(projectId), res.unlockToken);
      skipNextFetchRef.current = true;
      setUnlockToken(res.unlockToken);
      setGatePassword('');
      setSheet(res);
      setUpdateForm((prev) => {
        if (prev.taskId && res.tasks?.some((t) => String(t.id) === String(prev.taskId))) {
          return prev;
        }
        const first = res.tasks?.find((t) => t.status !== 'COMPLETED') || res.tasks?.[0];
        if (!first) return prev;
        return {
          ...prev,
          taskId: String(first.id),
          completionPct: first.completion_pct,
          status: first.status === 'NOT_STARTED' ? 'IN_PROGRESS' : first.status,
        };
      });
      pushToast(`Unlocked update sheet for ${res.project.code}`, 'success');
    } catch (err) {
      setError(err.message || 'Verification failed. Please check the Project ID and password.');
    } finally {
      setVerifying(false);
    }
  };

  const handleLockAndExit = () => {
    sessionStorage.removeItem(unlockStorageKey(projectId));
    setUnlockToken('');
    setSheet(null);
    pushToast('Update sheet locked.', 'info');
    navigate('/employee');
  };

  const handleSelectTask = (taskOrId) => {
    const id = typeof taskOrId === 'object' ? taskOrId.id : taskOrId;
    const t = sheet?.tasks?.find((item) => String(item.id) === String(id));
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
      const res = await apiRequest('/api/progress', {
        method: 'POST',
        headers: { 'x-project-unlock-token': unlockToken },
        body: {
          taskId: Number(updateForm.taskId),
          workCompleted: updateForm.workCompleted.trim(),
          completionPct: Number(updateForm.completionPct),
          hoursSpent: Number(updateForm.hoursSpent),
          remainingWork: updateForm.remainingWork.trim(),
          blockers: updateForm.blockers.trim(),
          status: updateForm.status,
          updateDate: updateForm.updateDate,
          unlockToken,
        },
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
      loadSheet(unlockToken);
    } catch (err) {
      setError(err.message);
      if (err.status === 403) {
        sessionStorage.removeItem(unlockStorageKey(projectId));
        setUnlockToken('');
        setSheet(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout
      title={sheet ? `Update Sheet · ${sheet.project.code}` : 'Unlock Update Sheet'}
      subtitle={
        sheet
          ? `${sheet.project.name} — verified session active`
          : 'Enter the Project ID and password provided by your Team Leader'
      }
      actions={
        <div className="flex items-center gap-2">
          <button type="button" className="btn-secondary text-xs" onClick={() => navigate('/employee')}>
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Dashboard
          </button>
          {sheet && (
            <button type="button" className="btn-secondary text-xs text-[#C45D4D]" onClick={handleLockAndExit}>
              <LogOut className="w-3.5 h-3.5" />
              Lock &amp; Exit
            </button>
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
        <Spinner label="Checking project access..." />
      ) : !sheet ? (
        <div className="max-w-md mx-auto card p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#111111] text-[#F27645] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold font-display text-[#242321]">
                Product Credentials Required
              </h2>
              <p className="text-xs text-[#89817B]">
                Enter the Product ID &amp; Password emailed to you on assignment.
              </p>
            </div>
          </div>

          <form onSubmit={handleUnlockHere} className="space-y-4">
            <div>
              <label className="label">Product / Project ID</label>
              <input
                className="input font-mono uppercase"
                placeholder="e.g. EBP-401"
                value={gateProjectCode}
                onChange={(e) => setGateProjectCode(e.target.value.toUpperCase())}
                required
              />
            </div>
            <div>
              <label className="label">Product / Project Password</label>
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
            <button type="submit" disabled={verifying} className="btn-primary w-full py-2.5">
              {verifying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  Unlock Update Sheet
                </>
              )}
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Unlocked Project Banner */}
          <div className="rounded-[22px] bg-[#111111] text-white p-5 sm:p-6 border border-[#262422] flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#78AD83]/20 border border-[#78AD83]/35 text-[#9DD0A7] text-[10px] font-bold uppercase tracking-wider">
                  <CheckCircle2 className="w-3 h-3" /> Unlocked
                </span>
                <span className="text-xs font-mono font-bold text-[#F6A786]">
                  {sheet.project.code}
                </span>
                <StatusBadge status={sheet.project.status} />
              </div>
              <h2 className="text-lg font-bold font-display text-white">{sheet.project.name}</h2>
              <p className="text-xs text-[#B5AEA8]">
                {sheet.project.start_date} → {sheet.project.deadline} · {sheet.tasks.length} assigned task(s)
              </p>
            </div>
            <div className="w-full sm:w-56 shrink-0">
              <ProgressBar value={sheet.project.completion_pct} showLabel />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7">
              <TaskList
                tasks={sheet.tasks}
                title={`Assigned Tasks — ${sheet.project.code}`}
                subtitle="Select any task to prefill the update sheet"
                selectedTaskId={updateForm.taskId}
                onSelectTask={handleSelectTask}
                maxHeight="max-h-[520px]"
              />
            </div>

            {/* Daily Progress Update Form */}
            <div className="lg:col-span-5">
              <div className="card p-6 lg:sticky lg:top-[88px]">
                <h3 className="text-[15px] font-bold font-display text-[#242321]">
                  Daily Progress Update Sheet
                </h3>
                <p className="text-xs text-[#89817B] mt-0.5 mb-5">
                  Entries append to immutable history and sync dashboards live.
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
                      {sheet.tasks.map((t) => (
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
                            completionPct:
                              st === 'COMPLETED' ? 100 : st === 'NOT_STARTED' ? 0 : prev.completionPct,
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

                  <button
                    type="submit"
                    disabled={submitting || !sheet.tasks.length}
                    className="btn-primary w-full py-2.5 mt-1"
                  >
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

          {/* Project History */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E9DCD5] flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#FDECE4] text-[#F27645] flex items-center justify-center shrink-0">
                <History className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-[15px] font-bold font-display text-[#242321]">
                  Update History — {sheet.project.code}
                </h3>
                <p className="text-xs text-[#89817B]">Immutable log of your submitted entries</p>
              </div>
            </div>
            {sheet.history.length === 0 ? (
              <EmptyState
                icon={History}
                title="No updates logged for this project yet"
                description="Submit your first progress entry above."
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
                    {sheet.history.map((h) => (
                      <tr key={h.id} className="hover:bg-[#F6EFE9]/60 transition-colors">
                        <td className="px-5 py-3.5 whitespace-nowrap font-mono text-[#55514D]">
                          {h.update_date}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="font-mono font-bold text-[#E96335]">{h.task_code}</span>
                          <p className="text-[10px] text-[#89817B]">Sprint {h.sprint_number}</p>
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
    </Layout>
  );
}
