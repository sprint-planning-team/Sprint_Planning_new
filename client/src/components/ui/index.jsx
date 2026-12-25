import { AlertCircle, CheckCircle2, Info, Loader2, X, AlertTriangle } from 'lucide-react';

export function StatCard({ label, value, subtitle, icon: Icon, accent = 'indigo', trend }) {
  const accentMap = {
    indigo: 'bg-brand-50 text-brand-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-red-50 text-red-600',
    slate: 'bg-slate-100 text-slate-700',
    teal: 'bg-teal-50 text-teal-600',
  };
  return (
    <div className="card p-5 flex items-start justify-between gap-4 hover:shadow-md transition-shadow">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{value}</p>
        {subtitle && <p className="mt-1 text-xs text-slate-500 truncate">{subtitle}</p>}
        {trend && <p className="mt-1.5 text-xs font-medium text-emerald-600">{trend}</p>}
      </div>
      {Icon && (
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${accentMap[accent] || accentMap.indigo}`}>
          <Icon className="w-5 h-5" />
        </div>
      )}
    </div>
  );
}

const BADGE_STYLES = {
  ACTIVE: 'bg-brand-50 text-brand-700 border-brand-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DELAYED: 'bg-red-50 text-red-700 border-red-200',
  PLANNING: 'bg-amber-50 text-amber-700 border-amber-200',
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  PLANNED: 'bg-slate-100 text-slate-600 border-slate-200',
  ON_HOLD: 'bg-orange-50 text-orange-700 border-orange-200',
  NOT_STARTED: 'bg-slate-100 text-slate-600 border-slate-200',
  IN_PROGRESS: 'bg-blue-50 text-blue-700 border-blue-200',
  BLOCKED: 'bg-red-50 text-red-700 border-red-200',
  CRITICAL: 'bg-rose-50 text-rose-700 border-rose-200',
  HIGH: 'bg-orange-50 text-orange-700 border-orange-200',
  MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
  LOW: 'bg-slate-100 text-slate-600 border-slate-200',
  EXPERT: 'bg-purple-50 text-purple-700 border-purple-200',
  LEAD: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  SENIOR: 'bg-blue-50 text-blue-700 border-blue-200',
  MID: 'bg-teal-50 text-teal-700 border-teal-200',
  JUNIOR: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function Badge({ value, label, className = '' }) {
  const key = String(value || '').toUpperCase();
  const display = label || String(value || '').replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
        BADGE_STYLES[key] || 'bg-slate-100 text-slate-700 border-slate-200'
      } ${className}`}
    >
      {display}
    </span>
  );
}

export function ProgressBar({ value = 0, height = 'h-2', showLabel = false, color = '' }) {
  const pct = Math.min(100, Math.max(0, Number(value) || 0));
  const barColor =
    color || (pct >= 100 ? 'bg-emerald-500' : pct >= 60 ? 'bg-brand-600' : pct >= 30 ? 'bg-blue-500' : 'bg-amber-500');
  return (
    <div className="flex items-center gap-2 w-full">
      <div className={`flex-1 ${height} bg-slate-100 rounded-full overflow-hidden`}>
        <div className={`${height} ${barColor} rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
      </div>
      {showLabel && <span className="text-xs font-semibold text-slate-700 tabular-nums w-10 text-right">{Math.round(pct)}%</span>}
    </div>
  );
}

export function WorkloadBar({ current = 0, max = 80 }) {
  const pct = max > 0 ? Math.min(120, Math.round((current / max) * 100)) : 0;
  const color = pct > 100 ? 'bg-red-600' : pct >= 85 ? 'bg-amber-500' : pct >= 55 ? 'bg-brand-600' : 'bg-emerald-500';
  return (
    <div className="w-full min-w-[120px]">
      <div className="flex items-center justify-between text-[11px] mb-1">
        <span className="font-semibold text-slate-700 tabular-nums">
          {current}h / {max}h
        </span>
        <span className={`font-semibold tabular-nums ${pct > 100 ? 'text-red-600' : pct >= 85 ? 'text-amber-600' : 'text-slate-500'}`}>
          {pct}%
        </span>
      </div>
      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
        <div className={`h-2 ${color} rounded-full transition-all duration-300`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  );
}

export function Avatar({ name = '?', color = '#4F46E5', size = 'w-8 h-8 text-xs' }) {
  const initials = String(name)
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
  return (
    <div
      className={`${size} rounded-full text-white font-semibold flex items-center justify-center shrink-0 select-none`}
      style={{ backgroundColor: color || '#4F46E5' }}
    >
      {initials || '?'}
    </div>
  );
}

export function Spinner({ label = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-slate-500 gap-3">
      <Loader2 className="w-7 h-7 animate-spin text-brand-600" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function Alert({ variant = 'info', title, children, onClose }) {
  const styles = {
    info: { wrap: 'bg-blue-50 border-blue-200 text-blue-800', icon: Info },
    error: { wrap: 'bg-red-50 border-red-200 text-red-800', icon: AlertCircle },
    warning: { wrap: 'bg-amber-50 border-amber-200 text-amber-800', icon: AlertTriangle },
    success: { wrap: 'bg-emerald-50 border-emerald-200 text-emerald-800', icon: CheckCircle2 },
  };
  const cfg = styles[variant] || styles.info;
  const Icon = cfg.icon;
  return (
    <div className={`border rounded-lg p-3.5 flex items-start gap-2.5 text-sm ${cfg.wrap}`}>
      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        {title && <p className="font-semibold mb-0.5">{title}</p>}
        <div className="text-xs leading-relaxed">{children}</div>
      </div>
      {onClose && (
        <button onClick={onClose} className="p-0.5 opacity-70 hover:opacity-100">
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="text-center py-12 px-4">
      {Icon && (
        <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
          <Icon className="w-6 h-6" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, maxWidth = 'max-w-2xl', children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className={`relative w-full ${maxWidth} bg-white rounded-2xl shadow-xl border border-slate-200 max-h-[90vh] flex flex-col`}>
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', variant = 'primary', onConfirm, onCancel, loading = false }) {
  if (!open) return null;
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <p className="text-sm text-slate-600 leading-relaxed">{message}</p>
      <div className="mt-6 flex items-center justify-end gap-2.5">
        <button className="btn-secondary" onClick={onCancel} disabled={loading}>
          Cancel
        </button>
        <button
          className={variant === 'danger' ? 'btn-danger' : 'btn-primary'}
          onClick={onConfirm}
          disabled={loading}
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
