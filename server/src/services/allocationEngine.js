const { query, queryOne, queryAll, safeJsonParse } = require('../db/connection');

const EXPERIENCE_RANK = {
  JUNIOR: 1,
  MID: 2,
  SENIOR: 3,
  LEAD: 4,
};

const COMPLEXITY_REQ_EXP = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  EXPERT: 4,
};

const PRIORITY_ORDER = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

function normalizeSkill(s) {
  return String(s || '').trim().toLowerCase();
}

/**
 * Load all active team members (or all active organization employees when
 * options.includeAllOrg && options.organizationId is set) along with skills,
 * max capacity, and current active workload across ALL projects.
 */
async function getTeamMemberProfiles(teamId, excludeProjectId = null, options = {}) {
  const { includeAllOrg = false, organizationId = null } = options || {};

  const rows =
    includeAllOrg && organizationId
      ? await queryAll(
          `SELECT DISTINCT u.id, u.employee_id, u.full_name, u.email, u.role, u.title,
                  u.department, u.experience_level, u.years_experience, u.avatar_color,
                  COALESCE(ec.max_capacity_hours, 80) AS max_capacity_hours,
                  COALESCE(ec.hours_per_day, 8) AS hours_per_day,
                  COALESCE(ec.working_days_per_week, 5) AS working_days_per_week
           FROM users u
           LEFT JOIN employee_capacity ec ON ec.user_id = u.id
           WHERE u.organization_id = $1 AND u.is_active = 1 AND u.role = 'EMPLOYEE'
           ORDER BY u.full_name ASC`,
          [organizationId]
        )
      : await queryAll(
          `SELECT DISTINCT u.id, u.employee_id, u.full_name, u.email, u.role, u.title,
                  u.department, u.experience_level, u.years_experience, u.avatar_color,
                  COALESCE(ec.max_capacity_hours, 80) AS max_capacity_hours,
                  COALESCE(ec.hours_per_day, 8) AS hours_per_day,
                  COALESCE(ec.working_days_per_week, 5) AS working_days_per_week
           FROM users u
           JOIN team_memberships tm ON tm.user_id = u.id
           JOIN teams t ON t.id = tm.team_id
           LEFT JOIN employee_capacity ec ON ec.user_id = u.id
           WHERE tm.team_id = $1 AND u.is_active = 1 AND u.role = 'EMPLOYEE'
             AND u.organization_id = t.organization_id
           ORDER BY u.full_name ASC`,
          [teamId]
        );

  const profiles = [];
  for (const member of rows) {
    const skills = await queryAll(
      `SELECT skill_name, proficiency, years_used FROM employee_skills WHERE user_id = $1`,
      [member.id]
    );

    const loadRow = excludeProjectId
      ? await queryOne(
          `SELECT COALESCE(SUM(t.estimated_hours * (1.0 - t.completion_pct / 100.0)), 0) AS remaining_hours,
                  COUNT(t.id) AS open_tasks,
                  MIN(t.due_date) AS earliest_due
           FROM task_assignments ta
           JOIN tasks t ON t.id = ta.task_id
           JOIN projects p ON p.id = t.project_id
           WHERE ta.employee_id = $1
             AND t.status != 'COMPLETED'
             AND p.status IN ('ACTIVE', 'DELAYED', 'PLANNING')
             AND p.id != $2`,
          [member.id, excludeProjectId]
        )
      : await queryOne(
          `SELECT COALESCE(SUM(t.estimated_hours * (1.0 - t.completion_pct / 100.0)), 0) AS remaining_hours,
                  COUNT(t.id) AS open_tasks,
                  MIN(t.due_date) AS earliest_due
           FROM task_assignments ta
           JOIN tasks t ON t.id = ta.task_id
           JOIN projects p ON p.id = t.project_id
           WHERE ta.employee_id = $1
             AND t.status != 'COMPLETED'
             AND p.status IN ('ACTIVE', 'DELAYED', 'PLANNING')`,
          [member.id]
        );

    const existingWorkload = Math.round((Number(loadRow?.remaining_hours) || 0) * 10) / 10;

    profiles.push({
      ...member,
      skills,
      existing_workload: existingWorkload,
      current_workload: existingWorkload,
      open_tasks_count: Number(loadRow?.open_tasks) || 0,
      earliest_due_date: loadRow?.earliest_due || null,
      remaining_capacity: Math.max(0, Math.round((member.max_capacity_hours - existingWorkload) * 10) / 10),
    });
  }

  return profiles;
}

function detectDependencyCycles(tasks) {
  const byCode = new Map(tasks.map((t) => [t.task_code, t]));
  const state = new Map(); // 0=unvisited, 1=visiting, 2=visited
  const cycles = [];

  function dfs(code, stack) {
    state.set(code, 1);
    const task = byCode.get(code);
    const deps = Array.isArray(task?.dependency_codes)
      ? task.dependency_codes
      : safeJsonParse(task?.dependency_codes_json, []);

    for (const dep of deps) {
      if (!byCode.has(dep)) continue;
      if (state.get(dep) === 1) {
        const startIdx = stack.indexOf(dep);
        cycles.push([...stack.slice(startIdx), dep].join(' -> '));
      } else if (!state.get(dep)) {
        dfs(dep, [...stack, dep]);
      }
    }
    state.set(code, 2);
  }

  for (const t of tasks) {
    if (!state.get(t.task_code)) dfs(t.task_code, [t.task_code]);
  }
  return cycles;
}

function scoreCandidateForTask(member, task, avgUtilization) {
  const requiredSkills = Array.isArray(task.required_skills)
    ? task.required_skills
    : safeJsonParse(task.required_skills_json, []);

  const memberSkillMap = new Map(
    member.skills.map((s) => [normalizeSkill(s.skill_name), s])
  );

  // 1. Skill Match Score (0..45)
  const matchedSkills = [];
  const missingSkills = [];
  let skillRatioSum = 0;

  for (const req of requiredSkills) {
    const key = normalizeSkill(req);
    const exact = memberSkillMap.get(key);
    let bestMatch = exact;
    if (!bestMatch) {
      for (const [mKey, mObj] of memberSkillMap.entries()) {
        if (mKey.includes(key) || key.includes(mKey)) {
          bestMatch = mObj;
          break;
        }
      }
    }
    if (bestMatch) {
      matchedSkills.push(`${bestMatch.skill_name} (L${bestMatch.proficiency}/5)`);
      skillRatioSum += 0.65 + (bestMatch.proficiency / 5) * 0.35;
    } else {
      missingSkills.push(req);
    }
  }

  const skillScore =
    requiredSkills.length > 0
      ? Math.round((skillRatioSum / requiredSkills.length) * 45 * 10) / 10
      : 30;

  // 2. Experience Score (0..20)
  const memRank = EXPERIENCE_RANK[member.experience_level] || 2;
  const reqRank = COMPLEXITY_REQ_EXP[task.complexity] || 2;
  let experienceScore;
  if (memRank >= reqRank) {
    experienceScore = 20 - Math.max(0, memRank - reqRank) * 1.5;
  } else {
    experienceScore = Math.max(4, 20 - (reqRank - memRank) * 7.5);
  }
  experienceScore = Math.round(experienceScore * 10) / 10;

  // 3. Capacity Headroom Score (0..15)
  const taskHours = Number(task.estimated_hours) || 0;
  const remainingBefore = Math.max(0, member.max_capacity_hours - member.current_workload);
  const canFit = member.current_workload + taskHours <= member.max_capacity_hours + 0.001;
  const remainingAfter = Math.round((remainingBefore - taskHours) * 10) / 10;
  const headroomRatio = member.max_capacity_hours > 0 ? Math.max(0, remainingAfter / member.max_capacity_hours) : 0;
  const capacityScore = canFit ? Math.round((4 + headroomRatio * 11) * 10) / 10 : 0;

  // 4. Fairness / Load-Balance Score (0..12)
  const projectedUtil =
    member.max_capacity_hours > 0 ? (member.current_workload + taskHours) / member.max_capacity_hours : 1;
  const deltaFromAvg = Math.max(0, projectedUtil - avgUtilization);
  const fairnessScore = canFit
    ? Math.round(Math.max(0, 12 - deltaFromAvg * 20) * 10) / 10
    : 0;

  // 5. Deadline Conflict Score (0..8)
  let deadlineScore = 8;
  if (member.open_tasks_count >= 5) deadlineScore -= 4;
  else if (member.open_tasks_count >= 3) deadlineScore -= 2;
  if (member.earliest_due_date && task.due_date && member.earliest_due_date <= task.due_date) {
    deadlineScore -= 1.5;
  }
  deadlineScore = Math.round(Math.max(0, deadlineScore) * 10) / 10;

  const totalScore = Math.round((skillScore + experienceScore + capacityScore + fairnessScore + deadlineScore) * 10) / 10;

  return {
    member,
    canFit,
    totalScore,
    skillScore,
    experienceScore,
    capacityScore,
    fairnessScore,
    deadlineScore,
    matchedSkills,
    missingSkills,
    workloadBefore: Math.round(member.current_workload * 10) / 10,
    workloadAfter: Math.round((member.current_workload + taskHours) * 10) / 10,
    remainingCapacity: Math.max(0, remainingAfter),
    maxCapacity: member.max_capacity_hours,
  };
}

function buildAlternativeReason(winner, alt) {
  const reasons = [];
  if (!alt.canFit) {
    reasons.push(
      `insufficient remaining capacity (${Math.max(0, Math.round((alt.maxCapacity - alt.workloadBefore) * 10) / 10)}h left vs task requirement)`
    );
  } else {
    if (winner.skillScore - alt.skillScore >= 6) {
      reasons.push(`lower skill match (${alt.skillScore}/45 vs ${winner.skillScore}/45)`);
    }
    if (winner.experienceScore - alt.experienceScore >= 4) {
      reasons.push(`less aligned experience level (${alt.member.experience_level})`);
    }
    if (winner.fairnessScore - alt.fairnessScore >= 2.5) {
      reasons.push(
        `higher current utilization (${Math.round((alt.workloadBefore / alt.maxCapacity) * 100)}%)`
      );
    }
    if (reasons.length === 0) {
      reasons.push(`lower overall composite score (${alt.totalScore} vs ${winner.totalScore})`);
    }
  }
  return {
    employee_id: alt.member.id,
    full_name: alt.member.full_name,
    score: alt.totalScore,
    reason: reasons.join('; '),
  };
}

function buildSelectionReason(scored, task, alternatives) {
  const parts = [];
  if (scored.matchedSkills.length > 0) {
    parts.push(`matched ${scored.matchedSkills.length} required skill(s) (${scored.matchedSkills.join(', ')})`);
  } else {
    parts.push('no exact skill match found in team, selected best available generalist');
  }
  parts.push(`${scored.member.experience_level} experience fits ${task.complexity} complexity`);
  parts.push(
    `keeps workload within capacity (${scored.workloadBefore}h -> ${scored.workloadAfter}h of ${scored.maxCapacity}h, ${scored.remainingCapacity}h remaining)`
  );
  if (alternatives.length > 0) {
    parts.push(`outperformed ${alternatives[0].full_name} due to ${alternatives[0].reason}`);
  }
  return `Selected ${scored.member.full_name}: ${parts.join('; ')}.`;
}

/**
 * Deterministic workload-aware task allocation algorithm.
 */
async function computeProjectAllocation(projectId, teamId, options = {}) {
  const members = await getTeamMemberProfiles(teamId, projectId, options);
  const tasks = await queryAll(
    `SELECT t.*, s.sprint_number, s.start_date AS sprint_start, s.end_date AS sprint_end
     FROM tasks t
     JOIN sprints s ON s.id = t.sprint_id
     WHERE t.project_id = $1
     ORDER BY s.sprint_number ASC, t.sort_order ASC, t.id ASC`,
    [projectId]
  );

  const cycleWarnings = detectDependencyCycles(tasks);

  const orderedTasks = [...tasks].sort((a, b) => {
    if (a.sprint_number !== b.sprint_number) return a.sprint_number - b.sprint_number;
    const pDiff = (PRIORITY_ORDER[b.priority] || 2) - (PRIORITY_ORDER[a.priority] || 2);
    if (pDiff !== 0) return pDiff;
    const cDiff = (COMPLEXITY_REQ_EXP[b.complexity] || 2) - (COMPLEXITY_REQ_EXP[a.complexity] || 2);
    if (cDiff !== 0) return cDiff;
    return Number(b.estimated_hours) - Number(a.estimated_hours);
  });

  const assignments = [];
  const unassigned = [];

  for (const task of orderedTasks) {
    const taskHours = Number(task.estimated_hours) || 0;
    const totalMax = members.reduce((acc, m) => acc + m.max_capacity_hours, 0) || 1;
    const totalUsed = members.reduce((acc, m) => acc + m.current_workload, 0);
    const avgUtilization = totalUsed / totalMax;

    if (members.length === 0) {
      unassigned.push({
        task_id: task.id,
        task_code: task.task_code,
        title: task.title,
        reason: 'No active employees are assigned to this team.',
      });
      continue;
    }

    const candidates = members
      .map((m) => scoreCandidateForTask(m, task, avgUtilization))
      .sort((a, b) => {
        if (a.canFit !== b.canFit) return a.canFit ? -1 : 1;
        return b.totalScore - a.totalScore;
      });

    const eligible = candidates.filter((c) => c.canFit);

    if (eligible.length === 0) {
      const closest = candidates[0];
      const rem = Math.max(0, Math.round((closest.maxCapacity - closest.workloadBefore) * 10) / 10);
      unassigned.push({
        task_id: task.id,
        task_code: task.task_code,
        title: task.title,
        estimated_hours: taskHours,
        reason: `Capacity limit reached: no team member has ${taskHours}h remaining capacity (highest available is ${closest.member.full_name} with ${rem}h).`,
        warnings: [`Over-capacity blocked by deterministic validator. Increase team capacity or reduce estimated hours.`],
        alternatives: candidates.slice(0, 3).map((c) => ({
          employee_id: c.member.id,
          full_name: c.member.full_name,
          score: c.totalScore,
          reason: `only ${Math.max(0, Math.round((c.maxCapacity - c.workloadBefore) * 10) / 10)}h remaining (needs ${taskHours}h)`,
        })),
      });
      continue;
    }

    const winner = eligible[0];
    const alternatives = candidates
      .filter((c) => c.member.id !== winner.member.id)
      .slice(0, 3)
      .map((alt) => buildAlternativeReason(winner, alt));

    const warnings = [];
    if (winner.missingSkills.length > 0) {
      warnings.push(`Partial skill match; missing: ${winner.missingSkills.join(', ')}.`);
    }
    if ((EXPERIENCE_RANK[winner.member.experience_level] || 2) < (COMPLEXITY_REQ_EXP[task.complexity] || 2)) {
      warnings.push(
        `Assigned ${winner.member.experience_level} engineer to ${task.complexity} complexity task; recommend senior code review.`
      );
    }

    const selectionReason = buildSelectionReason(winner, task, alternatives);

    winner.member.current_workload = winner.workloadAfter;
    winner.member.remaining_capacity = winner.remainingCapacity;
    winner.member.open_tasks_count += 1;
    if (!winner.member.earliest_due_date || (task.due_date && task.due_date < winner.member.earliest_due_date)) {
      winner.member.earliest_due_date = task.due_date;
    }

    assignments.push({
      task_id: task.id,
      task_code: task.task_code,
      title: task.title,
      employee_id: winner.member.id,
      employee_name: winner.member.full_name,
      employee_title: winner.member.title,
      experience_level: winner.member.experience_level,
      match_score: winner.totalScore,
      skill_score: winner.skillScore,
      experience_score: winner.experienceScore,
      capacity_score: winner.capacityScore,
      fairness_score: winner.fairnessScore,
      deadline_score: winner.deadlineScore,
      matched_skills: winner.matchedSkills,
      missing_skills: winner.missingSkills,
      workload_before: winner.workloadBefore,
      workload_after: winner.workloadAfter,
      remaining_capacity: winner.remainingCapacity,
      max_capacity: winner.maxCapacity,
      selection_reason: selectionReason,
      alternatives,
      warnings,
    });
  }

  return {
    assignments,
    unassigned,
    cycleWarnings,
    memberSummary: members.map((m) => ({
      id: m.id,
      employee_id: m.employee_id,
      full_name: m.full_name,
      experience_level: m.experience_level,
      existing_workload: m.existing_workload,
      projected_workload: Math.round(m.current_workload * 10) / 10,
      max_capacity_hours: m.max_capacity_hours,
      remaining_capacity: Math.max(0, Math.round((m.max_capacity_hours - m.current_workload) * 10) / 10),
      utilization_pct: Math.round((m.current_workload / m.max_capacity_hours) * 1000) / 10,
    })),
  };
}

/**
 * Deterministic backend validator for proposed or current assignments.
 */
async function validateProjectAssignments(projectId, teamId, proposedAssignments = null, options = {}) {
  const members = await getTeamMemberProfiles(teamId, projectId, options);
  const memberById = new Map(members.map((m) => [m.id, m]));
  const tasks = await queryAll(
    `SELECT t.*, s.sprint_number, ta.employee_id AS current_employee_id
     FROM tasks t
     JOIN sprints s ON s.id = t.sprint_id
     LEFT JOIN task_assignments ta ON ta.task_id = t.id
     WHERE t.project_id = $1`,
    [projectId]
  );

  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const assignmentMap = new Map();

  if (Array.isArray(proposedAssignments)) {
    for (const a of proposedAssignments) {
      assignmentMap.set(Number(a.task_id), a.employee_id ? Number(a.employee_id) : null);
    }
  } else {
    for (const t of tasks) {
      assignmentMap.set(t.id, t.current_employee_id ? Number(t.current_employee_id) : null);
    }
  }

  const errors = [];
  const warnings = [];
  const runningLoad = new Map(members.map((m) => [m.id, m.existing_workload]));

  const cycleWarnings = detectDependencyCycles(tasks);
  for (const cw of cycleWarnings) {
    errors.push({ type: 'DEPENDENCY_CYCLE', message: `Circular task dependency detected: ${cw}` });
  }

  const taskByCode = new Map(tasks.map((t) => [t.task_code, t]));
  for (const task of tasks) {
    const deps = safeJsonParse(task.dependency_codes_json, []);
    for (const dCode of deps) {
      const depTask = taskByCode.get(dCode);
      if (!depTask) {
        warnings.push({
          type: 'MISSING_DEPENDENCY',
          task_id: task.id,
          task_code: task.task_code,
          message: `${task.task_code} references unknown dependency ${dCode}.`,
        });
      } else if (depTask.sprint_number > task.sprint_number) {
        warnings.push({
          type: 'DEPENDENCY_ORDER',
          task_id: task.id,
          task_code: task.task_code,
          message: `${task.task_code} (Sprint ${task.sprint_number}) depends on ${dCode} scheduled later in Sprint ${depTask.sprint_number}.`,
        });
      }
    }
  }

  let unassignedCount = 0;
  for (const [taskId, empId] of assignmentMap.entries()) {
    const task = taskById.get(taskId);
    if (!task) {
      errors.push({ type: 'INVALID_TASK', task_id: taskId, message: `Task #${taskId} does not belong to this project.` });
      continue;
    }
    if (!empId) {
      unassignedCount += 1;
      warnings.push({
        type: 'UNASSIGNED_TASK',
        task_id: task.id,
        task_code: task.task_code,
        message: `${task.task_code} ("${task.title}") is currently unassigned.`,
      });
      continue;
    }
    const member = memberById.get(empId);
    if (!member) {
      errors.push({
        type: 'INVALID_ASSIGNEE',
        task_id: task.id,
        task_code: task.task_code,
        employee_id: empId,
        message: `Employee #${empId} is not an active member of the assigned team.`,
      });
      continue;
    }

    const before = runningLoad.get(empId) || 0;
    const after = Math.round((before + Number(task.estimated_hours)) * 10) / 10;
    runningLoad.set(empId, after);
  }

  for (const member of members) {
    const finalLoad = runningLoad.get(member.id) || 0;
    if (finalLoad > member.max_capacity_hours + 0.001) {
      errors.push({
        type: 'CAPACITY_EXCEEDED',
        employee_id: member.id,
        employee_name: member.full_name,
        message: `${member.full_name} exceeds maximum capacity (${finalLoad}h assigned vs ${member.max_capacity_hours}h max).`,
      });
    } else if (finalLoad / member.max_capacity_hours >= 0.9) {
      warnings.push({
        type: 'HIGH_UTILIZATION',
        employee_id: member.id,
        employee_name: member.full_name,
        message: `${member.full_name} is near full capacity (${Math.round((finalLoad / member.max_capacity_hours) * 100)}%).`,
      });
    }
  }

  return {
    valid: errors.length === 0,
    unassignedCount,
    errors,
    warnings,
    memberLoads: members.map((m) => ({
      id: m.id,
      full_name: m.full_name,
      existing_workload: m.existing_workload,
      projected_workload: runningLoad.get(m.id) || 0,
      max_capacity_hours: m.max_capacity_hours,
      remaining_capacity: Math.max(0, Math.round((m.max_capacity_hours - (runningLoad.get(m.id) || 0)) * 10) / 10),
    })),
  };
}

async function persistAllocationResults(projectId, actorId, allocationResult) {
  await query(
    `DELETE FROM allocation_explanations WHERE task_id IN (SELECT id FROM tasks WHERE project_id = $1)`,
    [projectId]
  );
  await query(
    `DELETE FROM task_assignments WHERE task_id IN (SELECT id FROM tasks WHERE project_id = $1)`,
    [projectId]
  );

  for (const a of allocationResult.assignments) {
    await query(
      `INSERT INTO task_assignments (task_id, employee_id, assigned_by, assignment_source)
       VALUES ($1, $2, $3, 'AI')`,
      [a.task_id, a.employee_id, actorId || null]
    );
    await query(
      `INSERT INTO allocation_explanations (
         task_id, employee_id, match_score, skill_score, experience_score, capacity_score,
         fairness_score, deadline_score, matched_skills_json, missing_skills_json,
         workload_before, workload_after, remaining_capacity, max_capacity,
         selection_reason, alternatives_json, validation_warnings_json, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, NOW())`,
      [
        a.task_id,
        a.employee_id,
        a.match_score,
        a.skill_score,
        a.experience_score,
        a.capacity_score,
        a.fairness_score,
        a.deadline_score,
        JSON.stringify(a.matched_skills),
        JSON.stringify(a.missing_skills),
        a.workload_before,
        a.workload_after,
        a.remaining_capacity,
        a.max_capacity,
        a.selection_reason,
        JSON.stringify(a.alternatives),
        JSON.stringify(a.warnings),
      ]
    );
  }

  for (const u of allocationResult.unassigned) {
    await query(
      `INSERT INTO allocation_explanations (
         task_id, employee_id, match_score, skill_score, experience_score, capacity_score,
         fairness_score, deadline_score, matched_skills_json, missing_skills_json,
         workload_before, workload_after, remaining_capacity, max_capacity,
         selection_reason, alternatives_json, validation_warnings_json, updated_at
       ) VALUES ($1, NULL, 0, 0, 0, 0, 0, 0, '[]', '[]', 0, 0, 0, 0, $2, $3, $4, NOW())`,
      [
        u.task_id,
        u.reason,
        JSON.stringify(u.alternatives || []),
        JSON.stringify(u.warnings || []),
      ]
    );
  }
}

async function recalculateManualAssignmentExplanation(projectId, teamId, taskId, employeeId, options = {}) {
  const members = await getTeamMemberProfiles(teamId, projectId, options);
  const task = await queryOne(`SELECT * FROM tasks WHERE id = $1 AND project_id = $2`, [taskId, projectId]);
  if (!task) return null;

  const projectLoads = await queryAll(
    `SELECT ta.employee_id, COALESCE(SUM(t.estimated_hours * (1.0 - t.completion_pct / 100.0)), 0) AS proj_hours
     FROM task_assignments ta
     JOIN tasks t ON t.id = ta.task_id
     WHERE t.project_id = $1 AND t.id != $2 AND t.status != 'COMPLETED'
     GROUP BY ta.employee_id`,
    [projectId, taskId]
  );
  const projLoadMap = new Map(projectLoads.map((r) => [r.employee_id, Number(r.proj_hours) || 0]));

  for (const m of members) {
    m.current_workload = Math.round((m.existing_workload + (projLoadMap.get(m.id) || 0)) * 10) / 10;
    m.remaining_capacity = Math.max(0, Math.round((m.max_capacity_hours - m.current_workload) * 10) / 10);
  }

  const totalMax = members.reduce((acc, m) => acc + m.max_capacity_hours, 0) || 1;
  const totalUsed = members.reduce((acc, m) => acc + m.current_workload, 0);
  const avgUtil = totalUsed / totalMax;

  const target = members.find((m) => m.id === employeeId);
  if (!target) return null;

  const scored = scoreCandidateForTask(target, task, avgUtil);
  const alternatives = members
    .filter((m) => m.id !== employeeId)
    .map((m) => scoreCandidateForTask(m, task, avgUtil))
    .sort((a, b) => b.totalScore - a.totalScore)
    .slice(0, 3)
    .map((alt) => buildAlternativeReason(scored, alt));

  const warnings = [];
  if (!scored.canFit) {
    warnings.push(`Over-capacity: ${target.full_name} would exceed ${target.max_capacity_hours}h max capacity.`);
  }
  if (scored.missingSkills.length > 0) {
    warnings.push(`Partial skill match; missing: ${scored.missingSkills.join(', ')}.`);
  }

  const reason = `Manually assigned to ${target.full_name}. Matched ${scored.matchedSkills.length} skill(s)${
    scored.matchedSkills.length ? ` (${scored.matchedSkills.join(', ')})` : ''
  }; workload ${scored.workloadBefore}h -> ${scored.workloadAfter}h of ${scored.maxCapacity}h (${scored.remainingCapacity}h remaining).`;

  await query(
    `INSERT INTO allocation_explanations (
       task_id, employee_id, match_score, skill_score, experience_score, capacity_score,
       fairness_score, deadline_score, matched_skills_json, missing_skills_json,
       workload_before, workload_after, remaining_capacity, max_capacity,
       selection_reason, alternatives_json, validation_warnings_json, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, NOW())
     ON CONFLICT(task_id) DO UPDATE SET
       employee_id = EXCLUDED.employee_id,
       match_score = EXCLUDED.match_score,
       skill_score = EXCLUDED.skill_score,
       experience_score = EXCLUDED.experience_score,
       capacity_score = EXCLUDED.capacity_score,
       fairness_score = EXCLUDED.fairness_score,
       deadline_score = EXCLUDED.deadline_score,
       matched_skills_json = EXCLUDED.matched_skills_json,
       missing_skills_json = EXCLUDED.missing_skills_json,
       workload_before = EXCLUDED.workload_before,
       workload_after = EXCLUDED.workload_after,
       remaining_capacity = EXCLUDED.remaining_capacity,
       max_capacity = EXCLUDED.max_capacity,
       selection_reason = EXCLUDED.selection_reason,
       alternatives_json = EXCLUDED.alternatives_json,
       validation_warnings_json = EXCLUDED.validation_warnings_json,
       updated_at = NOW()`,
    [
      taskId,
      employeeId,
      scored.totalScore,
      scored.skillScore,
      scored.experienceScore,
      scored.capacityScore,
      scored.fairnessScore,
      scored.deadlineScore,
      JSON.stringify(scored.matchedSkills),
      JSON.stringify(scored.missingSkills),
      scored.workloadBefore,
      scored.workloadAfter,
      scored.remainingCapacity,
      scored.maxCapacity,
      reason,
      JSON.stringify(alternatives),
      JSON.stringify(warnings),
    ]
  );

  return { scored, warnings, reason, alternatives };
}

module.exports = {
  getTeamMemberProfiles,
  detectDependencyCycles,
  computeProjectAllocation,
  validateProjectAssignments,
  persistAllocationResults,
  recalculateManualAssignmentExplanation,
};
