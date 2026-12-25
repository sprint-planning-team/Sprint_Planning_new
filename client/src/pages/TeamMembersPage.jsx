import { useEffect, useState, useCallback } from 'react';
import { Edit3, Plus, Trash2, Save, Loader2 } from 'lucide-react';
import Layout from '../components/Layout';
import { Avatar, Badge, WorkloadBar, Spinner, Alert, Modal } from '../components/ui';
import { api } from '../api/client';
import { useSync } from '../context/SyncContext';

export default function TeamMembersPage() {
  const { pushToast } = useSync();
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // { teamId, member }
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
      title="Team Members & Capacity"
      subtitle="Configure verified skills, experience levels, and maximum working hours used by the allocation engine"
    >
      {error && (
        <div className="mb-4">
          <Alert variant="error" onClose={() => setError('')}>{error}</Alert>
        </div>
      )}

      {loading ? (
        <Spinner label="Loading team rosters..." />
      ) : (
        <div className="space-y-6">
          {teams.map((team) => (
            <div key={team.id} className="card overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900">{team.name}</h2>
                <p className="text-xs text-slate-500">{team.description || team.department}</p>
              </div>
              <div className="divide-y divide-slate-100">
                {team.members.map((m) => (
                  <div key={m.id} className="p-5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/60">
                    <div className="flex items-center gap-3 min-w-[240px]">
                      <Avatar name={m.full_name} color={m.avatar_color} size="w-10 h-10 text-sm" />
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-slate-900">{m.full_name}</p>
                          <Badge value={m.experience_level} />
                        </div>
                        <p className="text-xs text-slate-500">{m.employee_id} · {m.title} · {m.years_experience} yrs exp</p>
                      </div>
                    </div>

                    <div className="flex-1 min-w-[220px]">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1.5">Technical Skills</p>
                      <div className="flex flex-wrap gap-1.5">
                        {m.skills.map((sk) => (
                          <span key={sk.skill_name} className="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200 text-[11px] font-medium">
                            {sk.skill_name} · L{sk.proficiency}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="w-44">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">Active Workload</p>
                      <WorkloadBar current={m.current_workload} max={m.max_capacity_hours} />
                      <p className="text-[10px] text-slate-500 mt-0.5">{m.remaining_capacity}h available</p>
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
        title={`Edit Member Profile — ${editing?.full_name}`}
        subtitle="Changes immediately take effect in deterministic task allocation."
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
                <label className="label mb-0">Skills & Proficiency (1-5)</label>
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      skills: [...editing.skills, { skill_name: '', proficiency: 3, years_used: 1 }],
                    })
                  }
                  className="text-xs font-semibold text-brand-600 hover:text-brand-700 inline-flex items-center gap-1"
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
                      className="input w-24"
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
                      className="p-2 text-slate-400 hover:text-red-600"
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

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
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
