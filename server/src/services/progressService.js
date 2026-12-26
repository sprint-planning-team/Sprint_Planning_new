const { query, queryOne, queryAll } = require('../db/connection');

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Recalculate task delay flag, sprint completion/status/delay, and project completion/status/delay.
 * Uses effort-weighted (estimated_hours) completion percentages for accurate executive metrics.
 */
async function recalculateProjectMetrics(projectId) {
  const today = todayIso();
  const project = await queryOne(`SELECT * FROM projects WHERE id = $1`, [projectId]);
  if (!project) return null;

  const sprints = await queryAll(
    `SELECT * FROM sprints WHERE project_id = $1 ORDER BY sprint_number ASC`,
    [projectId]
  );

  let totalWeight = 0;
  let weightedCompletion = 0;
  let anySprintDelayed = false;
  let allSprintsCompleted = sprints.length > 0;

  for (const sprint of sprints) {
    const tasks = await queryAll(`SELECT * FROM tasks WHERE sprint_id = $1`, [sprint.id]);

    let sprintWeight = 0;
    let sprintWeighted = 0;
    let sprintAnyDelayed = false;
    let sprintAllCompleted = tasks.length > 0;
    let sprintHasStarted = false;

    for (const task of tasks) {
      const dueDate = task.due_date || sprint.end_date;
      const isDelayed = task.status !== 'COMPLETED' && dueDate && dueDate < today ? 1 : 0;
      if (isDelayed !== Number(task.is_delayed)) {
        await query(`UPDATE tasks SET is_delayed = $1, updated_at = NOW() WHERE id = $2`, [
          isDelayed,
          task.id,
        ]);
      }

      const w = Number(task.estimated_hours) > 0 ? Number(task.estimated_hours) : 1;
      sprintWeight += w;
      sprintWeighted += w * Number(task.completion_pct || 0);
      totalWeight += w;
      weightedCompletion += w * Number(task.completion_pct || 0);

      if (isDelayed || task.status === 'BLOCKED') sprintAnyDelayed = true;
      if (task.status !== 'COMPLETED') sprintAllCompleted = false;
      if (task.status !== 'NOT_STARTED' || Number(task.completion_pct) > 0) sprintHasStarted = true;
    }

    const sprintPct = sprintWeight > 0 ? Math.round((sprintWeighted / sprintWeight) * 10) / 10 : 0;
    let sprintStatus = sprint.status;
    let sprintDelayedFlag = 0;

    if (project.status === 'DRAFT' || project.status === 'PLANNING') {
      sprintStatus = 'PLANNED';
    } else if (tasks.length > 0 && (sprintAllCompleted || sprintPct >= 100)) {
      sprintStatus = 'COMPLETED';
    } else if (sprint.end_date && sprint.end_date < today) {
      sprintStatus = 'DELAYED';
      sprintDelayedFlag = 1;
    } else if (sprintHasStarted || (sprint.start_date <= today && sprint.end_date >= today)) {
      sprintStatus = 'ACTIVE';
      sprintDelayedFlag = sprintAnyDelayed ? 1 : 0;
    } else {
      sprintStatus = 'PLANNED';
    }

    if (sprintDelayedFlag) anySprintDelayed = true;
    if (sprintStatus !== 'COMPLETED') allSprintsCompleted = false;

    await query(
      `UPDATE sprints
       SET completion_pct = $1, status = $2, is_delayed = $3, updated_at = NOW()
       WHERE id = $4`,
      [sprintPct, sprintStatus, sprintDelayedFlag, sprint.id]
    );
  }

  const projectPct = totalWeight > 0 ? Math.round((weightedCompletion / totalWeight) * 10) / 10 : 0;
  let projectStatus = project.status;
  let projectDelayedFlag = 0;

  if (project.status !== 'DRAFT' && project.status !== 'PLANNING' && project.status !== 'ON_HOLD') {
    if (sprints.length > 0 && (allSprintsCompleted || projectPct >= 100)) {
      projectStatus = 'COMPLETED';
      projectDelayedFlag = 0;
    } else if ((project.deadline && project.deadline < today) || anySprintDelayed) {
      projectStatus = 'DELAYED';
      projectDelayedFlag = 1;
    } else {
      projectStatus = 'ACTIVE';
      projectDelayedFlag = 0;
    }
  }

  await query(
    `UPDATE projects
     SET completion_pct = $1, status = $2, is_delayed = $3, updated_at = NOW()
     WHERE id = $4`,
    [projectPct, projectStatus, projectDelayedFlag, projectId]
  );

  return queryOne(`SELECT * FROM projects WHERE id = $1`, [projectId]);
}

async function refreshAllActiveProjectMetrics() {
  const projects = await queryAll(
    `SELECT id FROM projects WHERE status IN ('ACTIVE', 'DELAYED', 'COMPLETED')`
  );
  for (const p of projects) {
    await recalculateProjectMetrics(p.id);
  }
}

module.exports = { recalculateProjectMetrics, refreshAllActiveProjectMetrics, todayIso };
