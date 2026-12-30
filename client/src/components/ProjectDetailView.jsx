import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Users,
  Sparkles,
  History,
  Info,
  FileText,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Copy,
  Loader2,
  Mail,
  Send,
  Trash2,
} from 'lucide-react';
import { Avatar, Badge, StatusBadge, PriorityBadge, ProgressBar, Alert, Modal, SprintPagination } from './ui';
import { SprintTimelineBar } from './charts';
import { api } from '../api/client';

const SPRINTS_PER_PAGE = 2;

export default function ProjectDetailView({ project, readOnly = true, onOpenWizard, onDelete }) {
  const [activeTab, setActiveTab] = useState('sprints');
  const [sprintPage, setSprintPage] = useState(1);
  const sprintsSectionRef = useRef(null);
  const [selectedExplanationTask, setSelectedExplanationTask] = useState(null);
  const [taskHistoryModal, setTaskHistoryModal] = useState(null);
  const [expandedSprints, setExpandedSprints] = useState(() =>
    new Set((project?.sprints || []).map((s) => s.id))
  );

  useEffect(() => {
    setSprintPage(1);
    setExpandedSprints(new Set((project?.sprints || []).map((s) => s.id)));
  }, [project?.id]);
  const [passModalOpen, setPassModalOpen] = useState(false);
  const [newAccessPass, setNewAccessPass] = useState('');
  const [savedAccessPass, setSavedAccessPass] = useState('');
  const [passError, setPassError] = useState('');
  const [passNotice, setPassNotice] = useState('');
  const [savingPass, setSavingPass] = useState(false);
  const [sendingCreds, setSendingCreds] = useState(false);
  const [emailLogs, setEmailLogs] = useState([]);

  const loadEmailLogs = async () => {
    try {
      const res = await api.get(`/api/projects/${project.id}/notifications`);
      setEmailLogs(res.notifications || []);
    } catch {
      setEmailLogs([]);
    }
  };

  const formatDispatchMsg = (dispatch) => {
    if (!dispatch || dispatch.total === 0) return 'No assigned employees to email yet.';
    if (dispatch.smtpConfigured) {
      return `Emailed Product ID & Password to ${dispatch.sent}/${dispatch.total} assigned employee(s).`;
    }
    return `Logged credential email for ${dispatch.total} assigned employee(s) (configure SMTP in .env for live inbox delivery).`;
  };

  const handleSaveAccessPassword = async (e, autoGenerate = false) => {
    e?.preventDefault();
    setPassError('');
    setPassNotice('');
    setSavingPass(true);
    try {
      const res = await api.put(`/api/projects/${project.id}/access-password`, {
        password: autoGenerate ? '' : newAccessPass.trim(),
      });
      setSavedAccessPass(res.accessPassword);
      setNewAccessPass('');
      setPassNotice(formatDispatchMsg(res.emailDispatch));
      loadEmailLogs();
    } catch (err) {
      setPassError(err.message);
    } finally {
      setSavingPass(false);
    }
  };

  const handleResendCredentials = async () => {
    setPassError('');
    setPassNotice('');
    setSendingCreds(true);
    try {
      const res = await api.post(`/api/projects/${project.id}/send-credentials`, {});
      setPassNotice(formatDispatchMsg(res.emailDispatch));
      loadEmailLogs();
    } catch (err) {
      setPassError(err.message);
    } finally {
      setSendingCreds(false);
    }
  };

  if (!project) return null;

  const allTasks = project.sprints?.flatMap((s) => s.tasks || []) || [];
  const completedCount = allTasks.filter((t) => t.status === 'COMPLETED').length;
  const pendingCount = allTasks.filter((t) => t.status !== 'COMPLETED').length;
  const delayedCount = allTasks.filter((t) => t.is_delayed).length;
  const blockedCount = allTasks.filter((t) => t.status === 'BLOCKED').length;

  const toggleSprint = (id) => {
    setExpandedSprints((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openTaskHistory = async (task) => {
    try {
      const data = await api.get(`/api/progress/task/${task.id}`);
      setTaskHistoryModal(data);
    } catch {
      setTaskHistoryModal({ task, updates: [] });
    }
  };

  const tabs = [
    { id: 'sprints', label: `Sprints & Tasks (${project.sprints?.length || 0})` },
    { id: 'timeline', label: 'Timeline & Delays' },
    { id: 'team', label: `Employee Progress (${project.employeeProgress?.length || 0})` },
    { id: 'analysis', label: 'AI Analysis & Abstract' },
    { id: 'activity', label: `Activity (${project.activity?.length || 0})` },
  ];

  return (
    <div className="space-y-6">
      {/* Header card */}
      <div className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono font-bold text-[#E96335] bg-[#FDECE4] px-2.5 py-0.5 rounded-full border border-[#FAD5C5]">
                {project.code}
              </span>
              <StatusBadge status={project.status} />
              {project.include_all_org_employees && (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#ECF4EE] text-[#4F855A] border border-[#CEE3D3] inline-flex items-center gap-1">
                  <Users className="w-3 h-3" /> All Org Employees
                </span>
              )}
              {project.is_delayed && <StatusBadge status="DELAYED" label="Schedule Risk" />}
              {readOnly && (
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#F3EAE4] text-[#55514D] border border-[#E9DCD5]">
                  Read-Only
                </span>
              )}
            </div>
            <h2 className="text-xl font-extrabold font-display text-[#242321]">{project.name}</h2>
            <p className="text-sm text-[#55514D] max-w-3xl">{project.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!readOnly && (
              <button
                type="button"
                className="btn-secondary text-xs"
                onClick={() => {
                  setPassError('');
                  setPassNotice('');
                  setPassModalOpen(true);
                  loadEmailLogs();
                }}
              >
                <KeyRound className="w-3.5 h-3.5 text-[#F27645]" />
                Update Password
              </button>
            )}
            {!readOnly && ['DRAFT', 'PLANNING'].includes(project.status) && onOpenWizard && (
              <button className="btn-primary" onClick={() => onOpenWizard(project.id)}>
                <Sparkles className="w-4 h-4" />
                Edit Plan & Allocate
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#EFCBC5] bg-[#FAEBE8] text-[#9A3F30] hover:bg-[#F5D7D1] hover:border-[#D97868] text-xs font-semibold transition-colors"
                onClick={() => onDelete(project)}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Project
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-5 border-t border-[#E9DCD5] text-xs">
          <div>
            <p className="text-[#89817B] font-medium flex items-center gap-1">
              <Users className="w-3.5 h-3.5" /> Assigned Team
            </p>
            <p className="font-semibold text-[#242321] mt-1">{project.team_name}</p>
            {project.leader_name && <p className="text-[#89817B] text-[11px]">Lead: {project.leader_name}</p>}
          </div>
          <div>
            <p className="text-[#89817B] font-medium flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" /> Timeline
            </p>
            <p className="font-semibold text-[#242321] mt-1">{project.start_date}</p>
            <p className="text-[#89817B] text-[11px]">Due {project.deadline}</p>
          </div>
          <div>
            <p className="text-[#89817B] font-medium">Completion</p>
            <p className="text-lg font-bold font-display text-[#242321] mt-0.5 tabular-nums">{project.completion_pct}%</p>
          </div>
          <div>
            <p className="text-[#89817B] font-medium flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#78AD83]" /> Tasks Done
            </p>
            <p className="text-lg font-bold font-display text-[#4F855A] mt-0.5 tabular-nums">
              {completedCount} <span className="text-xs font-normal text-[#AAA19A]">/ {allTasks.length}</span>
            </p>
          </div>
          <div>
            <p className="text-[#89817B] font-medium flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#78A6D5]" /> Pending
            </p>
            <p className="text-lg font-bold font-display text-[#242321] mt-0.5 tabular-nums">{pendingCount}</p>
          </div>
          <div>
            <p className="text-[#89817B] font-medium flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-[#D97868]" /> Late / Blocked
            </p>
            <p className="text-lg font-bold font-display text-[#C45D4D] mt-0.5 tabular-nums">
              {delayedCount} <span className="text-xs font-normal text-[#AAA19A]">/ {blockedCount}</span>
            </p>
          </div>
        </div>

        <div className="mt-4">
          <ProgressBar value={project.completion_pct} height="h-2.5" showLabel />
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-[#E9DCD5] flex gap-1 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
              activeTab === tab.id
                ? 'border-[#F27645] text-[#242321]'
                : 'border-transparent text-[#89817B] hover:text-[#242321]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Sprints & Tasks (2 sprints per page) */}
      {activeTab === 'sprints' && (() => {
        const allSprints = project.sprints || [];
        const totalSprintPages = Math.max(1, Math.ceil(allSprints.length / SPRINTS_PER_PAGE));
        const safeSprintPage = Math.min(sprintPage, totalSprintPages);
        const startIdx = (safeSprintPage - 1) * SPRINTS_PER_PAGE;
        const visibleSprints = allSprints.slice(startIdx, startIdx + SPRINTS_PER_PAGE);
        const handleSprintPageChange = (nextPage) => {
          setSprintPage(nextPage);
          sprintsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        };

        return (
          <div ref={sprintsSectionRef} className="space-y-4">
            <SprintPagination
              page={safeSprintPage}
              totalItems={allSprints.length}
              pageSize={SPRINTS_PER_PAGE}
              onPageChange={handleSprintPageChange}
            />

            {visibleSprints.map((sprint) => {
            const isOpen = expandedSprints.has(sprint.id);
            return (
              <div key={sprint.id} className="card overflow-hidden">
                <button
                  onClick={() => toggleSprint(sprint.id)}
                  className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#F6EFE9]/60 transition-colors text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#F27645]">Sprint {sprint.sprint_number}</span>
                      <h3 className="text-sm font-bold font-display text-[#242321]">{sprint.name}</h3>
                      <StatusBadge status={sprint.status} />
                      {sprint.is_delayed && <StatusBadge status="DELAYED" label="Delayed" />}
                    </div>
                    <p className="text-xs text-[#55514D] mt-1">{sprint.objective}</p>
                    <p className="text-[11px] text-[#89817B] mt-1">
                      {sprint.start_date} → {sprint.end_date} ({sprint.duration_days} days) · {sprint.tasks?.length || 0} tasks
                    </p>
                  </div>
                  <div className="flex items-center gap-4 w-48 shrink-0">
                    <ProgressBar value={sprint.completion_pct} showLabel />
                    {isOpen ? <ChevronUp className="w-4 h-4 text-[#89817B]" /> : <ChevronDown className="w-4 h-4 text-[#89817B]" />}
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-[#E9DCD5] overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="table-head">
                        <tr>
                          <th className="px-4 py-2.5">Task</th>
                          <th className="px-3 py-2.5">Assignee</th>
                          <th className="px-3 py-2.5">Priority</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5">Effort</th>
                          <th className="px-3 py-2.5">Due</th>
                          <th className="px-3 py-2.5 w-36">Progress</th>
                          <th className="px-4 py-2.5 text-right">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFE4DC] text-xs">
                        {(sprint.tasks || []).map((task) => (
                          <tr key={task.id} className="hover:bg-[#F6EFE9]/60 transition-colors">
                            <td className="px-4 py-3 max-w-xs">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[11px] font-bold text-[#89817B]">{task.task_code}</span>
                                {task.is_delayed && (
                                  <AlertTriangle className="w-3.5 h-3.5 text-[#D97868] shrink-0" title="Delayed" />
                                )}
                              </div>
                              <p className="font-semibold text-[#242321] mt-0.5">{task.title}</p>
                              {task.required_skills?.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {task.required_skills.map((sk) => (
                                    <span key={sk} className="text-[10px] px-1.5 py-0.5 bg-[#F3EAE4] border border-[#E9DCD5] text-[#55514D] rounded-full">
                                      {sk}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              {task.assignee_name ? (
                                <div className="flex items-center gap-2">
                                  <Avatar name={task.assignee_name} color={task.assignee_avatar_color} size="w-6 h-6 text-[10px]" />
                                  <div>
                                    <p className="font-medium text-[#242321]">{task.assignee_name}</p>
                                    <p className="text-[10px] text-[#89817B]">{task.assignment_source} · {task.assignee_experience}</p>
                                  </div>
                                </div>
                              ) : (
                                <span className="text-[#B88928] font-medium">Unassigned</span>
                              )}
                            </td>
                            <td className="px-3 py-3"><PriorityBadge priority={task.priority} /></td>
                            <td className="px-3 py-3"><StatusBadge status={task.status} /></td>
                            <td className="px-3 py-3 tabular-nums text-[#55514D] whitespace-nowrap">
                              {task.actual_hours}h / {task.estimated_hours}h
                            </td>
                            <td className={`px-3 py-3 whitespace-nowrap tabular-nums ${task.is_delayed ? 'text-[#C45D4D] font-semibold' : 'text-[#55514D]'}`}>
                              {task.due_date || sprint.end_date}
                            </td>
                            <td className="px-3 py-3">
                              <ProgressBar value={task.completion_pct} showLabel />
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                              {task.explanation && (
                                <button
                                  onClick={() => setSelectedExplanationTask(task)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#DCCDC5] bg-[#FCF8F4] text-[#55514D] hover:bg-[#FDECE4] hover:text-[#E96335] hover:border-[#F27645]/40 text-[11px] font-medium"
                                >
                                  <Info className="w-3 h-3" /> Why?
                                </button>
                              )}
                              <button
                                onClick={() => openTaskHistory(task)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#DCCDC5] bg-[#FCF8F4] text-[#55514D] hover:bg-[#F6EFE9] text-[11px] font-medium"
                              >
                                <History className="w-3 h-3" /> Log
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
            })}

            <SprintPagination
              page={safeSprintPage}
              totalItems={allSprints.length}
              pageSize={SPRINTS_PER_PAGE}
              onPageChange={handleSprintPageChange}
            />
          </div>
        );
      })()}

      {/* Timeline & Delays */}
      {activeTab === 'timeline' && (
        <div className="space-y-5">
          <div className="card p-6">
            <h3 className="text-sm font-bold font-display text-[#242321] mb-4">Project Sprint Timeline</h3>
            <SprintTimelineBar
              sprints={project.sprints}
              projectStart={project.start_date}
              projectDeadline={project.deadline}
            />
          </div>

          <div className="card p-6">
            <h3 className="text-sm font-bold font-display text-[#242321] mb-3">Delayed & Blocked Tasks</h3>
            {delayedCount === 0 && blockedCount === 0 ? (
              <Alert variant="success" title="On Track">
                No tasks are currently delayed or blocked in this project.
              </Alert>
            ) : (
              <div className="space-y-2.5">
                {allTasks
                  .filter((t) => t.is_delayed || t.status === 'BLOCKED')
                  .map((t) => (
                    <div key={t.id} className="border border-[#EFCBC5] bg-[#FAEBE8]/70 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="font-mono font-bold text-[#C45D4D] mr-2">{t.task_code}</span>
                        <span className="font-semibold text-[#242321]">{t.title}</span>
                        <p className="text-[#55514D] mt-0.5">
                          Assignee: {t.assignee_name || 'Unassigned'} · Due: {t.due_date} · Progress: {t.completion_pct}%
                        </p>
                      </div>
                      <StatusBadge status={t.status === 'BLOCKED' ? 'BLOCKED' : 'DELAYED'} />
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Employee Progress */}
      {activeTab === 'team' && (
        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E9DCD5]">
            <h3 className="text-sm font-bold font-display text-[#242321]">Individual Employee Progress</h3>
            <p className="text-xs text-[#89817B]">Task completion, effort logged, and remaining workload on this project.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-3">Employee</th>
                  <th className="px-4 py-3">Experience</th>
                  <th className="px-4 py-3">Completed / Total</th>
                  <th className="px-4 py-3">Hours (Actual / Est.)</th>
                  <th className="px-4 py-3">Delayed</th>
                  <th className="px-5 py-3 w-44">Completion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE4DC]">
                {(project.employeeProgress || []).map((ep) => (
                  <tr key={ep.employee_id} className="hover:bg-[#F6EFE9]/60">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={ep.full_name} color={ep.avatar_color} />
                        <div>
                          <p className="font-semibold text-[#242321]">{ep.full_name}</p>
                          <p className="text-[11px] text-[#89817B]">
                            {ep.employee_code ? `${ep.employee_code} · ` : ''}{ep.title}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5"><Badge value={ep.experience_level} /></td>
                    <td className="px-4 py-3.5 font-semibold tabular-nums text-[#242321]">
                      {ep.completed_tasks} / {ep.total_tasks}
                    </td>
                    <td className="px-4 py-3.5 tabular-nums text-[#55514D]">
                      {ep.actual_hours}h / {ep.assigned_hours}h
                    </td>
                    <td className="px-4 py-3.5 tabular-nums">
                      {ep.delayed_tasks > 0 ? (
                        <span className="text-[#C45D4D] font-bold">{ep.delayed_tasks}</span>
                      ) : (
                        <span className="text-[#4F855A] font-semibold">0</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5"><ProgressBar value={ep.completion_pct} showLabel /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* AI Analysis & Abstract */}
      {activeTab === 'analysis' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold font-display text-[#242321] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#F27645]" /> Project Abstract
              </h3>
              {project.ai_provider_used && (
                <span className="text-[10px] font-mono px-2.5 py-0.5 bg-[#FDECE4] text-[#E96335] rounded-full border border-[#FAD5C5]">
                  {project.ai_provider_used}
                </span>
              )}
            </div>
            <p className="text-xs text-[#55514D] whitespace-pre-wrap leading-relaxed bg-[#F6EFE9] rounded-2xl p-4 border border-[#E9DCD5]">
              {project.abstract?.raw_text || 'No abstract recorded.'}
            </p>
            {project.abstract?.source_filename && (
              <p className="text-[11px] text-[#89817B]">
                Source file: <span className="font-semibold text-[#242321]">{project.abstract.source_filename}</span> ({project.abstract.file_type})
              </p>
            )}
          </div>

          <div className="card p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold font-display text-[#242321] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#F27645]" /> Structured AI Analysis
            </h3>
            {project.abstract?.ai_analysis?.objectives?.length > 0 && (
              <div>
                <p className="font-semibold text-[#242321] mb-1">Objectives</p>
                <ul className="list-disc pl-4 space-y-1 text-[#55514D]">
                  {project.abstract.ai_analysis.objectives.map((o, i) => <li key={i}>{o}</li>)}
                </ul>
              </div>
            )}
            {project.abstract?.ai_analysis?.functional_requirements?.length > 0 && (
              <div>
                <p className="font-semibold text-[#242321] mb-1">Functional Requirements</p>
                <ul className="list-disc pl-4 space-y-1 text-[#55514D]">
                  {project.abstract.ai_analysis.functional_requirements.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
            )}
            {project.abstract?.ai_analysis?.technical_requirements?.length > 0 && (
              <div>
                <p className="font-semibold text-[#242321] mb-1">Technical Requirements</p>
                <ul className="list-disc pl-4 space-y-1 text-[#55514D]">
                  {project.abstract.ai_analysis.technical_requirements.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
            )}
            {project.abstract?.ai_analysis?.potential_risks?.length > 0 && (
              <div>
                <p className="font-semibold text-[#242321] mb-1.5">Potential Risks</p>
                <div className="space-y-1.5">
                  {project.abstract.ai_analysis.potential_risks.map((rk, i) => (
                    <div key={i} className="p-3 rounded-2xl bg-[#FBF3E1] border border-[#F0DCB0]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#242321]">{rk.risk}</span>
                        <Badge value={rk.severity || 'MEDIUM'} />
                      </div>
                      <p className="text-[#6E4F12] mt-0.5">Mitigation: {rk.mitigation}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Activity */}
      {activeTab === 'activity' && (
        <div className="card p-5">
          <h3 className="text-sm font-bold font-display text-[#242321] mb-4">Project Activity History</h3>
          <div className="space-y-3">
            {(project.activity || []).length === 0 ? (
              <p className="text-xs text-[#89817B]">No activity recorded yet.</p>
            ) : (
              project.activity.map((item) => (
                <div key={item.id} className="flex items-start gap-3 text-xs pb-3 border-b border-[#EFE4DC] last:border-0">
                  <div className="w-2 h-2 rounded-full bg-[#F27645] mt-1.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[#242321] font-medium">{item.summary}</p>
                    <p className="text-[11px] text-[#89817B] mt-0.5">
                      {item.actor_name} ({item.actor_role?.replace('_', ' ')}) · {item.created_at}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Allocation Explanation Modal */}
      <Modal
        open={Boolean(selectedExplanationTask)}
        onClose={() => setSelectedExplanationTask(null)}
        title={`Allocation Explanation — ${selectedExplanationTask?.task_code}`}
        subtitle={selectedExplanationTask?.title}
      >
        {selectedExplanationTask?.explanation && (
          <div className="space-y-4 text-xs">
            <Alert variant="info" title={`Selected: ${selectedExplanationTask.assignee_name || 'Unassigned'}`}>
              {selectedExplanationTask.explanation.selection_reason}
            </Alert>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                ['Composite Score', `${selectedExplanationTask.explanation.match_score} / 100`],
                ['Skill Match', `${selectedExplanationTask.explanation.skill_score} / 45`],
                ['Experience Fit', `${selectedExplanationTask.explanation.experience_score} / 20`],
                ['Workload Before', `${selectedExplanationTask.explanation.workload_before}h`],
                ['Workload After', `${selectedExplanationTask.explanation.workload_after}h`],
                ['Remaining Cap.', `${selectedExplanationTask.explanation.remaining_capacity}h / ${selectedExplanationTask.explanation.max_capacity}h`],
              ].map(([k, v]) => (
                <div key={k} className="p-3 rounded-2xl bg-[#F6EFE9] border border-[#E9DCD5]">
                  <p className="text-[10px] uppercase font-semibold text-[#89817B]">{k}</p>
                  <p className="text-sm font-bold font-display text-[#242321] mt-0.5 tabular-nums">{v}</p>
                </div>
              ))}
            </div>

            {selectedExplanationTask.explanation.matched_skills?.length > 0 && (
              <div>
                <p className="font-semibold text-[#242321] mb-1.5">Matched Skills</p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedExplanationTask.explanation.matched_skills.map((sk) => (
                    <span key={sk} className="px-2.5 py-0.5 rounded-full bg-[#ECF4EE] text-[#4F855A] border border-[#CEE3D3] font-medium">
                      {sk}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {selectedExplanationTask.explanation.alternatives?.length > 0 && (
              <div>
                <p className="font-semibold text-[#242321] mb-1.5">Why Other Employees Were Not Preferred</p>
                <div className="space-y-1.5">
                  {selectedExplanationTask.explanation.alternatives.map((alt, i) => (
                    <div key={i} className="p-3 rounded-2xl bg-[#F6EFE9] border border-[#E9DCD5] flex justify-between gap-3">
                      <div>
                        <p className="font-semibold text-[#242321]">{alt.full_name}</p>
                        <p className="text-[#55514D]">{alt.reason}</p>
                      </div>
                      <span className="font-mono font-semibold text-[#89817B] shrink-0">{alt.score}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Task Daily Progress History Modal */}
      <Modal
        open={Boolean(taskHistoryModal)}
        onClose={() => setTaskHistoryModal(null)}
        title={`Daily Progress History — ${taskHistoryModal?.task?.task_code}`}
        subtitle={taskHistoryModal?.task?.title}
      >
        {(taskHistoryModal?.updates || []).length === 0 ? (
          <p className="text-xs text-[#89817B] py-6 text-center">No daily progress updates submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {taskHistoryModal.updates.map((u) => (
              <div key={u.id} className="border border-[#E9DCD5] bg-white/70 rounded-2xl p-4 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#242321]">{u.update_date} · {u.employee_name}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[#55514D]">{u.hours_spent}h spent</span>
                    <StatusBadge status={u.status} />
                    <span className="font-bold text-[#E96335]">{u.completion_pct}%</span>
                  </div>
                </div>
                <p className="text-[#55514D]"><span className="font-semibold text-[#242321]">Completed:</span> {u.work_completed}</p>
                {u.remaining_work && (
                  <p className="text-[#55514D]"><span className="font-semibold text-[#242321]">Remaining:</span> {u.remaining_work}</p>
                )}
                {u.blockers && (
                  <p className="text-[#C45D4D]"><span className="font-semibold">Blockers:</span> {u.blockers}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>
      {/* Employee Update Password & Email Dispatch Modal (Team Leader) */}
      <Modal
        open={passModalOpen}
        onClose={() => setPassModalOpen(false)}
        title={`Product ID & Password Email — ${project.code}`}
      >
        <div className="space-y-4">
          <p className="text-xs text-[#55514D] leading-relaxed">
            Employees assigned to tasks or sprints automatically receive Product ID <strong className="font-mono">{project.code}</strong> and this Product Password by email so only real employees can access details and submit updates.
          </p>

          {passError && (
            <Alert variant="error" onClose={() => setPassError('')}>{passError}</Alert>
          )}
          {passNotice && (
            <Alert variant="info" onClose={() => setPassNotice('')}>{passNotice}</Alert>
          )}

          {savedAccessPass && (
            <div className="rounded-2xl bg-[#ECF4EE] border border-[#CEE3D3] p-4 flex items-center justify-between gap-3">
              <div className="text-xs text-[#2D5535]">
                <p className="font-bold">Updated password saved &amp; dispatched:</p>
                <p className="font-mono text-sm mt-1">
                  ID: <strong>{project.code}</strong> · Pass: <strong>{savedAccessPass}</strong>
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary text-xs py-1.5"
                onClick={() => navigator.clipboard?.writeText(`Product ID: ${project.code}\nProduct Password: ${savedAccessPass}`)}
              >
                <Copy className="w-3.5 h-3.5" />
                Copy
              </button>
            </div>
          )}

          <div className="rounded-2xl bg-[#F6EFE9] border border-[#E9DCD5] p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-[#242321] font-medium">
              <Mail className="w-4 h-4 text-[#F27645]" />
              <span>Resend current credentials to all assigned employees</span>
            </div>
            <button
              type="button"
              disabled={sendingCreds}
              className="btn-secondary text-xs py-1.5"
              onClick={handleResendCredentials}
            >
              {sendingCreds ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send Emails
            </button>
          </div>

          <form onSubmit={(e) => handleSaveAccessPassword(e, false)} className="space-y-3">
            <div>
              <label className="label">Set New Product Password (min 4 chars)</label>
              <input
                type="text"
                className="input font-mono text-xs"
                placeholder="e.g. TeamPass@2026"
                value={newAccessPass}
                onChange={(e) => setNewAccessPass(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={savingPass}
                className="btn-secondary text-xs"
                onClick={() => handleSaveAccessPassword(null, true)}
              >
                {savingPass ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                Auto-Generate &amp; Email
              </button>
              <button
                type="submit"
                disabled={savingPass || newAccessPass.trim().length < 4}
                className="btn-primary text-xs"
              >
                {savingPass ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Save & Email Team'}
              </button>
            </div>
          </form>

          {emailLogs.length > 0 && (
            <div className="pt-3 border-t border-[#E9DCD5] space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#89817B]">
                Recent Credential Emails (Passwords Masked)
              </p>
              <div className="max-h-40 overflow-y-auto divide-y divide-[#EFE4DC] border border-[#E9DCD5] rounded-xl bg-white/70">
                {emailLogs.map((log) => (
                  <div key={log.id} className="px-3 py-2 text-[11px] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#242321] truncate">{log.recipient_email}</p>
                      <p className="text-[10px] text-[#89817B] truncate">
                        {log.email_type.replace(/_/g, ' ')} · {String(log.created_at || '').slice(0, 16).replace('T', ' ')}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        log.delivery_status === 'SENT'
                          ? 'bg-[#ECF4EE] text-[#4F855A]'
                          : log.delivery_status === 'FAILED'
                          ? 'bg-[#FAEBE8] text-[#C45D4D]'
                          : 'bg-[#FBF3E1] text-[#845E14]'
                      }`}
                    >
                      {log.delivery_status === 'QUEUED_NO_SMTP' ? 'LOGGED' : log.delivery_status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
