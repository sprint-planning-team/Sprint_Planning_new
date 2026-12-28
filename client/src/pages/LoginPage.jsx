import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Zap,
  Lock,
  Mail,
  Loader2,
  ShieldCheck,
  Sparkles,
  BarChart3,
  Users,
  User,
  Briefcase,
  Building2,
  KeyRound,
  Plus,
  Trash2,
  Copy,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { useAuth, roleHomePath } from '../context/AuthContext';
import { api } from '../api/client';
import { Alert } from '../components/ui';

const ORG_ROLES = [
  {
    value: 'EMPLOYEE',
    label: 'Employee',
    defaultExp: 'MID',
    placeholder: 'Software Engineer',
    hint: 'Requires your organization code from your Company Head.',
  },
  {
    value: 'TRAINEE',
    label: 'Trainee',
    defaultExp: 'JUNIOR',
    placeholder: 'Trainee / Intern',
    hint: 'Trainee workspace (60h/sprint). Requires your organization code.',
  },
  {
    value: 'TEAM_LEADER',
    label: 'Team Lead',
    defaultExp: 'LEAD',
    placeholder: 'Engineering Manager / Team Lead',
    hint: 'AI Planning Studio & allocation tools. Requires your organization code.',
  },
  {
    value: 'COMPANY_HEAD',
    label: 'Company Head',
    defaultExp: 'LEAD',
    placeholder: 'Head / Executive',
    hint: 'Create a new isolated organization or join an existing one with its unique code.',
  },
];

const emptyLeadRow = () => ({ fullName: '', email: '', teamName: '', password: '' });
const emptyEmployeeRow = () => ({
  fullName: '',
  email: '',
  title: '',
  teamName: '',
  experienceLevel: 'MID',
  skills: '',
  password: '',
});

export default function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [mode, setMode] = useState(
    searchParams.get('mode') === 'signup' ? 'signup' : 'signin'
  );
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Sign Up state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [orgRole, setOrgRole] = useState('EMPLOYEE');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [title, setTitle] = useState('');
  const [experienceLevel, setExperienceLevel] = useState('MID');
  const [teamId, setTeamId] = useState('');
  const [teams, setTeams] = useState([]);

  // Multi-organization state
  const [companyName, setCompanyName] = useState('');
  const [orgMode, setOrgMode] = useState('NEW'); // NEW | EXISTING
  const [orgCode, setOrgCode] = useState('');
  const [verifiedOrg, setVerifiedOrg] = useState(null);
  const [verifyingOrg, setVerifyingOrg] = useState(false);
  const [orgVerifyError, setOrgVerifyError] = useState('');

  // Onboarding Team Leads & Employees (for new organization)
  const [teamLeads, setTeamLeads] = useState([]);
  const [employees, setEmployees] = useState([]);

  // Post-creation summary for newly created organization
  const [createdOrgSummary, setCreatedOrgSummary] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const selectedRoleCfg = ORG_ROLES.find((r) => r.value === orgRole) || ORG_ROLES[0];
  const isCompanyHead = orgRole === 'COMPANY_HEAD';
  const needsExistingOrgCode = !isCompanyHead || orgMode === 'EXISTING';

  const handleSelectRole = (nextRole) => {
    setOrgRole(nextRole);
    const cfg = ORG_ROLES.find((r) => r.value === nextRole);
    if (cfg) setExperienceLevel(cfg.defaultExp);
    setTeamId('');
    setTeams([]);
    setVerifiedOrg(null);
    setOrgVerifyError('');
    setError('');
  };

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [serverStatus, setServerStatus] = useState('checking'); // checking | waking | ready | offline

  useEffect(() => {
    let active = true;
    let retryTimer = null;
    const wakeTimer = setTimeout(() => {
      if (active) setServerStatus((prev) => (prev === 'checking' ? 'waking' : prev));
    }, 1500);

    const retryDelays = [2000, 3000, 4000, 5000, 5000];
    const checkHealth = async (attempt = 0) => {
      try {
        await api.get('/api/health');
        if (active) {
          clearTimeout(wakeTimer);
          setServerStatus('ready');
        }
      } catch {
        if (!active) return;
        if (attempt < retryDelays.length) {
          setServerStatus((prev) => (prev === 'ready' ? 'ready' : 'waking'));
          retryTimer = setTimeout(() => checkHealth(attempt + 1), retryDelays[attempt]);
        } else {
          clearTimeout(wakeTimer);
          setServerStatus((prev) => (prev === 'ready' ? 'ready' : 'offline'));
        }
      }
    };

    checkHealth();

    return () => {
      active = false;
      clearTimeout(wakeTimer);
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, []);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setOrgVerifyError('');
  };

  const handleVerifyOrgCode = async () => {
    setOrgVerifyError('');
    setVerifiedOrg(null);
    setTeams([]);
    setTeamId('');
    const code = orgCode.trim().toUpperCase();
    if (!code) {
      setOrgVerifyError('Enter an organization code first.');
      return;
    }
    setVerifyingOrg(true);
    try {
      const res = await api.get(`/api/auth/verify-org?orgCode=${encodeURIComponent(code)}`);
      setVerifiedOrg(res.organization);
      setTeams(Array.isArray(res.teams) ? res.teams : []);
      if (isCompanyHead && !companyName.trim()) {
        setCompanyName(res.organization.name);
      }
    } catch (err) {
      setOrgVerifyError(err.message || 'Organization code not found.');
    } finally {
      setVerifyingOrg(false);
    }
  };

  const updateLeadRow = (idx, field, value) => {
    setTeamLeads((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)));
  };

  const updateEmployeeRow = (idx, field, value) => {
    setEmployees((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)));
  };

  const handleSignIn = async (e) => {
    e.preventDefault();
    setError('');
    if (!identifier.trim() || !password) {
      setError('Please enter your email or employee ID and password.');
      return;
    }
    setSubmitting(true);
    try {
      const user = await login(identifier.trim(), password);
      setServerStatus('ready');
      navigate(roleHomePath(user.role), { replace: true });
    } catch (err) {
      setError(err.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    setError('');
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (signupPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (signupPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (isCompanyHead && companyName.trim().length < 2) {
      setError('Please enter your company name.');
      return;
    }
    if (needsExistingOrgCode && !orgCode.trim()) {
      setError('Please enter your unique Organization Code.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await register({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password: signupPassword,
        role: orgRole,
        title: title.trim(),
        experienceLevel,
        teamId: !isCompanyHead && teamId ? Number(teamId) : null,
        companyName: isCompanyHead ? companyName.trim() : undefined,
        orgMode: isCompanyHead ? orgMode : undefined,
        orgCode: needsExistingOrgCode ? orgCode.trim().toUpperCase() : undefined,
        teamLeads: isCompanyHead && orgMode === 'NEW' ? teamLeads : undefined,
        employees: isCompanyHead && orgMode === 'NEW' ? employees : undefined,
      });
      setServerStatus('ready');

      if (res.isNewOrganization && res.organization?.org_code) {
        setCreatedOrgSummary({
          organization: res.organization,
          user: res.user,
          onboardedMembers: res.onboardedMembers || [],
          emailDispatch: res.emailDispatch || null,
        });
        return;
      }

      navigate(roleHomePath(res.user.role), { replace: true });
    } catch (err) {
      setError(err.message || 'Could not create account. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const leadTeamNames = Array.from(
    new Set(teamLeads.map((l) => l.teamName.trim()).filter(Boolean))
  );

  // Post-Creation Organization Code Confirmation View
  if (createdOrgSummary) {
    const { organization, onboardedMembers, emailDispatch, user } = createdOrgSummary;
    const copyCode = () => {
      navigator.clipboard?.writeText(organization.org_code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    };
    const copyAllSummary = () => {
      const lines = [
        `Organization: ${organization.name}`,
        `Organization Code: ${organization.org_code}`,
        '',
        ...onboardedMembers.map(
          (m) =>
            `${m.role === 'TEAM_LEADER' ? 'Team Lead' : 'Employee'}: ${m.full_name} | Email: ${m.email} | ID: ${m.employee_id} | Team: ${m.team_name} | Temp Password: ${m.tempPassword}`
        ),
      ];
      navigator.clipboard?.writeText(lines.join('\n'));
    };

    return (
      <div className="min-h-screen bg-[#F1E7E1] flex items-center justify-center p-6">
        <div className="w-full max-w-2xl card p-8 shadow-card-hover space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#ECF4EE] border border-[#CEE3D3] text-[#4F855A] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-extrabold font-display text-[#242321]">
                Organization Created!
              </h2>
              <p className="text-xs text-[#89817B] mt-1">
                <strong>{organization.name}</strong> is completely isolated from every other organization on SprintIQ.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#111111] text-white p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#B5AEA8] font-semibold">
                Your Unique Organization Code
              </p>
              <p className="text-2xl sm:text-3xl font-mono font-extrabold tracking-widest text-[#F27645] mt-1">
                {organization.org_code}
              </p>
              <p className="text-[11px] text-[#89817B] mt-1">
                Share this code only with authorized Company Heads, Team Leads, and Employees of {organization.name}.
              </p>
            </div>
            <button
              type="button"
              onClick={copyCode}
              className="px-4 py-2 rounded-full bg-white text-[#111111] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#FCF8F4]"
            >
              {copiedCode ? <CheckCircle2 className="w-3.5 h-3.5 text-[#4F855A]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCode ? 'Copied!' : 'Copy Code'}
            </button>
          </div>

          {onboardedMembers.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold font-display text-[#242321]">
                  Onboarded Team Leads &amp; Employees ({onboardedMembers.length})
                </h3>
                <button
                  type="button"
                  onClick={copyAllSummary}
                  className="btn-secondary text-[11px] py-1 px-3"
                >
                  <Copy className="w-3 h-3" /> Copy Credentials
                </button>
              </div>

              {emailDispatch && (
                <Alert
                  variant={emailDispatch.smtpConfigured ? 'success' : 'info'}
                  title={
                    emailDispatch.smtpConfigured
                      ? `Invite emails sent to ${emailDispatch.sent}/${emailDispatch.total} member(s)`
                      : 'Invite emails logged (SMTP not configured)'
                  }
                >
                  {emailDispatch.smtpConfigured
                    ? 'Every added Team Lead and Employee received the Organization Code and login credentials via email.'
                    : 'Credentials were saved in the Organization email log. Configure SMTP_* in .env for live inbox delivery, or share the credentials below.'}
                </Alert>
              )}

              <div className="border border-[#E9DCD5] rounded-2xl overflow-x-auto max-h-56">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="table-head">
                    <tr>
                      <th className="px-3.5 py-2.5">Name / Email</th>
                      <th className="px-3 py-2.5">Role</th>
                      <th className="px-3 py-2.5">Team</th>
                      <th className="px-3.5 py-2.5">Temp Password</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE4DC]">
                    {onboardedMembers.map((m) => (
                      <tr key={m.id}>
                        <td className="px-3.5 py-2.5">
                          <p className="font-semibold text-[#242321]">{m.full_name}</p>
                          <p className="text-[11px] text-[#89817B]">{m.email} · {m.employee_id}</p>
                        </td>
                        <td className="px-3 py-2.5 font-medium text-[#55514D]">
                          {m.role === 'TEAM_LEADER' ? 'Team Lead' : 'Employee'}
                        </td>
                        <td className="px-3 py-2.5 text-[#55514D]">{m.team_name}</td>
                        <td className="px-3.5 py-2.5 font-mono text-[#E96335] font-semibold">
                          {m.tempPassword}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-end pt-2 border-t border-[#E9DCD5]">
            <button
              type="button"
              className="btn-primary px-6 py-2.5"
              onClick={() => navigate(roleHomePath(user.role), { replace: true })}
            >
              Continue to Dashboard
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F1E7E1]">
      {/* Left Obsidian Brand Panel */}
      <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[#111111] text-white p-12 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_22%_18%,rgba(242,118,69,0.28),transparent_52%),radial-gradient(circle_at_85%_82%,rgba(181,141,209,0.16),transparent_50%)]" />
        <div className="relative flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3 hover:opacity-90 transition-opacity">
            <div className="w-10 h-10 rounded-xl bg-[#F27645] flex items-center justify-center shadow-pill">
              <Zap className="w-5 h-5 fill-current" />
            </div>
            <div>
              <p className="text-lg font-extrabold font-display tracking-tight">SprintIQ</p>
              <p className="text-[11px] text-[#89817B] uppercase tracking-wider">Multi-Org AI Sprint Platform</p>
            </div>
          </Link>
          <Link to="/" className="text-xs font-medium text-[#B5AEA8] hover:text-white transition-colors">
            ← Home
          </Link>
        </div>

        <div className="relative space-y-6 max-w-md">
          <h1 className="text-[34px] font-extrabold font-display leading-[1.12] tracking-tight text-white">
            Private, isolated workspaces for <span className="text-[#F27645]">every organization.</span>
          </h1>
          <p className="text-sm text-[#B5AEA8] leading-relaxed">
            Each company gets a unique Organization Code so zero data crosses tenant boundaries, and employees receive Product ID &amp; Password credentials directly by email on every assignment.
          </p>
          <div className="space-y-3.5 pt-2">
            {[
              { icon: Building2, title: 'Strict Multi-Organization Isolation', desc: 'Unique org codes guarantee one company can never view another.' },
              { icon: Mail, title: 'Email Credential Verification', desc: 'Product ID & Password emailed automatically upon task/sprint assignment.' },
              { icon: Sparkles, title: 'AI Sprint Planning Studio', desc: 'Converts project abstracts into balanced, validated sprint plans.' },
              { icon: BarChart3, title: 'Live Executive Oversight', desc: 'Real-time WebSocket progress sync scoped exclusively to your org.' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white/[0.07] border border-white/10 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4 text-[#F27645]" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="text-xs text-[#89817B]">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative flex items-center gap-2 text-xs text-[#89817B]">
          <ShieldCheck className="w-4 h-4 text-[#78AD83]" />
          <span>Tenant isolation &amp; encrypted credentials enforced server-side</span>
        </div>
      </div>

      {/* Right Warm Minimalist Auth Card */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10 overflow-y-auto">
        <div className={`w-full ${mode === 'signup' && isCompanyHead && orgMode === 'NEW' ? 'max-w-2xl' : 'max-w-md'} space-y-6 transition-all`}>
          <Link to="/" className="flex items-center gap-2.5 lg:hidden justify-center">
            <div className="w-9 h-9 rounded-xl bg-[#F27645] flex items-center justify-center text-white shadow-pill">
              <Zap className="w-5 h-5 fill-current" />
            </div>
            <span className="text-lg font-extrabold font-display text-[#242321]">SprintIQ</span>
          </Link>

          <div className="card p-7 sm:p-8 shadow-card-hover">
            {/* Sign In / Sign Up Switcher */}
            <div className="grid grid-cols-2 p-1 rounded-full bg-[#F3EAE4] border border-[#E9DCD5] mb-6" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => switchMode('signin')}
                className={`py-2 text-xs font-bold rounded-full transition-all ${
                  mode === 'signin'
                    ? 'bg-[#111111] text-white shadow-sm'
                    : 'text-[#89817B] hover:text-[#242321]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => switchMode('signup')}
                className={`py-2 text-xs font-bold rounded-full transition-all ${
                  mode === 'signup'
                    ? 'bg-[#111111] text-white shadow-sm'
                    : 'text-[#89817B] hover:text-[#242321]'
                }`}
              >
                Sign Up
              </button>
            </div>

            <div className="mb-5">
              <h2 className="text-2xl font-extrabold font-display text-[#242321] tracking-tight">
                {mode === 'signin' ? 'Welcome back' : 'Create your account'}
              </h2>
              <p className="text-xs text-[#89817B] mt-1">
                {mode === 'signin'
                  ? 'Enter your work email or employee ID to open your organization workspace.'
                  : 'Select your role and verify or register your organization for strict privacy.'}
              </p>
            </div>

            {serverStatus === 'waking' && !error && (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#F2D5C4] bg-[#FDF5EF] px-3.5 py-2.5 text-xs text-[#9A4A24]">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-[#F27645]" />
                <span>Waking up server — this can take 15–30 seconds on first visit.</span>
              </div>
            )}

            {error && (
              <div className="mb-4">
                <Alert variant="error" onClose={() => setError('')}>{error}</Alert>
              </div>
            )}

            {mode === 'signin' ? (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <label htmlFor="identifier" className="label">
                    Email or Employee ID
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#AAA19A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="identifier"
                      type="text"
                      className="input pl-10"
                      placeholder="name@company.com or EMP-001"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      autoComplete="username"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="password" className="label">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#AAA19A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="password"
                      type="password"
                      className="input pl-10"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      required
                    />
                  </div>
                </div>

                <button type="submit" disabled={submitting} className="btn-primary w-full py-3 mt-2">
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    'Sign In'
                  )}
                </button>

                <p className="text-center text-xs text-[#89817B] pt-1">
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="font-semibold text-[#F27645] hover:text-[#E96335]"
                  >
                    Create one
                  </button>
                </p>
              </form>
            ) : (
              <form onSubmit={handleSignUp} className="space-y-4">
                <div>
                  <label className="label">Role in Organization</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Role in Organization">
                    {ORG_ROLES.map((r) => {
                      const active = orgRole === r.value;
                      return (
                        <button
                          key={r.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => handleSelectRole(r.value)}
                          className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-all text-center ${
                            active
                              ? 'bg-[#111111] border-[#111111] text-white shadow-sm'
                              : 'bg-white/70 border-[#E9DCD5] text-[#55514D] hover:border-[#F27645] hover:text-[#242321]'
                          }`}
                        >
                          {r.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Company Head: Organization Name + New vs Existing */}
                {isCompanyHead && (
                  <div className="rounded-2xl bg-[#F6EFE9]/80 border border-[#E9DCD5] p-4 space-y-3.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#242321]">
                      <Building2 className="w-4 h-4 text-[#F27645]" />
                      Organization Setup
                    </div>

                    <div>
                      <label htmlFor="companyName" className="label">Company Name *</label>
                      <input
                        id="companyName"
                        type="text"
                        className="input"
                        placeholder="e.g. Acme Technologies Pvt Ltd"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        required
                      />
                    </div>

                    <div>
                      <label className="label">Is this a new or existing organization?</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setOrgMode('NEW');
                            setOrgVerifyError('');
                            setVerifiedOrg(null);
                          }}
                          className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                            orgMode === 'NEW'
                              ? 'bg-[#F27645] border-[#F27645] text-white'
                              : 'bg-white/80 border-[#E9DCD5] text-[#55514D]'
                          }`}
                        >
                          New Organization
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOrgMode('EXISTING');
                            setOrgVerifyError('');
                          }}
                          className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                            orgMode === 'EXISTING'
                              ? 'bg-[#111111] border-[#111111] text-white'
                              : 'bg-white/80 border-[#E9DCD5] text-[#55514D]'
                          }`}
                        >
                          Already Existing
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Organization Code Verification (Existing Org Company Head OR Team Lead / Employee / Trainee) */}
                {needsExistingOrgCode && (
                  <div className="rounded-2xl bg-[#F6EFE9]/80 border border-[#E9DCD5] p-4 space-y-2.5">
                    <label htmlFor="orgCode" className="label mb-0">
                      Unique Organization Code *
                    </label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <KeyRound className="w-4 h-4 text-[#AAA19A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="orgCode"
                          type="text"
                          className="input pl-10 font-mono uppercase text-xs"
                          placeholder="e.g. ORG-SPRINTIQ"
                          value={orgCode}
                          onChange={(e) => {
                            setOrgCode(e.target.value.toUpperCase());
                            setVerifiedOrg(null);
                            setOrgVerifyError('');
                          }}
                          required
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleVerifyOrgCode}
                        disabled={verifyingOrg}
                        className="btn-secondary text-xs px-4 shrink-0"
                      >
                        {verifyingOrg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Verify'}
                      </button>
                    </div>
                    {orgVerifyError && (
                      <p className="text-[11px] font-medium text-[#C45D4D]">{orgVerifyError}</p>
                    )}
                    {verifiedOrg && (
                      <p className="text-[11px] font-semibold text-[#4F855A] flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verified: {verifiedOrg.name} ({verifiedOrg.org_code})
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="fullName" className="label">Full Name *</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#AAA19A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="fullName"
                        type="text"
                        className="input pl-10"
                        placeholder="Jane Doe"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        autoComplete="name"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="signupEmail" className="label">Work Email *</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#AAA19A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="signupEmail"
                        type="email"
                        className="input pl-10"
                        placeholder="jane@company.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoComplete="email"
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="signupPassword" className="label">Password *</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#AAA19A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="signupPassword"
                        type="password"
                        className="input pl-10"
                        placeholder="Min 8 chars"
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="confirmPassword" className="label">Confirm Password *</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#AAA19A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="confirmPassword"
                        type="password"
                        className="input pl-10"
                        placeholder="Repeat"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="title" className="label">
                      Job Title <span className="normal-case font-normal text-[#AAA19A]">(optional)</span>
                    </label>
                    <div className="relative">
                      <Briefcase className="w-4 h-4 text-[#AAA19A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="title"
                        type="text"
                        className="input pl-10"
                        placeholder={selectedRoleCfg.placeholder}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="experienceLevel" className="label">Experience</label>
                    <select
                      id="experienceLevel"
                      className="input"
                      value={experienceLevel}
                      onChange={(e) => setExperienceLevel(e.target.value)}
                    >
                      <option value="JUNIOR">Junior</option>
                      <option value="MID">Mid-Level</option>
                      <option value="SENIOR">Senior</option>
                      <option value="LEAD">Lead</option>
                    </select>
                  </div>
                </div>

                {!isCompanyHead && teams.length > 0 && (
                  <div>
                    <label htmlFor="teamId" className="label">
                      Join Team in {verifiedOrg?.name || 'Organization'}{' '}
                      <span className="normal-case font-normal text-[#AAA19A]">(optional)</span>
                    </label>
                    <select
                      id="teamId"
                      className="input"
                      value={teamId}
                      onChange={(e) => setTeamId(e.target.value)}
                    >
                      <option value="">No team yet</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.department})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* NEW ORGANIZATION: Team Leads & Employees Onboarding Data */}
                {isCompanyHead && orgMode === 'NEW' && (
                  <div className="space-y-4 pt-2 border-t border-[#E9DCD5]">
                    {/* Team Leads */}
                    <div className="rounded-2xl bg-[#FBF6F2] border border-[#E9DCD5] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-[#242321] flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-[#F27645]" />
                            Team Leads Data
                          </p>
                          <p className="text-[10px] text-[#89817B]">
                            Add Team Leads and their teams (blank password auto-generates &amp; emails invite).
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTeamLeads((prev) => [...prev, emptyLeadRow()])}
                          className="btn-secondary text-[11px] py-1 px-2.5"
                        >
                          <Plus className="w-3 h-3" /> Add Team Lead
                        </button>
                      </div>

                      {teamLeads.length === 0 ? (
                        <p className="text-[11px] text-[#89817B] italic">
                          No team leads added yet. You can add them now or later inside your dashboard.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {teamLeads.map((lead, idx) => (
                            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white/80 p-2.5 rounded-xl border border-[#E9DCD5]">
                              <input
                                className="input text-xs py-1.5 sm:col-span-3"
                                placeholder="Full name *"
                                value={lead.fullName}
                                onChange={(e) => updateLeadRow(idx, 'fullName', e.target.value)}
                              />
                              <input
                                type="email"
                                className="input text-xs py-1.5 sm:col-span-3"
                                placeholder="Work email *"
                                value={lead.email}
                                onChange={(e) => updateLeadRow(idx, 'email', e.target.value)}
                              />
                              <input
                                className="input text-xs py-1.5 sm:col-span-3"
                                placeholder="Team name (e.g. Core)"
                                value={lead.teamName}
                                onChange={(e) => updateLeadRow(idx, 'teamName', e.target.value)}
                              />
                              <input
                                type="text"
                                className="input text-xs py-1.5 sm:col-span-2"
                                placeholder="Pass (auto)"
                                value={lead.password}
                                onChange={(e) => updateLeadRow(idx, 'password', e.target.value)}
                              />
                              <button
                                type="button"
                                onClick={() => setTeamLeads((prev) => prev.filter((_, i) => i !== idx))}
                                className="p-1.5 text-[#89817B] hover:text-[#C45D4D] sm:col-span-1 justify-self-center"
                                aria-label="Remove team lead"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Employees */}
                    <div className="rounded-2xl bg-[#FBF6F2] border border-[#E9DCD5] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-[#242321] flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-[#4C7BB0]" />
                            Employees Data
                          </p>
                          <p className="text-[10px] text-[#89817B]">
                            Add employees with their email (used to deliver Product ID &amp; Password on task assignment).
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setEmployees((prev) => [...prev, emptyEmployeeRow()])}
                          className="btn-secondary text-[11px] py-1 px-2.5"
                        >
                          <Plus className="w-3 h-3" /> Add Employee
                        </button>
                      </div>

                      {employees.length === 0 ? (
                        <p className="text-[11px] text-[#89817B] italic">
                          No employees added yet. You can add them now or later from Organization &amp; People.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          <datalist id="org-lead-teams">
                            {leadTeamNames.map((t) => (
                              <option key={t} value={t} />
                            ))}
                          </datalist>
                          {employees.map((emp, idx) => (
                            <div key={idx} className="bg-white/80 p-2.5 rounded-xl border border-[#E9DCD5] space-y-2">
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                <input
                                  className="input text-xs py-1.5 sm:col-span-4"
                                  placeholder="Full name *"
                                  value={emp.fullName}
                                  onChange={(e) => updateEmployeeRow(idx, 'fullName', e.target.value)}
                                />
                                <input
                                  type="email"
                                  className="input text-xs py-1.5 sm:col-span-4"
                                  placeholder="Work email *"
                                  value={emp.email}
                                  onChange={(e) => updateEmployeeRow(idx, 'email', e.target.value)}
                                />
                                <input
                                  list="org-lead-teams"
                                  className="input text-xs py-1.5 sm:col-span-3"
                                  placeholder="Team name"
                                  value={emp.teamName}
                                  onChange={(e) => updateEmployeeRow(idx, 'teamName', e.target.value)}
                                />
                                <button
                                  type="button"
                                  onClick={() => setEmployees((prev) => prev.filter((_, i) => i !== idx))}
                                  className="p-1.5 text-[#89817B] hover:text-[#C45D4D] sm:col-span-1 justify-self-center"
                                  aria-label="Remove employee"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <input
                                  className="input text-xs py-1.5"
                                  placeholder="Job title (e.g. Backend Dev)"
                                  value={emp.title}
                                  onChange={(e) => updateEmployeeRow(idx, 'title', e.target.value)}
                                />
                                <input
                                  className="input text-xs py-1.5"
                                  placeholder="Skills (comma-separated)"
                                  value={emp.skills}
                                  onChange={(e) => updateEmployeeRow(idx, 'skills', e.target.value)}
                                />
                                <select
                                  className="input text-xs py-1.5"
                                  value={emp.experienceLevel}
                                  onChange={(e) => updateEmployeeRow(idx, 'experienceLevel', e.target.value)}
                                >
                                  <option value="JUNIOR">Junior</option>
                                  <option value="MID">Mid-Level</option>
                                  <option value="SENIOR">Senior</option>
                                  <option value="LEAD">Lead</option>
                                </select>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <button type="submit" disabled={submitting} className="btn-primary w-full py-3 mt-1">
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {isCompanyHead && orgMode === 'NEW' ? 'Creating Organization...' : 'Creating account...'}
                    </>
                  ) : isCompanyHead && orgMode === 'NEW' ? (
                    'Create Organization & Generate Code'
                  ) : (
                    'Create Account'
                  )}
                </button>

                <p className="text-center text-xs text-[#89817B] pt-1">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="font-semibold text-[#F27645] hover:text-[#E96335]"
                  >
                    Sign in
                  </button>
                </p>
              </form>
            )}

            <div className="mt-6 pt-5 border-t border-[#E9DCD5] flex items-center gap-2 text-[11px] text-[#89817B]">
              <ShieldCheck className="w-4 h-4 text-[#78AD83] shrink-0" />
              <span>
                {mode === 'signin'
                  ? 'Your workspace & organization data are isolated strictly from other companies.'
                  : selectedRoleCfg.hint}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
