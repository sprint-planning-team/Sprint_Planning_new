import {
  AlertCircle,
  CheckCircle2,
  Info,
  Loader2,
  X,
  AlertTriangle,
  Search,
  Calendar,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const KPI_TONES = {
  orange: { bg: 'bg-[#FDECE4]', text: 'text-[#F27645]', ring: 'ring-[#F27645]/10' },
  indigo: { bg: 'bg-[#FDECE4]', text: 'text-[#F27645]', ring: 'ring-[#F27645]/10' },
  emerald: { bg: 'bg-[#ECF4EE]', text: 'text-[#5A9366]', ring: 'ring-[#78AD83]/15' },
  success: { bg: 'bg-[#ECF4EE]', text: 'text-[#5A9366]', ring: 'ring-[#78AD83]/15' },
  amber: { bg: 'bg-[#FBF3E1]', text: 'text-[#B88928]', ring: 'ring-[#E6B95F]/15' },
  warning: { bg: 'bg-[#FBF3E1]', text: 'text-[#B88928]', ring: 'ring-[#E6B95F]/15' },
  red: { bg: 'bg-[#FAEBE8]', text: 'text-[#C45D4D]', ring: 'ring-[#D97868]/15' },
  danger: { bg: 'bg-[#FAEBE8]', text: 'text-[#C45D4D]', ring: 'ring-[#D97868]/15' },
  blue: { bg: 'bg-[#EBF2F9]', text: 'text-[#5483B5]', ring: 'ring-[#78A6D5]/15' },
  teal: { bg: 'bg-[#EBF2F9]', text: 'text-[#5483B5]', ring: 'ring-[#78A6D5]/15' },
  lavender: { bg: 'bg-[#F3ECF8]', text: 'text-[#8F65AE]', ring: 'ring-[#B58DD1]/15' },
  slate: { bg: 'bg-[#EFE6DF]', text: 'text-[#55514D]', ring: 'ring-[#89817B]/10' },
};

export function KPIStatCard({
  label,
  value,
  subtitle,
  icon: Icon,
  accent = 'orange',
  trend,
  trendTone = 'positive',
  onClick,
}) {
  const tone = KPI_TONES[accent] || KPI_TONES.orange;
  const trendColor =
    trendTone === 'negative'
      ? 'text-[#C45D4D]'
      : trendTone === 'neutral'
      ? 'text-[#89817B]'
      : 'text-[#5A9366]';

  const interactiveProps = onClick
    ? {
        role: 'button',
        tabIndex: 0,
        onClick,
        onKeyDown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        },
      }
    : {};

  return (
    <div
      {...interactiveProps}
      className={`card-interactive p-5 flex flex-col justify-between gap-3 group ${
        onClick
          ? 'cursor-pointer hover:border-[#F27645]/60 focus:outline-none focus:ring-2 focus:ring-[#F27645]/40'
          : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        {Icon ? (
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ring-4 ${tone.bg} ${tone.text} ${tone.ring} transition-transform duration-200 group-hover:scale-105`}
          >
            <Icon className="w-[18px] h-[18px]" strokeWidth={2} />
          </div>
        ) : (
          <span />
        )}
        {trend && (
          <span className={`text-[11px] font-semibold leading-tight text-right ${trendColor}`}>
            {trend}
          </span>
        )}
      </div>

      <div className="min-w-0">
        <p className="text-[12px] font-medium text-[#89817B] truncate">{label}</p>
        <p className="mt-1 text-[28px] leading-none font-bold font-display text-[#242321] tabular-nums tracking-tight">
          {value}
        </p>
        {subtitle && (
          <p className="mt-2 text-[11px] text-[#89817B] truncate flex items-center justify-between gap-2">
            <span className="truncate">{subtitle}</span>
            {onClick && (
              <span className="text-[#F27645] font-semibold opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                View →
              </span>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

// Backwards-compatible alias
export const StatCard = KPIStatCard;

const BADGE_STYLES = {
  ACTIVE: 'bg-[#EBF2F9] text-[#4A78A8] border-[#CFE0F0]',
  ONGOING: 'bg-[#EBF2F9] text-[#4A78A8] border-[#CFE0F0]',
  COMPLETED: 'bg-[#ECF4EE] text-[#4F855A] border-[#CEE3D3]',
  DELAYED: 'bg-[#FAEBE8] text-[#BE5847] border-[#EFCBC5]',
  AT_RISK: 'bg-[#FAEBE8] text-[#BE5847] border-[#EFCBC5]',
  PLANNING: 'bg-[#FBF3E1] text-[#A97B1E] border-[#F0DCB0]',
  DRAFT: 'bg-[#F3EAE4] text-[#55514D] border-[#E2D4CC]',
  PLANNED: 'bg-[#F3EAE4] text-[#55514D] border-[#E2D4CC]',
  ON_HOLD: 'bg-[#FDECE4] text-[#D15B2E] border-[#F6C8B5]',
  NOT_STARTED: 'bg-[#F3EAE4] text-[#6D6661] border-[#E2D4CC]',
  IN_PROGRESS: 'bg-[#EBF2F9] text-[#4A78A8] border-[#CFE0F0]',
  BLOCKED: 'bg-[#FAEBE8] text-[#BE5847] border-[#EFCBC5]',
  CRITICAL: 'bg-[#FAEBE8] text-[#BE5847] border-[#EFCBC5]',
  HIGH: 'bg-[#FDECE4] text-[#D15B2E] border-[#F6C8B5]',
  MEDIUM: 'bg-[#FBF3E1] text-[#A97B1E] border-[#F0DCB0]',
  LOW: 'bg-[#ECF4EE] text-[#4F855A] border-[#CEE3D3]',
  EXPERT: 'bg-[#F3ECF8] text-[#7D539C] border-[#DECBEA]',
  LEAD: 'bg-[#F3ECF8] text-[#7D539C] border-[#DECBEA]',
  SENIOR: 'bg-[#EBF2F9] text-[#4A78A8] border-[#CFE0F0]',
  MID: 'bg-[#ECF4EE] text-[#4F855A] border-[#CEE3D3]',
  JUNIOR: 'bg-[#F3EAE4] text-[#6D6661] border-[#E2D4CC]',
};

const DOT_COLORS = {
  ACTIVE: 'bg-[#78A6D5]',
  ONGOING: 'bg-[#78A6D5]',
  COMPLETED: 'bg-[#78AD83]',
  DELAYED: 'bg-[#D97868]',
  AT_RISK: 'bg-[#D97868]',
  PLANNING: 'bg-[#E6B95F]',
  DRAFT: 'bg-[#AAA19A]',
  PLANNED: 'bg-[#AAA19A]',
  ON_HOLD: 'bg-[#F27645]',
  NOT_STARTED: 'bg-[#AAA19A]',
  IN_PROGRESS: 'bg-[#78A6D5]',
  BLOCKED: 'bg-[#D97868]',
  CRITICAL: 'bg-[#D97868]',
  HIGH: 'bg-[#F27645]',
  MEDIUM: 'bg-[#E6B95F]',
  LOW: 'bg-[#78AD83]',
};

export function Badge({ value, label, dot = false, className = '' }) {
  const key = String(value || '').toUpperCase();
  const display = label || String(value || '').replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
        BADGE_STYLES[key] || 'bg-[#F3EAE4] text-[#55514D] border-[#E2D4CC]'
      } ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${DOT_COLORS[key] || 'bg-[#89817B]'}`} />}
      {display}
    </span>
  );
}

export function StatusBadge({ status, label, className = '' }) {
  return <Badge value={status} label={label} dot className={className} />;
}

export function PriorityBadge({ priority, className = '' }) {
  return <Badge value={priority} className={className} />;
}

export function ProgressBar({ value = 0, height = 'h-2', showLabel = false, color = '' }) {
  const pct = Math.min(100, Math.max(0, Number(value) || 0));
  const barColor =
    color ||
    (pct >= 100
      ? 'bg-[#78AD83]'
      : pct >= 60
      ? 'bg-[#F27645]'
      : pct >= 30
      ? 'bg-[#78A6D5]'
      : 'bg-[#E6B95F]');
  return (
    <div className="flex items-center gap-2.5 w-full">
      <div className={`flex-1 ${height} bg-[#EFE4DC] rounded-full overflow-hidden`}>
        <div
          className={`${height} ${barColor} rounded-full transition-all duration-500 ease-out`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {showLabel && (
        <span className="text-[11px] font-semibold text-[#242321] tabular-nums w-9 text-right">
          {Math.round(pct)}%
        </span>
      )}
    </div>
  );
}

export function MiniProgressRing({ value = 0, size = 32, stroke = 3.5, color }) {
  const pct = Math.min(100, Math.max(0, Number(value) || 0));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;
  const strokeColor =
    color || (pct >= 100 ? '#78AD83' : pct >= 60 ? '#F27645' : pct >= 30 ? '#E6B95F' : '#D97868');
  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E9DCD5" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <span className="text-[9px] font-bold text-[#242321] tabular-nums absolute">
        {Math.round(pct)}%
      </span>
    </div>
  );
}

export function WorkloadBar({ current = 0, max = 80 }) {
  const pct = max > 0 ? Math.min(120, Math.round((current / max) * 100)) : 0;
  const color =
    pct > 100
      ? 'bg-[#D97868]'
      : pct >= 85
      ? 'bg-[#E6B95F]'
      : pct >= 55
      ? 'bg-[#F27645]'
      : 'bg-[#78AD83]';
  return (
    <div className="w-full min-w-[120px]">
      <div className="flex items-center justify-between text-[11px] mb-1">
        <span className="font-semibold text-[#242321] tabular-nums">
          {current}h <span className="text-[#AAA19A] font-normal">/ {max}h</span>
        </span>
        <span
          className={`font-semibold tabular-nums ${
            pct > 100 ? 'text-[#C45D4D]' : pct >= 85 ? 'text-[#B88928]' : 'text-[#89817B]'
          }`}
        >
          {pct}%
        </span>
      </div>
      <div className="h-2 bg-[#EFE4DC] rounded-full overflow-hidden">
        <div
          className={`h-2 ${color} rounded-full transition-all duration-300`}
          style={{ width: `${Math.min(100, pct)}%` }}
        />
      </div>
    </div>
  );
}

export function Avatar({ name = '?', color = '#F27645', size = 'w-8 h-8 text-xs', ring = false }) {
  const initials = String(name)
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
  return (
    <div
      className={`${size} rounded-full text-white font-semibold flex items-center justify-center shrink-0 select-none ${
        ring ? 'ring-2 ring-[#FCF8F4]' : ''
      }`}
      style={{ backgroundColor: color || '#F27645' }}
    >
      {initials || '?'}
    </div>
  );
}

export function SearchBar({ value, onChange, placeholder = 'Search...', className = '' }) {
  return (
    <div className={`relative ${className}`}>
      <Search className="w-4 h-4 text-[#AAA19A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-full border border-[#E9DCD5] bg-white/90 pl-9 pr-8 py-2 text-xs text-[#242321] placeholder:text-[#AAA19A] focus:outline-none focus:ring-2 focus:ring-[#F27645]/20 focus:border-[#F27645] transition-all"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="p-1 text-[#AAA19A] hover:text-[#242321] absolute right-2 top-1/2 -translate-y-1/2"
          aria-label="Clear search"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export function DateRangeFilter({ value, onChange, options }) {
  const items = options || [
    { value: 'all', label: 'All timelines' },
    { value: '7d', label: 'Due in 7 days' },
    { value: '30d', label: 'Due in 30 days' },
    { value: '90d', label: 'Next 90 days' },
    { value: 'overdue', label: 'Overdue' },
  ];
  return (
    <div className="relative inline-flex items-center">
      <Calendar className="w-3.5 h-3.5 text-[#89817B] absolute left-3 pointer-events-none" />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none rounded-full border border-[#DCCDC5] bg-[#FCF8F4] pl-8 pr-7 py-2 text-xs font-medium text-[#242321] hover:border-[#F27645]/60 focus:outline-none focus:ring-2 focus:ring-[#F27645]/20 focus:border-[#F27645] cursor-pointer transition-all"
      >
        {items.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-3 text-[10px] text-[#89817B]">▾</span>
    </div>
  );
}

export function FormInput({ label, error, className = '', ...props }) {
  return (
    <div className={className}>
      {label && <label className="label">{label}</label>}
      <input className={`input ${error ? 'border-[#D97868] focus:ring-[#D97868]/20' : ''}`} {...props} />
      {error && <p className="mt-1 text-[11px] text-[#C45D4D]">{error}</p>}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4, type = 'cards' }) {
  if (type === 'table') {
    return (
      <div className="card p-5 space-y-3 animate-pulse">
        <div className="h-4 w-48 bg-[#E9DCD5] rounded-full" />
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-11 bg-[#F3EAE4] rounded-xl" />
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="card p-5 space-y-3">
            <div className="w-10 h-10 rounded-full bg-[#E9DCD5]" />
            <div className="h-3 w-24 bg-[#EFE4DC] rounded-full" />
            <div className="h-7 w-16 bg-[#E9DCD5] rounded-lg" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="card h-64 lg:col-span-2 bg-[#FCF8F4]" />
        <div className="card h-64 bg-[#FCF8F4]" />
      </div>
    </div>
  );
}

export function Spinner({ label = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-[#89817B] gap-3">
      <Loader2 className="w-7 h-7 animate-spin text-[#F27645]" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function Alert({ variant = 'info', title, children, onClose }) {
  const styles = {
    info: { wrap: 'bg-[#EBF2F9] border-[#CFE0F0] text-[#355A82]', icon: Info },
    error: { wrap: 'bg-[#FAEBE8] border-[#EFCBC5] text-[#9A3F30]', icon: AlertCircle },
    warning: { wrap: 'bg-[#FBF3E1] border-[#F0DCB0] text-[#845E14]', icon: AlertTriangle },
    success: { wrap: 'bg-[#ECF4EE] border-[#CEE3D3] text-[#396742]', icon: CheckCircle2 },
  };
  const cfg = styles[variant] || styles.info;
  const Icon = cfg.icon;
  return (
    <div className={`border rounded-2xl p-3.5 flex items-start gap-2.5 text-sm ${cfg.wrap}`}>
      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        {title && <p className="font-semibold text-xs mb-0.5">{title}</p>}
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
        <div className="w-12 h-12 rounded-2xl bg-[#F3EAE4] text-[#89817B] flex items-center justify-center mx-auto mb-3 border border-[#E9DCD5]">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <h3 className="text-sm font-bold text-[#242321]">{title}</h3>
      {description && <p className="mt-1 text-xs text-[#89817B] max-w-sm mx-auto">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, maxWidth = 'max-w-2xl', children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#111111]/45 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />
      <div
        className={`relative w-full ${maxWidth} bg-[#FCF8F4] rounded-[24px] shadow-2xl border border-[#E9DCD5] max-h-[90vh] flex flex-col overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#E9DCD5]">
          <div>
            <h2 className="text-base font-bold font-display text-[#242321]">{title}</h2>
            {subtitle && <p className="text-xs text-[#89817B] mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-[#89817B] hover:text-[#242321] hover:bg-[#EFE4DC] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmationDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  variant = 'primary',
  onConfirm,
  onCancel,
  loading = false,
}) {
  if (!open) return null;
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <p className="text-sm text-[#55514D] leading-relaxed">{message}</p>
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

export const ConfirmDialog = ConfirmationDialog;

/**
 * Reusable pagination bar for displaying sprints 2 per page (instead of long scrolling).
 */
export function SprintPagination({
  page,
  totalItems,
  pageSize = 2,
  onPageChange,
  itemLabel = 'sprints',
  compact = false,
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;

  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 ${
        compact
          ? 'pt-2.5 border-t border-[#EFE4DC]'
          : 'rounded-2xl bg-[#FCF8F4] border border-[#E9DCD5] px-4 py-3 shadow-sm'
      }`}
    >
      <p className="text-[11px] font-medium text-[#89817B]">
        Showing <strong className="text-[#242321]">{start}–{end}</strong> of{' '}
        <strong className="text-[#242321]">{totalItems}</strong> {itemLabel}
      </p>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-[#DCCDC5] bg-white text-[11px] font-semibold text-[#242321] hover:bg-[#FDECE4] hover:border-[#F27645]/50 hover:text-[#E96335] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          aria-label="Previous page"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          {!compact && <span>Prev</span>}
        </button>

        <div className="flex items-center gap-1">
          {Array.from({ length: totalPages }).map((_, idx) => {
            const p = idx + 1;
            const active = p === safePage;
            return (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                aria-current={active ? 'page' : undefined}
                className={`w-7 h-7 rounded-full text-[11px] font-bold transition-all ${
                  active
                    ? 'bg-[#111111] text-white shadow-sm'
                    : 'text-[#55514D] hover:bg-[#F3EAE4] hover:text-[#242321]'
                }`}
              >
                {p}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-[#DCCDC5] bg-white text-[11px] font-semibold text-[#242321] hover:bg-[#FDECE4] hover:border-[#F27645]/50 hover:text-[#E96335] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          aria-label="Next page"
        >
          {!compact && <span>Next</span>}
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
