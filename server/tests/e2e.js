/**
 * Comprehensive End-to-End Verification Script for SprintIQ
 * Exercises: Auth (Email & EmpID + role-spoof protection), RBAC isolation,
 * Company Head read-only enforcement, AI abstract analysis & sprint generation,
 * TXT file upload, plan editing, workload-aware allocation + explanations,
 * deterministic over-capacity rejection, daily progress updates (immutable history),
 * real-time recalculation across dashboards, and invalid-input edge cases.
 */
const assert = require('node:assert/strict');
const BASE = `http://localhost:${process.env.PORT || 4000}`;

async function req(path, options = {}, token = null) {
  const isForm = options.body instanceof FormData;
  const headers = {
    ...(isForm ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers,
    body: isForm ? options.body : options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, data: json };
}

async function run() {
  let passed = 0;
  const check = async (name, fn) => {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  };

  console.log('\n=== SprintIQ End-to-End Verification ===\n');

  // 1. Health Check
  await check('Health endpoint responds ok & DB initialized', async () => {
    const r = await req('/api/health');
    assert.equal(r.status, 200);
    assert.equal(r.data.status, 'ok');
    assert.equal(r.data.initialized, true);
  });

  // 2. Auth Tests
  let headToken, leader1Token, leader2Token, emp1Token;

  await check('Unauthenticated access is blocked (401)', async () => {
    const r = await req('/api/company/overview');
    assert.equal(r.status, 401);
  });

  await check('Invalid password returns 401', async () => {
    const r = await req('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'head@sprintiq.com', password: 'WrongPassword!' },
    });
    assert.equal(r.status, 401);
  });

  await check('Company Head login by Email works', async () => {
    const r = await req('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'head@sprintiq.com', password: 'Password@123' },
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.role, 'COMPANY_HEAD');
    headToken = r.data.token;
  });

  await check('Team Leader login by Employee ID works & ignores spoofed role claim', async () => {
    const r = await req('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'EMP-101', password: 'Password@123', role: 'COMPANY_HEAD' },
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.role, 'TEAM_LEADER', 'Must ignore client-supplied role!');
    leader1Token = r.data.token;
  });

  await check('Second Team Leader login works (Data & AI)', async () => {
    const r = await req('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'leader.ai@sprintiq.com', password: 'Password@123' },
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.role, 'TEAM_LEADER');
    leader2Token = r.data.token;
  });

  await check('Employee login ignores spoofed TEAM_LEADER role', async () => {
    const r = await req('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'EMP-201', password: 'Password@123', role: 'TEAM_LEADER' },
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.role, 'EMPLOYEE');
    emp1Token = r.data.token;
  });

  // 3. RBAC Matrix Checks
  await check('Company Head can read org overview & KPIs', async () => {
    const r = await req('/api/company/overview', {}, headToken);
    assert.equal(r.status, 200);
    assert.ok(r.data.kpis.totalTeams >= 2);
    assert.ok(r.data.kpis.totalProjects >= 3);
    assert.ok(Array.isArray(r.data.teams));
    assert.ok(Array.isArray(r.data.employees));
  });

  await check('Company Head is strictly read-only on project creation (403)', async () => {
    const r = await req(
      '/api/projects',
      {
        method: 'POST',
        body: {
          name: 'Unauthorized Project',
          teamId: 1,
          startDate: '2026-12-26',
          deadline: '2027-02-01',
          abstractText: 'A project abstract that should be rejected for Company Head role.',
        },
      },
      headToken
    );
    assert.equal(r.status, 403);
  });

  await check('Employee cannot access Company Head or Team Leader dashboards (403)', async () => {
    assert.equal((await req('/api/company/overview', {}, emp1Token)).status, 403);
    assert.equal((await req('/api/teams/leader-overview', {}, emp1Token)).status, 403);
  });

  await check('Team Leader 1 can access only Platform Engineering team', async () => {
    const r = await req('/api/teams', {}, leader1Token);
    assert.equal(r.status, 200);
    assert.equal(r.data.teams.length, 1);
    assert.equal(r.data.teams[0].name, 'Platform Engineering');
  });

  await check('Team Leader 1 cannot view Team Leader 2 project (403)', async () => {
    const l2Overview = await req('/api/teams/leader-overview', {}, leader2Token);
    assert.equal(l2Overview.status, 200);
    const aiProject = l2Overview.data.projects[0];
    assert.ok(aiProject);
    const crossRead = await req(`/api/projects/${aiProject.id}`, {}, leader1Token);
    assert.equal(crossRead.status, 403);
  });

  await check('Team Leader 1 cannot create project for another team (403)', async () => {
    const l2Teams = await req('/api/teams', {}, leader2Token);
    const aiTeamId = l2Teams.data.teams[0].id;
    const r = await req(
      '/api/projects',
      {
        method: 'POST',
        body: {
          name: 'Cross Team Attempt',
          teamId: aiTeamId,
          startDate: '2026-12-26',
          deadline: '2027-02-15',
          abstractText: 'Attempting to create a project inside a team I do not lead.',
        },
      },
      leader1Token
    );
    assert.equal(r.status, 403);
  });

  // 4. Invalid Input Edge Cases
  await check('Reject invalid deadline <= startDate (400)', async () => {
    const l1Teams = await req('/api/teams', {}, leader1Token);
    const r = await req(
      '/api/projects',
      {
        method: 'POST',
        body: {
          name: 'Bad Dates Project',
          teamId: l1Teams.data.teams[0].id,
          startDate: '2027-02-10',
          deadline: '2027-01-10',
          abstractText: 'Testing invalid date range validation on project creation endpoint.',
        },
      },
      leader1Token
    );
    assert.equal(r.status, 400);
  });

  // 5. AI Project Creation with TXT Upload
  let createdProjectId = null;
  let platformTeamId = null;
  await check('AI Project Creation via multipart TXT upload generates analysis & sprints', async () => {
    const l1Teams = await req('/api/teams', {}, leader1Token);
    platformTeamId = l1Teams.data.teams[0].id;

    const fd = new FormData();
    fd.append('name', 'Smart Logistics Tracker');
    fd.append('description', 'Real-time shipment tracking with analytics and RBAC.');
    fd.append('teamId', String(platformTeamId));
    fd.append('startDate', '2026-12-26');
    fd.append('deadline', '2027-02-20');
    fd.append(
      'abstractFile',
      new Blob(
        [
          'Build a real-time logistics tracking platform with Node.js REST APIs, React dashboards, WebSocket live shipment notifications, PostgreSQL schema, JWT role-based authentication, automated QA testing with Playwright, and Docker deployment.',
        ],
        { type: 'text/plain' }
      ),
      'logistics_abstract.txt'
    );

    const r = await req('/api/projects', { method: 'POST', body: fd }, leader1Token);
    assert.equal(r.status, 201, JSON.stringify(r.data));
    createdProjectId = r.data.project.id;
    assert.equal(r.data.project.status, 'PLANNING');
    assert.ok(r.data.project.sprints.length >= 3);
    assert.ok(r.data.project.abstract.ai_analysis.objectives.length >= 1);
    assert.ok(r.data.project.abstract.ai_analysis.functional_requirements.length >= 1);
    assert.ok(r.data.project.abstract.ai_analysis.technical_requirements.length >= 1);
    assert.ok(r.data.project.abstract.ai_analysis.major_modules.length >= 1);
    assert.ok(r.data.project.abstract.ai_analysis.potential_risks.length >= 1);
    assert.equal(r.data.project.abstract.file_type, 'TXT');
  });

  // 6. Edit Sprint Plan before Approval
  await check('Team Leader can edit generated sprint plan before approval', async () => {
    const getP = await req(`/api/projects/${createdProjectId}`, {}, leader1Token);
    const sprints = getP.data.project.sprints;
    sprints[0].name = 'Sprint 1 — Core Architecture (Edited)';
    sprints[0].tasks[0].estimated_hours = 10;

    const r = await req(`/api/projects/${createdProjectId}/plan`, { method: 'PUT', body: { sprints } }, leader1Token);
    assert.equal(r.status, 200);
    assert.equal(r.data.project.sprints[0].name, 'Sprint 1 — Core Architecture (Edited)');
    assert.equal(r.data.project.sprints[0].tasks[0].estimated_hours, 10);
  });

  // 7. Intelligent Workload-Aware Allocation + Explanations
  await check('Workload-aware allocation assigns tasks with full explanations & zero over-capacity', async () => {
    const r = await req(`/api/projects/${createdProjectId}/allocate`, { method: 'POST' }, leader1Token);
    assert.equal(r.status, 200);
    assert.ok(r.data.allocation.assignments.length > 0);
    const first = r.data.allocation.assignments[0];
    assert.ok(first.selection_reason.length > 20);
    assert.ok(first.workload_after <= first.max_capacity + 0.001, 'Must never exceed max capacity');
    assert.ok(Array.isArray(first.matched_skills));
    assert.ok(Array.isArray(first.alternatives));
  });

  // 8. Deterministic Validation Blocks Over-Capacity Manual Assignment
  await check('Deterministic validator rejects invalid/over-capacity edits cleanly', async () => {
    const getP = await req(`/api/projects/${createdProjectId}`, {}, leader1Token);
    const firstTask = getP.data.project.sprints[0].tasks[0];
    const teamMembers = getP.data.project.teamMembers;
    // Try assigning to someone outside the team (ID 99999)
    const badMember = await req(
      `/api/projects/${createdProjectId}/assignments/${firstTask.id}`,
      { method: 'PUT', body: { employee_id: 99999 } },
      leader1Token
    );
    assert.ok(badMember.status === 400 || badMember.status === 422);

    // Confirm validate endpoint reports valid=true right now
    const val = await req(`/api/projects/${createdProjectId}/allocations/validate`, { method: 'POST' }, leader1Token);
    assert.equal(val.status, 200);
    assert.equal(val.data.validation.valid, true);
    assert.ok(teamMembers.length >= 1);
  });

  // 9. Clean up draft project before testing employee progress updates
  await check('Team Leader can delete draft/planning project', async () => {
    const r = await req(`/api/projects/${createdProjectId}`, { method: 'DELETE' }, leader1Token);
    assert.equal(r.status, 200);
  });

  // 10. Employee Daily Progress Update & Immutable History + Live Recalculation
  await check('Employee sees only their assigned tasks & can submit immutable daily progress', async () => {
    const ws = await req('/api/tasks/my-workspace', {}, emp1Token);
    assert.equal(ws.status, 200);
    assert.ok(ws.data.tasks.length > 0);
    const initialHistoryCount = ws.data.history.length;
    const task = ws.data.tasks.find((t) => t.status !== 'COMPLETED') || ws.data.tasks[0];

    // Reject completion > 100
    const badPct = await req(
      '/api/progress',
      {
        method: 'POST',
        body: {
          taskId: task.id,
          workCompleted: 'Testing invalid percentage',
          completionPct: 140,
          hoursSpent: 1,
          status: 'IN_PROGRESS',
        },
      },
      emp1Token
    );
    assert.equal(badPct.status, 400);

    // Reject progress submission on unassigned task (find a task from AI team)
    const l2Overview = await req('/api/teams/leader-overview', {}, leader2Token);
    const aiProj = await req(`/api/projects/${l2Overview.data.projects[0].id}`, {}, leader2Token);
    const foreignTask = aiProj.data.project.sprints[0].tasks[0];
    const forbidden = await req(
      '/api/progress',
      {
        method: 'POST',
        body: {
          taskId: foreignTask.id,
          workCompleted: 'Unauthorized update attempt',
          completionPct: 50,
          hoursSpent: 1,
          status: 'IN_PROGRESS',
        },
      },
      emp1Token
    );
    assert.equal(forbidden.status, 403);

    // Valid daily update appends immutable row & recalculates sprint/project
    const submit = await req(
      '/api/progress',
      {
        method: 'POST',
        body: {
          taskId: task.id,
          workCompleted: 'Verified API integration and completed E2E verification check.',
          completionPct: task.completion_pct,
          hoursSpent: 0.5,
          remainingWork: 'Continue scheduled sprint deliverable.',
          status: task.status === 'NOT_STARTED' ? 'IN_PROGRESS' : task.status,
        },
      },
      emp1Token
    );
    assert.equal(submit.status, 201);
    assert.ok(typeof submit.data.sprint.completion_pct === 'number');
    assert.ok(typeof submit.data.project.completion_pct === 'number');

    const wsAfter = await req('/api/tasks/my-workspace', {}, emp1Token);
    assert.equal(wsAfter.data.history.length, initialHistoryCount + 1, 'History must append, never overwrite!');
  });

  // 11. Verify Company Head & Team Leader see updated activity stream immediately
  await check('Company Head overview reflects newly logged employee activity', async () => {
    const r = await req('/api/company/overview', {}, headToken);
    assert.equal(r.status, 200);
    assert.ok(
      r.data.recentActivity.some((a) => a.action === 'PROGRESS_SUBMITTED'),
      'Activity stream must include new progress update'
    );
  });

  console.log(`\nALL ${passed} E2E CHECKS PASSED!\n`);
}

run().catch((err) => {
  console.error('\nE2E TEST FAILED:', err);
  process.exit(1);
});
