import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Users,
  Sparkles,
  Zap,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import Layout from '../components/Layout';
import {
  StatusBadge,
  ProgressBar,
  WorkloadBar,
  Avatar,
  Badge,
  LoadingSkeleton,
  Alert,
  EmptyState,
} from '../components/ui';
import { ProgressGauge, StatusDonutChart, WorkloadChart } from '../components/charts';
import ProjectDetailView from '../components/ProjectDetailView';
import { api } from '../api/client';
import { useSync } from '../context/SyncContext';

export default function TeamLeadProjectDetailsPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { subscribe, pushToast } = useSync();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [errorStatus, setErrorStatus] = useState(0);

  const loadProject = useCallback(async () => {
    try {
      const res = await api.get(`/api/projects/${projectId}`);
      setProject(res.project);
      setError('');
      setErrorStatus(0);
    } catch (err) {
      setError(err.message || 'Could not load project details.');
      setErrorStatus(err.status || 0);
      setProject(null);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    setLoading(true);
    loadProject();
  }, [loadProject]);

  useEffect(() => {
    return subscribe((msg) => {
      if (Number(msg.payload?.projectId) !== Number(projectId)) return;
      if (msg.type === 'project:deleted') {
        pushToast('This project was deleted.', 'info');
        navigate('/leader/projects', { replace: true });
        return;
      }
      if (['progress:updated', 'project:approved', 'project:updated', 'assignment:updated'].includes(msg.type)) {
        loadProject();
      }
    });
  }, [subscribe, loadProject, projectId, navigate, pushToast]);

  const currentSprint = project?.current_sprint || null;
  const assignedEmployees = project?.employeeProgress || [];
  const teamPerf = project?.team_performance || {
    overall_completion_pct: Number(project?.completion_pct || 0),
    total_tasks: 0,
    completed_tasks: 0,
    in_progress_tasks: 0,
    pending_tasks: 0,
    blocked_tasks: 0,
    delayed_tasks: 0,
    total_assigned_employees: 0,
  };

  const taskStatusData = useMemo(() => {
    const notStarted = Math.max(
      0,
      teamPerf.total_tasks - teamPerf.completed_tasks - teamPerf.in_progress_tasks - teamPerf.blocked_tasks
    );
    return [
      { name: 'Completed', value: teamPerf.completed_tasks, color: '#78AD83' },
      { name: 'Ongoing', value: teamPerf.in_progress_tasks, color: '#78A6D5' },
      { name: 'Delayed', value: teamPerf.blocked_tasks, color: '#D97868' },
      { name: 'Planning', value: notStarted, color: '#E6B95F' },
    ].filter((d) => d.value > 0);
  }, [teamPerf]);

  const workloadMembers = useMemo(
    () =>
      assignedEmployees.map((ep) => ({
        full_name: ep.full_name,
        current_workload: ep.current_workload ?? ep.assigned_hours,
        max_capacity_hours: ep.max_capacity_hours || 80,
      })),
    [assignedEmployees]
  );

  return (
    <Layout
      title={project ? project.name : 'Project Details'}
      subtitle={
        project
          ? `${project.code} · ${project.team_name} · ${project.start_date} to ${project.deadline}`
          : 'Active project workspace, assigned employees, sprints & team performance'
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {project && ['DRAFT', 'PLANNING'].includes(project.status) && (
            <button
              className="btn-primary text-xs"
              onClick={() => navigate(`/leader/projects/${project.id}/plan`)}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Edit Plan &amp; Allocate
            </button>
          )}
          <button className="btn-secondary text-xs" onClick={() => navigate('/leader')}>
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Dashboard
          </button>
        </div>
      }
    >
      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : error ? (
        <div className="card p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FAEBE8] border border-[#EFCBC5] text-[#C45D4D] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-extrabold font-display text-[#242321]">
              {errorStatus === 403 ? 'Access Restricted' : 'Unable to Open Project'}
            </h3>
            <p className="text-xs text-[#89817B] mt-1 max-w-md mx-auto">{error}</p>
          </div>
          <button className="btn-primary text-xs" onClick={() => navigate('/leader')}>
            <ArrowLeft className="w-3.5 h-3.5" /> Return to Team Dashboard
          </button>
        </div>
      ) : !project ? (
        <Alert variant="error">Project not found.</Alert>
      ) : (
        <div className="space-y-6">
          {/* 1. PROJECT OVERVIEW */}
          <div className="card p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono font-bold text-[#E96335] bg-[#FDECE4] px-2.5 py-0.5 rounded-full border border-[#FAD5C5]">
                    {project.code}
                  </span>
                  <StatusBadge status={project.status} />
                  {project.is_delayed && <StatusBadge status="DELAYED" label="Schedule Risk" />}
                  {project.include_all_org_employees && (
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#ECF4EE] text-[#4F855A] border border-[#CEE3D3] inline-flex items-center gap-1">
                      <Users className="w-3 h-3" /> Org-Wide Allocation
                    </span>
                  )}
                </div>
                <h2 className="text-2xl font-extrabold font-display text-[#242321]">
                  {project.name}
                </h2>
                <p className="text-sm text-[#55514D] leading-relaxed">
                  {project.description || 'No project description provided.'}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[11px] font-semibold text-[#89817B]">Overall Progress</p>
                <p className="text-3xl font-extrabold font-display text-[#242321] tabular-nums">
                  {Math.round(Number(project.completion_pct || 0))}%
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-[#E9DCD5] text-xs">
              <div>
                <p className="text-[#89817B] font-medium flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> Start Date
                </p>
                <p className="font-bold text-[#242321] mt-1 tabular-nums">{project.start_date}</p>
              </div>
              <div>
                <p className="text-[#89817B] font-medium flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-[#F27645]" /> End Date / Deadline
                </p>
                <p className={`font-bold mt-1 tabular-nums ${project.is_delayed ? 'text-[#C45D4D]' : 'text-[#242321]'}`}>
                  {project.deadline}
                </p>
              </div>
              <div>
                <p className="text-[#89817B] font-medium flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" /> Assigned Employees
                </p>
                <p className="font-bold text-[#242321] mt-1 tabular-nums">{assignedEmployees.length}</p>
              </div>
              <div>
                <p className="text-[#89817B] font-medium flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-[#78A6D5]" /> Team
                </p>
                <p className="font-bold text-[#242321] mt-1 truncate">{project.team_name}</p>
              </div>
            </div>

            <ProgressBar value={project.completion_pct} height="h-2.5" showLabel />
          </div>

          {/* 2. SPRINT INFORMATION & 4. TEAM PERFORMANCE */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Current Sprint Card */}
            <div className="lg:col-span-5 card p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[15px] font-bold font-display text-[#242321] flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#F27645]" />
                    Current Sprint
                  </h3>
                  {currentSprint && <StatusBadge status={currentSprint.status} />}
                </div>

                {!currentSprint ? (
                  <EmptyState
                    icon={Clock}
                    title="No sprints generated yet"
                    description="Open the AI Planning Studio to create sprints."
                  />
                ) : (
                  <>
                    <div className="rounded-2xl bg-[#F6EFE9] border border-[#E9DCD5] p-4 space-y-2">
                      <p className="text-[11px] font-mono font-bold text-[#E96335]">
                        Sprint {currentSprint.sprint_number} of {project.sprints?.length || 1}
                      </p>
                      <p className="text-base font-extrabold font-display text-[#242321]">
                        {currentSprint.name}
                      </p>
                      <p className="text-xs text-[#55514D] leading-relaxed">
                        {currentSprint.objective}
                      </p>
                      <div className="pt-2 flex flex-wrap gap-3 text-[11px] text-[#89817B] font-medium">
                        <span>Start: <strong className="text-[#242321]">{currentSprint.start_date}</strong></span>
                        <span>End: <strong className="text-[#242321]">{currentSprint.end_date}</strong></span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 text-center">
                      <div className="p-3 rounded-2xl bg-[#ECF4EE] border border-[#CEE3D3]">
                        <p className="text-lg font-extrabold font-display text-[#4F855A] tabular-nums">
                          {currentSprint.task_counts?.completed ?? 0}
                        </p>
                        <p className="text-[10px] font-bold text-[#4F855A] uppercase">Completed</p>
                      </div>
                      <div className="p-3 rounded-2xl bg-[#EBF2F9] border border-[#CFE0F0]">
                        <p className="text-lg font-extrabold font-display text-[#4A78A8] tabular-nums">
                          {currentSprint.task_counts?.in_progress ?? 0}
                        </p>
                        <p className="text-[10px] font-bold text-[#4A78A8] uppercase">In Progress</p>
                      </div>
                      <div className="p-3 rounded-2xl bg-[#FBF3E1] border border-[#F0DCB0]">
                        <p className="text-lg font-extrabold font-display text-[#A97B1E] tabular-nums">
                          {currentSprint.task_counts?.pending ?? 0}
                        </p>
                        <p className="text-[10px] font-bold text-[#A97B1E] uppercase">Pending</p>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {currentSprint && (
                <div>
                  <p className="text-[11px] font-semibold text-[#89817B] mb-1">Sprint Completion</p>
                  <ProgressBar value={currentSprint.completion_pct} showLabel />
                </div>
              )}
            </div>

            {/* Overall Team Performance Gauge */}
            <div className="lg:col-span-3 card p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-[15px] font-bold font-display text-[#242321] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#78AD83]" />
                  Team Performance
                </h3>
                <p className="text-xs text-[#89817B] mt-0.5">
                  Task completion across this project
                </p>
              </div>
              <ProgressGauge
                completionPct={teamPerf.overall_completion_pct}
                total={teamPerf.total_tasks}
                completed={teamPerf.completed_tasks}
                delayed={teamPerf.delayed_tasks}
                ongoing={teamPerf.in_progress_tasks}
                planning={Math.max(
                  0,
                  teamPerf.total_tasks - teamPerf.completed_tasks - teamPerf.in_progress_tasks - teamPerf.delayed_tasks
                )}
                caption="Done"
              />
            </div>

            {/* Completed vs Pending Tasks Breakdown */}
            <div className="lg:col-span-4 card p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-[15px] font-bold font-display text-[#242321]">
                  Completed vs Pending
                </h3>
                <p className="text-xs text-[#89817B] mt-0.5">
                  {teamPerf.completed_tasks} completed · {teamPerf.pending_tasks} pending · {teamPerf.delayed_tasks} delayed
                </p>
              </div>
              <StatusDonutChart data={taskStatusData} />
            </div>
          </div>

          {/* 3. ASSIGNED EMPLOYEES & WORKLOAD DISTRIBUTION */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 card overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E9DCD5] flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-bold font-display text-[#242321] flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#F27645]" />
                    Assigned Employees ({assignedEmployees.length})
                  </h3>
                  <p className="text-xs text-[#89817B]">
                    Designation, skills, assigned tasks, live workload, and individual progress
                  </p>
                </div>
              </div>

              {assignedEmployees.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No employees assigned yet"
                  description="Run AI Allocation or assign tasks manually in the planning studio."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="table-head">
                      <tr>
                        <th className="px-5 py-3">Employee</th>
                        <th className="px-4 py-3">Skills</th>
                        <th className="px-4 py-3">Tasks</th>
                        <th className="px-4 py-3 w-40">Current Workload</th>
                        <th className="px-5 py-3 w-36">Progress</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE4DC]">
                      {assignedEmployees.map((ep) => (
                        <tr
                          key={ep.employee_id}
                          onClick={() => navigate(`/leader/members?memberId=${ep.employee_id}`)}
                          className="hover:bg-[#F6EFE9]/80 transition-colors cursor-pointer"
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <Avatar name={ep.full_name} color={ep.avatar_color} size="w-8 h-8 text-[11px]" />
                              <div>
                                <p className="font-semibold text-[#242321]">{ep.full_name}</p>
                                <p className="text-[10px] text-[#89817B]">
                                  <span className="font-mono font-bold text-[#E96335]">
                                    {ep.employee_code || `#${ep.employee_id}`}
                                  </span>{' '}
                                  · {ep.title || 'Employee'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 max-w-[180px]">
                            <div className="flex flex-wrap gap-1">
                              {(ep.skills || []).slice(0, 3).map((sk) => (
                                <span
                                  key={sk.skill_name}
                                  className="px-1.5 py-0.5 rounded-full bg-[#F3EAE4] border border-[#E9DCD5] text-[10px] text-[#55514D]"
                                >
                                  {sk.skill_name}
                                </span>
                              ))}
                              {(ep.skills || []).length > 3 && (
                                <span className="text-[10px] text-[#89817B]">+{ep.skills.length - 3}</span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap tabular-nums">
                            <span className="font-bold text-[#242321]">
                              {ep.completed_tasks}/{ep.total_tasks}
                            </span>
                            <span className="text-[10px] text-[#89817B] block">
                              {ep.in_progress_tasks || 0} active
                              {ep.delayed_tasks > 0 && (
                                <span className="text-[#C45D4D] font-semibold"> · {ep.delayed_tasks} late</span>
                              )}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <WorkloadBar
                              current={ep.current_workload ?? ep.assigned_hours}
                              max={ep.max_capacity_hours || 80}
                            />
                          </td>
                          <td className="px-5 py-3.5">
                            <ProgressBar value={ep.completion_pct} showLabel />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="lg:col-span-4 card p-5">
              <div className="mb-3">
                <h3 className="text-[15px] font-bold font-display text-[#242321]">
                  Workload Distribution
                </h3>
                <p className="text-xs text-[#89817B] mt-0.5">
                  Assigned vs available capacity across project members
                </p>
              </div>
              <WorkloadChart members={workloadMembers} height="h-[260px]" />
            </div>
          </div>

          {/* Full Interactive Sprints, Tasks, Timeline, AI Analysis, Credentials & Activity */}
          <ProjectDetailView
            project={project}
            readOnly={false}
            onOpenWizard={(id) => navigate(`/leader/projects/${id}/plan`)}
          />
        </div>
      )}
    </Layout>
  );
}
