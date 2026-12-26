import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Zap, Lock, Mail, Loader2, ShieldCheck, Sparkles, BarChart3, Users, User, Briefcase } from 'lucide-react';
import { useAuth, roleHomePath } from '../context/AuthContext';
import { api } from '../api/client';
import { Alert } from '../components/ui';

export default function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Sign Up state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [title, setTitle] = useState('');
  const [experienceLevel, setExperienceLevel] = useState('MID');
  const [teamId, setTeamId] = useState('');
  const [teams, setTeams] = useState([]);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (mode !== 'signup' || teams.length > 0) return;
    api
      .get('/api/auth/teams')
      .then((res) => setTeams(Array.isArray(res?.teams) ? res.teams : []))
      .catch(() => {
        // Non-blocking: team selection is optional
      });
  }, [mode, teams.length]);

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
      // Role is determined strictly by the authenticated user's database record.
      const user = await login(identifier.trim(), password);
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
        title: title.trim(),
        experienceLevel,
        teamId: teamId ? Number(teamId) : null,
      });
      navigate(roleHomePath(user.role), { replace: true });
    } catch (err) {
      setError(err.message || 'Could not create account. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-white">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-slate-900 text-white p-12 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(79,70,229,0.35),transparent_55%),radial-gradient(circle_at_80%_80%,rgba(16,185,129,0.2),transparent_50%)]" />
        <div className="relative flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-600 flex items-center justify-center shadow-lg">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight">SprintIQ</p>
            <p className="text-xs text-slate-400">Enterprise AI Sprint Planning Platform</p>
          </div>
        </div>

        <div className="relative space-y-6 max-w-md">
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight">
            Intelligent sprint planning &amp; real-time execution control.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Transform project abstracts into structured sprint roadmaps, allocate work fairly using verified employee skills and capacity, and synchronize daily progress live across every role.
          </p>
          <div className="space-y-3 pt-2">
            {[
              { icon: Sparkles, title: 'AI Abstract-to-Sprint Engine', desc: 'Parses PDF/TXT abstracts into editable sprints, deliverables, and acceptance criteria.' },
              { icon: Users, title: 'Deterministic Capacity Allocation', desc: 'Workload-aware scoring prevents over-allocation with transparent explanations.' },
              { icon: BarChart3, title: 'Live Multi-Role Dashboards', desc: 'Instant WebSocket sync from daily employee updates to executive KPIs.' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4 text-brand-200" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="text-xs text-slate-400">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Role-based permissions enforced server-side from database records</span>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex items-center justify-center p-6 sm:p-12 bg-slate-50">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden justify-center mb-2">
            <div className="w-9 h-9 rounded-xl bg-brand-600 flex items-center justify-center text-white">
              <Zap className="w-5 h-5" />
            </div>
            <span className="text-lg font-bold text-slate-900">SprintIQ</span>
          </div>

          <div className="card p-8 shadow-sm">
            {/* Sign In / Sign Up Tabs */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 mb-6" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => switchMode('signin')}
                className={`py-2 text-sm font-semibold rounded-lg transition-all ${
                  mode === 'signin'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => switchMode('signup')}
                className={`py-2 text-sm font-semibold rounded-lg transition-all ${
                  mode === 'signup'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Sign Up
              </button>
            </div>

            <div className="mb-5">
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                {mode === 'signin' ? 'Sign in to SprintIQ' : 'Create your account'}
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                {mode === 'signin'
                  ? 'Enter your work email or employee ID to access your dashboard.'
                  : 'Register a new employee account to join SprintIQ.'}
              </p>
            </div>

            {error && (
              <div className="mb-4">
                <Alert variant="error" onClose={() => setError('')}>
                  {error}
                </Alert>
              </div>
            )}

            {mode === 'signin' ? (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <label htmlFor="identifier" className="label">
                    Email or Employee ID
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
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
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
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

                <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5 mt-2">
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    'Sign In'
                  )}
                </button>

                <p className="text-center text-xs text-slate-500 pt-1">
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="font-semibold text-brand-600 hover:text-brand-700"
                  >
                    Create one
                  </button>
                </p>
              </form>
            ) : (
              <form onSubmit={handleSignUp} className="space-y-3.5">
                <div>
                  <label htmlFor="fullName" className="label">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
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
                  <label htmlFor="signupEmail" className="label">
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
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
                    <label htmlFor="signupPassword" className="label">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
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
                    <label htmlFor="confirmPassword" className="label">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="confirmPassword"
                        type="password"
                        className="input pl-10"
                        placeholder="Repeat password"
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
                      Job Title <span className="text-slate-400 font-normal">(optional)</span>
                    </label>
                    <div className="relative">
                      <Briefcase className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="title"
                        type="text"
                        className="input pl-10"
                        placeholder="Software Engineer"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="experienceLevel" className="label">
                      Experience Level
                    </label>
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

                {teams.length > 0 && (
                  <div>
                    <label htmlFor="teamId" className="label">
                      Join Team <span className="text-slate-400 font-normal">(optional)</span>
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

                <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5 mt-2">
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Creating account...
                    </>
                  ) : (
                    'Create Account'
                  )}
                </button>

                <p className="text-center text-xs text-slate-500 pt-1">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="font-semibold text-brand-600 hover:text-brand-700"
                  >
                    Sign in
                  </button>
                </p>
              </form>
            )}

            <div className="mt-6 pt-5 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                {mode === 'signin'
                  ? 'Your workspace (Company Head, Team Leader, or Employee) is assigned automatically from your authenticated database profile.'
                  : 'New accounts are created as Employee accounts with default capacity (80 hrs/sprint). Contact an admin to request elevated roles.'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
