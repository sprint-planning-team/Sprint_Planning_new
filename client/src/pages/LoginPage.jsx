import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Zap, Lock, Mail, Loader2, ShieldCheck, Sparkles, BarChart3, Users } from 'lucide-react';
import { useAuth, roleHomePath } from '../context/AuthContext';
import { Alert } from '../components/ui';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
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

      {/* Right Login Form */}
      <div className="flex items-center justify-center p-6 sm:p-12 bg-slate-50">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden justify-center mb-2">
            <div className="w-9 h-9 rounded-xl bg-brand-600 flex items-center justify-center text-white">
              <Zap className="w-5 h-5" />
            </div>
            <span className="text-lg font-bold text-slate-900">SprintIQ</span>
          </div>

          <div className="card p-8 shadow-sm">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Sign in to SprintIQ</h2>
              <p className="text-sm text-slate-500 mt-1">
                Enter your work email or employee ID to access your dashboard.
              </p>
            </div>

            {error && (
              <div className="mb-4">
                <Alert variant="error" onClose={() => setError('')}>
                  {error}
                </Alert>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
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
                  'Login'
                )}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Your workspace (Company Head, Team Leader, or Employee) is assigned automatically from your authenticated database profile.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
