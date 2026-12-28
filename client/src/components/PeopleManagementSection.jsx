import { useMemo, useRef, useState } from 'react';
import {
  Building2,
  Copy,
  UserPlus,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  Mail,
  Download,
  RefreshCw,
  Users,
  Search,
  Check,
  X,
  Link2,
  ClipboardPaste,
} from 'lucide-react';
import { Avatar, Badge, Alert, EmptyState, Modal } from './ui';
import { api } from '../api/client';

const SAMPLE_CSV_CONTENT = [
  'Employee ID,Full Name,Email Address,Role,Designation,Department,Team,Experience Level,Skills,Max Capacity Hours,Team Members',
  'EMP-501,Aarav Mehta,aarav.mehta@company.com,Team Lead,Engineering Manager,Engineering,Core Platform,LEAD,"Node.js, PostgreSQL, Architecture",80,"neha.rao@company.com, rohan.k@company.com"',
  'EMP-502,Neha Rao,neha.rao@company.com,Employee,Senior Frontend Engineer,Engineering,Core Platform,SENIOR,"React, TypeScript, Tailwind",80,',
  'EMP-503,Rohan Kulkarni,rohan.k@company.com,Employee,Backend Developer,Engineering,Core Platform,MID,"Node.js, REST API, SQL",80,',
  'EMP-504,Diya Nair,diya.nair@company.com,Trainee,Software Trainee,Engineering,Core Platform,JUNIOR,"JavaScript, Git, Testing",60,',
].join('\n');

const EMPTY_MANUAL_FORM = {
  role: 'EMPLOYEE',
  fullName: '',
  employeeId: '',
  email: '',
  department: 'Engineering',
  title: '',
  experienceLevel: 'MID',
  maxCapacityHours: '80',
  teamId: '',
  teamName: '',
  skills: '',
  password: '',
};

export default function PeopleManagementSection({
  orgData,
  onRefresh,
  pushToast,
  initialMode = 'directory', // directory | import | manual
  onResetInitialMode,
}) {
  const fileInputRef = useRef(null);
  const [activeView, setActiveView] = useState(
    initialMode === 'import' ? 'import' : 'directory'
  );
  const [dirSearch, setDirSearch] = useState('');
  const [dirRoleFilter, setDirRoleFilter] = useState('ALL');

  // Manual Entry Modal
  const [manualOpen, setManualOpen] = useState(initialMode === 'manual');
  const [manualForm, setManualForm] = useState(EMPTY_MANUAL_FORM);
  const [savingManual, setSavingManual] = useState(false);
  const [manualError, setManualError] = useState('');
  const [createdMemberInfo, setCreatedMemberInfo] = useState(null);

  // Bulk Import State
  const [importSource, setImportSource] = useState('file'); // file | gsheet | paste
  const [googleSheetUrl, setGoogleSheetUrl] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [revalidating, setRevalidating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [previewState, setPreviewState] = useState(null);
  // { filename, sheetName, sheetNames, headers, mapping, fieldDefs, rawRows, previewRows, summary }
  const [previewFilter, setPreviewFilter] = useState('ALL');
  const [importResult, setImportResult] = useState(null);

  const members = orgData?.members || [];
  const teams = orgData?.teams || [];
  const organization = orgData?.organization;

  // Allow parent quick-actions to switch into import/manual mode
  const syncKey = useRef(initialMode);
  if (syncKey.current !== initialMode) {
    syncKey.current = initialMode;
    if (initialMode === 'import') setActiveView('import');
    if (initialMode === 'manual') {
      setCreatedMemberInfo(null);
      setManualError('');
      setManualOpen(true);
    }
    onResetInitialMode?.();
  }

  const filteredMembers = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (dirRoleFilter !== 'ALL' && m.role !== dirRoleFilter) return false;
      if (!q) return true;
      return (
        m.full_name?.toLowerCase().includes(q) ||
        m.email?.toLowerCase().includes(q) ||
        m.employee_id?.toLowerCase().includes(q) ||
        m.department?.toLowerCase().includes(q) ||
        m.team_names?.toLowerCase().includes(q) ||
        m.skills_list?.toLowerCase().includes(q)
      );
    });
  }, [members, dirSearch, dirRoleFilter]);

  const roleCounts = useMemo(
    () => ({
      ALL: members.length,
      TEAM_LEADER: members.filter((m) => m.role === 'TEAM_LEADER').length,
      EMPLOYEE: members.filter((m) => m.role === 'EMPLOYEE').length,
      COMPANY_HEAD: members.filter((m) => m.role === 'COMPANY_HEAD').length,
    }),
    [members]
  );

  const downloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV_CONTENT], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sprintiq_people_template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const resetImport = () => {
    setSelectedFile(null);
    setPreviewState(null);
    setImportResult(null);
    setImportError('');
    setPreviewFilter('ALL');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUploadFile = async (file, sheetName = null) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['xlsx', 'xls', 'csv', 'tsv', 'ods'].includes(ext)) {
      setImportError('Unsupported file type. Please upload .xlsx, .xls, .csv, .tsv, or .ods.');
      return;
    }
    setImportError('');
    setImportResult(null);
    setParsing(true);
    setSelectedFile(file);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (sheetName) formData.append('sheetName', sheetName);
      const res = await api.upload('/api/company/members/import/preview', formData);
      setPreviewState(res);
      setPreviewFilter('ALL');
    } catch (err) {
      setImportError(err.message || 'Could not parse spreadsheet.');
      setPreviewState(null);
    } finally {
      setParsing(false);
    }
  };

  const handleImportGoogleSheet = async (e) => {
    e?.preventDefault();
    if (!googleSheetUrl.trim()) {
      setImportError('Please paste a Google Sheets URL.');
      return;
    }
    setImportError('');
    setImportResult(null);
    setParsing(true);
    setSelectedFile(null);
    try {
      const res = await api.post('/api/company/members/import/preview-google-sheet', {
        url: googleSheetUrl.trim(),
      });
      setPreviewState(res);
      setPreviewFilter('ALL');
    } catch (err) {
      setImportError(err.message || 'Could not read Google Sheet.');
      setPreviewState(null);
    } finally {
      setParsing(false);
    }
  };

  const handleImportPastedText = async (e) => {
    e?.preventDefault();
    if (!pastedText.trim()) {
      setImportError('Please paste rows copied from Excel, Google Sheets, or CSV.');
      return;
    }
    setImportError('');
    setImportResult(null);
    setParsing(true);
    setSelectedFile(null);
    try {
      const res = await api.post('/api/company/members/import/preview-text', {
        text: pastedText,
      });
      setPreviewState(res);
      setPreviewFilter('ALL');
    } catch (err) {
      setImportError(err.message || 'Could not parse pasted data.');
      setPreviewState(null);
    } finally {
      setParsing(false);
    }
  };

  const handleMappingChange = async (fieldKey, columnHeader) => {
    if (!previewState) return;
    const nextMapping = { ...previewState.mapping };
    if (columnHeader) nextMapping[fieldKey] = columnHeader;
    else delete nextMapping[fieldKey];

    setRevalidating(true);
    setImportError('');
    try {
      const res = await api.post('/api/company/members/import/revalidate', {
        rawRows: previewState.rawRows,
        mapping: nextMapping,
      });
      setPreviewState((prev) => ({
        ...prev,
        mapping: res.mapping,
        previewRows: res.previewRows,
        summary: res.summary,
      }));
    } catch (err) {
      setImportError(err.message || 'Failed to re-validate column mapping.');
    } finally {
      setRevalidating(false);
    }
  };

  const updatePreviewRow = (rowIdx, updater) => {
    setPreviewState((prev) => {
      if (!prev) return prev;
      const nextRows = prev.previewRows.map((row, i) => (i === rowIdx ? updater(row) : row));
      const summary = {
        total: nextRows.length,
        valid: nextRows.filter((r) => r.status === 'VALID').length,
        duplicates: nextRows.filter((r) => r.status === 'DUPLICATE').length,
        errors: nextRows.filter((r) => r.status === 'ERROR').length,
        teamLeads: nextRows.filter((r) => r.status === 'VALID' && r.data.role === 'TEAM_LEADER').length,
        employees: nextRows.filter((r) => r.status === 'VALID' && r.data.role !== 'TEAM_LEADER').length,
      };
      return { ...prev, previewRows: nextRows, summary };
    });
  };

  const handleConfirmImport = async () => {
    if (!previewState) return;
    const rowsToSend = previewState.previewRows.filter((r) => r.include || r.status === 'DUPLICATE' || r.status === 'ERROR');
    if (rowsToSend.length === 0) {
      setImportError('No rows selected to import.');
      return;
    }
    setImportError('');
    setImporting(true);
    try {
      const selectedRows = previewState.previewRows.filter((r) => r.include);
      const res = await api.post('/api/company/members/import/confirm', {
        rows: selectedRows.map((r) => ({ rowNumber: r.rowNumber, data: r.data })),
      });
      setImportResult({
        ...res,
        previewDuplicates: previewState.summary.duplicates,
        previewErrors: previewState.summary.errors,
      });
      pushToast(
        `Imported ${res.summary.imported} member(s) (${res.summary.teamLeadsCreated} Team Lead(s), ${res.summary.employeesCreated} Employee(s)).`,
        'success'
      );
      onRefresh?.();
    } catch (err) {
      setImportError(err.message || 'Bulk import failed.');
    } finally {
      setImporting(false);
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    setManualError('');
    setSavingManual(true);
    try {
      const res = await api.post('/api/company/members', {
        ...manualForm,
        teamId: manualForm.teamId ? Number(manualForm.teamId) : null,
        maxCapacityHours: Number(manualForm.maxCapacityHours) || (manualForm.role === 'TRAINEE' ? 60 : 80),
      });
      setCreatedMemberInfo({
        member: res.member,
        tempPassword: res.tempPassword,
        emailDispatch: res.emailDispatch,
      });
      setManualForm((prev) => ({
        ...EMPTY_MANUAL_FORM,
        role: prev.role,
        experienceLevel: prev.role === 'TEAM_LEADER' ? 'LEAD' : 'MID',
        maxCapacityHours: prev.role === 'TRAINEE' ? '60' : '80',
      }));
      pushToast(`Added ${res.member.full_name} to ${organization?.name || 'organization'}.`, 'success');
      onRefresh?.();
    } catch (err) {
      setManualError(err.message || 'Failed to add member.');
    } finally {
      setSavingManual(false);
    }
  };

  const filteredPreviewRows = useMemo(() => {
    const list = previewState?.previewRows || [];
    if (previewFilter === 'ALL') return list.map((row, idx) => ({ row, idx }));
    return list
      .map((row, idx) => ({ row, idx }))
      .filter(({ row }) => row.status === previewFilter);
  }, [previewState, previewFilter]);

  const includedValidCount = (previewState?.previewRows || []).filter(
    (r) => r.include && r.status === 'VALID'
  ).length;

  return (
    <div className="space-y-6">
      {/* Organization Code Banner */}
      <div className="rounded-[22px] bg-[#111111] text-white p-6 flex flex-wrap items-center justify-between gap-4 border border-[#262422]">
        <div className="space-y-1 max-w-xl">
          <p className="text-[11px] uppercase tracking-wider text-[#B5AEA8] font-semibold flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-[#F27645]" />
            People Management &amp; Organization Code
          </p>
          <h3 className="text-xl font-extrabold font-display text-white">{organization?.name}</h3>
          <p className="text-xs text-[#89817B]">
            Import Team Leads and Employees in bulk from Excel/CSV, add individual members manually, or share this code with authorized staff.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="px-4 py-2.5 rounded-2xl bg-white/10 border border-white/15 font-mono text-lg font-extrabold tracking-widest text-[#F27645]">
            {organization?.org_code}
          </div>
          <button
            type="button"
            className="px-4 py-2.5 rounded-full bg-white text-[#111111] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#FCF8F4]"
            onClick={() => {
              navigator.clipboard?.writeText(organization?.org_code || '');
              pushToast('Organization code copied!', 'success');
            }}
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Code
          </button>
        </div>
      </div>

      {/* Action Switcher: Directory vs Bulk Import + Add Manually */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-full bg-[#FCF8F4] border border-[#E9DCD5]">
          <button
            type="button"
            onClick={() => setActiveView('directory')}
            className={`px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
              activeView === 'directory'
                ? 'bg-[#111111] text-white shadow-sm'
                : 'text-[#89817B] hover:text-[#242321]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Directory ({members.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveView('import')}
            className={`px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
              activeView === 'import'
                ? 'bg-[#111111] text-white shadow-sm'
                : 'text-[#89817B] hover:text-[#242321]'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Import from Sheets
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn-secondary text-xs"
            onClick={downloadSampleCsv}
          >
            <Download className="w-3.5 h-3.5" />
            Download Template
          </button>
          <button
            type="button"
            className="btn-primary text-xs"
            onClick={() => {
              setCreatedMemberInfo(null);
              setManualError('');
              setManualForm(EMPTY_MANUAL_FORM);
              setManualOpen(true);
            }}
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add Manually
          </button>
        </div>
      </div>

      {/* BULK IMPORT VIEW */}
      {activeView === 'import' && (
        <div className="space-y-5">
          {importError && (
            <Alert variant="error" onClose={() => setImportError('')}>
              {importError}
            </Alert>
          )}

          {/* Import Summary View after Confirm */}
          {importResult ? (
            <div className="card p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#ECF4EE] border border-[#CEE3D3] text-[#4F855A] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold font-display text-[#242321]">
                      Bulk Import Completed
                    </h3>
                    <p className="text-xs text-[#89817B] mt-0.5">
                      Records have been saved to <strong>{organization?.name}</strong> with isolated tenant permissions.
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button type="button" className="btn-secondary text-xs" onClick={resetImport}>
                    <Upload className="w-3.5 h-3.5" /> Import Another File
                  </button>
                  <button type="button" className="btn-primary text-xs" onClick={() => setActiveView('directory')}>
                    View Directory
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                <div className="p-3.5 rounded-2xl bg-[#ECF4EE] border border-[#CEE3D3]">
                  <p className="text-2xl font-extrabold font-display text-[#4F855A] tabular-nums">
                    {importResult.summary.imported}
                  </p>
                  <p className="text-[10px] font-bold uppercase text-[#4F855A]">Imported</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F3ECF8] border border-[#DECBEA]">
                  <p className="text-2xl font-extrabold font-display text-[#7D539C] tabular-nums">
                    {importResult.summary.teamLeadsCreated}
                  </p>
                  <p className="text-[10px] font-bold uppercase text-[#7D539C]">Team Leads</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#EBF2F9] border border-[#CFE0F0]">
                  <p className="text-2xl font-extrabold font-display text-[#4A78A8] tabular-nums">
                    {importResult.summary.employeesCreated}
                  </p>
                  <p className="text-[10px] font-bold uppercase text-[#4A78A8]">Employees</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FBF3E1] border border-[#F0DCB0]">
                  <p className="text-2xl font-extrabold font-display text-[#A97B1E] tabular-nums">
                    {importResult.summary.skippedDuplicates + (importResult.previewDuplicates || 0)}
                  </p>
                  <p className="text-[10px] font-bold uppercase text-[#A97B1E]">Skipped Dupes</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FAEBE8] border border-[#EFCBC5]">
                  <p className="text-2xl font-extrabold font-display text-[#BE5847] tabular-nums">
                    {importResult.summary.failed + (importResult.previewErrors || 0)}
                  </p>
                  <p className="text-[10px] font-bold uppercase text-[#BE5847]">Failed / Invalid</p>
                </div>
              </div>

              {importResult.emailDispatch && (
                <Alert
                  variant={importResult.emailDispatch.smtpConfigured ? 'success' : 'info'}
                  title={
                    importResult.emailDispatch.smtpConfigured
                      ? `Invite emails delivered: ${importResult.emailDispatch.sent}/${importResult.emailDispatch.total}`
                      : 'Invite emails logged (configure SMTP/Resend for live inbox delivery)'
                  }
                >
                  Copy the generated temporary passwords below to share immediately with imported members if needed.
                </Alert>
              )}

              {importResult.importedMembers?.length > 0 && (
                <div className="border border-[#E9DCD5] rounded-2xl overflow-hidden">
                  <div className="px-4 py-3 bg-[#F6EFE9] border-b border-[#E9DCD5] flex items-center justify-between">
                    <span className="text-xs font-bold text-[#242321]">
                      Imported Accounts ({importResult.importedMembers.length})
                    </span>
                    <button
                      type="button"
                      className="btn-secondary text-[11px] py-1 px-3"
                      onClick={() => {
                        const text = importResult.importedMembers
                          .map((m) => `${m.employee_id} | ${m.full_name} | ${m.email} | ${m.role} | TempPass: ${m.tempPassword}`)
                          .join('\n');
                        navigator.clipboard?.writeText(text);
                        pushToast('Copied imported credentials!', 'success');
                      }}
                    >
                      <Copy className="w-3 h-3" /> Copy Credentials
                    </button>
                  </div>
                  <div className="overflow-x-auto max-h-64">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="table-head">
                        <tr>
                          <th className="px-4 py-2.5">Emp ID</th>
                          <th className="px-4 py-2.5">Name / Email</th>
                          <th className="px-4 py-2.5">Role</th>
                          <th className="px-4 py-2.5">Team</th>
                          <th className="px-4 py-2.5">Temp Password</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFE4DC]">
                        {importResult.importedMembers.map((m) => (
                          <tr key={m.id}>
                            <td className="px-4 py-2.5 font-mono text-[#55514D]">{m.employee_id}</td>
                            <td className="px-4 py-2.5">
                              <p className="font-semibold text-[#242321]">{m.full_name}</p>
                              <p className="text-[10px] text-[#89817B]">{m.email}</p>
                            </td>
                            <td className="px-4 py-2.5"><Badge value={m.role.replace('_', ' ')} /></td>
                            <td className="px-4 py-2.5 text-[#55514D]">{m.team_name || '—'}</td>
                            <td className="px-4 py-2.5 font-mono font-bold text-[#E96335]">{m.tempPassword}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {(importResult.skipped?.length > 0 || importResult.failed?.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {importResult.skipped?.length > 0 && (
                    <div className="rounded-2xl border border-[#F0DCB0] bg-[#FBF3E1]/70 p-4 space-y-1.5">
                      <p className="font-bold text-[#845E14]">Skipped Duplicates ({importResult.skipped.length})</p>
                      {importResult.skipped.map((s, i) => (
                        <p key={i} className="text-[#6E4F12]">
                          Row {s.rowNumber}: {s.email || s.full_name} — {s.reason}
                        </p>
                      ))}
                    </div>
                  )}
                  {importResult.failed?.length > 0 && (
                    <div className="rounded-2xl border border-[#EFCBC5] bg-[#FAEBE8]/70 p-4 space-y-1.5">
                      <p className="font-bold text-[#BE5847]">Failed Records ({importResult.failed.length})</p>
                      {importResult.failed.map((f, i) => (
                        <p key={i} className="text-[#BE5847]">
                          Row {f.rowNumber}: {f.email || f.full_name} — {f.errors?.join('; ')}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : !previewState ? (
            /* Multi-Source Sheet Importer: File Upload / Google Sheets URL / Paste Rows */
            <div className="card p-6 sm:p-8 space-y-5">
              {/* Source Switcher */}
              <div className="flex flex-wrap items-center gap-2 p-1 rounded-full bg-[#F3EAE4] border border-[#E9DCD5] w-fit">
                {[
                  { id: 'file', label: 'Upload Sheet File', icon: Upload },
                  { id: 'gsheet', label: 'Google Sheets Link', icon: Link2 },
                  { id: 'paste', label: 'Copy & Paste Rows', icon: ClipboardPaste },
                ].map((src) => {
                  const Icon = src.icon;
                  const active = importSource === src.id;
                  return (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => {
                        setImportSource(src.id);
                        setImportError('');
                      }}
                      className={`px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                        active
                          ? 'bg-[#111111] text-white shadow-sm'
                          : 'text-[#89817B] hover:text-[#242321]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {src.label}
                    </button>
                  );
                })}
              </div>

              {importSource === 'file' && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) handleUploadFile(file);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`rounded-3xl border-2 border-dashed p-10 text-center cursor-pointer transition-all ${
                    dragActive
                      ? 'border-[#F27645] bg-[#FDECE4]/60'
                      : 'border-[#DCCDC5] bg-[#FBF6F2] hover:border-[#F27645]/70 hover:bg-[#FDECE4]/25'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,.tsv,.ods"
                    className="hidden"
                    onChange={(e) => handleUploadFile(e.target.files?.[0])}
                  />
                  {parsing ? (
                    <div className="flex flex-col items-center gap-3">
                      <Loader2 className="w-10 h-10 text-[#F27645] animate-spin" />
                      <p className="text-sm font-bold text-[#242321]">Analyzing spreadsheet &amp; detecting columns...</p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-14 h-14 rounded-2xl bg-[#FDECE4] border border-[#FAD5C5] text-[#F27645] flex items-center justify-center">
                        <Upload className="w-7 h-7" />
                      </div>
                      <div>
                        <p className="text-base font-extrabold font-display text-[#242321]">
                          Drag &amp; drop any Excel, ODS, CSV, or TSV sheet here
                        </p>
                        <p className="text-xs text-[#89817B] mt-1">
                          Supports <strong className="text-[#242321]">.xlsx</strong>, <strong className="text-[#242321]">.xls</strong>, <strong className="text-[#242321]">.ods</strong>, <strong className="text-[#242321]">.csv</strong>, and <strong className="text-[#242321]">.tsv</strong> (max 10 MB). Any column names work — we auto-detect and let you adjust mappings before importing.
                        </p>
                      </div>
                      <button type="button" className="btn-primary text-xs mt-1">
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        Browse File
                      </button>
                    </div>
                  )}
                </div>
              )}

              {importSource === 'gsheet' && (
                <form
                  onSubmit={handleImportGoogleSheet}
                  className="rounded-3xl border border-[#E9DCD5] bg-[#FBF6F2] p-6 sm:p-8 space-y-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-[#ECF4EE] border border-[#CEE3D3] text-[#4F855A] flex items-center justify-center shrink-0">
                      <Link2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-base font-extrabold font-display text-[#242321]">
                        Import Directly from Google Sheets
                      </h4>
                      <p className="text-xs text-[#89817B] mt-0.5">
                        Paste a Google Sheets link shared as <strong>&ldquo;Anyone with the link can view&rdquo;</strong>. Works with any column layout or tab (<code className="font-mono">gid=...</code>).
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="url"
                      className="input text-xs flex-1"
                      placeholder="https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0"
                      value={googleSheetUrl}
                      onChange={(e) => setGoogleSheetUrl(e.target.value)}
                      required
                    />
                    <button type="submit" disabled={parsing} className="btn-primary text-xs shrink-0 px-6">
                      {parsing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
                      {parsing ? 'Reading Sheet...' : 'Fetch & Preview'}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#89817B]">
                    If your sheet is private, switch to the <strong>Copy &amp; Paste Rows</strong> tab or download it as CSV/XLSX.
                  </p>
                </form>
              )}

              {importSource === 'paste' && (
                <form
                  onSubmit={handleImportPastedText}
                  className="rounded-3xl border border-[#E9DCD5] bg-[#FBF6F2] p-6 sm:p-8 space-y-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-[#EBF2F9] border border-[#CFE0F0] text-[#4A78A8] flex items-center justify-center shrink-0">
                      <ClipboardPaste className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-base font-extrabold font-display text-[#242321]">
                        Paste Rows from Any Sheet
                      </h4>
                      <p className="text-xs text-[#89817B] mt-0.5">
                        Copy cells (including header row) from <strong>Excel</strong>, <strong>Google Sheets</strong>, <strong>LibreOffice</strong>, or <strong>Notion</strong> and paste below — no file upload needed.
                      </p>
                    </div>
                  </div>
                  <textarea
                    rows={7}
                    className="input font-mono text-xs leading-relaxed"
                    placeholder={'Name\tEmail\tRole\tDepartment\tTeam\tSkills\tCapacity\nAarav Mehta\taarav@company.com\tTeam Lead\tEngineering\tCore\tNode.js, SQL\t80\nNeha Rao\tneha@company.com\tEmployee\tEngineering\tCore\tReact, TS\t80'}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    required
                  />
                  <div className="flex justify-end">
                    <button type="submit" disabled={parsing} className="btn-primary text-xs px-6">
                      {parsing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
                      {parsing ? 'Analyzing...' : 'Analyze Pasted Rows'}
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-4 rounded-2xl bg-[#F6EFE9] border border-[#E9DCD5]">
                  <p className="font-bold text-[#242321]">1. Smart Column Detection</p>
                  <p className="text-[#89817B] mt-1">
                    Automatically recognizes Employee ID, Name, Email, Role/Designation, Department, Team, Experience, Skills, and Capacity.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#F6EFE9] border border-[#E9DCD5]">
                  <p className="font-bold text-[#242321]">2. Preview &amp; Fix Before Import</p>
                  <p className="text-[#89817B] mt-1">
                    Review every row, remap columns, override Team Lead/Employee roles, and inspect validation errors before saving.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#F6EFE9] border border-[#E9DCD5]">
                  <p className="font-bold text-[#242321]">3. Duplicate &amp; Error Guard</p>
                  <p className="text-[#89817B] mt-1">
                    Detects duplicate emails, invalid formats, and missing required fields — imports only valid records safely.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            /* Column Mapping + Editable Preview Table */
            <div className="space-y-5">
              {/* File Header & Summary */}
              <div className="card p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#ECF4EE] border border-[#CEE3D3] text-[#4F855A] flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#242321] truncate">{previewState.filename}</p>
                    <p className="text-[11px] text-[#89817B]">
                      {previewState.totalRows} data row(s) detected · {previewState.headers.length} column(s)
                      {previewState.sheetNames?.length > 1 && ' · Select worksheet:'}
                    </p>
                  </div>
                  {previewState.sheetNames?.length > 1 && (
                    <select
                      className="input text-xs py-1.5 w-auto"
                      value={previewState.sheetName}
                      onChange={(e) => handleUploadFile(selectedFile, e.target.value)}
                    >
                      {previewState.sheetNames.map((sn) => (
                        <option key={sn} value={sn}>{sn}</option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="btn-secondary text-xs" onClick={resetImport}>
                    <X className="w-3.5 h-3.5" /> Change File
                  </button>
                  <button
                    type="button"
                    disabled={importing || includedValidCount === 0}
                    className="btn-primary text-xs"
                    onClick={handleConfirmImport}
                  >
                    {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    Import {includedValidCount} Valid Record{includedValidCount === 1 ? '' : 's'}
                  </button>
                </div>
              </div>

              {/* Column Mapping Editor */}
              <div className="card p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold font-display text-[#242321]">
                      Column Mapping (Auto-Detected)
                    </h4>
                    <p className="text-[11px] text-[#89817B]">
                      Adjust any mapping if your spreadsheet uses custom headers — preview re-validates automatically.
                    </p>
                  </div>
                  {revalidating && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#F27645]">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Re-validating...
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {(previewState.fieldDefs || []).map((field) => (
                    <div key={field.key} className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#55514D] flex items-center gap-1">
                        {field.label}
                        {field.required && <span className="text-[#C45D4D]">*</span>}
                      </label>
                      <select
                        className={`input text-xs py-1.5 ${
                          field.required && !previewState.mapping[field.key]
                            ? 'border-[#D97868] bg-[#FAEBE8]/40'
                            : ''
                        }`}
                        value={previewState.mapping[field.key] || ''}
                        onChange={(e) => handleMappingChange(field.key, e.target.value)}
                      >
                        <option value="">— Not mapped —</option>
                        {previewState.headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Validation Summary & Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {[
                    { id: 'ALL', label: `All (${previewState.summary.total})`, style: 'bg-[#242321] text-white' },
                    { id: 'VALID', label: `Valid (${previewState.summary.valid})`, style: 'bg-[#ECF4EE] text-[#4F855A] border border-[#CEE3D3]' },
                    { id: 'DUPLICATE', label: `Duplicates (${previewState.summary.duplicates})`, style: 'bg-[#FBF3E1] text-[#A97B1E] border border-[#F0DCB0]' },
                    { id: 'ERROR', label: `Errors (${previewState.summary.errors})`, style: 'bg-[#FAEBE8] text-[#BE5847] border border-[#EFCBC5]' },
                  ].map((pill) => {
                    const active = previewFilter === pill.id;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setPreviewFilter(pill.id)}
                        className={`px-3 py-1.5 rounded-full font-bold transition-all ${
                          active ? pill.style : 'bg-[#FCF8F4] text-[#89817B] border border-[#E9DCD5] hover:text-[#242321]'
                        }`}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#89817B]">
                  Ready: <strong className="text-[#242321]">{previewState.summary.teamLeads} Team Lead(s)</strong> · <strong className="text-[#242321]">{previewState.summary.employees} Employee(s)</strong>
                </p>
              </div>

              {/* Preview Table */}
              <div className="card overflow-hidden">
                <div className="overflow-x-auto max-h-[480px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="table-head sticky top-0 z-10">
                      <tr>
                        <th className="px-3 py-3 w-10">
                          <span className="sr-only">Include</span>
                        </th>
                        <th className="px-3 py-3">Row / Status</th>
                        <th className="px-3 py-3">Name / Emp ID</th>
                        <th className="px-3 py-3">Email</th>
                        <th className="px-3 py-3">Classification</th>
                        <th className="px-3 py-3">Dept / Team</th>
                        <th className="px-3 py-3">Exp / Cap</th>
                        <th className="px-3 py-3">Skills</th>
                        <th className="px-3 py-3">Validation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE4DC]">
                      {filteredPreviewRows.map(({ row, idx }) => (
                        <tr
                          key={row.rowNumber}
                          className={
                            row.status === 'ERROR'
                              ? 'bg-[#FAEBE8]/35'
                              : row.status === 'DUPLICATE'
                              ? 'bg-[#FBF3E1]/35'
                              : 'hover:bg-[#F6EFE9]/60'
                          }
                        >
                          <td className="px-3 py-2.5">
                            <input
                              type="checkbox"
                              checked={Boolean(row.include)}
                              disabled={row.status !== 'VALID'}
                              onChange={(e) =>
                                updatePreviewRow(idx, (r) => ({ ...r, include: e.target.checked }))
                              }
                              className="rounded border-[#DCCDC5] accent-[#F27645]"
                            />
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] text-[#89817B]">#{row.rowNumber}</span>
                              {row.status === 'VALID' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECF4EE] text-[#4F855A] text-[10px] font-bold">
                                  <CheckCircle2 className="w-3 h-3" /> Valid
                                </span>
                              ) : row.status === 'DUPLICATE' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FBF3E1] text-[#A97B1E] text-[10px] font-bold">
                                  <AlertTriangle className="w-3 h-3" /> Duplicate
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAEBE8] text-[#BE5847] text-[10px] font-bold">
                                  <XCircle className="w-3 h-3" /> Error
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 min-w-[140px]">
                            <p className="font-semibold text-[#242321]">{row.data.full_name || '—'}</p>
                            <p className="text-[10px] font-mono text-[#89817B]">
                              {row.data.employee_id || 'Auto ID'} · {row.data.title}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-[#55514D]">{row.data.email || '—'}</td>
                          <td className="px-3 py-2.5">
                            <select
                              className="input text-[11px] py-1 px-2 min-w-[112px]"
                              value={row.data.role}
                              onChange={(e) => {
                                const nextRole = e.target.value;
                                updatePreviewRow(idx, (r) => ({
                                  ...r,
                                  data: {
                                    ...r.data,
                                    role: nextRole,
                                    title:
                                      r.data.title === 'Team Lead' || r.data.title === 'Software Engineer' || r.data.title === 'Trainee'
                                        ? nextRole === 'TEAM_LEADER'
                                          ? 'Team Lead'
                                          : nextRole === 'TRAINEE'
                                          ? 'Trainee'
                                          : 'Software Engineer'
                                        : r.data.title,
                                  },
                                }));
                              }}
                            >
                              <option value="EMPLOYEE">Employee</option>
                              <option value="TEAM_LEADER">Team Lead</option>
                              <option value="TRAINEE">Trainee</option>
                            </select>
                          </td>
                          <td className="px-3 py-2.5 min-w-[130px]">
                            <p className="text-[#242321] font-medium">{row.data.department}</p>
                            <input
                              className="input text-[10px] py-0.5 px-2 mt-1"
                              placeholder="Team name"
                              value={row.data.team_name}
                              onChange={(e) =>
                                updatePreviewRow(idx, (r) => ({
                                  ...r,
                                  data: { ...r.data, team_name: e.target.value },
                                }))
                              }
                            />
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <p className="font-semibold text-[#242321]">{row.data.experience_level}</p>
                            <p className="text-[10px] text-[#89817B]">{row.data.max_capacity_hours}h max</p>
                          </td>
                          <td className="px-3 py-2.5 max-w-[160px]">
                            <div className="flex flex-wrap gap-1">
                              {(row.data.skills || []).slice(0, 3).map((s) => (
                                <span key={s} className="px-1.5 py-0.5 rounded-full bg-[#F3EAE4] text-[10px] text-[#55514D]">
                                  {s}
                                </span>
                              ))}
                              {(row.data.skills || []).length > 3 && (
                                <span className="text-[10px] text-[#89817B]">+{row.data.skills.length - 3}</span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 max-w-[200px] text-[10px] leading-snug">
                            {row.errors.map((e, i) => (
                              <p key={i} className="text-[#BE5847] font-semibold">{e}</p>
                            ))}
                            {row.warnings.map((w, i) => (
                              <p key={i} className="text-[#845E14]">{w}</p>
                            ))}
                            {row.errors.length === 0 && row.warnings.length === 0 && (
                              <span className="text-[#4F855A]">Ready to import</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* DIRECTORY VIEW */}
      {activeView === 'directory' && (
        <div className="space-y-6">
          {/* Teams Summary Strip */}
          {teams.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {teams.map((t) => (
                <div key={t.id} className="card p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold font-display text-[#242321] truncate">{t.name}</p>
                    <p className="text-[11px] text-[#89817B] truncate">
                      {t.department} · Lead: {t.leader_name || 'Unassigned'}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#F3EAE4] border border-[#E9DCD5] text-[11px] font-bold text-[#242321] shrink-0">
                    {t.member_count ?? 0} member{t.member_count === 1 ? '' : 's'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Organization Directory Table */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E9DCD5] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[15px] font-bold font-display text-[#242321]">
                  Organization Directory ({filteredMembers.length})
                </h3>
                <p className="text-xs text-[#89817B]">
                  All Team Leads, Employees, and Administrators inside {organization?.name}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#AAA19A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    className="input text-xs py-1.5 pl-8 w-48"
                    placeholder="Search people..."
                    value={dirSearch}
                    onChange={(e) => setDirSearch(e.target.value)}
                  />
                </div>
                <div className="flex items-center bg-[#F3EAE4] p-0.5 rounded-full border border-[#E9DCD5]">
                  {[
                    { id: 'ALL', label: `All (${roleCounts.ALL})` },
                    { id: 'TEAM_LEADER', label: `Leads (${roleCounts.TEAM_LEADER})` },
                    { id: 'EMPLOYEE', label: `Employees (${roleCounts.EMPLOYEE})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDirRoleFilter(tab.id)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-semibold transition-all ${
                        dirRoleFilter === tab.id
                          ? 'bg-[#242321] text-white'
                          : 'text-[#89817B] hover:text-[#242321]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredMembers.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No members match your filter"
                description="Use Bulk Import (Excel/CSV) or Add Manually to bring your team onboard."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="table-head">
                    <tr>
                      <th className="px-5 py-3">Member</th>
                      <th className="px-4 py-3">Emp ID</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Dept / Team(s)</th>
                      <th className="px-4 py-3">Skills</th>
                      <th className="px-5 py-3">Exp / Cap</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE4DC]">
                    {filteredMembers.map((m) => (
                      <tr key={m.id} className="hover:bg-[#F6EFE9]/60 transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={m.full_name} color={m.avatar_color} size="w-8 h-8 text-[11px]" />
                            <div>
                              <p className="font-semibold text-[#242321]">{m.full_name}</p>
                              <p className="text-[10px] text-[#89817B]">{m.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[#55514D]">{m.employee_id}</td>
                        <td className="px-4 py-3.5">
                          <Badge value={m.role.replace('_', ' ')} />
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-[#242321] font-medium">{m.team_names || '—'}</p>
                          <p className="text-[10px] text-[#89817B]">{m.department || m.title || '—'}</p>
                        </td>
                        <td className="px-4 py-3.5 max-w-[190px]">
                          {m.skills_list ? (
                            <div className="flex flex-wrap gap-1">
                              {m.skills_list.split(', ').slice(0, 3).map((sk) => (
                                <span key={sk} className="px-1.5 py-0.5 rounded-full bg-[#F3EAE4] border border-[#E9DCD5] text-[10px] text-[#55514D]">
                                  {sk}
                                </span>
                              ))}
                              {m.skills_list.split(', ').length > 3 && (
                                <span className="text-[10px] text-[#89817B]">
                                  +{m.skills_list.split(', ').length - 3}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[#AAA19A]">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap text-[#55514D]">
                          <p className="font-semibold text-[#242321]">{m.experience_level}</p>
                          <p className="text-[10px] text-[#89817B]">{m.max_capacity_hours || 80}h max</p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Email Notification Audit Log */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E9DCD5] flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#F27645]" />
              <div>
                <h3 className="text-[15px] font-bold font-display text-[#242321]">
                  Email Notification Audit Log
                </h3>
                <p className="text-xs text-[#89817B]">
                  Tracks invite emails and Product ID/Password dispatches within your organization (passwords masked)
                </p>
              </div>
            </div>
            {(orgData?.emailLogs || []).length === 0 ? (
              <EmptyState
                icon={Mail}
                title="No emails dispatched yet"
                description="Invites and Product ID/Password assignment emails appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="table-head">
                    <tr>
                      <th className="px-5 py-3">Recipient</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Subject</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-5 py-3">Sent At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE4DC]">
                    {orgData.emailLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#F6EFE9]/60">
                        <td className="px-5 py-3 font-medium text-[#242321]">{log.recipient_email}</td>
                        <td className="px-4 py-3 text-[#55514D]">{log.email_type.replace(/_/g, ' ')}</td>
                        <td className="px-4 py-3 text-[#55514D] max-w-xs truncate">{log.subject}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              log.delivery_status === 'SENT'
                                ? 'bg-[#ECF4EE] text-[#4F855A]'
                                : log.delivery_status === 'FAILED'
                                ? 'bg-[#FAEBE8] text-[#C45D4D]'
                                : 'bg-[#FBF3E1] text-[#845E14]'
                            }`}
                          >
                            {log.delivery_status === 'QUEUED_NO_SMTP' ? 'LOGGED' : log.delivery_status}
                          </span>
                        </td>
                        <td className="px-5 py-3 font-mono text-[11px] text-[#89817B]">
                          {String(log.created_at || '').slice(0, 16).replace('T', ' ')}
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

      {/* Add Manually Modal */}
      <Modal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="Add Member Manually"
        subtitle={`Create an individual Employee or Team Lead inside ${organization?.name || 'your organization'}.`}
      >
        <div className="space-y-4">
          {/* Role Toggle */}
          <div className="grid grid-cols-3 p-1 rounded-full bg-[#F3EAE4] border border-[#E9DCD5]">
            {[
              { value: 'EMPLOYEE', label: 'Employee' },
              { value: 'TEAM_LEADER', label: 'Team Lead' },
              { value: 'TRAINEE', label: 'Trainee' },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  setManualForm((prev) => ({
                    ...prev,
                    role: opt.value,
                    experienceLevel:
                      opt.value === 'TEAM_LEADER' ? 'LEAD' : opt.value === 'TRAINEE' ? 'JUNIOR' : 'MID',
                    maxCapacityHours: opt.value === 'TRAINEE' ? '60' : '80',
                  }))
                }
                className={`py-1.5 rounded-full text-xs font-bold transition-all ${
                  manualForm.role === opt.value
                    ? 'bg-[#111111] text-white'
                    : 'text-[#89817B] hover:text-[#242321]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {manualError && (
            <Alert variant="error" onClose={() => setManualError('')}>
              {manualError}
            </Alert>
          )}

          {createdMemberInfo && (
            <div className="rounded-2xl bg-[#ECF4EE] border border-[#CEE3D3] p-4 text-xs text-[#2D5535] space-y-1">
              <p className="font-bold">Account created for {createdMemberInfo.member.full_name}!</p>
              <p className="font-mono">
                ID: <strong>{createdMemberInfo.member.employee_id}</strong> · Email: <strong>{createdMemberInfo.member.email}</strong>
              </p>
              <p className="font-mono">
                Temp Password: <strong>{createdMemberInfo.tempPassword}</strong>
              </p>
              <p className="text-[11px]">
                {createdMemberInfo.emailDispatch?.smtpConfigured
                  ? 'Invite email sent with Organization Code and temporary password.'
                  : 'Invite recorded in email log (configure RESEND_API_KEY or SMTP_* for live inbox delivery).'}
              </p>
            </div>
          )}

          <form onSubmit={handleManualSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Full Name *</label>
                <input
                  className="input text-xs"
                  placeholder="Alex Morgan"
                  value={manualForm.fullName}
                  onChange={(e) => setManualForm({ ...manualForm, fullName: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="label">Employee ID (optional)</label>
                <input
                  className="input text-xs font-mono uppercase"
                  placeholder="Auto-generated if blank"
                  value={manualForm.employeeId}
                  onChange={(e) => setManualForm({ ...manualForm, employeeId: e.target.value.toUpperCase() })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Work Email *</label>
                <input
                  type="email"
                  className="input text-xs"
                  placeholder="alex@company.com"
                  value={manualForm.email}
                  onChange={(e) => setManualForm({ ...manualForm, email: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="label">Department *</label>
                <input
                  className="input text-xs"
                  placeholder="Engineering"
                  value={manualForm.department}
                  onChange={(e) => setManualForm({ ...manualForm, department: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Existing Team Assignment</label>
                <select
                  className="input text-xs"
                  value={manualForm.teamId}
                  onChange={(e) => setManualForm({ ...manualForm, teamId: e.target.value })}
                >
                  <option value="">Or create team by name →</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">New Team Name</label>
                <input
                  className="input text-xs"
                  placeholder="e.g. Mobile Platform"
                  value={manualForm.teamName}
                  onChange={(e) => setManualForm({ ...manualForm, teamName: e.target.value })}
                  disabled={Boolean(manualForm.teamId)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="label">Designation</label>
                <input
                  className="input text-xs"
                  placeholder={manualForm.role === 'TEAM_LEADER' ? 'Team Lead' : 'Software Engineer'}
                  value={manualForm.title}
                  onChange={(e) => setManualForm({ ...manualForm, title: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Experience Level</label>
                <select
                  className="input text-xs"
                  value={manualForm.experienceLevel}
                  onChange={(e) => setManualForm({ ...manualForm, experienceLevel: e.target.value })}
                >
                  <option value="JUNIOR">Junior</option>
                  <option value="MID">Mid-Level</option>
                  <option value="SENIOR">Senior</option>
                  <option value="LEAD">Lead</option>
                </select>
              </div>
              <div>
                <label className="label">Max Capacity (hrs)</label>
                <input
                  type="number"
                  min="1"
                  max="400"
                  className="input text-xs"
                  value={manualForm.maxCapacityHours}
                  onChange={(e) => setManualForm({ ...manualForm, maxCapacityHours: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">
                  Skills <span className="normal-case font-normal text-[#AAA19A]">(comma-separated{manualForm.role === 'TEAM_LEADER' ? ', optional' : ''})</span>
                </label>
                <input
                  className="input text-xs"
                  placeholder="React, Node.js, PostgreSQL"
                  value={manualForm.skills}
                  onChange={(e) => setManualForm({ ...manualForm, skills: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Temp Password (optional)</label>
                <input
                  type="text"
                  className="input text-xs font-mono"
                  placeholder="Auto-generated if blank"
                  value={manualForm.password}
                  onChange={(e) => setManualForm({ ...manualForm, password: e.target.value })}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary text-xs" onClick={() => setManualOpen(false)}>
                Close
              </button>
              <button type="submit" disabled={savingManual} className="btn-primary text-xs">
                {savingManual ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                Save {manualForm.role === 'TEAM_LEADER' ? 'Team Lead' : manualForm.role === 'TRAINEE' ? 'Trainee' : 'Employee'}
              </button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
