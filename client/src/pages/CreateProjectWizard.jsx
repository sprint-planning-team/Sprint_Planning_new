import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Sparkles,
  Upload,
  FileText,
  ArrowLeft,
  ArrowRight,
  Plus,
  Trash2,
  Cpu,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Save,
  ShieldCheck,
  Users,
  KeyRound,
  Copy,
} from 'lucide-react';
import Layout from '../components/Layout';
import {
  Badge,
  StatusBadge,
  PriorityBadge,
  Alert,
  Spinner,
  WorkloadBar,
  ConfirmationDialog,
  SprintPagination,
} from '../components/ui';
import { api } from '../api/client';
import { useSync } from '../context/SyncContext';

function AutoTextarea({ value, className = '', ...props }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  useEffect(() => {
    const onResize = () => {
      const el = ref.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      className={`${className} resize-none overflow-hidden leading-relaxed`}
      {...props}
    />
  );
}

function defaultDate(offsetDays) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export default function CreateProjectWizard() {
  const { projectId: routeProjectId } = useParams();
  const navigate = useNavigate();
  const { pushToast } = useSync();

  const [step, setStep] = useState(routeProjectId ? 2 : 1);
  const [teams, setTeams] = useState([]);
  const [orgEmployees, setOrgEmployees] = useState([]);
  const [aiStatus, setAiStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [aiMeta, setAiMeta] = useState(null);
  const [createdPassword, setCreatedPassword] = useState('');
  const [approveConfirmOpen, setApproveConfirmOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  // Step 1 form
  const [form, setForm] = useState({
    name: '',
    description: '',
    teamId: '',
    startDate: defaultDate(0),
    deadline: defaultDate(45),
    targetSprints: '',
    accessPassword: '',
    includeAllOrgEmployees: false,
    abstractText: '',
  });
  const [abstractFile, setAbstractFile] = useState(null);

  // Step 2 & 3 project state
  const [project, setProject] = useState(null);
  const [editableSprints, setEditableSprints] = useState([]);
  const [sprintPage, setSprintPage] = useState(1);
  const SPRINTS_PER_PAGE = 2;
  const [planDirty, setPlanDirty] = useState(false);
  const [validation, setValidation] = useState(null);

  const loadInitial = useCallback(async () => {
    try {
      const [tRes, orgEmpRes, aiRes] = await Promise.all([
        api.get('/api/teams'),
        api.get('/api/teams/org-employees').catch(() => ({ employees: [], count: 0 })),
        api.get('/api/ai/status'),
      ]);
      setTeams(tRes.teams || []);
      setOrgEmployees(orgEmpRes.employees || []);
      setAiStatus(aiRes);
      if (tRes.teams?.length > 0) {
        setForm((prev) => ({ ...prev, teamId: prev.teamId || String(tRes.teams[0].id) }));
      }
      if (routeProjectId) {
        const pRes = await api.get(`/api/projects/${routeProjectId}`);
        setProject(pRes.project);
        setEditableSprints(structuredClone(pRes.project.sprints || []));
        setValidation(pRes.project.validation || null);
        setStep(pRes.project.sprints?.some((s) => s.tasks?.some((t) => t.assignee_id)) ? 3 : 2);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [routeProjectId]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  const handleDropFile = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) setAbstractFile(file);
  };

  // STEP 1: Submit Abstract -> AI Analysis & Sprint Generation
  const handleAnalyze = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) return setError('Please enter a project name.');
    if (!form.teamId) return setError('Please select a team.');
    if (!form.abstractText.trim() && !abstractFile) {
      return setError('Please enter a project abstract or upload a PDF/TXT file.');
    }

    setWorking(true);
    try {
      const fd = new FormData();
      fd.append('name', form.name.trim());
      fd.append('description', form.description.trim());
      fd.append('teamId', form.teamId);
      fd.append('startDate', form.startDate);
      fd.append('deadline', form.deadline);
      if (form.targetSprints) fd.append('targetSprints', form.targetSprints);
      if (form.accessPassword.trim()) fd.append('accessPassword', form.accessPassword.trim());
      fd.append('includeAllOrgEmployees', form.includeAllOrgEmployees ? 'true' : 'false');
      fd.append('abstractText', form.abstractText.trim());
      if (abstractFile) fd.append('abstractFile', abstractFile);

      const res = await api.upload('/api/projects', fd);
      setProject(res.project);
      setEditableSprints(structuredClone(res.project.sprints || []));
      setValidation(res.project.validation || null);
      setAiMeta(res.aiMeta);
      setCreatedPassword(res.projectAccessPassword || '');
      setPlanDirty(false);
      setStep(2);
      pushToast(`Generated ${res.project.sprints.length} sprints via ${res.aiMeta?.provider}`, 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  };

  // STEP 2: Editable Sprint Plan Helpers
  const updateSprintField = (sIdx, field, val) => {
    setPlanDirty(true);
    setEditableSprints((prev) => {
      const next = [...prev];
      next[sIdx] = { ...next[sIdx], [field]: val };
      return next;
    });
  };

  const updateTaskField = (sIdx, tIdx, field, val) => {
    setPlanDirty(true);
    setEditableSprints((prev) => {
      const next = [...prev];
      const tasks = [...next[sIdx].tasks];
      tasks[tIdx] = { ...tasks[tIdx], [field]: val };
      next[sIdx] = { ...next[sIdx], tasks };
      return next;
    });
  };

  const addTask = (sIdx) => {
    setPlanDirty(true);
    setEditableSprints((prev) => {
      const next = [...prev];
      const sp = next[sIdx];
      const newNum = sp.tasks.length + 1;
      next[sIdx] = {
        ...sp,
        tasks: [
          ...sp.tasks,
          {
            task_code: `SP${sIdx + 1}-T${newNum}`,
            title: 'New Sprint Task',
            description: '',
            priority: 'MEDIUM',
            complexity: 'MEDIUM',
            required_skills: [],
            dependency_codes: [],
            estimated_hours: 8,
            due_date: sp.end_date,
            deliverable: '',
            acceptance_criteria: '',
          },
        ],
      };
      return next;
    });
  };

  const removeTask = (sIdx, tIdx) => {
    setPlanDirty(true);
    setEditableSprints((prev) => {
      const next = [...prev];
      next[sIdx] = {
        ...next[sIdx],
        tasks: next[sIdx].tasks.filter((_, i) => i !== tIdx),
      };
      return next;
    });
  };

  const addSprint = () => {
    setPlanDirty(true);
    const num = editableSprints.length + 1;
    setEditableSprints((prev) => [
      ...prev,
      {
        sprint_number: num,
        name: `Sprint ${num}`,
        objective: 'Define sprint objective',
        duration_days: 14,
        start_date: project?.start_date || defaultDate(0),
        end_date: project?.deadline || defaultDate(14),
        deliverables: [],
        tasks: [
          {
            task_code: `SP${num}-T1`,
            title: 'Initial sprint deliverable',
            description: '',
            priority: 'MEDIUM',
            complexity: 'MEDIUM',
            required_skills: [],
            dependency_codes: [],
            estimated_hours: 8,
            due_date: project?.deadline || defaultDate(14),
            deliverable: '',
            acceptance_criteria: '',
          },
        ],
      },
    ]);
  };

  const savePlan = async () => {
    if (!project) return;
    setWorking(true);
    setError('');
    try {
      const res = await api.put(`/api/projects/${project.id}/plan`, { sprints: editableSprints });
      setProject(res.project);
      setEditableSprints(structuredClone(res.project.sprints || []));
      setValidation(res.project.validation || null);
      setPlanDirty(false);
      pushToast('Sprint plan saved successfully.', 'success');
      return res.project;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setWorking(false);
    }
  };

  const handleRunAllocation = async () => {
    setError('');
    if (planDirty) {
      const saved = await savePlan();
      if (!saved) return;
    }
    setWorking(true);
    try {
      const res = await api.post(`/api/projects/${project.id}/allocate`);
      setProject(res.project);
      setEditableSprints(structuredClone(res.project.sprints || []));
      setValidation(res.project.validation || null);
      setStep(3);
      const emailNote = res.emailDispatch
        ? res.emailDispatch.smtpConfigured
          ? ` Credentials emailed to ${res.emailDispatch.sent}/${res.emailDispatch.total} employee(s).`
          : ` Credentials logged for ${res.emailDispatch.total} employee(s).`
        : '';
      pushToast(
        `Allocated ${res.allocation.assignments.length} task(s)${
          res.allocation.unassigned.length ? `, ${res.allocation.unassigned.length} unassigned due to capacity` : ''
        }.${emailNote}`,
        res.allocation.unassigned.length ? 'info' : 'success'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  };

  const handleReassign = async (taskId, newEmployeeId) => {
    setError('');
    setWorking(true);
    try {
      const res = await api.put(`/api/projects/${project.id}/assignments/${taskId}`, {
        employee_id: newEmployeeId ? Number(newEmployeeId) : null,
      });
      setProject(res.project);
      setValidation(res.project.validation || null);
      const emailNote = res.emailDispatch
        ? res.emailDispatch.smtpConfigured
          ? ' Product ID & Password emailed.'
          : ' Credential email logged.'
        : '';
      pushToast(`Assignment updated & validated against capacity.${emailNote}`, 'success');
    } catch (err) {
      setError(err.message);
      if (err.data?.validation) setValidation(err.data.validation);
    } finally {
      setWorking(false);
    }
  };

  const handleToggleAllOrgEmployees = async () => {
    if (!project) return;
    const nextVal = !project.include_all_org_employees;
    setError('');
    setWorking(true);
    try {
      const res = await api.put(`/api/projects/${project.id}/member-scope`, {
        includeAllOrgEmployees: nextVal,
      });
      setProject(res.project);
      setValidation(res.project.validation || null);
      pushToast(
        nextVal
          ? `Added all ${res.project.teamMembers?.length || 0} organization employees to this project. Click Re-Run Allocation to assign tasks across everyone.`
          : 'Restricted project pool back to the primary team.',
        'success'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  };

  const handleApprove = async () => {
    setWorking(true);
    setError('');
    try {
      const res = await api.post(`/api/projects/${project.id}/approve`);
      const emailNote = res.emailDispatch?.total
        ? res.emailDispatch.smtpConfigured
          ? ` Product ID & Password emailed to ${res.emailDispatch.sent} employee(s).`
          : ` Credentials logged for ${res.emailDispatch.total} employee(s).`
        : '';
      pushToast(`"${project.name}" is now LIVE and synced to team dashboards!${emailNote}`, 'success');
      setApproveConfirmOpen(false);
      navigate('/leader');
    } catch (err) {
      setError(err.message);
      if (err.data?.validation) setValidation(err.data.validation);
      setApproveConfirmOpen(false);
    } finally {
      setWorking(false);
    }
  };

  const studioStages = [
    { id: 1, label: 'Upload Abstract', target: 1 },
    { id: 2, label: 'AI Analysis', target: 2 },
    { id: 3, label: 'Sprint Plan', target: 2 },
    { id: 4, label: 'Allocation', target: 3 },
    { id: 5, label: 'Review & Launch', target: 3 },
  ];

  const visualActiveStage = step === 1 ? 1 : step === 2 ? 3 : 5;
  const analysis = project?.abstract?.ai_analysis || {};
  const allTasks = project?.sprints?.flatMap((s) => s.tasks || []) || [];

  return (
    <Layout
      title={project ? `Studio: ${project.name}` : 'AI Sprint Planning Studio'}
      subtitle="Upload a project abstract, review AI-generated sprints, balance workload, and launch"
      actions={
        <button className="btn-secondary" onClick={() => navigate('/leader')}>
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>
      }
    >
      {loading ? (
        <Spinner label="Loading teams and AI engine status..." />
      ) : (
        <div className="space-y-6">
          {/* 5-Stage Visual Studio Stepper */}
          <div className="rounded-[22px] bg-[#111111] border border-[#262422] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {studioStages.map((st, idx) => {
                const done = visualActiveStage > st.id || (step === 3 && st.id <= 4);
                const active = visualActiveStage === st.id;
                const clickable = Boolean(project) || st.target === 1;
                return (
                  <div key={st.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!clickable}
                      onClick={() => clickable && setStep(st.target)}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                        active
                          ? 'bg-[#F27645] text-white shadow-pill'
                          : done
                          ? 'bg-[#78AD83]/20 text-[#9DD0A7] border border-[#78AD83]/30'
                          : 'bg-white/5 text-[#89817B]'
                      }`}
                    >
                      {done && !active ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <span className="text-[10px] font-bold">{st.id}</span>
                      )}
                      <span className="hidden md:inline">{st.label}</span>
                    </button>
                    {idx < studioStages.length - 1 && (
                      <div className="w-3 sm:w-5 h-px bg-[#2A2826]" />
                    )}
                  </div>
                );
              })}
            </div>

            {aiStatus && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-[#FCF8F4] text-[11px] font-medium">
                <Cpu className="w-3.5 h-3.5 text-[#F27645]" />
                <span>
                  {aiMeta?.provider ||
                    (aiStatus.activeMode === 'llm'
                      ? `${aiStatus.detectedProvider} LLM`
                      : 'local-nlp-engine (no LLM key)')}
                </span>
              </div>
            )}
          </div>

          {error && <Alert variant="error" onClose={() => setError('')}>{error}</Alert>}
          {createdPassword && project && (
            <div className="rounded-2xl bg-[#ECF4EE] border border-[#CEE3D3] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs text-[#2D5535]">
                <div className="w-9 h-9 rounded-xl bg-white border border-[#CEE3D3] text-[#4F855A] flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-[#242321]">
                    Product Access Credentials — Automatically emailed upon task/sprint assignment
                  </p>
                  <p className="mt-0.5 font-mono">
                    Product ID: <strong>{project.code}</strong> · Password: <strong>{createdPassword}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary text-xs py-1.5"
                onClick={() => {
                  navigator.clipboard?.writeText(`Project ID: ${project.code}\nPassword: ${createdPassword}`);
                  pushToast('Project ID & password copied!', 'success');
                }}
              >
                <Copy className="w-3.5 h-3.5" />
                Copy
              </button>
            </div>
          )}

          {aiMeta?.note && step === 2 && (
            <Alert
              variant={aiMeta.provider === 'local-nlp-engine' ? 'warning' : 'info'}
              title={
                aiMeta.provider === 'local-nlp-engine'
                  ? 'Fallback Used — External LLM Unavailable'
                  : `Generated via ${aiMeta.provider}`
              }
            >
              {aiMeta.note}
            </Alert>
          )}

          {/* STEP 1: Upload Project Abstract */}
          {step === 1 && (
            <form onSubmit={handleAnalyze} className="card p-6 lg:p-8 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="label">Project Name *</label>
                  <input
                    className="input"
                    placeholder="e.g. Smart Inventory & Forecasting Platform"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="label">Assigned Team *</label>
                  <select
                    className="input"
                    value={form.teamId}
                    onChange={(e) => setForm({ ...form, teamId: e.target.value })}
                    required
                  >
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.member_count} employees)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Start Date *</label>
                  <input
                    type="date"
                    className="input"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="label">Project Deadline *</label>
                  <input
                    type="date"
                    className="input"
                    value={form.deadline}
                    onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                    required
                  />
                </div>
              </div>

              {/* Include All Organization Employees Option */}
              <div
                className={`rounded-2xl border p-4 sm:p-5 transition-all ${
                  form.includeAllOrgEmployees
                    ? 'bg-[#ECF4EE]/70 border-[#9CC8A5]'
                    : 'bg-[#F6EFE9]/70 border-[#E9DCD5]'
                }`}
              >
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 rounded border-[#DCCDC5] text-[#F27645] focus:ring-[#F27645] cursor-pointer"
                    checked={form.includeAllOrgEmployees}
                    onChange={(e) =>
                      setForm({ ...form, includeAllOrgEmployees: e.target.checked })
                    }
                  />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#242321] flex items-center gap-2">
                        <Users className="w-4 h-4 text-[#F27645]" />
                        Add all employees of my organization to this project
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white border border-[#E9DCD5] text-[#242321] tabular-nums">
                        {orgEmployees.length} org employee{orgEmployees.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <p className="text-xs text-[#55514D] leading-relaxed">
                      When enabled, the AI planner and allocation engine can assign tasks across <strong>every active employee in your organization</strong> (not just the primary team above). Every assigned employee automatically receives the Product ID &amp; Password via email.
                    </p>
                    {form.includeAllOrgEmployees && orgEmployees.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1.5">
                        {orgEmployees.slice(0, 10).map((emp) => (
                          <span
                            key={emp.id}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-[#CEE3D3] text-[11px] font-medium text-[#2D5535]"
                          >
                            {emp.full_name}
                            {emp.team_names ? (
                              <span className="text-[10px] text-[#6E9B77]">({emp.team_names})</span>
                            ) : null}
                          </span>
                        ))}
                        {orgEmployees.length > 10 && (
                          <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#CEE3D3] text-[11px] font-semibold text-[#4F855A]">
                            +{orgEmployees.length - 10} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                <div className="md:col-span-6">
                  <label className="label">Project Description</label>
                  <input
                    className="input"
                    placeholder="Concise executive summary of project scope"
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="label">Target Sprints</label>
                  <select
                    className="input"
                    value={form.targetSprints}
                    onChange={(e) => setForm({ ...form, targetSprints: e.target.value })}
                  >
                    <option value="">Auto (by timeline)</option>
                    <option value="2">2 Sprints</option>
                    <option value="3">3 Sprints</option>
                    <option value="4">4 Sprints</option>
                    <option value="5">5 Sprints</option>
                    <option value="6">6 Sprints</option>
                  </select>
                </div>
                <div className="md:col-span-3">
                  <label className="label">
                    Update Sheet Password <span className="normal-case font-normal text-[#AAA19A]">(auto if blank)</span>
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#AAA19A] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      className="input pl-9 font-mono text-xs"
                      placeholder="Auto (e.g. SIQ-A3F9)"
                      value={form.accessPassword}
                      onChange={(e) => setForm({ ...form, accessPassword: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2">
                  <label className="label">Project Abstract *</label>
                  <textarea
                    rows={8}
                    className="input resize-y"
                    placeholder="Paste objectives, modules, target stack (React, Node.js, Python, PostgreSQL, AI/LLM...), security/auth needs, reporting dashboards, and QA expectations..."
                    value={form.abstractText}
                    onChange={(e) => setForm({ ...form, abstractText: e.target.value })}
                  />
                </div>

                <div>
                  <label className="label">Upload File (PDF / TXT / MD)</label>
                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDropFile}
                    className={`flex flex-col items-center justify-center h-[196px] border-2 border-dashed rounded-2xl cursor-pointer transition-all p-5 text-center ${
                      dragActive
                        ? 'border-[#F27645] bg-[#FDECE4]/70 scale-[1.01]'
                        : abstractFile
                        ? 'border-[#78AD83] bg-[#ECF4EE]/60'
                        : 'border-[#DCCDC5] bg-[#F6EFE9]/60 hover:border-[#F27645] hover:bg-[#FDECE4]/40'
                    }`}
                  >
                    <input
                      type="file"
                      accept=".pdf,.txt,.md,application/pdf,text/plain"
                      className="hidden"
                      onChange={(e) => setAbstractFile(e.target.files?.[0] || null)}
                    />
                    {abstractFile ? (
                      <>
                        <div className="w-11 h-11 rounded-2xl bg-[#ECF4EE] text-[#4F855A] flex items-center justify-center mb-2">
                          <FileText className="w-5 h-5" />
                        </div>
                        <p className="text-xs font-bold text-[#242321] break-all">{abstractFile.name}</p>
                        <p className="text-[11px] text-[#5A9366] mt-1">
                          {(abstractFile.size / 1024).toFixed(1)} KB · Ready to analyze
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="w-11 h-11 rounded-2xl bg-[#FDECE4] text-[#F27645] flex items-center justify-center mb-2">
                          <Upload className="w-5 h-5" />
                        </div>
                        <p className="text-xs font-bold text-[#242321]">Drop PDF or TXT here</p>
                        <p className="text-[11px] text-[#89817B] mt-1">or click to browse · max 10 MB</p>
                      </>
                    )}
                  </label>
                </div>
              </div>

              {working && (
                <div className="rounded-2xl bg-[#FDECE4] border border-[#FAD5C5] p-4 flex items-center gap-3">
                  <Loader2 className="w-5 h-5 animate-spin text-[#F27645] shrink-0" />
                  <div className="text-xs">
                    <p className="font-bold text-[#242321]">AI Engine is analyzing your project abstract…</p>
                    <p className="text-[#89817B]">Extracting objectives, requirements, modules, risks, and generating sprint schedules.</p>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E9DCD5]">
                <button type="submit" disabled={working} className="btn-primary px-6 py-2.5">
                  {working ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Generating Sprints...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Analyze & Generate Sprint Plan
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* STEP 2: AI Analysis & Editable Sprint Plan */}
          {step === 2 && project && (
            <div className="space-y-6">
              <div className="card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold font-display text-[#242321] flex items-center gap-2">
                    <span className="w-7 h-7 rounded-full bg-[#FDECE4] text-[#F27645] flex items-center justify-center">
                      <Sparkles className="w-4 h-4" />
                    </span>
                    AI Abstract Analysis
                  </h3>
                  <StatusBadge status="ACTIVE" label={project.ai_provider_used || 'AI Engine'} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-2xl bg-[#F6EFE9]/80 border border-[#E9DCD5]">
                    <p className="font-bold text-[#242321] mb-2">Objectives</p>
                    <ul className="list-disc pl-4 space-y-1 text-[#55514D]">
                      {(analysis.objectives || []).map((o, i) => <li key={i}>{o}</li>)}
                    </ul>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F6EFE9]/80 border border-[#E9DCD5]">
                    <p className="font-bold text-[#242321] mb-2">Functional Requirements</p>
                    <ul className="list-disc pl-4 space-y-1 text-[#55514D]">
                      {(analysis.functional_requirements || []).map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F6EFE9]/80 border border-[#E9DCD5]">
                    <p className="font-bold text-[#242321] mb-2">Technical Requirements</p>
                    <ul className="list-disc pl-4 space-y-1 text-[#55514D]">
                      {(analysis.technical_requirements || []).map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F6EFE9]/80 border border-[#E9DCD5]">
                    <p className="font-bold text-[#242321] mb-2">Major Modules</p>
                    <div className="space-y-1.5">
                      {(analysis.major_modules || []).map((m, i) => (
                        <div key={i} className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[#242321]">{m.name}</span>
                          <Badge value={m.complexity || 'MEDIUM'} />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F6EFE9]/80 border border-[#E9DCD5]">
                    <p className="font-bold text-[#242321] mb-2">Dependencies & Phases</p>
                    <ul className="list-disc pl-4 space-y-1 text-[#55514D]">
                      {(analysis.dependencies || []).map((d, i) => <li key={i}>{d}</li>)}
                    </ul>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#FBF3E1] border border-[#F0DCB0]">
                    <p className="font-bold text-[#845E14] mb-2">Potential Risks</p>
                    <ul className="space-y-1.5 text-[#6E4F12]">
                      {(analysis.potential_risks || []).map((rk, i) => (
                        <li key={i}>
                          <span className="font-semibold">[{rk.severity}]</span> {rk.risk}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold font-display text-[#242321]">Editable Sprint Plan</h3>
                  <p className="text-xs text-[#89817B]">
                    Refine sprint goals, hours, priorities, skills, or criteria before running workload allocation.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="btn-secondary text-xs" onClick={addSprint}>
                    <Plus className="w-3.5 h-3.5" /> Add Sprint
                  </button>
                  <button type="button" className="btn-secondary text-xs" onClick={savePlan} disabled={working || !planDirty}>
                    <Save className="w-3.5 h-3.5" /> {planDirty ? 'Save Changes' : 'Saved'}
                  </button>
                  <button type="button" className="btn-primary text-xs" onClick={handleRunAllocation} disabled={working}>
                    {working ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
                    Run Allocation
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {(() => {
                const totalPages = Math.max(1, Math.ceil(editableSprints.length / SPRINTS_PER_PAGE));
                const safePage = Math.min(sprintPage, totalPages);
                const startIdx = (safePage - 1) * SPRINTS_PER_PAGE;
                const pageSprints = editableSprints.slice(startIdx, startIdx + SPRINTS_PER_PAGE);
                return (
                  <div className="space-y-5">
                    <SprintPagination
                      page={safePage}
                      totalItems={editableSprints.length}
                      pageSize={SPRINTS_PER_PAGE}
                      onPageChange={setSprintPage}
                    />
                    {pageSprints.map((sp, localIdx) => {
                      const sIdx = startIdx + localIdx;
                      return (
                  <div key={sp.id || sIdx} className="card p-5 space-y-4">
                    <div className="space-y-3 pb-4 border-b border-[#E9DCD5]">
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div className="md:col-span-6">
                          <label className="label">Sprint {sIdx + 1} Name</label>
                          <input
                            className="input font-semibold"
                            value={sp.name}
                            onChange={(e) => updateSprintField(sIdx, 'name', e.target.value)}
                          />
                        </div>
                        <div className="md:col-span-3">
                          <label className="label">Start Date</label>
                          <input
                            type="date"
                            className="input"
                            value={sp.start_date}
                            onChange={(e) => updateSprintField(sIdx, 'start_date', e.target.value)}
                          />
                        </div>
                        <div className="md:col-span-3">
                          <label className="label">End Date</label>
                          <input
                            type="date"
                            className="input"
                            value={sp.end_date}
                            onChange={(e) => updateSprintField(sIdx, 'end_date', e.target.value)}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="label">Objective</label>
                        <AutoTextarea
                          className="input"
                          value={sp.objective}
                          onChange={(e) => updateSprintField(sIdx, 'objective', e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      {sp.tasks.map((tk, tIdx) => (
                        <div key={tk.id || tIdx} className="p-4 rounded-2xl bg-[#F6EFE9]/80 border border-[#E9DCD5] space-y-3">
                          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                            <div className="md:col-span-2">
                              <label className="label">Code</label>
                              <input
                                className="input font-mono text-xs"
                                value={tk.task_code}
                                onChange={(e) => updateTaskField(sIdx, tIdx, 'task_code', e.target.value.toUpperCase())}
                              />
                            </div>
                            <div className="md:col-span-5">
                              <label className="label">Task Title</label>
                              <input
                                className="input font-medium"
                                value={tk.title}
                                onChange={(e) => updateTaskField(sIdx, tIdx, 'title', e.target.value)}
                              />
                            </div>
                            <div className="md:col-span-2">
                              <label className="label">Priority</label>
                              <select
                                className="input"
                                value={tk.priority}
                                onChange={(e) => updateTaskField(sIdx, tIdx, 'priority', e.target.value)}
                              >
                                {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((p) => <option key={p} value={p}>{p}</option>)}
                              </select>
                            </div>
                            <div className="md:col-span-2">
                              <label className="label">Complexity</label>
                              <select
                                className="input"
                                value={tk.complexity}
                                onChange={(e) => updateTaskField(sIdx, tIdx, 'complexity', e.target.value)}
                              >
                                {['LOW', 'MEDIUM', 'HIGH', 'EXPERT'].map((c) => <option key={c} value={c}>{c}</option>)}
                              </select>
                            </div>
                            <div className="md:col-span-1">
                              <label className="label">Hours</label>
                              <input
                                type="number"
                                min="1"
                                max="80"
                                className="input px-2"
                                value={tk.estimated_hours}
                                onChange={(e) => updateTaskField(sIdx, tIdx, 'estimated_hours', Number(e.target.value))}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                            <div className="md:col-span-5">
                              <label className="label">Description</label>
                              <AutoTextarea
                                className="input text-xs"
                                value={tk.description}
                                onChange={(e) => updateTaskField(sIdx, tIdx, 'description', e.target.value)}
                              />
                            </div>
                            <div className="md:col-span-3">
                              <label className="label">Required Skills</label>
                              <AutoTextarea
                                className="input text-xs"
                                value={(tk.required_skills || []).join(', ')}
                                onChange={(e) =>
                                  updateTaskField(
                                    sIdx,
                                    tIdx,
                                    'required_skills',
                                    e.target.value.split(',').map((s) => s.trim()).filter(Boolean)
                                  )
                                }
                              />
                            </div>
                            <div className="md:col-span-3">
                              <label className="label">Acceptance Criteria</label>
                              <AutoTextarea
                                className="input text-xs"
                                value={tk.acceptance_criteria || ''}
                                onChange={(e) => updateTaskField(sIdx, tIdx, 'acceptance_criteria', e.target.value)}
                              />
                            </div>
                            <div className="md:col-span-1 flex items-center justify-end md:pt-6">
                              <button
                                type="button"
                                onClick={() => removeTask(sIdx, tIdx)}
                                className="p-2 rounded-full text-[#89817B] hover:text-[#C45D4D] hover:bg-[#FAEBE8] transition-colors"
                                title="Remove task"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addTask(sIdx)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F27645] hover:text-[#E96335]"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Task to Sprint {sIdx + 1}
                      </button>
                    </div>
                  </div>
                      );
                    })}
                    <SprintPagination
                      page={safePage}
                      totalItems={editableSprints.length}
                      pageSize={SPRINTS_PER_PAGE}
                      onPageChange={setSprintPage}
                    />
                  </div>
                );
              })()}
            </div>
          )}

          {/* STEP 3: Employee Allocation, Explanations & Review/Launch */}
          {step === 3 && project && (
            <div className="space-y-6">
              {validation && (
                validation.valid ? (
                  <Alert variant="success" title="Deterministic Validation Passed">
                    All assignments satisfy hard capacity limits, team membership rules, and acyclic dependency checks.
                    {validation.warnings?.length > 0 && (
                      <ul className="list-disc pl-4 mt-1.5 space-y-0.5 text-[#845E14]">
                        {validation.warnings.map((w, i) => <li key={i}>{w.message}</li>)}
                      </ul>
                    )}
                  </Alert>
                ) : (
                  <Alert variant="error" title="Validation Errors — Resolve Before Launch">
                    <ul className="list-disc pl-4 space-y-0.5">
                      {validation.errors.map((e, i) => <li key={i}>{e.message}</li>)}
                    </ul>
                  </Alert>
                )
              )}

              <div className="card p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-bold font-display text-[#242321]">
                        {project.include_all_org_employees
                          ? 'Organization-Wide Workload Distribution'
                          : 'Team Workload Distribution'}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          project.include_all_org_employees
                            ? 'bg-[#ECF4EE] text-[#4F855A] border-[#CEE3D3]'
                            : 'bg-[#F3EAE4] text-[#55514D] border-[#E9DCD5]'
                        }`}
                      >
                        {project.include_all_org_employees
                          ? `All Org (${project.teamMembers?.length || 0})`
                          : `Team Only (${project.teamMembers?.length || 0})`}
                      </span>
                    </div>
                    <p className="text-xs text-[#89817B]">
                      Existing workload + this project (strict capacity enforcement)
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="btn-secondary text-xs"
                      onClick={handleToggleAllOrgEmployees}
                      disabled={working}
                    >
                      <Users className="w-3.5 h-3.5 text-[#F27645]" />
                      {project.include_all_org_employees
                        ? 'Restrict to Team'
                        : `Include All Org (${orgEmployees.length})`}
                    </button>
                    <button className="btn-secondary text-xs" onClick={() => setStep(2)}>
                      <ArrowLeft className="w-3.5 h-3.5" /> Edit Plan
                    </button>
                    <button className="btn-secondary text-xs" onClick={handleRunAllocation} disabled={working}>
                      <Sparkles className="w-3.5 h-3.5" /> Re-Run Allocation
                    </button>
                    <button
                      className="btn-primary text-xs"
                      disabled={working || (validation && !validation.valid)}
                      onClick={() => setApproveConfirmOpen(true)}
                    >
                      <ShieldCheck className="w-4 h-4" /> Confirm & Launch
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {(validation?.memberLoads || []).map((ml) => (
                    <div key={ml.id} className="p-3.5 rounded-2xl bg-[#F6EFE9] border border-[#E9DCD5]">
                      <p className="text-xs font-bold text-[#242321] mb-1.5">{ml.full_name}</p>
                      <WorkloadBar current={ml.projected_workload} max={ml.max_capacity_hours} />
                      <p className="text-[10px] text-[#89817B] mt-1">
                        Prior: {ml.existing_workload}h · Remaining: {ml.remaining_capacity}h
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {allTasks.map((task) => {
                  const exp = task.explanation;
                  return (
                    <div key={task.id} className="card p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#E96335]">{task.task_code}</span>
                            <PriorityBadge priority={task.priority} />
                            <Badge value={task.complexity} />
                            <span className="text-xs font-semibold text-[#55514D]">{task.estimated_hours}h est.</span>
                          </div>
                          <h4 className="text-sm font-bold font-display text-[#242321]">{task.title}</h4>
                          {task.required_skills?.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {task.required_skills.map((sk) => (
                                <span
                                  key={sk}
                                  className="text-[10px] px-2 py-0.5 bg-[#F3EAE4] border border-[#E9DCD5] text-[#55514D] rounded-full font-medium"
                                >
                                  Req: {sk}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="w-64 shrink-0">
                          <label className="label">Assigned Employee</label>
                          <select
                            className="input text-xs font-semibold"
                            value={task.assignee_id || ''}
                            disabled={working}
                            onChange={(e) => handleReassign(task.id, e.target.value)}
                          >
                            <option value="">— Unassigned —</option>
                            {(project.teamMembers || []).map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.full_name} ({m.experience_level}, {m.max_capacity_hours}h max)
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {exp && (
                        <div className="rounded-2xl bg-[#F6EFE9]/80 border border-[#E9DCD5] p-4 text-xs space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold text-[#242321]">{exp.selection_reason}</p>
                            {task.assignee_id && (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#FDECE4] text-[#E96335] font-bold text-[11px] tabular-nums">
                                Score: {exp.match_score}/100
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-[#55514D]">
                            <span>Skill Match: <b>{exp.skill_score}/45</b></span>
                            <span>Experience: <b>{exp.experience_score}/20</b></span>
                            <span>Workload: <b>{exp.workload_before}h → {exp.workload_after}h</b></span>
                            <span>Remaining Cap: <b>{exp.remaining_capacity}h</b></span>
                          </div>
                          {exp.alternatives?.length > 0 && (
                            <p className="text-[11px] text-[#89817B]">
                              <span className="font-semibold text-[#55514D]">Alternatives not preferred:</span>{' '}
                              {exp.alternatives.map((a) => `${a.full_name} (${a.reason})`).join(' · ')}
                            </p>
                          )}
                          {exp.warnings?.length > 0 && (
                            <div className="flex items-center gap-1.5 text-[11px] text-[#A97B1E] font-medium">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>{exp.warnings.join(' ')}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmationDialog
        open={approveConfirmOpen}
        title="Approve & Launch Sprint Plan?"
        message={`This will activate "${project?.name}", set Sprint 1 to ACTIVE, notify all assigned employees, and begin real-time progress tracking.`}
        confirmLabel="Confirm & Launch"
        loading={working}
        onConfirm={handleApprove}
        onCancel={() => setApproveConfirmOpen(false)}
      />
    </Layout>
  );
}
