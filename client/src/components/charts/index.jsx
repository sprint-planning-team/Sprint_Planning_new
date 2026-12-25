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

export function TeamPerformanceChart({ teams = [] }) {
  if (!teams.length) {
    return <p className="text-xs text-slate-400 text-center py-12">No team data yet.</p>;
  }
  const data = teams.map((t) => ({
    name: t.name.length > 16 ? `${t.name.slice(0, 15)}…` : t.name,
    Completion: t.avg_completion_pct,
    OnTime: t.on_time_rate,
  }));

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} unit="%" />
          <Tooltip
            contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }}
            formatter={(val) => `${val}%`}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Completion" fill="#4F46E5" radius={[6, 6, 0, 0]} maxBarSize={38} />
          <Bar dataKey="OnTime" name="On-Time Rate" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={38} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StatusDonutChart({ data = [] }) {
  if (!data.length) {
    return <p className="text-xs text-slate-400 text-center py-12">No project status data.</p>;
  }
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
            paddingAngle={3}
          >
            {data.map((entry, idx) => (
              <Cell key={idx} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function WorkloadComparisonChart({ members = [] }) {
  if (!members.length) {
    return <p className="text-xs text-slate-400 text-center py-12">No team members found.</p>;
  }
  const data = members.map((m) => ({
    name: m.full_name.split(' ')[0],
    Assigned: m.current_workload ?? m.projected_workload ?? 0,
    Available: Math.max(0, (m.max_capacity_hours || 80) - (m.current_workload ?? m.projected_workload ?? 0)),
  }));

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} unit="h" />
          <Tooltip
            contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }}
            formatter={(val) => `${val}h`}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Assigned" stackId="a" fill="#4F46E5" radius={[0, 0, 0, 0]} maxBarSize={36} />
          <Bar dataKey="Available" stackId="a" fill="#E2E8F0" radius={[6, 6, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SprintTimelineBar({ sprints = [], projectStart, projectDeadline }) {
  if (!sprints.length || !projectStart || !projectDeadline) {
    return <p className="text-xs text-slate-400 py-4">No sprint timeline available.</p>;
  }

  const startMs = new Date(`${projectStart}T00:00:00Z`).getTime();
  const endMs = new Date(`${projectDeadline}T00:00:00Z`).getTime();
  const totalSpan = Math.max(86400000, endMs - startMs);
  const todayMs = Date.now();
  const todayPct = Math.min(100, Math.max(0, ((todayMs - startMs) / totalSpan) * 100));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
        <span>Start: {projectStart}</span>
        <span>Today</span>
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
              ? 'bg-emerald-500'
              : s.status === 'DELAYED' || s.is_delayed
              ? 'bg-red-500'
              : s.status === 'ACTIVE'
              ? 'bg-brand-600'
              : 'bg-slate-300';

          return (
            <div key={s.id || s.sprint_number} className="grid grid-cols-12 items-center gap-3">
              <div className="col-span-4 sm:col-span-3 min-w-0">
                <p className="text-xs font-semibold text-slate-800 truncate">
                  S{s.sprint_number}: {s.name}
                </p>
                <p className="text-[10px] text-slate-500">
                  {s.start_date} → {s.end_date}
                </p>
              </div>
              <div className="col-span-8 sm:col-span-9 relative h-7 bg-slate-100 rounded-md overflow-hidden">
                {todayPct > 0 && todayPct < 100 && (
                  <div
                    className="absolute top-0 bottom-0 w-px bg-rose-400/80 z-10"
                    style={{ left: `${todayPct}%` }}
                  />
                )}
                <div
                  className={`absolute top-1 bottom-1 rounded ${barBg} flex items-center justify-end px-2 text-[10px] font-bold text-white shadow-sm transition-all`}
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
