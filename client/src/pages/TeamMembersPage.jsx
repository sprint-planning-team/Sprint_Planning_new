import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Edit3, Plus, Trash2, Save, Loader2 } from 'lucide-react';
import Layout from '../components/Layout';
import { Avatar, Badge, WorkloadBar, LoadingSkeleton, Alert, Modal } from '../components/ui';
import { api } from '../api/client';
import { useSync } from '../context/SyncContext';

export default function TeamMembersPage() {
  const { pushToast } = useSync();
  const [searchParams] = useSearchParams();
  const focusMemberId = Number(searchParams.get('memberId')) || null;
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadTeams = useCallback(async () => {
    try {
      const res = await api.get('/api/teams');
      setTeams(res.teams || []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTeams();
  }, [loadTeams]);

  useEffect(() => {
    if (!loading && focusMemberId) {
      const el = document.getElementById(`team-member-${focusMemberId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [loading, focusMemberId]);

  const openEditor = (teamId, member) => {
    setEditing({
      teamId,
      userId: member.id,
      full_name: member.full_name,
      max_capacity_hours: member.max_capacity_hours,
      hours_per_day: member.hours_per_day || 8,
      experience_level: member.experience_level,
      years_experience: member.years_experience,
      skills: member.skills.map((s) => ({ ...s })),
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await api.put(`/api/teams/${editing.teamId}/members/${editing.userId}`, {
        max_capacity_hours: Number(editing.max_capacity_hours),
        hours_per_day: Number(editing.hours_per_day),
        experience_level: editing.experience_level,
        years_experience: Number(editing.years_experience),
        skills: editing.skills.filter((s) => s.skill_name.trim()),
      });
      pushToast(`Updated profile for ${editing.full_name}`, 'success');
      setEditing(null);
      loadTeams();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout
      title="Team Management"
      subtitle="Configure verified skills, experience levels, and maximum sprint capacity used by allocation"
    >
      {error && (
        <div className="mb-5">
          <Alert variant="error" onClose={() => setError('')}>{error}</Alert>
        </div>
      )}

      {loading ? (
        <LoadingSkeleton type="table" rows={5} />
      ) : (
        <div className="space-y-6">
          {teams.map((team) => (
            <div key={team.id} className="card overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E9DCD5] flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold font-display text-[#242321]">{team.name}</h2>
                  <p className="text-xs text-[#89817B]">{team.description || team.department}</p>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#F3EAE4] text-[11px] font-bold text-[#242321] border border-[#E9DCD5]">
                  {team.members.length} members
                </span>
              </div>
              <div className="divide-y divide-[#EFE4DC]">
                {team.members.map((m) => (
                  <div
                    key={m.id}
                    id={`team-member-${m.id}`}
                    className={`p-5 flex flex-wrap items-center justify-between gap-4 transition-colors ${
                      focusMemberId === m.id
                        ? 'bg-[#FDECE4]/60 ring-2 ring-inset ring-[#F27645]/40'
                        : 'hover:bg-[#F6EFE9]/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-[240px]">
                      <Avatar name={m.full_name} color={m.avatar_color} size="w-10 h-10 text-sm" />
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-[#242321]">{m.full_name}</p>
                          <Badge value={m.experience_level} />
                        </div>
                        <p className="text-xs text-[#89817B]">
                          {m.employee_id} · {m.title} · {m.years_experience}y exp
                        </p>
                      </div>
                    </div>

                    <div className="flex-1 min-w-[220px]">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#89817B] mb-1.5">
                        Technical Skills
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {m.skills.map((sk) => (
                          <span
                            key={sk.skill_name}
                            className="px-2.5 py-0.5 rounded-full bg-[#FDECE4] text-[#D15B2E] border border-[#FAD5C5] text-[11px] font-medium"
                          >
                            {sk.skill_name} · L{sk.proficiency}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="w-44">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#89817B] mb-1">
                        Active Workload
                      </p>
                      <WorkloadBar current={m.current_workload} max={m.max_capacity_hours} />
                      <p className="text-[10px] text-[#89817B] mt-0.5">{m.remaining_capacity}h available</p>
                    </div>

                    <button className="btn-secondary text-xs py-1.5" onClick={() => openEditor(team.id, m)}>
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Edit Member — ${editing?.full_name}`}
        subtitle="Changes immediately apply to deterministic task allocation."
      >
        {editing && (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Max Capacity (hours)</label>
                <input
                  type="number"
                  min="1"
                  max="400"
                  className="input"
                  value={editing.max_capacity_hours}
                  onChange={(e) => setEditing({ ...editing, max_capacity_hours: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="label">Hours per Day</label>
                <input
                  type="number"
                  min="1"
                  max="16"
                  step="0.5"
                  className="input"
                  value={editing.hours_per_day}
                  onChange={(e) => setEditing({ ...editing, hours_per_day: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="label">Experience Level</label>
                <select
                  className="input"
                  value={editing.experience_level}
                  onChange={(e) => setEditing({ ...editing, experience_level: e.target.value })}
                >
                  <option value="JUNIOR">Junior</option>
                  <option value="MID">Mid</option>
                  <option value="SENIOR">Senior</option>
                  <option value="LEAD">Lead</option>
                </select>
              </div>
              <div>
                <label className="label">Years of Experience</label>
                <input
                  type="number"
                  min="0"
                  max="45"
                  step="0.5"
                  className="input"
                  value={editing.years_experience}
                  onChange={(e) => setEditing({ ...editing, years_experience: e.target.value })}
                  required
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="label mb-0">Skills & Proficiency (1–5)</label>
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      skills: [...editing.skills, { skill_name: '', proficiency: 3, years_used: 1 }],
                    })
                  }
                  className="text-xs font-semibold text-[#F27645] hover:text-[#E96335] inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Skill
                </button>
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {editing.skills.map((sk, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Skill name (e.g. React)"
                      className="input flex-1"
                      value={sk.skill_name}
                      onChange={(e) => {
                        const next = [...editing.skills];
                        next[idx] = { ...next[idx], skill_name: e.target.value };
                        setEditing({ ...editing, skills: next });
                      }}
                    />
                    <select
                      className="input w-28"
                      value={sk.proficiency}
                      onChange={(e) => {
                        const next = [...editing.skills];
                        next[idx] = { ...next[idx], proficiency: Number(e.target.value) };
                        setEditing({ ...editing, skills: next });
                      }}
                    >
                      {[1, 2, 3, 4, 5].map((lv) => (
                        <option key={lv} value={lv}>Level {lv}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="p-2 rounded-full text-[#89817B] hover:text-[#C45D4D] hover:bg-[#FAEBE8]"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          skills: editing.skills.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t border-[#E9DCD5]">
              <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Changes
              </button>
            </div>
          </form>
        )}
      </Modal>
    </Layout>
  );
}
