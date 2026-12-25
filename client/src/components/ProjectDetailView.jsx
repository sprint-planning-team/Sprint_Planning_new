import { useState } from 'react';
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
} from 'lucide-react';
import { Avatar, Badge, ProgressBar, Alert, Modal } from './ui';
import { SprintTimelineBar } from './charts';
import { api } from '../api/client';

export default function ProjectDetailView({ project, readOnly = true, onOpenWizard }) {
  const [activeTab, setActiveTab] = useState('sprints');
  const [selectedExplanationTask, setSelectedExplanationTask] = useState(null);
  const [taskHistoryModal, setTaskHistoryModal] = useState(null);
  const [expandedSprints, setExpandedSprints] = useState(() =>
    new Set((project?.sprints || []).map((s) => s.id))
  );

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
              <span className="text-xs font-mono font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded border border-brand-200">
                {project.code}
              </span>
              <Badge value={project.status} />
              {project.is_delayed && <Badge value="DELAYED" label="Schedule Risk" />}
              {readOnly && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                  Read-Only View
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-900">{project.name}</h2>
            <p className="text-sm text-slate-600 max-w-3xl">{project.description}</p>
          </div>
          {!readOnly && ['DRAFT', 'PLANNING'].includes(project.status) && onOpenWizard && (
            <button className="btn-primary" onClick={() => onOpenWizard(project.id)}>
              <Sparkles className="w-4 h-4" />
              Edit Plan & Allocate
            </button>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4 pt-5 border-t border-slate-100 text-xs">
          <div>
            <p className="text-slate-500 font-medium flex items-center gap-1">
              <Users className="w-3.5 h-3.5" /> Assigned Team
            </p>
            <p className="font-semibold text-slate-900 mt-1">{project.team_name}</p>
            {project.leader_name && <p className="text-slate-500 text-[11px]">Lead: {project.leader_name}</p>}
          </div>
          <div>
            <p className="text-slate-500 font-medium flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" /> Start → Deadline
            </p>
            <p className="font-semibold text-slate-900 mt-1">{project.start_date}</p>
            <p className="text-slate-500 text-[11px]">Due {project.deadline}</p>
          </div>
          <div>
            <p className="text-slate-500 font-medium">Completion</p>
            <p className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">{project.completion_pct}%</p>
          </div>
          <div>
            <p className="text-slate-500 font-medium flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Tasks Done
            </p>
            <p className="text-lg font-bold text-emerald-600 mt-0.5 tabular-nums">
              {completedCount} <span className="text-xs font-normal text-slate-400">/ {allTasks.length}</span>
            </p>
          </div>
          <div>
            <p className="text-slate-500 font-medium flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-blue-500" /> Pending
            </p>
            <p className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">{pendingCount}</p>
          </div>
          <div>
            <p className="text-slate-500 font-medium flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-red-500" /> Delayed / Blocked
            </p>
            <p className="text-lg font-bold text-red-600 mt-0.5 tabular-nums">
              {delayedCount} <span className="text-xs font-normal text-slate-400">/ {blockedCount}</span>
            </p>
          </div>
        </div>

        <div className="mt-4">
          <ProgressBar value={project.completion_pct} height="h-2.5" showLabel />
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="border-b border-slate-200 flex gap-1 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
              activeTab === tab.id
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB: Sprints & Tasks */}
      {activeTab === 'sprints' && (
        <div className="space-y-4">
          {(project.sprints || []).map((sprint) => {
            const isOpen = expandedSprints.has(sprint.id);
            return (
              <div key={sprint.id} className="card overflow-hidden">
                <button
                  onClick={() => toggleSprint(sprint.id)}
                  className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-500">Sprint {sprint.sprint_number}</span>
                      <h3 className="text-sm font-bold text-slate-900">{sprint.name}</h3>
                      <Badge value={sprint.status} />
                      {sprint.is_delayed && <Badge value="DELAYED" label="Delayed" />}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{sprint.objective}</p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {sprint.start_date} → {sprint.end_date} ({sprint.duration_days} days) · {sprint.tasks?.length || 0} tasks
                    </p>
                  </div>
                  <div className="flex items-center gap-4 w-48 shrink-0">
                    <ProgressBar value={sprint.completion_pct} showLabel />
                    {isOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-slate-100 overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">Task</th>
                          <th className="px-3 py-2.5 font-semibold">Assignee</th>
                          <th className="px-3 py-2.5 font-semibold">Priority</th>
                          <th className="px-3 py-2.5 font-semibold">Status</th>
                          <th className="px-3 py-2.5 font-semibold">Effort</th>
                          <th className="px-3 py-2.5 font-semibold">Due</th>
                          <th className="px-3 py-2.5 font-semibold w-36">Progress</th>
                          <th className="px-3 py-2.5 font-semibold text-right">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {(sprint.tasks || []).map((task) => (
                          <tr key={task.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 max-w-xs">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[11px] font-bold text-slate-500">{task.task_code}</span>
                                {task.is_delayed && (
                                  <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" title="Delayed" />
                                )}
                              </div>
                              <p className="font-semibold text-slate-900 mt-0.5">{task.title}</p>
                              {task.required_skills?.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {task.required_skills.map((sk) => (
                                    <span key={sk} className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded">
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
                                    <p className="font-medium text-slate-800">{task.assignee_name}</p>
                                    <p className="text-[10px] text-slate-400">{task.assignment_source} · {task.assignee_experience}</p>
                                  </div>
                                </div>
                              ) : (
                                <span className="text-amber-600 font-medium">Unassigned</span>
                              )}
                            </td>
                            <td className="px-3 py-3"><Badge value={task.priority} /></td>
                            <td className="px-3 py-3"><Badge value={task.status} /></td>
                            <td className="px-3 py-3 tabular-nums text-slate-700 whitespace-nowrap">
                              {task.actual_hours}h / {task.estimated_hours}h
                            </td>
                            <td className={`px-3 py-3 whitespace-nowrap tabular-nums ${task.is_delayed ? 'text-red-600 font-semibold' : 'text-slate-600'}`}>
                              {task.due_date || sprint.end_date}
                            </td>
                            <td className="px-3 py-3">
                              <ProgressBar value={task.completion_pct} showLabel />
                            </td>
                            <td className="px-3 py-3 text-right whitespace-nowrap space-x-1">
                              {task.explanation && (
                                <button
                                  onClick={() => setSelectedExplanationTask(task)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-slate-600 hover:bg-brand-50 hover:text-brand-700 hover:border-brand-200 text-[11px] font-medium"
                                  title="View AI allocation explanation"
                                >
                                  <Info className="w-3 h-3" /> Why?
                                </button>
                              )}
                              <button
                                onClick={() => openTaskHistory(task)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 text-[11px] font-medium"
                                title="View daily progress history"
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
        </div>
      )}

      {/* TAB: Timeline & Delays */}
      {activeTab === 'timeline' && (
        <div className="space-y-5">
          <div className="card p-6">
            <h3 className="text-sm font-bold text-slate-900 mb-4">Project Sprint Timeline</h3>
            <SprintTimelineBar
              sprints={project.sprints}
              projectStart={project.start_date}
              projectDeadline={project.deadline}
            />
          </div>

          <div className="card p-6">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Delayed & Blocked Tasks</h3>
            {delayedCount === 0 && blockedCount === 0 ? (
              <Alert variant="success" title="On Track">
                No tasks are currently delayed or blocked in this project.
              </Alert>
            ) : (
              <div className="space-y-2">
                {allTasks
                  .filter((t) => t.is_delayed || t.status === 'BLOCKED')
                  .map((t) => (
                    <div key={t.id} className="border border-red-200 bg-red-50/60 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="font-mono font-bold text-red-700 mr-2">{t.task_code}</span>
                        <span className="font-semibold text-slate-900">{t.title}</span>
                        <p className="text-slate-600 mt-0.5">
                          Assignee: {t.assignee_name || 'Unassigned'} · Due: {t.due_date} · Progress: {t.completion_pct}%
                        </p>
                      </div>
                      <Badge value={t.status === 'BLOCKED' ? 'BLOCKED' : 'DELAYED'} />
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: Employee Progress */}
      {activeTab === 'team' && (
        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">Individual Employee Progress</h3>
            <p className="text-xs text-slate-500">Task completion, effort logged, and remaining workload on this project.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Employee</th>
                  <th className="px-4 py-3 font-semibold">Experience</th>
                  <th className="px-4 py-3 font-semibold">Completed / Total</th>
                  <th className="px-4 py-3 font-semibold">Hours (Actual / Est.)</th>
                  <th className="px-4 py-3 font-semibold">Delayed</th>
                  <th className="px-5 py-3 font-semibold w-44">Completion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(project.employeeProgress || []).map((ep) => (
                  <tr key={ep.employee_id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={ep.full_name} color={ep.avatar_color} />
                        <div>
                          <p className="font-semibold text-slate-900">{ep.full_name}</p>
                          <p className="text-[11px] text-slate-500">{ep.title}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><Badge value={ep.experience_level} /></td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      {ep.completed_tasks} / {ep.total_tasks}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">
                      {ep.actual_hours}h / {ep.assigned_hours}h
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {ep.delayed_tasks > 0 ? (
                        <span className="text-red-600 font-bold">{ep.delayed_tasks}</span>
                      ) : (
                        <span className="text-emerald-600">0</span>
                      )}
                    </td>
                    <td className="px-5 py-3"><ProgressBar value={ep.completion_pct} showLabel /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: AI Analysis & Abstract */}
      {activeTab === 'analysis' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-brand-600" /> Project Abstract
              </h3>
              {project.ai_provider_used && (
                <span className="text-[10px] font-mono px-2 py-0.5 bg-brand-50 text-brand-700 rounded border border-brand-200">
                  {project.ai_provider_used}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 whitespace-pre-wrap leading-relaxed bg-slate-50 rounded-lg p-4 border border-slate-100">
              {project.abstract?.raw_text || 'No abstract recorded.'}
            </p>
            {project.abstract?.source_filename && (
              <p className="text-[11px] text-slate-500">
                Source file: <span className="font-semibold">{project.abstract.source_filename}</span> ({project.abstract.file_type})
              </p>
            )}
          </div>

          <div className="card p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-brand-600" /> Structured AI Analysis
            </h3>
            {project.abstract?.ai_analysis?.objectives?.length > 0 && (
              <div>
                <p className="font-semibold text-slate-800 mb-1">Objectives</p>
                <ul className="list-disc pl-4 space-y-1 text-slate-600">
                  {project.abstract.ai_analysis.objectives.map((o, i) => <li key={i}>{o}</li>)}
                </ul>
              </div>
            )}
            {project.abstract?.ai_analysis?.functional_requirements?.length > 0 && (
              <div>
                <p className="font-semibold text-slate-800 mb-1">Functional Requirements</p>
                <ul className="list-disc pl-4 space-y-1 text-slate-600">
                  {project.abstract.ai_analysis.functional_requirements.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
            )}
            {project.abstract?.ai_analysis?.technical_requirements?.length > 0 && (
              <div>
                <p className="font-semibold text-slate-800 mb-1">Technical Requirements</p>
                <ul className="list-disc pl-4 space-y-1 text-slate-600">
                  {project.abstract.ai_analysis.technical_requirements.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
            )}
            {project.abstract?.ai_analysis?.potential_risks?.length > 0 && (
              <div>
                <p className="font-semibold text-slate-800 mb-1">Potential Risks</p>
                <div className="space-y-1.5">
                  {project.abstract.ai_analysis.potential_risks.map((rk, i) => (
                    <div key={i} className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200/70">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{rk.risk}</span>
                        <Badge value={rk.severity || 'MEDIUM'} />
                      </div>
                      <p className="text-slate-600 mt-0.5">Mitigation: {rk.mitigation}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: Activity */}
      {activeTab === 'activity' && (
        <div className="card p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-4">Project Activity History</h3>
          <div className="space-y-3">
            {(project.activity || []).length === 0 ? (
              <p className="text-xs text-slate-400">No activity recorded yet.</p>
            ) : (
              project.activity.map((item) => (
                <div key={item.id} className="flex items-start gap-3 text-xs pb-3 border-b border-slate-100 last:border-0">
                  <div className="w-2 h-2 rounded-full bg-brand-500 mt-1.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-800 font-medium">{item.summary}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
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
                <div key={k} className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
                  <p className="text-[10px] uppercase font-semibold text-slate-500">{k}</p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5 tabular-nums">{v}</p>
                </div>
              ))}
            </div>

            {selectedExplanationTask.explanation.matched_skills?.length > 0 && (
              <div>
                <p className="font-semibold text-slate-800 mb-1.5">Matched Skills</p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedExplanationTask.explanation.matched_skills.map((sk) => (
                    <span key={sk} className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                      {sk}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {selectedExplanationTask.explanation.alternatives?.length > 0 && (
              <div>
                <p className="font-semibold text-slate-800 mb-1.5">Why Other Employees Were Not Preferred</p>
                <div className="space-y-1.5">
                  {selectedExplanationTask.explanation.alternatives.map((alt, i) => (
                    <div key={i} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-800">{alt.full_name}</p>
                        <p className="text-slate-600">{alt.reason}</p>
                      </div>
                      <span className="font-mono font-semibold text-slate-500 shrink-0">{alt.score}</span>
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
          <p className="text-xs text-slate-500 py-6 text-center">No daily progress updates submitted for this task yet.</p>
        ) : (
          <div className="space-y-3">
            {taskHistoryModal.updates.map((u) => (
              <div key={u.id} className="border border-slate-200 rounded-lg p-3.5 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{u.update_date} · {u.employee_name}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-600">{u.hours_spent}h spent</span>
                    <Badge value={u.status} />
                    <span className="font-bold text-brand-700">{u.completion_pct}%</span>
                  </div>
                </div>
                <p className="text-slate-700"><span className="font-semibold">Completed:</span> {u.work_completed}</p>
                {u.remaining_work && (
                  <p className="text-slate-600"><span className="font-semibold">Remaining:</span> {u.remaining_work}</p>
                )}
                {u.blockers && (
                  <p className="text-red-600"><span className="font-semibold">Blockers:</span> {u.blockers}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
