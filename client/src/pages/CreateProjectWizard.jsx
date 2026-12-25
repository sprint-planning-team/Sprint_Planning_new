import { useEffect, useState, useCallback } from 'react';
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
} from 'lucide-react';
import Layout from '../components/Layout';
import { Badge, Alert, Spinner, WorkloadBar, ConfirmDialog } from '../components/ui';
import { api } from '../api/client';
import { useSync } from '../context/SyncContext';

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
  const [aiStatus, setAiStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [aiMeta, setAiMeta] = useState(null);
  const [approveConfirmOpen, setApproveConfirmOpen] = useState(false);

  // Step 1 form
  const [form, setForm] = useState({
    name: '',
    description: '',
    teamId: '',
    startDate: defaultDate(0),
    deadline: defaultDate(45),
    abstractText: '',
  });
  const [abstractFile, setAbstractFile] = useState(null);

  // Step 2 & 3 project state
  const [project, setProject] = useState(null);
  const [editableSprints, setEditableSprints] = useState([]);
  const [planDirty, setPlanDirty] = useState(false);
  const [validation, setValidation] = useState(null);

  const loadInitial = useCallback(async () => {
    try {
      const [tRes, aiRes] = await Promise.all([api.get('/api/teams'), api.get('/api/ai/status')]);
      setTeams(tRes.teams || []);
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
      fd.append('abstractText', form.abstractText.trim());
      if (abstractFile) fd.append('abstractFile', abstractFile);

      const res = await api.upload('/api/projects', fd);
      setProject(res.project);
      setEditableSprints(structuredClone(res.project.sprints || []));
      setValidation(res.project.validation || null);
      setAiMeta(res.aiMeta);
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

  // STEP 2 -> 3: Save if dirty and run Intelligent Workload-Aware Allocation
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
      pushToast(
        `Allocated ${res.allocation.assignments.length} task(s)${
          res.allocation.unassigned.length ? `, ${res.allocation.unassigned.length} unassigned due to capacity` : ''
        }.`,
        res.allocation.unassigned.length ? 'info' : 'success'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  };

  // STEP 3: Manual Assignment Override (Deterministically validated by backend)
  const handleReassign = async (taskId, newEmployeeId) => {
    setError('');
    setWorking(true);
    try {
      const res = await api.put(`/api/projects/${project.id}/assignments/${taskId}`, {
        employee_id: newEmployeeId ? Number(newEmployeeId) : null,
      });
      setProject(res.project);
      setValidation(res.project.validation || null);
      pushToast('Assignment updated & validated against capacity.', 'success');
    } catch (err) {
      setError(err.message);
      if (err.data?.validation) setValidation(err.data.validation);
    } finally {
      setWorking(false);
    }
  };

  // Final Approve & Launch
  const handleApprove = async () => {
    setWorking(true);
    setError('');
    try {
      await api.post(`/api/projects/${project.id}/approve`);
      pushToast(`"${project.name}" is now LIVE and synced to team dashboards!`, 'success');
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

  const stepsMeta = [
    { id: 1, label: 'Project & Abstract' },
    { id: 2, label: 'AI Analysis & Edit Plan' },
    { id: 3, label: 'Allocate & Approve' },
  ];

  const analysis = project?.abstract?.ai_analysis || {};
  const allTasks = project?.sprints?.flatMap((s) => s.tasks || []) || [];

  return (
    <Layout
      title={project ? `Plan: ${project.name}` : 'Create AI-Powered Project'}
      subtitle="Analyze project abstract, customize sprints, allocate fairly by capacity, and launch"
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
          {/* Stepper */}
          <div className="card px-6 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 sm:gap-6">
              {stepsMeta.map((s, idx) => {
                const active = step === s.id;
                const done = step > s.id;
                return (
                  <div key={s.id} className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={!project && s.id > 1}
                      onClick={() => (project || s.id === 1) && setStep(s.id)}
                      className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center transition-colors ${
                        done
                          ? 'bg-emerald-600 text-white'
                          : active
                          ? 'bg-brand-600 text-white ring-4 ring-brand-100'
                          : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {done ? <CheckCircle2 className="w-4 h-4" /> : s.id}
                    </button>
                    <span className={`text-xs font-semibold ${active ? 'text-slate-900' : 'text-slate-500'}`}>
                      {s.label}
                    </span>
                    {idx < stepsMeta.length - 1 && <div className="hidden sm:block w-8 h-px bg-slate-200 ml-2" />}
                  </div>
                );
              })}
            </div>

            {aiStatus && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-medium">
                <Cpu className="w-3.5 h-3.5 text-brand-600" />
                <span>AI Engine: {aiMeta?.provider || `${aiStatus.configuredProvider} (fallback ready)`}</span>
              </div>
            )}
          </div>

          {error && (
            <Alert variant="error" onClose={() => setError('')}>{error}</Alert>
          )}
          {aiMeta?.note && step === 2 && (
            <Alert variant="info" title={`Generated via ${aiMeta.provider}`}>
              {aiMeta.note}
            </Alert>
          )}

          {/* STEP 1: Project Details & Abstract Upload */}
          {step === 1 && (
            <form onSubmit={handleAnalyze} className="card p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="label">Project Name *</label>
                  <input
                    className="input"
                    placeholder="e.g. Smart Inventory & Demand Forecasting Platform"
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

              <div>
                <label className="label">Project Description</label>
                <input
                  className="input"
                  placeholder="Short executive summary of the project"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2">
                  <label className="label">Project Abstract *</label>
                  <textarea
                    rows={8}
                    className="input resize-y"
                    placeholder="Paste your detailed project abstract here including objectives, core modules, target technologies (React, Node.js, Python, SQL, AI/LLM, etc.), security/auth needs, reporting dashboards, integrations, and testing expectations..."
                    value={form.abstractText}
                    onChange={(e) => setForm({ ...form, abstractText: e.target.value })}
                  />
                </div>

                <div>
                  <label className="label">Upload Abstract (PDF / TXT)</label>
                  <label className="flex flex-col items-center justify-center h-[196px] border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 hover:bg-brand-50/40 hover:border-brand-400 cursor-pointer transition-colors p-4 text-center">
                    <input
                      type="file"
                      accept=".pdf,.txt,.md,application/pdf,text/plain"
                      className="hidden"
                      onChange={(e) => setAbstractFile(e.target.files?.[0] || null)}
                    />
                    {abstractFile ? (
                      <>
                        <FileText className="w-8 h-8 text-brand-600 mb-2" />
                        <p className="text-xs font-bold text-slate-900 break-all">{abstractFile.name}</p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {(abstractFile.size / 1024).toFixed(1)} KB · Click to change
                        </p>
                      </>
                    ) : (
                      <>
                        <Upload className="w-8 h-8 text-slate-400 mb-2" />
                        <p className="text-xs font-semibold text-slate-700">Drop PDF or TXT file here</p>
                        <p className="text-[11px] text-slate-400 mt-1">Up to 10 MB · Merged with text input</p>
                      </>
                    )}
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button type="submit" disabled={working} className="btn-primary px-6 py-2.5">
                  {working ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Analyzing Abstract & Generating Sprints...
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

          {/* STEP 2: AI Analysis + Editable Sprint Plan */}
          {step === 2 && project && (
            <div className="space-y-6">
              {/* Structured AI Analysis Panel */}
              <div className="card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-brand-600" />
                    AI Abstract Analysis
                  </h3>
                  <Badge value="ACTIVE" label={project.ai_provider_used || 'AI Engine'} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70">
                    <p className="font-bold text-slate-800 mb-1.5">Objectives</p>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600">
                      {(analysis.objectives || []).map((o, i) => <li key={i}>{o}</li>)}
                    </ul>
                  </div>
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70">
                    <p className="font-bold text-slate-800 mb-1.5">Functional Requirements</p>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600">
                      {(analysis.functional_requirements || []).map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70">
                    <p className="font-bold text-slate-800 mb-1.5">Technical Requirements</p>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600">
                      {(analysis.technical_requirements || []).map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70">
                    <p className="font-bold text-slate-800 mb-1.5">Major Modules</p>
                    <div className="space-y-1.5">
                      {(analysis.major_modules || []).map((m, i) => (
                        <div key={i} className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-700">{m.name}</span>
                          <Badge value={m.complexity || 'MEDIUM'} />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70">
                    <p className="font-bold text-slate-800 mb-1.5">Dependencies & Phases</p>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600">
                      {(analysis.dependencies || []).map((d, i) => <li key={i}>{d}</li>)}
                    </ul>
                  </div>
                  <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200/70">
                    <p className="font-bold text-amber-900 mb-1.5">Potential Risks</p>
                    <ul className="space-y-1.5 text-amber-900/90">
                      {(analysis.potential_risks || []).map((rk, i) => (
                        <li key={i}>
                          <span className="font-semibold">[{rk.severity}]</span> {rk.risk}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Editable Sprints */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Editable Sprint Plan</h3>
                  <p className="text-xs text-slate-500">Modify sprint objectives, task estimates, priorities, skills, or acceptance criteria before running allocation.</p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" className="btn-secondary text-xs" onClick={addSprint}>
                    <Plus className="w-3.5 h-3.5" /> Add Sprint
                  </button>
                  <button type="button" className="btn-secondary text-xs" onClick={savePlan} disabled={working || !planDirty}>
                    <Save className="w-3.5 h-3.5" /> {planDirty ? 'Save Changes' : 'Saved'}
                  </button>
                  <button type="button" className="btn-primary text-xs" onClick={handleRunAllocation} disabled={working}>
                    {working ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
                    Run Intelligent Allocation
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-5">
                {editableSprints.map((sp, sIdx) => (
                  <div key={sp.id || sIdx} className="card p-5 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pb-3 border-b border-slate-100">
                      <div className="md:col-span-4">
                        <label className="label">Sprint {sIdx + 1} Name</label>
                        <input
                          className="input font-semibold"
                          value={sp.name}
                          onChange={(e) => updateSprintField(sIdx, 'name', e.target.value)}
                        />
                      </div>
                      <div className="md:col-span-4">
                        <label className="label">Objective</label>
                        <input
                          className="input"
                          value={sp.objective}
                          onChange={(e) => updateSprintField(sIdx, 'objective', e.target.value)}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="label">Start Date</label>
                        <input
                          type="date"
                          className="input"
                          value={sp.start_date}
                          onChange={(e) => updateSprintField(sIdx, 'start_date', e.target.value)}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="label">End Date</label>
                        <input
                          type="date"
                          className="input"
                          value={sp.end_date}
                          onChange={(e) => updateSprintField(sIdx, 'end_date', e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      {sp.tasks.map((tk, tIdx) => (
                        <div key={tk.id || tIdx} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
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

                          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                            <div className="md:col-span-5">
                              <label className="label">Description</label>
                              <input
                                className="input text-xs"
                                value={tk.description}
                                onChange={(e) => updateTaskField(sIdx, tIdx, 'description', e.target.value)}
                              />
                            </div>
                            <div className="md:col-span-3">
                              <label className="label">Required Skills (comma-sep)</label>
                              <input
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
                              <input
                                className="input text-xs"
                                value={tk.acceptance_criteria || ''}
                                onChange={(e) => updateTaskField(sIdx, tIdx, 'acceptance_criteria', e.target.value)}
                              />
                            </div>
                            <div className="md:col-span-1 flex items-end justify-end">
                              <button
                                type="button"
                                onClick={() => removeTask(sIdx, tIdx)}
                                className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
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
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:text-brand-700"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Task to Sprint {sIdx + 1}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 3: Workload-Aware Allocation, Explanations & Approval */}
          {step === 3 && project && (
            <div className="space-y-6">
              {/* Deterministic Validation Status */}
              {validation && (
                validation.valid ? (
                  <Alert variant="success" title="Deterministic Validation Passed">
                    All assignments satisfy hard capacity limits, team membership rules, and acyclic dependency checks.
                    {validation.warnings?.length > 0 && (
                      <ul className="list-disc pl-4 mt-1.5 space-y-0.5 text-amber-800">
                        {validation.warnings.map((w, i) => <li key={i}>{w.message}</li>)}
                      </ul>
                    )}
                  </Alert>
                ) : (
                  <Alert variant="error" title="Validation Errors — Must Resolve Before Approval">
                    <ul className="list-disc pl-4 space-y-0.5">
                      {validation.errors.map((e, i) => <li key={i}>{e.message}</li>)}
                    </ul>
                  </Alert>
                )
              )}

              {/* Team Capacity Bar Summary */}
              <div className="card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Team Workload Distribution (Existing + This Project)</h3>
                    <p className="text-xs text-slate-500">Backend strictly prevents exceeding any employee&apos;s max capacity hours.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button className="btn-secondary text-xs" onClick={() => setStep(2)}>
                      <ArrowLeft className="w-3.5 h-3.5" /> Back to Plan
                    </button>
                    <button className="btn-secondary text-xs" onClick={handleRunAllocation} disabled={working}>
                      <Sparkles className="w-3.5 h-3.5" /> Re-Run Auto Allocation
                    </button>
                    <button
                      className="btn-primary text-xs"
                      disabled={working || (validation && !validation.valid)}
                      onClick={() => setApproveConfirmOpen(true)}
                    >
                      <ShieldCheck className="w-4 h-4" /> Approve & Launch Project
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {(validation?.memberLoads || []).map((ml) => (
                    <div key={ml.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <p className="text-xs font-bold text-slate-900 mb-1.5">{ml.full_name}</p>
                      <WorkloadBar current={ml.projected_workload} max={ml.max_capacity_hours} />
                      <p className="text-[10px] text-slate-500 mt-1">
                        Prior: {ml.existing_workload}h · Remaining: {ml.remaining_capacity}h
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Task Allocation Cards with Full Explanations */}
              <div className="space-y-3">
                {allTasks.map((task) => {
                  const exp = task.explanation;
                  return (
                    <div key={task.id} className="card p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-brand-700">{task.task_code}</span>
                            <Badge value={task.priority} />
                            <Badge value={task.complexity} />
                            <span className="text-xs font-semibold text-slate-600">{task.estimated_hours}h est.</span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900">{task.title}</h4>
                          {task.required_skills?.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {task.required_skills.map((sk) => (
                                <span key={sk} className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded font-medium">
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
                        <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3.5 text-xs space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold text-slate-800">{exp.selection_reason}</p>
                            {task.assignee_id && (
                              <span className="px-2 py-0.5 rounded-full bg-brand-100 text-brand-800 font-bold text-[11px] tabular-nums">
                                Score: {exp.match_score}/100
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-600">
                            <span>Skill Match: <b>{exp.skill_score}/45</b></span>
                            <span>Experience: <b>{exp.experience_score}/20</b></span>
                            <span>Workload: <b>{exp.workload_before}h → {exp.workload_after}h</b></span>
                            <span>Remaining Cap: <b>{exp.remaining_capacity}h</b></span>
                          </div>
                          {exp.alternatives?.length > 0 && (
                            <p className="text-[11px] text-slate-500">
                              <span className="font-semibold text-slate-700">Why others weren&apos;t preferred:</span>{' '}
                              {exp.alternatives.map((a) => `${a.full_name} (${a.reason})`).join(' · ')}
                            </p>
                          )}
                          {exp.warnings?.length > 0 && (
                            <div className="flex items-center gap-1.5 text-[11px] text-amber-700 font-medium">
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

      <ConfirmDialog
        open={approveConfirmOpen}
        title="Approve & Launch Sprint Plan?"
        message={`This will activate "${project?.name}", set Sprint 1 to ACTIVE, notify all assigned employees, and begin real-time progress tracking across Team Leader and Company Head dashboards.`}
        confirmLabel="Approve & Launch"
        loading={working}
        onConfirm={handleApprove}
        onCancel={() => setApproveConfirmOpen(false)}
      />
    </Layout>
  );
}
