import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Eye, Sparkles, Trash2, FolderKanban, ChevronLeft, ChevronRight } from 'lucide-react';
import { StatusBadge, MiniProgressRing, SearchBar, EmptyState } from './ui';

/**
 * Reusable Project Summary table with live search, status filter pills,
 * sortable columns, compact status badges, and mini progress rings.
 */
export default function ProjectSummaryTable({
  projects = [],
  title = 'Project Summary',
  subtitle = 'Live delivery status across projects',
  onInspect,
  onPlan,
  onDelete,
  allowDeleteAnyStatus = false,
  showTeam = true,
  searchTermExternal,
  initialStatusFilter = 'ALL',
  emptyAction,
}) {
  const validStatuses = ['ALL', 'ACTIVE', 'PLANNING', 'DELAYED', 'COMPLETED'];
  const normalizedInitial = validStatuses.includes(initialStatusFilter) ? initialStatusFilter : 'ALL';
  const [localSearch, setLocalSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(normalizedInitial);
  const [sortBy, setSortBy] = useState({ key: 'deadline', dir: 'asc' });
  const [pageSize, setPageSize] = useState(10); // 10 | 5 | 20 | 50 | 0 (All)
  const [currentPage, setCurrentPage] = useState(1);

  const search = searchTermExternal !== undefined ? searchTermExternal : localSearch;

  useEffect(() => {
    setStatusFilter(normalizedInitial);
    setCurrentPage(1);
  }, [normalizedInitial]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, pageSize]);

  const toggleSort = (key) => {
    setSortBy((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' }
    );
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name?.toLowerCase().includes(q) ||
        p.code?.toLowerCase().includes(q) ||
        p.team_name?.toLowerCase().includes(q) ||
        p.leader_name?.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const mul = sortBy.dir === 'asc' ? 1 : -1;
      if (sortBy.key === 'completion_pct') return (Number(a.completion_pct || 0) - Number(b.completion_pct || 0)) * mul;
      if (sortBy.key === 'name') return String(a.name || '').localeCompare(String(b.name || '')) * mul;
      if (sortBy.key === 'status') return String(a.status || '').localeCompare(String(b.status || '')) * mul;
      return String(a.deadline || '').localeCompare(String(b.deadline || '')) * mul;
    });
  }, [projects, search, statusFilter, sortBy]);

  const totalFiltered = filtered.length;
  const effectivePageSize = pageSize > 0 ? pageSize : Math.max(1, totalFiltered);
  const totalPages = Math.max(1, Math.ceil(totalFiltered / effectivePageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = (safePage - 1) * effectivePageSize;
  const pagedProjects = pageSize > 0 ? filtered.slice(startIdx, startIdx + effectivePageSize) : filtered;
  const showingFrom = totalFiltered === 0 ? 0 : startIdx + 1;
  const showingTo = pageSize > 0 ? Math.min(totalFiltered, startIdx + effectivePageSize) : totalFiltered;

  const statuses = ['ALL', 'ACTIVE', 'PLANNING', 'DELAYED', 'COMPLETED'];

  return (
    <div className="card overflow-hidden">
      <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-bold font-display text-[#242321]">{title}</h3>
          {subtitle && <p className="text-xs text-[#89817B] mt-0.5">{subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {searchTermExternal === undefined && (
            <SearchBar
              value={localSearch}
              onChange={setLocalSearch}
              placeholder="Search projects..."
              className="w-44"
            />
          )}
          <div className="flex items-center bg-[#F3EAE4] p-0.5 rounded-full border border-[#E9DCD5]">
            {statuses.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-semibold transition-all ${
                  statusFilter === st
                    ? 'bg-[#242321] text-white shadow-sm'
                    : 'text-[#89817B] hover:text-[#242321]'
                }`}
              >
                {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={projects.length === 0 ? 'No projects yet' : 'No matching projects'}
          description={
            projects.length === 0
              ? 'Projects will appear here once created and tracked.'
              : 'Try clearing your search or choosing another status filter.'
          }
          action={emptyAction}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">
                  <button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 hover:text-[#242321]">
                    Name <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                {showTeam && <th className="px-4 py-3">Project Manager</th>}
                <th className="px-4 py-3">
                  <button type="button" onClick={() => toggleSort('deadline')} className="inline-flex items-center gap-1 hover:text-[#242321]">
                    Due Date <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button type="button" onClick={() => toggleSort('status')} className="inline-flex items-center gap-1 hover:text-[#242321]">
                    Status <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button type="button" onClick={() => toggleSort('completion_pct')} className="inline-flex items-center gap-1 hover:text-[#242321]">
                    Progress <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE4DC]">
              {pagedProjects.map((p) => (
                <tr key={p.id} className="hover:bg-[#F6EFE9]/60 transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2.5 min-w-[180px]">
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F3EAE4] text-[#55514D] border border-[#E9DCD5] shrink-0">
                        {p.code}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-[#242321] truncate">{p.name}</p>
                        <p className="text-[10px] text-[#89817B]">
                          {p.completed_tasks ?? 0}/{p.task_count ?? 0} tasks done
                          {p.delayed_tasks > 0 && (
                            <span className="text-[#C45D4D] font-semibold"> · {p.delayed_tasks} late</span>
                          )}
                        </p>
                      </div>
                    </div>
                  </td>
                  {showTeam && (
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <p className="font-medium text-[#242321]">{p.leader_name || p.team_name}</p>
                      <p className="text-[10px] text-[#89817B]">{p.team_name}</p>
                    </td>
                  )}
                  <td
                    className={`px-4 py-3.5 tabular-nums whitespace-nowrap ${
                      p.is_delayed ? 'text-[#C45D4D] font-semibold' : 'text-[#55514D]'
                    }`}
                  >
                    {p.deadline}
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2">
                      <MiniProgressRing value={p.completion_pct} />
                      <span className="text-[11px] font-semibold text-[#55514D] tabular-nums hidden xl:inline">
                        {p.sprint_count || 0} sp
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-1.5">
                    {onPlan && ['DRAFT', 'PLANNING'].includes(p.status) && (
                      <button
                        type="button"
                        onClick={() => onPlan(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#F27645] text-white hover:bg-[#E96335] text-[11px] font-semibold transition-colors"
                      >
                        <Sparkles className="w-3 h-3" /> Plan
                      </button>
                    )}
                    {onDelete && (allowDeleteAnyStatus || ['DRAFT', 'PLANNING'].includes(p.status)) && (
                      <button
                        type="button"
                        onClick={() => onDelete(p)}
                        className="inline-flex items-center p-1.5 rounded-full border border-[#E9DCD5] text-[#89817B] hover:text-[#C45D4D] hover:border-[#D97868] hover:bg-[#FAEBE8]/60 transition-colors"
                        title={allowDeleteAnyStatus ? `Delete project ${p.code}` : 'Delete draft project'}
                        aria-label={`Delete project ${p.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {onInspect && (
                      <button
                        type="button"
                        onClick={() => onInspect(p)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#DCCDC5] bg-[#FCF8F4] text-[#242321] hover:bg-[#FDECE4] hover:border-[#F27645]/40 hover:text-[#E96335] font-semibold text-[11px] transition-colors"
                      >
                        <Eye className="w-3 h-3" /> View
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination Footer: Rows per page + Arrow Navigation */}
          <div className="px-5 py-3.5 border-t border-[#E9DCD5] bg-[#FBF6F2]/70 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-[#89817B]">
              <label className="inline-flex items-center gap-2 font-medium">
                <span>Rows per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="rounded-full border border-[#DCCDC5] bg-white px-2.5 py-1 text-xs font-semibold text-[#242321] focus:outline-none focus:ring-2 focus:ring-[#F27645]/25 focus:border-[#F27645]"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={0}>All</option>
                </select>
              </label>
              <span className="tabular-nums">
                Showing <strong className="text-[#242321]">{showingFrom}–{showingTo}</strong> of{' '}
                <strong className="text-[#242321]">{totalFiltered}</strong>
              </span>
            </div>

            {pageSize > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-[#89817B] tabular-nums mr-1">
                  Page <strong className="text-[#242321]">{safePage}</strong> of{' '}
                  <strong className="text-[#242321]">{totalPages}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="w-8 h-8 rounded-full border border-[#DCCDC5] bg-white flex items-center justify-center text-[#242321] hover:bg-[#FDECE4] hover:border-[#F27645]/60 hover:text-[#E96335] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                  aria-label="Previous page"
                  title="Previous page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="w-8 h-8 rounded-full border border-[#DCCDC5] bg-white flex items-center justify-center text-[#242321] hover:bg-[#FDECE4] hover:border-[#F27645]/60 hover:text-[#E96335] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                  aria-label="Next page"
                  title="Next page"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
