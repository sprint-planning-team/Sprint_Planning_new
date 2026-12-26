import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';

const TOOLTIP_STYLE = {
  backgroundColor: '#FCF8F4',
  borderRadius: 14,
  border: '1px solid #E9DCD5',
  boxShadow: '0 8px 24px -8px rgba(36,35,33,0.12)',
  fontSize: 12,
  color: '#242321',
};

/**
 * Hero Semicircular Segmented Progress Gauge (inspired by Promage reference).
 * Renders real completion %, plus segmented arc for Completed / Ongoing / Delayed / Planning.
 */
export function ProgressGauge({
  completionPct = 0,
  total = 0,
  completed = 0,
  delayed = 0,
  ongoing = 0,
  planning = 0,
  caption = 'Completed',
}) {
  const pct = Math.min(100, Math.max(0, Number(completionPct) || 0));

  // Build SVG arc segments over a 180-degree semicircle (radius 92)
  const r = 92;
  const cx = 120;
  const cy = 114;
  const strokeWidth = 18;
  const circumference = Math.PI * r; // half circle length

  const sumParts = Math.max(1, completed + ongoing + delayed + planning);
  const rawSegments = [
    { key: 'completed', value: completed, color: '#78AD83' },
    { key: 'ongoing', value: ongoing, color: '#78A6D5' },
    { key: 'warning', value: planning, color: '#E6B95F' },
    { key: 'delayed', value: delayed, color: '#D97868' },
  ].filter((s) => s.value > 0);

  let cumulative = 0;
  const gap = rawSegments.length > 1 ? 5 : 0;

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-[260px] mx-auto">
        <svg viewBox="0 0 240 132" className="w-full h-auto overflow-visible">
          {/* Background track */}
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke="#EFE4DC"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />

          {/* Subtle tick marks */}
          {Array.from({ length: 19 }).map((_, idx) => {
            const angle = Math.PI - (idx / 18) * Math.PI;
            const inner = r - 18;
            const outer = r - 14;
            const x1 = cx + Math.cos(angle) * inner;
            const y1 = cy - Math.sin(angle) * inner;
            const x2 = cx + Math.cos(angle) * outer;
            const y2 = cy - Math.sin(angle) * outer;
            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={idx % 3 === 0 ? '#DCCDC5' : '#EFE4DC'}
                strokeWidth={idx % 3 === 0 ? 2 : 1.2}
                strokeLinecap="round"
              />
            );
          })}

          {/* Segmented status arcs */}
          {total > 0 &&
            rawSegments.map((seg) => {
              const segLen = (seg.value / sumParts) * circumference;
              const visibleLen = Math.max(4, segLen - gap);
              const offset = -cumulative;
              cumulative += segLen;
              return (
                <path
                  key={seg.key}
                  d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={`${visibleLen} ${circumference}`}
                  strokeDashoffset={offset}
                  className="transition-all duration-700 ease-out"
                />
              );
            })}
        </svg>

        {/* Centered Metric */}
        <div className="absolute inset-x-0 bottom-3 text-center pointer-events-none">
          <p className="text-[36px] leading-none font-extrabold font-display text-[#242321] tabular-nums tracking-tight">
            {Math.round(pct)}%
          </p>
          <p className="text-[11px] font-medium text-[#89817B] mt-1">{caption}</p>
        </div>
      </div>

      {/* 4-column breakdown directly below gauge */}
      <div className="grid grid-cols-4 gap-2 w-full mt-5 pt-4 border-t border-[#E9DCD5] text-center">
        <div>
          <p className="text-lg font-bold font-display text-[#242321] tabular-nums">{total}</p>
          <p className="text-[10px] font-medium text-[#89817B] mt-0.5">Total</p>
        </div>
        <div>
          <p className="text-lg font-bold font-display text-[#5A9366] tabular-nums">{completed}</p>
          <p className="text-[10px] font-medium text-[#89817B] mt-0.5">Completed</p>
        </div>
        <div>
          <p className="text-lg font-bold font-display text-[#C45D4D] tabular-nums">{delayed}</p>
          <p className="text-[10px] font-medium text-[#89817B] mt-0.5">Delayed</p>
        </div>
        <div>
          <p className="text-lg font-bold font-display text-[#4A78A8] tabular-nums">{ongoing}</p>
          <p className="text-[10px] font-medium text-[#89817B] mt-0.5">Ongoing</p>
        </div>
      </div>
    </div>
  );
}

export function TeamPerformanceChart({ teams = [] }) {
  if (!teams.length) {
    return <p className="text-xs text-[#89817B] text-center py-12">No team performance data yet.</p>;
  }
  const data = teams.map((t) => ({
    name: t.name.length > 16 ? `${t.name.slice(0, 15)}…` : t.name,
    Completion: t.avg_completion_pct,
    OnTime: t.on_time_rate,
  }));

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: -14, bottom: 4 }} barGap={6}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E9DCD5" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 11, fill: '#89817B' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: 11, fill: '#89817B' }}
            axisLine={false}
            tickLine={false}
            unit="%"
          />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val) => `${val}%`} cursor={{ fill: '#F6EFE9' }} />
          <Legend wrapperStyle={{ fontSize: 11, color: '#55514D' }} iconType="circle" />
          <Bar dataKey="Completion" fill="#F27645" radius={[8, 8, 2, 2]} maxBarSize={32} />
          <Bar dataKey="OnTime" name="On-Time Rate" fill="#78AD83" radius={[8, 8, 2, 2]} maxBarSize={32} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StatusDonutChart({ data = [] }) {
  if (!data.length) {
    return <p className="text-xs text-[#89817B] text-center py-12">No project status data.</p>;
  }
  const paletteMap = {
    Ongoing: '#78A6D5',
    Completed: '#78AD83',
    Delayed: '#D97868',
    Planning: '#E6B95F',
  };
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="46%"
            innerRadius={56}
            outerRadius={82}
            paddingAngle={4}
            stroke="none"
          >
            {data.map((entry, idx) => (
              <Cell key={idx} fill={paletteMap[entry.name] || entry.color || '#F27645'} />
            ))}
          </Pie>
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Legend wrapperStyle={{ fontSize: 11, color: '#55514D' }} iconType="circle" />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function WorkloadChart({ members = [], height = 'h-64' }) {
  if (!members.length) {
    return <p className="text-xs text-[#89817B] text-center py-12">No workload data available.</p>;
  }
  const data = members.slice(0, 8).map((m) => {
    const assigned = Number(m.current_workload ?? m.projected_workload ?? 0);
    const max = Number(m.max_capacity_hours || 80);
    return {
      name: (m.full_name || '').split(' ')[0] || 'Member',
      Assigned: Math.round(assigned * 10) / 10,
      Available: Math.max(0, Math.round((max - assigned) * 10) / 10),
    };
  });

  return (
    <div className={`${height} w-full`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 10, left: -16, bottom: 2 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E9DCD5" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 11, fill: '#89817B' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: '#89817B' }}
            axisLine={false}
            tickLine={false}
            unit="h"
          />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val) => `${val}h`} cursor={{ fill: '#F6EFE9' }} />
          <Legend wrapperStyle={{ fontSize: 11, color: '#55514D' }} iconType="circle" />
          <Bar dataKey="Assigned" stackId="a" fill="#F27645" radius={[0, 0, 4, 4]} maxBarSize={30} />
          <Bar dataKey="Available" stackId="a" fill="#E9DCD5" radius={[8, 8, 0, 0]} maxBarSize={30} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// Backwards-compatible alias
export const WorkloadComparisonChart = WorkloadChart;

export function SprintTimelineBar({ sprints = [], projectStart, projectDeadline }) {
  if (!sprints.length || !projectStart || !projectDeadline) {
    return <p className="text-xs text-[#89817B] py-4">No sprint timeline available.</p>;
  }

  const startMs = new Date(`${projectStart}T00:00:00Z`).getTime();
  const endMs = new Date(`${projectDeadline}T00:00:00Z`).getTime();
  const totalSpan = Math.max(86400000, endMs - startMs);
  const todayMs = Date.now();
  const todayPct = Math.min(100, Math.max(0, ((todayMs - startMs) / totalSpan) * 100));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-[11px] font-medium text-[#89817B]">
        <span>Start: {projectStart}</span>
        <span className="text-[#F27645] font-semibold">Today</span>
        <span>Deadline: {projectDeadline}</span>
      </div>
      <div className="space-y-2.5 relative">
        {sprints.map((s) => {
          const sMs = new Date(`${s.start_date}T00:00:00Z`).getTime();
          const eMs = new Date(`${s.end_date}T00:00:00Z`).getTime();
          const left = Math.max(0, Math.min(96, ((sMs - startMs) / totalSpan) * 100));
          const width = Math.max(6, Math.min(100 - left, ((eMs - sMs + 86400000) / totalSpan) * 100));
          const barBg =
            s.status === 'COMPLETED'
              ? 'bg-[#78AD83]'
              : s.status === 'DELAYED' || s.is_delayed
              ? 'bg-[#D97868]'
              : s.status === 'ACTIVE'
              ? 'bg-[#F27645]'
              : 'bg-[#C9BDB5]';

          return (
            <div key={s.id || s.sprint_number} className="grid grid-cols-12 items-center gap-3">
              <div className="col-span-4 sm:col-span-3 min-w-0">
                <p className="text-xs font-semibold text-[#242321] truncate">
                  S{s.sprint_number}: {s.name}
                </p>
                <p className="text-[10px] text-[#89817B]">
                  {s.start_date} → {s.end_date}
                </p>
              </div>
              <div className="col-span-8 sm:col-span-9 relative h-8 bg-[#F3EAE4] rounded-full overflow-hidden">
                {todayPct > 0 && todayPct < 100 && (
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#F27645]/80 z-10"
                    style={{ left: `${todayPct}%` }}
                  />
                )}
                <div
                  className={`absolute top-1 bottom-1 rounded-full ${barBg} flex items-center justify-end px-2.5 text-[10px] font-bold text-white shadow-sm transition-all duration-500`}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  title={`Sprint ${s.sprint_number}: ${s.completion_pct}%`}
                >
                  {width > 12 ? `${Math.round(s.completion_pct || 0)}%` : ''}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
