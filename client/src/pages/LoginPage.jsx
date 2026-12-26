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
    hint: 'Employee workspace (80h/sprint default capacity).',
  },
  {
    value: 'TRAINEE',
    label: 'Trainee',
    defaultExp: 'JUNIOR',
    placeholder: 'Trainee / Intern',
    hint: 'Trainee workspace (Employee permissions, 60h/sprint capacity).',
  },
  {
    value: 'TEAM_LEADER',
    label: 'Team Lead',
    defaultExp: 'LEAD',
    placeholder: 'Engineering Manager / Team Lead',
    hint: 'Team Lead workspace with AI Planning Studio and allocation tools.',
  },
  {
    value: 'COMPANY_HEAD',
    label: 'Company Head',
    defaultExp: 'LEAD',
    placeholder: 'Head / Executive',
    hint: 'Executive workspace with read-only visibility across all teams.',
  },
];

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

  const selectedRoleCfg = ORG_ROLES.find((r) => r.value === orgRole) || ORG_ROLES[0];

  const handleSelectRole = (nextRole) => {
    setOrgRole(nextRole);
    const cfg = ORG_ROLES.find((r) => r.value === nextRole);
    if (cfg) setExperienceLevel(cfg.defaultExp);
    if (nextRole === 'COMPANY_HEAD') setTeamId('');
  };

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [serverStatus, setServerStatus] = useState('checking'); // checking | waking | ready | offline

  useEffect(() => {
    let active = true;
    const wakeTimer = setTimeout(() => {
      if (active) setServerStatus((prev) => (prev === 'checking' ? 'waking' : prev));
    }, 1500);

    api
      .get('/api/health')
      .then(() => {
        if (active) setServerStatus('ready');
      })
      .catch(() => {
        if (active) setServerStatus('offline');
      })
      .finally(() => {
        clearTimeout(wakeTimer);
      });

    return () => {
      active = false;
      clearTimeout(wakeTimer);
    };
  }, []);

  useEffect(() => {
    if (mode !== 'signup' || teams.length > 0 || serverStatus === 'checking') return;
    api
      .get('/api/auth/teams')
      .then((res) => setTeams(Array.isArray(res?.teams) ? res.teams : []))
      .catch(() => {});
  }, [mode, teams.length, serverStatus]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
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

    setSubmitting(true);
    try {
      const user = await register({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password: signupPassword,
        role: orgRole,
        title: title.trim(),
        experienceLevel,
        teamId: orgRole !== 'COMPANY_HEAD' && teamId ? Number(teamId) : null,
      });
      setServerStatus('ready');
      navigate(roleHomePath(user.role), { replace: true });
    } catch (err) {
      setError(err.message || 'Could not create account. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-[#F1E7E1]">
      {/* Left Obsidian Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-[#111111] text-white p-12 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_22%_18%,rgba(242,118,69,0.28),transparent_52%),radial-gradient(circle_at_85%_82%,rgba(181,141,209,0.16),transparent_50%)]" />
        <div className="relative flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3 hover:opacity-90 transition-opacity">
            <div className="w-10 h-10 rounded-xl bg-[#F27645] flex items-center justify-center shadow-pill">
              <Zap className="w-5 h-5 fill-current" />
            </div>
            <div>
              <p className="text-lg font-extrabold font-display tracking-tight">SprintIQ</p>
              <p className="text-[11px] text-[#89817B] uppercase tracking-wider">Enterprise AI Sprint Platform</p>
            </div>
          </Link>
          <Link to="/" className="text-xs font-medium text-[#B5AEA8] hover:text-white transition-colors">
            ← Home
          </Link>
        </div>

        <div className="relative space-y-6 max-w-md">
          <h1 className="text-[36px] font-extrabold font-display leading-[1.12] tracking-tight text-white">
            Warm clarity for <span className="text-[#F27645]">high-velocity</span> engineering teams.
          </h1>
          <p className="text-sm text-[#B5AEA8] leading-relaxed">
            Turn project abstracts into editable sprint roadmaps, allocate work fairly with verified employee capacity, and sync live progress across every role.
          </p>
          <div className="space-y-3.5 pt-2">
            {[
              { icon: Sparkles, title: 'AI Sprint Planning Studio', desc: 'Parses PDF/TXT abstracts into sprints, tasks, risks, and acceptance criteria.' },
              { icon: Users, title: 'Workload-Aware Allocation', desc: 'Deterministic capacity checks prevent over-allocation with clear explanations.' },
              { icon: BarChart3, title: 'Real-Time Executive Visibility', desc: 'Live WebSocket updates from daily employee logs straight to dashboards.' },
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
          <span>Role-based permissions enforced server-side from Neon PostgreSQL</span>
        </div>
      </div>

      {/* Right Warm Minimalist Auth Card */}
      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-6">
          <Link to="/" className="flex items-center gap-2.5 lg:hidden justify-center">
            <div className="w-9 h-9 rounded-xl bg-[#F27645] flex items-center justify-center text-white shadow-pill">
              <Zap className="w-5 h-5 fill-current" />
            </div>
            <span className="text-lg font-extrabold font-display text-[#242321]">SprintIQ</span>
          </Link>

          <div className="card p-8 shadow-card-hover">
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
                  ? 'Enter your work email or employee ID to open your dashboard.'
                  : 'Choose your role in the organization to create your SprintIQ account.'}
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
              <form onSubmit={handleSignUp} className="space-y-3.5">
                <div>
                  <label htmlFor="fullName" className="label">Full Name</label>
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
                  <label htmlFor="signupEmail" className="label">Work Email</label>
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="signupPassword" className="label">Password</label>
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
                    <label htmlFor="confirmPassword" className="label">Confirm Password</label>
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

                <div>
                  <label className="label">Role in Organization</label>
                  <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Role in Organization">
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

                {teams.length > 0 && orgRole !== 'COMPANY_HEAD' && (
                  <div>
                    <label htmlFor="teamId" className="label">
                      Join Team <span className="normal-case font-normal text-[#AAA19A]">(optional)</span>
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

                <button type="submit" disabled={submitting} className="btn-primary w-full py-3 mt-1">
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Creating account...
                    </>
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
                  ? 'Your workspace role is resolved strictly from your authenticated database profile.'
                  : selectedRoleCfg.hint}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
