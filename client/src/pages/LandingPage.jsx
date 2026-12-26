import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Zap,
  Sparkles,
  Users,
  ShieldCheck,
  Wifi,
  ArrowRight,
  FileText,
  SlidersHorizontal,
  Rocket,
  CheckCircle2,
  BarChart3,
  LayoutDashboard,
  CheckSquare,
  Cpu,
  ChevronRight,
  Menu,
  X,
  Play,
  Pause,
} from 'lucide-react';
import { useAuth, roleHomePath } from '../context/AuthContext';

const FEATURES = [
  {
    icon: Sparkles,
    title: 'AI Sprint Decomposition',
    desc: 'Upload PDF/TXT abstracts or paste project scope. Live LLMs (Groq, OpenAI, Gemini) extract objectives, modules, risks, and multi-sprint plans.',
    accent: 'bg-[#FDECE4] text-[#F27645]',
  },
  {
    icon: Users,
    title: 'Capacity-Aware Allocation',
    desc: 'Deterministic scoring balances skill match (45), experience (20), capacity headroom (15), fairness (12), and deadline fit (8) — never over-allocating.',
    accent: 'bg-[#EBF2F9] text-[#4C7BB0]',
  },
  {
    icon: ShieldCheck,
    title: 'Strict Role-Based Access',
    desc: 'Dedicated permissions for Company Heads, Team Leaders, and Employees, enforced server-side with JWT verification against PostgreSQL.',
    accent: 'bg-[#ECF4EE] text-[#4F855A]',
  },
  {
    icon: Wifi,
    title: 'Real-Time Dashboard Sync',
    desc: 'Every immutable daily employee log recalculates task, sprint, and project progress transactionally and pushes live updates over WebSockets.',
    accent: 'bg-[#F3ECF8] text-[#8658A8]',
  },
];

const STEPS = [
  {
    number: '01',
    icon: FileText,
    title: 'Upload your project abstract',
    desc: 'Add your project title, team, dates, optional target sprint count, and paste text or drop a PDF/TXT/MD abstract.',
  },
  {
    number: '02',
    icon: SlidersHorizontal,
    title: 'Refine generated sprints',
    desc: 'Review extracted objectives, modules, risks, and edit sprint goals, hours, priorities, skills, and acceptance criteria.',
  },
  {
    number: '03',
    icon: Rocket,
    title: 'Allocate fairly & launch live',
    desc: 'Inspect match explanations, override assignments with automatic capacity re-checks, and track daily logs across every dashboard.',
  },
];

const ROLE_TABS = [
  {
    id: 'COMPANY_HEAD',
    label: 'Company Head',
    icon: BarChart3,
    tagline: 'Executive visibility across every team, sprint, and deadline.',
    bullets: [
      'Read-only org KPIs, active projects, and completion trends',
      'Team-by-team velocity comparisons and status breakdowns',
      'Drill-down views into sprint timelines, risks, and delayed tasks',
      'Live activity feed synced directly from daily team updates',
    ],
    metrics: [
      { label: 'Active Projects', value: '12', tone: 'text-white' },
      { label: 'On-Time Rate', value: '91%', tone: 'text-[#9DD0A7]' },
      { label: 'At-Risk Tasks', value: '3', tone: 'text-[#F6A786]' },
    ],
    previewLabel: 'Organization Snapshot',
  },
  {
    id: 'TEAM_LEADER',
    label: 'Team Leader',
    icon: LayoutDashboard,
    tagline: 'Turn new abstracts into launched, fairly balanced sprint plans.',
    bullets: [
      'AI Sprint Planning Studio with PDF/TXT upload & editable cards',
      'Workload-aware task allocation with clear scoring explanations',
      'Manual reassignment overrides guarded by hard capacity limits',
      'Team member skills, experience levels, and sprint capacity editor',
    ],
    metrics: [
      { label: 'Sprint Coverage', value: '100%', tone: 'text-white' },
      { label: 'Avg Utilization', value: '74%', tone: 'text-[#9DD0A7]' },
      { label: 'Over-Allocated', value: '0', tone: 'text-[#9DD0A7]' },
    ],
    previewLabel: 'Team Capacity Health',
  },
  {
    id: 'EMPLOYEE',
    label: 'Employee',
    icon: CheckSquare,
    tagline: 'Clear daily focus with zero spreadsheet busywork.',
    bullets: [
      'Focused workspace showing active projects and assigned tasks',
      'One-form daily progress updates with hours, blockers, and status',
      'Immutable daily progress log preserving full delivery history',
      'Instant sync keeping leaders and executives updated automatically',
    ],
    metrics: [
      { label: 'Assigned Tasks', value: '4', tone: 'text-white' },
      { label: 'Sprint Progress', value: '68%', tone: 'text-[#F6A786]' },
      { label: 'Hours Logged', value: '26h', tone: 'text-[#9DD0A7]' },
    ],
    previewLabel: 'My Sprint Workspace',
  },
];

const REEL_SCENES = [
  {
    code: '01 / 04',
    title: 'Analyzing Project Abstract',
    detail: 'Extracting objectives, modules, risks & exact tech stack with AI',
    badge: 'AI Intake',
  },
  {
    code: '02 / 04',
    title: 'Building Balanced Sprints',
    detail: 'Structuring 4 domain-specific sprints across the full deadline',
    badge: 'Roadmap',
  },
  {
    code: '03 / 04',
    title: 'Optimizing Team Capacity',
    detail: 'Matching skills & workload fairness — 0 engineers over-allocated',
    badge: 'Allocation',
  },
  {
    code: '04 / 04',
    title: 'Live Hologram Telemetry',
    detail: 'Daily progress updates synced instantaneously over WebSockets',
    badge: 'Real-Time',
  },
];

const HOLO_PARTICLES = [
  { left: '26%', bottom: '28%', delay: '0s', size: 'w-1.5 h-1.5', color: 'bg-cyan-300' },
  { left: '38%', bottom: '22%', delay: '1.1s', size: 'w-1 h-1', color: 'bg-amber-300' },
  { left: '50%', bottom: '25%', delay: '0.5s', size: 'w-1.5 h-1.5', color: 'bg-cyan-200' },
  { left: '59%', bottom: '20%', delay: '2.1s', size: 'w-1 h-1', color: 'bg-sky-300' },
  { left: '68%', bottom: '24%', delay: '1.6s', size: 'w-1.5 h-1.5', color: 'bg-cyan-300' },
  { left: '44%', bottom: '26%', delay: '2.8s', size: 'w-1 h-1', color: 'bg-amber-200' },
  { left: '64%', bottom: '27%', delay: '3.2s', size: 'w-1 h-1', color: 'bg-cyan-200' },
];

function HologramVideoShowcase() {
  const [playing, setPlaying] = useState(true);
  const [sceneIdx, setSceneIdx] = useState(0);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setSceneIdx((prev) => (prev + 1) % REEL_SCENES.length);
    }, 3600);
    return () => clearInterval(timer);
  }, [playing]);

  const scene = REEL_SCENES[sceneIdx];
  const pauseStyle = { animationPlayState: playing ? 'running' : 'paused' };

  return (
    <div className="rounded-[28px] bg-[#061119] border border-cyan-400/25 p-2.5 sm:p-3 shadow-[0_24px_60px_-15px_rgba(0,180,220,0.22),0_20px_50px_-20px_rgba(0,0,0,0.65)]">
      <div className="relative aspect-[16/10] w-full rounded-[20px] overflow-hidden bg-[#061119]">
        {/* Animated cinematic Ken Burns layer */}
        <img
          src="/hero-cyan-hud.jpg"
          alt="Engineers interacting with a transparent glowing cyan wireframe AI hologram HUD"
          className="absolute inset-0 w-full h-full object-cover object-center animate-hero-kenburns select-none"
          style={pauseStyle}
        />

        {/* Rotating translucent SVG HUD reticle rings over the glass core */}
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center animate-holo-flicker"
          style={pauseStyle}
        >
          <svg
            viewBox="0 0 240 240"
            className="w-[42%] max-w-[230px] aspect-square -translate-y-[2%] mix-blend-screen opacity-75 drop-shadow-[0_0_12px_rgba(34,211,238,0.65)]"
          >
            <g className="origin-center animate-spin-slow" style={pauseStyle}>
              <circle
                cx="120"
                cy="120"
                r="98"
                fill="none"
                stroke="#67E8F9"
                strokeWidth="1"
                strokeDasharray="18 10 4 10"
                strokeOpacity="0.65"
              />
              <circle
                cx="120"
                cy="120"
                r="82"
                fill="none"
                stroke="#FDE68A"
                strokeWidth="1.2"
                strokeDasharray="36 62 18 48"
                strokeOpacity="0.55"
              />
            </g>
            <g className="origin-center animate-spin-slow-reverse" style={pauseStyle}>
              <circle
                cx="120"
                cy="120"
                r="62"
                fill="none"
                stroke="#22D3EE"
                strokeWidth="1.5"
                strokeDasharray="14 8 3 8"
                strokeOpacity="0.8"
              />
              <circle
                cx="120"
                cy="120"
                r="38"
                fill="none"
                stroke="#A5F3FC"
                strokeWidth="1"
                strokeDasharray="6 6"
                strokeOpacity="0.7"
              />
            </g>
          </svg>
        </div>

        {/* Ambient cyan glow pulsing over center projection */}
        <div
          className="pointer-events-none absolute left-[24%] top-[18%] w-[52%] h-[56%] rounded-full bg-[radial-gradient(circle,rgba(34,211,238,0.28)_0%,rgba(253,230,138,0.08)_46%,transparent_72%)] mix-blend-screen animate-holo-pulse"
          style={pauseStyle}
        />

        {/* Cyan holographic laser scanline sweep */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="w-full h-24 bg-[linear-gradient(to_bottom,transparent,rgba(34,211,238,0.16),rgba(165,243,252,0.22),transparent)] animate-holo-scan"
            style={pauseStyle}
          />
        </div>

        {/* Subtle glowing blueprint corner brackets */}
        <div className="pointer-events-none absolute inset-2.5">
          <span className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-cyan-300/60 rounded-tl-md" />
          <span className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-cyan-300/60 rounded-tr-md" />
          <span className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-cyan-300/40 rounded-bl-md" />
          <span className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-cyan-300/40 rounded-br-md" />
        </div>

        {/* Floating ambient cyan/amber particles */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {HOLO_PARTICLES.map((p, i) => (
            <span
              key={i}
              className={`absolute rounded-full ${p.size} ${p.color} shadow-[0_0_8px_rgba(34,211,238,0.9)] animate-holo-float`}
              style={{
                left: p.left,
                bottom: p.bottom,
                animationDelay: p.delay,
                ...pauseStyle,
              }}
            />
          ))}
        </div>

        {/* Soft edge vignette for crisp HUD legibility */}
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,rgba(6,17,25,0.6)_0%,transparent_28%,transparent_58%,rgba(6,17,25,0.9)_100%)]" />

        {/* Top HUD Bar */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#06131C]/75 backdrop-blur-md border border-cyan-300/30 text-[10px] font-semibold text-cyan-100">
            <span
              className={`w-2 h-2 rounded-full ${
                playing
                  ? 'bg-cyan-300 shadow-[0_0_8px_rgba(103,232,249,0.95)] animate-pulse'
                  : 'bg-[#89817B]'
              }`}
            />
            <span>{playing ? 'HOLOGRAM LIVE · AI SYSTEM' : 'PAUSED'}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#06131C]/75 backdrop-blur-md border border-cyan-300/25 text-[10px] font-semibold text-cyan-50">
              <Cpu className="w-3 h-3 text-amber-300" />
              groq:openai/gpt-oss-120b
            </span>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="w-7 h-7 rounded-full bg-[#06131C]/80 backdrop-blur-md border border-cyan-300/35 text-cyan-100 flex items-center justify-center hover:bg-cyan-400 hover:text-[#061119] hover:border-cyan-300 transition-colors"
              aria-label={playing ? 'Pause hologram animation' : 'Play hologram animation'}
              title={playing ? 'Pause animation' : 'Play animation'}
            >
              {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 ml-0.5" />}
            </button>
          </div>
        </div>

        {/* Bottom Animated Reel Overlay */}
        <div className="absolute bottom-3 left-3 right-3 rounded-2xl bg-[#06131C]/80 backdrop-blur-md border border-cyan-300/25 p-3.5 overflow-hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] font-mono font-bold text-cyan-300">
                  {scene.code}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-cyan-400/15 border border-cyan-300/25 text-amber-200 text-[9px] font-bold uppercase tracking-wider">
                  {scene.badge}
                </span>
              </div>
              <p className="text-xs sm:text-[13px] font-bold font-display text-white truncate">
                {scene.title}
              </p>
              <p className="text-[11px] text-cyan-100/75 truncate">{scene.detail}</p>
            </div>

            {/* Scene selector dots */}
            <div className="flex items-center gap-1.5 shrink-0">
              {REEL_SCENES.map((s, idx) => (
                <button
                  key={s.code}
                  type="button"
                  onClick={() => setSceneIdx(idx)}
                  aria-label={`Show scene ${idx + 1}: ${s.title}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === sceneIdx
                      ? 'w-5 bg-cyan-300 shadow-[0_0_8px_rgba(103,232,249,0.8)]'
                      : 'w-1.5 bg-cyan-100/30 hover:bg-cyan-100/60'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Looping progress scrubber */}
          <div className="mt-2.5 h-[2px] w-full rounded-full bg-cyan-100/15 overflow-hidden">
            <div
              key={`${sceneIdx}-${playing}`}
              className={`h-full rounded-full bg-gradient-to-r from-cyan-400 via-cyan-200 to-amber-300 ${
                playing ? 'animate-reel-progress' : ''
              }`}
              style={!playing ? { width: '50%' } : undefined}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const { user, loading } = useAuth();
  const [activeRoleId, setActiveRoleId] = useState('TEAM_LEADER');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeRole = ROLE_TABS.find((r) => r.id === activeRoleId) || ROLE_TABS[1];
  const dashboardPath = user ? roleHomePath(user.role) : '/login';

  return (
    <div className="min-h-screen bg-[#F1E7E1] text-[#55514D] flex flex-col">
      {/* Sticky Warm Glass Navbar */}
      <header className="sticky top-0 z-30 bg-[#F1E7E1]/85 backdrop-blur-md border-b border-[#E9DCD5]">
        <div className="max-w-[1240px] mx-auto px-5 sm:px-8 h-[72px] flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-[#F27645] flex items-center justify-center text-white shadow-pill">
              <Zap className="w-4 h-4 fill-current" />
            </div>
            <div>
              <p className="text-[16px] font-extrabold font-display text-[#242321] leading-none tracking-tight">
                SprintIQ
              </p>
              <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-[#89817B] mt-0.5">
                AI Sprint Platform
              </p>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[#55514D]">
            <a href="#features" className="hover:text-[#242321] transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#242321] transition-colors">
              How It Works
            </a>
            <a href="#roles" className="hover:text-[#242321] transition-colors">
              Roles
            </a>
            <a href="#stack" className="hover:text-[#242321] transition-colors">
              Architecture
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            {!loading && user ? (
              <Link to={dashboardPath} className="btn-primary px-5 py-2">
                Open Dashboard
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn-secondary px-4 py-2">
                  Sign In
                </Link>
                <Link to="/login?mode=signup" className="btn-primary px-5 py-2">
                  Get Started
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-2 rounded-full bg-[#FCF8F4] border border-[#E9DCD5] text-[#242321]"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E9DCD5] bg-[#FCF8F4] px-5 py-4 space-y-3">
            <div className="flex flex-col gap-2 text-sm font-medium text-[#242321]">
              <a href="#features" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Features
              </a>
              <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                How It Works
              </a>
              <a href="#roles" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Roles
              </a>
              <a href="#stack" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Architecture
              </a>
            </div>
            <div className="pt-3 border-t border-[#E9DCD5] flex flex-col gap-2">
              {!loading && user ? (
                <Link to={dashboardPath} className="btn-primary w-full">
                  Open Dashboard
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <>
                  <Link to="/login" className="btn-secondary w-full">
                    Sign In
                  </Link>
                  <Link to="/login?mode=signup" className="btn-primary w-full">
                    Get Started
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_80%_20%,rgba(242,118,69,0.12),transparent_42%),radial-gradient(circle_at_12%_80%,rgba(181,141,209,0.10),transparent_40%)]" />
          <div className="relative max-w-[1240px] mx-auto px-5 sm:px-8 pt-14 pb-16 lg:pt-20 lg:pb-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FCF8F4] border border-[#E9DCD5] text-[11px] font-semibold text-[#242321] shadow-card">
                <span className="w-2 h-2 rounded-full bg-[#F27645] animate-pulse" />
                <span>AI-Powered Sprint Planning &amp; Capacity Allocation</span>
              </div>

              <h1 className="text-[38px] sm:text-[48px] lg:text-[54px] font-extrabold font-display text-[#242321] leading-[1.08] tracking-[-0.025em]">
                Turn project abstracts into{' '}
                <span className="text-[#F27645]">balanced sprints</span> in seconds.
              </h1>

              <p className="text-[15px] sm:text-base text-[#55514D] leading-relaxed max-w-xl">
                Upload a PDF or paste your project scope. SprintIQ uses live LLMs to build editable, multi-sprint roadmaps, assigns work fairly within real employee capacity, and syncs progress across every role in real time.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {!loading && user ? (
                  <Link to={dashboardPath} className="btn-primary px-6 py-3 text-[15px]">
                    Go to My Dashboard
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                ) : (
                  <>
                    <Link to="/login?mode=signup" className="btn-primary px-6 py-3 text-[15px]">
                      Start Planning Free
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <Link to="/login" className="btn-secondary px-6 py-3 text-[15px]">
                      Sign In
                    </Link>
                  </>
                )}
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-1 px-2 py-2 text-sm font-semibold text-[#55514D] hover:text-[#F27645] transition-colors"
                >
                  See how it works
                  <ChevronRight className="w-4 h-4" />
                </a>
              </div>

              <div className="pt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#89817B]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#78AD83]" />
                  Live LLM + NLP fallback
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#78AD83]" />
                  Zero over-allocation checks
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#78AD83]" />
                  WebSocket live updates
                </span>
              </div>
            </div>

            {/* Right Animated AI Hologram Showcase */}
            <div className="lg:col-span-6">
              <HologramVideoShowcase />
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="max-w-[1240px] mx-auto px-5 sm:px-8 py-16 lg:py-20">
          <div className="max-w-2xl mb-12">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#F27645] mb-2">
              Core Platform
            </p>
            <h2 className="text-3xl sm:text-4xl font-extrabold font-display text-[#242321] tracking-tight">
              Built for clear plans, fair workloads, and live execution.
            </h2>
            <p className="text-sm sm:text-[15px] text-[#89817B] mt-3 leading-relaxed">
              Every step from abstract intake to daily employee progress runs in one connected workspace — backed by Neon PostgreSQL and transparent allocation math.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="card-interactive p-6 flex flex-col gap-4">
                  <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${feat.accent}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-[16px] font-bold font-display text-[#242321]">
                      {feat.title}
                    </h3>
                    <p className="text-xs sm:text-[13px] text-[#55514D] mt-2 leading-relaxed">
                      {feat.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="max-w-[1240px] mx-auto px-5 sm:px-8 py-12 lg:py-16">
          <div className="card p-7 sm:p-10 lg:p-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#F27645] mb-2">
                  Workflow
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold font-display text-[#242321] tracking-tight">
                  From abstract to active sprint in 3 steps
                </h2>
              </div>
              <Link
                to={user ? dashboardPath : '/login?mode=signup'}
                className="btn-secondary text-xs shrink-0"
              >
                Try the Planning Studio
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.number}
                    className="rounded-2xl bg-[#F6EFE9]/80 border border-[#E9DCD5] p-6 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-xl bg-[#111111] text-white flex items-center justify-center">
                        <Icon className="w-4 h-4 text-[#F27645]" />
                      </div>
                      <span className="text-xs font-extrabold font-display text-[#C7B4AA] tracking-wider">
                        STEP {step.number}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-[15px] font-bold font-display text-[#242321]">
                        {step.title}
                      </h3>
                      <p className="text-xs sm:text-[13px] text-[#55514D] mt-1.5 leading-relaxed">
                        {step.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Interactive Role Showcase */}
        <section id="roles" className="max-w-[1240px] mx-auto px-5 sm:px-8 py-16 lg:py-20">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#F27645] mb-2">
              Tailored Workspaces
            </p>
            <h2 className="text-3xl sm:text-4xl font-extrabold font-display text-[#242321] tracking-tight">
              One platform, built for every role
            </h2>
            <p className="text-sm text-[#89817B] mt-3">
              Permissions are enforced server-side from your authenticated database profile so every team member sees exactly what they need.
            </p>
          </div>

          <div className="flex justify-center mb-8">
            <div className="inline-flex flex-wrap justify-center p-1.5 rounded-full bg-[#FCF8F4] border border-[#E9DCD5] gap-1 shadow-card">
              {ROLE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = tab.id === activeRoleId;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveRoleId(tab.id)}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all ${
                      active
                        ? 'bg-[#111111] text-white shadow-sm'
                        : 'text-[#55514D] hover:text-[#242321] hover:bg-[#F6EFE9]'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#F27645]' : ''}`} />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="card p-7 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FDECE4] text-[#E96335] text-[11px] font-bold">
                <activeRole.icon className="w-3.5 h-3.5" />
                {activeRole.label} View
              </div>
              <h3 className="text-2xl font-extrabold font-display text-[#242321] leading-snug">
                {activeRole.tagline}
              </h3>
              <ul className="space-y-3">
                {activeRole.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2.5 text-sm text-[#55514D]">
                    <CheckCircle2 className="w-4 h-4 text-[#78AD83] shrink-0 mt-0.5" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2">
                <Link
                  to={user ? dashboardPath : '/login'}
                  className="btn-primary text-xs px-5 py-2.5"
                >
                  Open {activeRole.label} Workspace
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-3xl bg-[#111111] border border-[#262422] p-6 text-white space-y-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#89817B]">
                    {activeRole.previewLabel}
                  </p>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#9DD0A7]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#78AD83]" />
                    Live
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {activeRole.metrics.map((m) => (
                    <div
                      key={m.label}
                      className="rounded-2xl bg-white/[0.06] border border-white/[0.08] p-3.5 text-center"
                    >
                      <p className={`text-xl font-extrabold font-display ${m.tone}`}>{m.value}</p>
                      <p className="text-[10px] text-[#89817B] mt-1">{m.label}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-4 flex items-center justify-between gap-3 text-xs">
                  <span className="text-[#B5AEA8]">Role enforcement</span>
                  <span className="inline-flex items-center gap-1.5 text-[#FCF8F4] font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#78AD83]" />
                    Verified via PostgreSQL
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Architecture Strip */}
        <section id="stack" className="max-w-[1240px] mx-auto px-5 sm:px-8 pb-16">
          <div className="rounded-2xl bg-[#FCF8F4] border border-[#E9DCD5] px-6 py-5 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs font-semibold text-[#89817B]">
            <span className="text-[#242321] uppercase tracking-wider text-[10px]">Powered by</span>
            <span>React + Vite + Tailwind</span>
            <span>Node.js &amp; Express API</span>
            <span>Neon PostgreSQL</span>
            <span>WebSockets Real-Time</span>
            <span>Groq / OpenAI / Gemini LLMs</span>
          </div>
        </section>

        {/* Bottom Obsidian CTA */}
        <section className="max-w-[1240px] mx-auto px-5 sm:px-8 pb-20">
          <div className="rounded-[28px] bg-[#111111] border border-[#262422] px-7 py-12 sm:px-12 sm:py-16 text-center relative overflow-hidden">
            <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_20%_20%,rgba(242,118,69,0.24),transparent_48%),radial-gradient(circle_at_85%_85%,rgba(181,141,209,0.18),transparent_48%)]" />
            <div className="relative max-w-2xl mx-auto space-y-5">
              <h2 className="text-3xl sm:text-4xl font-extrabold font-display text-white tracking-tight">
                Ready to turn ideas into shipped sprints?
              </h2>
              <p className="text-sm sm:text-[15px] text-[#B5AEA8] leading-relaxed">
                Create an account to explore the AI Sprint Planning Studio, balance team workloads deterministically, and keep every stakeholder in sync.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {!loading && user ? (
                  <Link to={dashboardPath} className="btn-primary px-7 py-3 text-[15px]">
                    Open Dashboard
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                ) : (
                  <>
                    <Link to="/login?mode=signup" className="btn-primary px-7 py-3 text-[15px]">
                      Create Free Account
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <Link
                      to="/login"
                      className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-white/10 border border-white/15 text-white text-[15px] font-semibold hover:bg-white/15 transition-all"
                    >
                      Sign In
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E9DCD5] bg-[#FCF8F4]/70">
        <div className="max-w-[1240px] mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#89817B]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#F27645] flex items-center justify-center text-white">
              <Zap className="w-3.5 h-3.5 fill-current" />
            </div>
            <span className="font-bold font-display text-[#242321]">SprintIQ</span>
            <span className="hidden sm:inline">· AI Sprint Planning &amp; Project Management</span>
          </div>

          <div className="flex items-center gap-5 font-medium">
            <a href="#features" className="hover:text-[#242321] transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#242321] transition-colors">
              Workflow
            </a>
            <a href="#roles" className="hover:text-[#242321] transition-colors">
              Roles
            </a>
            <Link to="/login" className="hover:text-[#242321] transition-colors">
              Sign In
            </Link>
            <Link to="/login?mode=signup" className="hover:text-[#242321] transition-colors">
              Sign Up
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
