import { useMemo, useState } from 'react';
import { CheckCircle2, Circle, AlertTriangle, Clock } from 'lucide-react';
import { StatusBadge, PriorityBadge, EmptyState } from './ui';

/**
 * Reusable filterable Task List widget matching the Promage "Today's Tasks" bottom-left panel.
 */
export default function TaskList({
  tasks = [],
  title = "Today's Tasks",
  subtitle,
  selectedTaskId,
  onSelectTask,
  maxHeight = 'max-h-[340px]',
}) {
  const [tab, setTab] = useState('ALL');

  const counts = useMemo(() => {
    return {
      ALL: tasks.length,
      IMPORTANT: tasks.filter((t) => ['CRITICAL', 'HIGH'].includes(t.priority) || t.status === 'BLOCKED' || t.is_delayed).length,
      UPCOMING: tasks.filter((t) => ['NOT_STARTED', 'IN_PROGRESS'].includes(t.status)).length,
      COMPLETED: tasks.filter((t) => t.status === 'COMPLETED').length,
    };
  }, [tasks]);

  const filtered = useMemo(() => {
    if (tab === 'IMPORTANT') {
      return tasks.filter((t) => ['CRITICAL', 'HIGH'].includes(t.priority) || t.status === 'BLOCKED' || t.is_delayed);
    }
    if (tab === 'UPCOMING') {
      return tasks.filter((t) => ['NOT_STARTED', 'IN_PROGRESS'].includes(t.status));
    }
    if (tab === 'COMPLETED') {
      return tasks.filter((t) => t.status === 'COMPLETED');
    }
    return tasks;
  }, [tasks, tab]);

  const tabs = [
    { id: 'ALL', label: 'All' },
    { id: 'IMPORTANT', label: 'Important' },
    { id: 'UPCOMING', label: 'Upcoming' },
    { id: 'COMPLETED', label: 'Completed' },
  ];

  return (
    <div className="card overflow-hidden flex flex-col">
      <div className="px-5 pt-4 pb-3 border-b border-[#E9DCD5]">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-[15px] font-bold font-display text-[#242321]">{title}</h3>
            {subtitle && <p className="text-xs text-[#89817B] mt-0.5">{subtitle}</p>}
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-[#F3EAE4] text-[11px] font-bold text-[#242321] tabular-nums">
            {filtered.length}
          </span>
        </div>

        <div className="flex items-center gap-4 overflow-x-auto">
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative pb-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active ? 'text-[#242321]' : 'text-[#89817B] hover:text-[#242321]'
                }`}
              >
                {item.label}{' '}
                <span className={`text-[10px] tabular-nums ${active ? 'text-[#F27645]' : 'text-[#AAA19A]'}`}>
                  {counts[item.id]}
                </span>
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#F27645]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className={`${maxHeight} overflow-y-auto divide-y divide-[#EFE4DC]`}>
        {filtered.length === 0 ? (
          <EmptyState
            icon={Clock}
            title="No tasks in this view"
            description="Switch filters or check back once sprint tasks are assigned."
          />
        ) : (
          filtered.map((task) => {
            const isSelected = selectedTaskId !== undefined && String(selectedTaskId) === String(task.id);
            const isDone = task.status === 'COMPLETED';
            const isBlocked = task.status === 'BLOCKED' || task.is_delayed;
            return (
              <div
                key={task.id}
                onClick={() => onSelectTask?.(task)}
                className={`px-5 py-3 flex items-center gap-3 text-xs transition-colors ${
                  onSelectTask ? 'cursor-pointer' : ''
                } ${
                  isSelected
                    ? 'bg-[#FDECE4]/70 border-l-2 border-l-[#F27645]'
                    : 'hover:bg-[#F6EFE9]/60'
                }`}
              >
                <span className="shrink-0">
                  {isDone ? (
                    <CheckCircle2 className="w-4 h-4 text-[#78AD83]" />
                  ) : isBlocked ? (
                    <AlertTriangle className="w-4 h-4 text-[#D97868]" />
                  ) : (
                    <Circle className="w-4 h-4 text-[#DCCDC5]" />
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold text-[#89817B]">
                      {task.project_code ? `${task.project_code} · ` : ''}
                      {task.task_code}
                    </span>
                    <PriorityBadge priority={task.priority} className="text-[10px] px-1.5 py-0" />
                  </div>
                  <p
                    className={`font-semibold mt-0.5 truncate ${
                      isDone ? 'text-[#89817B] line-through' : 'text-[#242321]'
                    }`}
                  >
                    {task.title}
                  </p>
                  <p className="text-[10px] text-[#89817B] truncate mt-0.5">
                    {task.assignee_name ? `${task.assignee_name} · ` : ''}
                    {task.due_date ? `Due ${task.due_date}` : 'No due date'}
                  </p>
                </div>

                <div className="shrink-0 flex flex-col items-end gap-1">
                  <StatusBadge status={task.status} />
                  {task.completion_pct !== undefined && (
                    <span className="text-[10px] font-semibold text-[#89817B] tabular-nums">
                      {Math.round(task.completion_pct)}%
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
