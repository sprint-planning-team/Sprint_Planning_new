/**
 * Database Initialization & Seed Script (PostgreSQL / Neon)
 * CLI: npm run seed
 * Safe & idempotent: does nothing if users already exist unless --reset is passed.
 */
const bcrypt = require('bcryptjs');
const { query, queryOne, runTransaction, closePool } = require('./connection');
const { initSchema, TABLE_NAMES } = require('./schema');
const { recalculateProjectMetrics } = require('../services/progressService');
const { computeProjectAllocation, persistAllocationResults } = require('../services/allocationEngine');
const { logActivity } = require('../services/activityService');
const { encryptCredential } = require('../services/credentialCrypto');

function daysFromToday(offset) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

async function seed() {
  await initSchema();

  const existingRow = await queryOne(`SELECT COUNT(*) AS count FROM users`);
  const existingUsers = Number(existingRow?.count || 0);
  if (existingUsers > 0 && !process.argv.includes('--reset')) {
    console.log(`Database already initialized (${existingUsers} users found). Use "node src/db/seed.js --reset" to rebuild.`);
    return;
  }

  await runTransaction(async () => {
    if (process.argv.includes('--reset')) {
      const reverseOrder = [...TABLE_NAMES].reverse();
      await query(`TRUNCATE TABLE ${reverseOrder.join(', ')} RESTART IDENTITY CASCADE`);
    }

    const defaultHash = bcrypt.hashSync('Password@123', 10);

    const demoOrg = await queryOne(
      `INSERT INTO organizations (name, org_code)
       VALUES ('SprintIQ Demo Corp', 'ORG-SPRINTIQ')
       ON CONFLICT (org_code) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`
    );
    const demoOrgId = demoOrg.id;

    const users = [
      ['EMP-001', 'head@sprintiq.com', 'Elena Vance', 'COMPANY_HEAD', 'Chief Executive Officer', 'LEAD', 15, '#0F172A'],
      ['EMP-101', 'leader.platform@sprintiq.com', 'Marcus Chen', 'TEAM_LEADER', 'Engineering Manager — Platform', 'LEAD', 10, '#4F46E5'],
      ['EMP-102', 'leader.ai@sprintiq.com', 'Priya Nair', 'TEAM_LEADER', 'Engineering Manager — Data & AI', 'LEAD', 9, '#0D9488'],
      ['EMP-201', 'alex.rivera@sprintiq.com', 'Alex Rivera', 'EMPLOYEE', 'Senior Backend Engineer', 'SENIOR', 7, '#2563EB'],
      ['EMP-202', 'sophia.patel@sprintiq.com', 'Sophia Patel', 'EMPLOYEE', 'Senior Frontend Engineer', 'SENIOR', 6, '#7C3AED'],
      ['EMP-203', 'daniel.kim@sprintiq.com', 'Daniel Kim', 'EMPLOYEE', 'Full-Stack Developer', 'MID', 3.5, '#0891B2'],
      ['EMP-204', 'maya.thompson@sprintiq.com', 'Maya Thompson', 'EMPLOYEE', 'QA & DevOps Engineer', 'MID', 4, '#EA580C'],
      ['EMP-301', 'liam.oconnor@sprintiq.com', "Liam O'Connor", 'EMPLOYEE', 'Lead ML Engineer', 'LEAD', 8, '#059669'],
      ['EMP-302', 'ananya.sharma@sprintiq.com', 'Ananya Sharma', 'EMPLOYEE', 'Senior Python Engineer', 'SENIOR', 5.5, '#D97706'],
      ['EMP-303', 'lucas.silva@sprintiq.com', 'Lucas Silva', 'EMPLOYEE', 'Frontend & Visualization Engineer', 'MID', 3, '#DC2626'],
      ['EMP-304', 'hana.sato@sprintiq.com', 'Hana Sato', 'EMPLOYEE', 'Junior Data Engineer', 'JUNIOR', 1.5, '#4F46E5'],
    ];

    const uid = {};
    for (const [empId, email, name, role, title, exp, yrs, color] of users) {
      const r = await queryOne(
        `INSERT INTO users (organization_id, employee_id, email, password_hash, full_name, role, title, experience_level, years_experience, avatar_color)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [demoOrgId, empId, email, defaultHash, name, role, title, exp, yrs, color]
      );
      uid[empId] = r.id;
    }

    await query(`UPDATE organizations SET created_by = $1 WHERE id = $2`, [uid['EMP-001'], demoOrgId]);

    const platformTeamId = (
      await queryOne(
        `INSERT INTO teams (organization_id, name, department, description, leader_id) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [demoOrgId, 'Platform Engineering', 'Product & Core Systems', 'Owns core web platform, APIs, security, billing, and cloud infrastructure.', uid['EMP-101']]
      )
    ).id;

    const aiTeamId = (
      await queryOne(
        `INSERT INTO teams (organization_id, name, department, description, leader_id) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [demoOrgId, 'Data & AI Labs', 'Applied Intelligence', 'Builds ML pipelines, NLP services, LLM integrations, and analytics dashboards.', uid['EMP-102']]
      )
    ).id;

    await query(
      `INSERT INTO team_memberships (team_id, user_id, member_role) VALUES ($1, $2, 'LEADER')`,
      [platformTeamId, uid['EMP-101']]
    );
    for (const id of ['EMP-201', 'EMP-202', 'EMP-203', 'EMP-204']) {
      await query(
        `INSERT INTO team_memberships (team_id, user_id, member_role) VALUES ($1, $2, 'MEMBER')`,
        [platformTeamId, uid[id]]
      );
    }

    await query(
      `INSERT INTO team_memberships (team_id, user_id, member_role) VALUES ($1, $2, 'LEADER')`,
      [aiTeamId, uid['EMP-102']]
    );
    for (const id of ['EMP-301', 'EMP-302', 'EMP-303', 'EMP-304']) {
      await query(
        `INSERT INTO team_memberships (team_id, user_id, member_role) VALUES ($1, $2, 'MEMBER')`,
        [aiTeamId, uid[id]]
      );
    }

    const skillsMap = {
      'EMP-201': [
        ['Node.js', 5, 6],
        ['REST APIs', 5, 7],
        ['SQL', 5, 6],
        ['PostgreSQL', 4, 5],
        ['Security & Auth', 5, 5],
        ['WebSockets', 4, 3],
        ['Payment Integration', 4, 3],
      ],
      'EMP-202': [
        ['React', 5, 6],
        ['TypeScript', 5, 5],
        ['Tailwind CSS', 5, 4],
        ['UI/UX Design', 4, 5],
        ['Data Visualization', 4, 4],
        ['WebSockets', 3, 2],
      ],
      'EMP-203': [
        ['Node.js', 4, 3.5],
        ['React', 4, 3],
        ['REST APIs', 4, 3],
        ['SQL', 3, 3],
        ['PostgreSQL', 4, 2.5],
        ['Tailwind CSS', 3, 2],
      ],
      'EMP-204': [
        ['QA Automation', 5, 4],
        ['Playwright', 4, 3],
        ['Docker', 5, 4],
        ['CI/CD', 4, 3.5],
        ['Performance Testing', 4, 3],
        ['Cloud Infrastructure', 4, 3],
        ['Security & Auth', 3, 2],
      ],
      'EMP-301': [
        ['AI/ML', 5, 8],
        ['LLM Integration', 5, 3],
        ['NLP', 5, 6],
        ['Python', 5, 8],
        ['FastAPI', 4, 4],
        ['Docker', 3, 3],
      ],
      'EMP-302': [
        ['Python', 5, 5.5],
        ['FastAPI', 5, 4],
        ['REST APIs', 5, 5],
        ['SQL', 4, 4.5],
        ['PostgreSQL', 4, 4],
        ['Data Analytics', 4, 3],
        ['Security & Auth', 4, 3],
      ],
      'EMP-303': [
        ['React', 4, 3],
        ['Data Visualization', 5, 3],
        ['TypeScript', 4, 2.5],
        ['Tailwind CSS', 4, 3],
        ['UI/UX Design', 4, 2.5],
      ],
      'EMP-304': [
        ['Python', 3, 1.5],
        ['SQL', 3, 1.5],
        ['Data Analytics', 3, 1],
        ['QA Automation', 3, 1],
        ['Unit Testing', 3, 1.5],
      ],
    };

    for (const [empId, skList] of Object.entries(skillsMap)) {
      for (const [skName, prof, yrs] of skList) {
        await query(
          `INSERT INTO employee_skills (user_id, skill_name, proficiency, years_used) VALUES ($1, $2, $3, $4)`,
          [uid[empId], skName, prof, yrs]
        );
      }
    }

    const capacities = [
      ['EMP-201', 80, 8, 5],
      ['EMP-202', 80, 8, 5],
      ['EMP-203', 80, 8, 5],
      ['EMP-204', 72, 8, 5],
      ['EMP-301', 80, 8, 5],
      ['EMP-302', 80, 8, 5],
      ['EMP-303', 76, 8, 5],
      ['EMP-304', 64, 8, 5],
    ];
    for (const [empId, maxH, hpd, dpw] of capacities) {
      await query(
        `INSERT INTO employee_capacity (user_id, max_capacity_hours, hours_per_day, working_days_per_week) VALUES ($1, $2, $3, $4)`,
        [uid[empId], maxH, hpd, dpw]
      );
    }

    const defaultProjectPass = 'Project@123';
    const defaultProjectPassHash = bcrypt.hashSync(defaultProjectPass, 10);
    const defaultProjectPassEnc = encryptCredential(defaultProjectPass);
    const insProject = async (...args) =>
      (
        await queryOne(
          `INSERT INTO projects (organization_id, name, code, description, team_id, created_by, start_date, deadline, status, ai_provider_used, access_password_hash, access_password_enc, approved_at, approved_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'local-nlp-engine', $11, $12, NOW() - INTERVAL '20 days', $10)
           RETURNING id`,
          [demoOrgId, ...args, defaultProjectPassHash, defaultProjectPassEnc]
        )
      ).id;

    const insSprint = async (...args) =>
      (
        await queryOne(
          `INSERT INTO sprints (project_id, sprint_number, name, objective, duration_days, start_date, end_date, status, deliverables_json)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING id`,
          args
        )
      ).id;

    const insTask = async (...args) =>
      (
        await queryOne(
          `INSERT INTO tasks (project_id, sprint_id, task_code, title, description, priority, complexity, required_skills_json, dependency_codes_json, estimated_hours, actual_hours, completion_pct, status, due_date, deliverable, acceptance_criteria, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
           RETURNING id`,
          args
        )
      ).id;

    // PROJECT 1
    const p1Id = await insProject(
      'Enterprise Billing & Portal',
      'EBP-401',
      'Unified subscription management, automated invoicing, webhook processing, and executive revenue analytics.',
      platformTeamId,
      uid['EMP-101'],
      daysFromToday(-18),
      daysFromToday(24),
      'ACTIVE',
      uid['EMP-101']
    );

    await query(
      `INSERT INTO project_abstracts (project_id, raw_text, source_filename, file_type, ai_analysis_json)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        p1Id,
        'Build an enterprise billing and subscription portal supporting tiered SaaS plans, automated PDF invoice generation, Stripe webhook processing, role-based access control, and real-time revenue dashboards.',
        'billing_portal_abstract.txt',
        'TXT',
        JSON.stringify({
          objectives: [
            'Automate recurring subscription billing and invoice generation for enterprise clients.',
            'Deliver real-time revenue and churn analytics dashboards for executives.',
            'Enforce secure RBAC and auditable webhook processing.',
          ],
          functional_requirements: [
            'Support tiered plans, upgrades, downgrades, and proration.',
            'Process payment webhooks idempotently with full retry logging.',
            'Export branded PDF invoices and email delivery notifications.',
          ],
          technical_requirements: [
            'Node.js REST APIs with transactional PostgreSQL/SQL schema.',
            'React + TypeScript + Tailwind CSS dashboard UI with charts.',
            'Automated Playwright E2E checks covering checkout flows.',
          ],
          major_modules: [
            { name: 'Authentication & Access Control', description: 'JWT/RBAC security middleware for billing admins.', complexity: 'HIGH' },
            { name: 'Billing & Payment Processing', description: 'Stripe integration, proration, and webhook handlers.', complexity: 'EXPERT' },
            { name: 'Revenue Analytics Dashboard', description: 'Interactive MRR/ARR charts and exportable reports.', complexity: 'MEDIUM' },
          ],
          dependencies: ['Core database schema must precede payment webhook integration.', 'UI dashboard requires finalized analytics API contracts.'],
          development_phases: [
            { phase: 'Phase 1: Schema & Auth Foundation', focus: 'Data model, security middleware, and UI shell.', estimated_weeks: 2 },
            { phase: 'Phase 2: Billing Engine & Analytics', focus: 'Payments, invoices, and executive charts.', estimated_weeks: 2 },
            { phase: 'Phase 3: QA & Release', focus: 'Automated tests, security audit, deployment.', estimated_weeks: 2 },
          ],
          potential_risks: [
            { risk: 'Duplicate webhook events causing double charges.', severity: 'HIGH', mitigation: 'Use idempotency keys and database unique constraints.' },
            { risk: 'Complex proration math edge cases.', severity: 'MEDIUM', mitigation: 'Cover upgrade/downgrade paths with unit tests.' },
          ],
        }),
      ]
    );

    const p1s1 = await insSprint(p1Id, 1, 'Foundation & Auth Schema', 'Finalize billing schema, RBAC auth middleware, and frontend layout shell.', 14, daysFromToday(-18), daysFromToday(-5), 'COMPLETED', JSON.stringify(['Database ERD', 'RBAC middleware', 'App shell']));
    const p1s2 = await insSprint(p1Id, 2, 'Billing Engine & Revenue UI', 'Implement subscription checkout, webhook processing, and MRR dashboards.', 14, daysFromToday(-4), daysFromToday(10), 'ACTIVE', JSON.stringify(['Payment engine', 'Analytics UI']));
    const p1s3 = await insSprint(p1Id, 3, 'QA Automation & Release', 'Execute Playwright regression suite and harden production deployment.', 14, daysFromToday(11), daysFromToday(24), 'PLANNED', JSON.stringify(['QA report', 'Docker release']));

    const p1t1 = await insTask(p1Id, p1s1, 'SP1-T1', 'Design billing database schema & API contracts', 'Normalized tables for subscriptions, invoices, plans, and webhook events.', 'CRITICAL', 'HIGH', JSON.stringify(['SQL', 'PostgreSQL', 'REST APIs']), '[]', 12, 11.5, 100, 'COMPLETED', daysFromToday(-12), 'Schema & OpenAPI spec', 'All FKs and unique constraints verified.', 0);
    const p1t2 = await insTask(p1Id, p1s1, 'SP1-T2', 'Implement JWT auth & RBAC middleware', 'Secure billing endpoints with role validation and hashed passwords.', 'CRITICAL', 'HIGH', JSON.stringify(['Security & Auth', 'Node.js']), JSON.stringify(['SP1-T1']), 14, 13, 100, 'COMPLETED', daysFromToday(-7), 'Auth middleware', 'Unauthorized requests return 401/403.', 1);
    const p1t3 = await insTask(p1Id, p1s1, 'SP1-T3', 'Build responsive billing shell & navigation', 'React + Tailwind layout, sidebar navigation, and reusable table cards.', 'HIGH', 'MEDIUM', JSON.stringify(['React', 'Tailwind CSS', 'TypeScript']), JSON.stringify(['SP1-T1']), 10, 9.5, 100, 'COMPLETED', daysFromToday(-5), 'Frontend shell', 'Zero console errors across breakpoints.', 2);
    const p1t4 = await insTask(p1Id, p1s2, 'SP2-T1', 'Integrate Stripe subscriptions & webhook handler', 'Idempotent webhook processing for invoice.paid, charge.failed, and upgrades.', 'CRITICAL', 'EXPERT', JSON.stringify(['Payment Integration', 'Node.js', 'Security & Auth']), JSON.stringify(['SP1-T2']), 18, 12, 65, 'IN_PROGRESS', daysFromToday(6), 'Billing webhook service', 'Duplicate events are safely deduplicated.', 0);
    const p1t5 = await insTask(p1Id, p1s2, 'SP2-T2', 'Build executive MRR & churn dashboard', 'Interactive Recharts revenue trends, cohort filters, and CSV export.', 'HIGH', 'MEDIUM', JSON.stringify(['React', 'Data Visualization', 'TypeScript']), JSON.stringify(['SP1-T3']), 14, 7, 50, 'IN_PROGRESS', daysFromToday(8), 'Revenue dashboard', 'Charts match SQL aggregate queries exactly.', 1);
    const p1t6 = await insTask(p1Id, p1s2, 'SP2-T3', 'Build invoice PDF preview & download endpoint', 'Generate clean downloadable invoice views linked to transaction records.', 'MEDIUM', 'MEDIUM', JSON.stringify(['Node.js', 'REST APIs', 'SQL']), JSON.stringify(['SP1-T1']), 10, 3, 30, 'IN_PROGRESS', daysFromToday(10), 'Invoice export API', 'PDF downloads match line-item totals.', 2);
    await insTask(p1Id, p1s3, 'SP3-T1', 'Automate Playwright E2E checkout & billing tests', 'Cover upgrade, downgrade, failed card retry, and RBAC permission tests.', 'CRITICAL', 'MEDIUM', JSON.stringify(['QA Automation', 'Playwright']), JSON.stringify(['SP2-T1', 'SP2-T2']), 12, 0, 0, 'NOT_STARTED', daysFromToday(20), 'E2E test report', 'All critical user journeys pass green.', 0);
    await insTask(p1Id, p1s3, 'SP3-T2', 'Configure Docker CI/CD pipeline & security scan', 'Containerize service, add healthchecks, and document prod deployment.', 'HIGH', 'HIGH', JSON.stringify(['Docker', 'CI/CD', 'Cloud Infrastructure']), JSON.stringify(['SP3-T1']), 10, 0, 0, 'NOT_STARTED', daysFromToday(24), 'Release pipeline', 'Reproducible build deploys cleanly.', 1);

    const p1Alloc = await computeProjectAllocation(p1Id, platformTeamId);
    await persistAllocationResults(p1Id, uid['EMP-101'], p1Alloc);

    // PROJECT 2
    const p2Id = await insProject(
      'Customer Support AI Copilot',
      'CSC-208',
      'LLM-powered ticket triage, knowledge-base retrieval, agent reply suggestions, and SLA risk monitoring.',
      aiTeamId,
      uid['EMP-102'],
      daysFromToday(-22),
      daysFromToday(12),
      'DELAYED',
      uid['EMP-102']
    );

    await query(
      `INSERT INTO project_abstracts (project_id, raw_text, source_filename, file_type, ai_analysis_json)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        p2Id,
        'Develop an AI support copilot that classifies incoming tickets with NLP, retrieves relevant help-center articles using vector embeddings, recommends agent responses, and visualizes SLA risk metrics in real time.',
        'support_copilot_abstract.pdf',
        'PDF',
        JSON.stringify({
          objectives: [
            'Reduce first-response time by 40% using automated ticket triage and draft replies.',
            'Provide live SLA breach monitoring for support managers.',
          ],
          functional_requirements: [
            'Classify ticket urgency and category via LLM pipeline.',
            'Display confidence scores and source citations for suggested answers.',
          ],
          technical_requirements: [
            'Python FastAPI NLP backend with vector index.',
            'React analytics frontend with real-time SLA alerts.',
          ],
          major_modules: [
            { name: 'AI & NLP Triage Engine', description: 'LLM prompt orchestration and fallback classifier.', complexity: 'EXPERT' },
            { name: 'SLA Risk Dashboard', description: 'Live queue heatmap and escalation alerts.', complexity: 'MEDIUM' },
          ],
          dependencies: ['Dataset curation required before model evaluation.'],
          development_phases: [
            { phase: 'Phase 1: Ingestion & Model Pipeline', focus: 'Ticket ingestion API and embedding pipeline.', estimated_weeks: 2 },
            { phase: 'Phase 2: Copilot UI & Evaluation', focus: 'Agent panel, metrics, and SLA monitoring.', estimated_weeks: 3 },
          ],
          potential_risks: [
            { risk: 'Hallucinated support answers if retrieval precision drops.', severity: 'HIGH', mitigation: 'Enforce strict citation grounding and confidence thresholds.' },
          ],
        }),
      ]
    );

    const p2s1 = await insSprint(p2Id, 1, 'Ticket Ingestion & NLP Pipeline', 'Stand up ingestion API, ticket normalization, and baseline classifier.', 14, daysFromToday(-22), daysFromToday(-8), 'COMPLETED', JSON.stringify(['FastAPI ingestion', 'Embedding store']));
    const p2s2 = await insSprint(p2Id, 2, 'LLM Reply Engine & SLA UI', 'Ship grounded LLM response generator and live SLA dashboard.', 14, daysFromToday(-7), daysFromToday(6), 'ACTIVE', JSON.stringify(['Copilot API', 'SLA charts']));

    const p2t1 = await insTask(p2Id, p2s1, 'SP1-T1', 'Build FastAPI ticket ingestion & normalization API', 'Normalize incoming Zendesk/email tickets and store metadata.', 'CRITICAL', 'HIGH', JSON.stringify(['Python', 'FastAPI', 'REST APIs']), '[]', 14, 14, 100, 'COMPLETED', daysFromToday(-14), 'Ingestion service', 'Handles 500 req/min with schema checks.', 0);
    const p2t2 = await insTask(p2Id, p2s1, 'SP1-T2', 'Prepare evaluation dataset & baseline metrics', 'Clean historical ticket corpus and establish accuracy benchmarks.', 'HIGH', 'MEDIUM', JSON.stringify(['Python', 'Data Analytics', 'SQL']), JSON.stringify(['SP1-T1']), 10, 9, 100, 'COMPLETED', daysFromToday(-9), 'Eval benchmark set', '1,000 labeled tickets validated.', 1);
    const p2t3 = await insTask(p2Id, p2s2, 'SP2-T1', 'Implement grounded LLM draft reply engine', 'RAG pipeline with citation extraction and timeout fallback.', 'CRITICAL', 'EXPERT', JSON.stringify(['AI/ML', 'LLM Integration', 'NLP', 'Python']), JSON.stringify(['SP1-T2']), 18, 13, 55, 'BLOCKED', daysFromToday(-2), 'Copilot inference API', 'Citations verified on 95%+ test prompts.', 0);
    const p2t4 = await insTask(p2Id, p2s2, 'SP2-T2', 'Build live SLA risk heatmap dashboard', 'Visualizes queue pressure, predicted breaches, and team velocity.', 'HIGH', 'MEDIUM', JSON.stringify(['React', 'Data Visualization', 'Tailwind CSS']), JSON.stringify(['SP1-T1']), 12, 8, 70, 'IN_PROGRESS', daysFromToday(4), 'SLA analytics view', 'Updates cleanly on backend refresh.', 1);

    const p2Alloc = await computeProjectAllocation(p2Id, aiTeamId);
    await persistAllocationResults(p2Id, uid['EMP-102'], p2Alloc);

    // PROJECT 3
    const p3Id = await insProject(
      'SSO & Auth Security Upgrade',
      'SSO-119',
      'Enterprise password hardening, JWT rotation, and audit logging upgrade across core services.',
      platformTeamId,
      uid['EMP-101'],
      daysFromToday(-45),
      daysFromToday(-15),
      'COMPLETED',
      uid['EMP-101']
    );
    const p3s1 = await insSprint(p3Id, 1, 'Security Hardening & Rollout', 'Complete bcrypt migration, audit logs, and automated security tests.', 20, daysFromToday(-45), daysFromToday(-15), 'COMPLETED', JSON.stringify(['Audit logs', 'Security sign-off']));
    const p3t1 = await insTask(p3Id, p3s1, 'SP1-T1', 'Migrate credential hashing & audit logging', 'Upgrade legacy hashes to bcrypt and record auth lifecycle logs.', 'CRITICAL', 'HIGH', JSON.stringify(['Security & Auth', 'Node.js', 'SQL']), '[]', 12, 12, 100, 'COMPLETED', daysFromToday(-25), 'Migration scripts', 'Zero downtime during rollout.', 0);
    const p3t2 = await insTask(p3Id, p3s1, 'SP1-T2', 'Verify RBAC endpoints with automated regression suite', 'Assert 401/403 enforcement across every protected API route.', 'HIGH', 'MEDIUM', JSON.stringify(['QA Automation', 'Playwright']), JSON.stringify(['SP1-T1']), 10, 9.5, 100, 'COMPLETED', daysFromToday(-16), 'Security QA report', '100% pass rate on auth matrix.', 1);

    const p3Alloc = await computeProjectAllocation(p3Id, platformTeamId);
    await persistAllocationResults(p3Id, uid['EMP-101'], p3Alloc);

    const getAssignee = async (taskId) => {
      const r = await queryOne(`SELECT employee_id FROM task_assignments WHERE task_id = $1`, [taskId]);
      return r?.employee_id || null;
    };

    const logs = [
      [p1t1, p1Id, p1s1, daysFromToday(-15), 'Drafted normalized ERD for plans, subscriptions, and invoices.', 55, 6, 'Review indexing strategy with lead.', '', 'IN_PROGRESS'],
      [p1t1, p1Id, p1s1, daysFromToday(-12), 'Finalized migration scripts and validated all foreign keys.', 100, 5.5, '', '', 'COMPLETED'],
      [p1t2, p1Id, p1s1, daysFromToday(-10), 'Implemented JWT signing and bcrypt credential verification.', 60, 7, 'Complete role middleware matrix.', '', 'IN_PROGRESS'],
      [p1t2, p1Id, p1s1, daysFromToday(-7), 'Finished RBAC middleware and negative permission tests.', 100, 6, '', '', 'COMPLETED'],
      [p1t3, p1Id, p1s1, daysFromToday(-5), 'Completed responsive sidebar shell and API client wrapper.', 100, 9.5, '', '', 'COMPLETED'],
      [p1t4, p1Id, p1s2, daysFromToday(-2), 'Built Stripe webhook signature verification and event parser.', 40, 6, 'Add idempotency lock table and retry logic.', '', 'IN_PROGRESS'],
      [p1t4, p1Id, p1s2, daysFromToday(-1), 'Implemented idempotent invoice.paid handler and unit checks.', 65, 6, 'Finish proration upgrade flow.', '', 'IN_PROGRESS'],
      [p1t5, p1Id, p1s2, daysFromToday(-1), 'Built MRR trend area chart and KPI summary cards.', 50, 7, 'Add cohort filter and CSV export.', '', 'IN_PROGRESS'],
      [p1t6, p1Id, p1s2, daysFromToday(-1), 'Created invoice JSON-to-PDF layout template.', 30, 3, 'Hook up download stream and auth guard.', '', 'IN_PROGRESS'],
      [p2t1, p2Id, p2s1, daysFromToday(-14), 'Shipped FastAPI ingestion pipeline with payload validation.', 100, 14, '', '', 'COMPLETED'],
      [p2t2, p2Id, p2s1, daysFromToday(-9), 'Curated 1,000 labeled tickets and computed baseline F1 score.', 100, 9, '', '', 'COMPLETED'],
      [p2t3, p2Id, p2s2, daysFromToday(-3), 'Integrated RAG retrieval step and citation formatter.', 55, 13, 'Resolve upstream LLM rate-limit spikes.', 'External LLM endpoint throttling under batch evaluation load.', 'BLOCKED'],
      [p2t4, p2Id, p2s2, daysFromToday(-1), 'Finished SLA heatmap component and escalation badges.', 70, 8, 'Connect live refresh WebSocket event.', '', 'IN_PROGRESS'],
      [p3t1, p3Id, p3s1, daysFromToday(-25), 'Completed zero-downtime auth hash upgrade and audit trail.', 100, 12, '', '', 'COMPLETED'],
      [p3t2, p3Id, p3s1, daysFromToday(-16), 'Ran full RBAC regression matrix with 100% pass rate.', 100, 9.5, '', '', 'COMPLETED'],
    ];

    for (const [taskId, projId, spId, uDate, work, pct, hrs, rem, blk, st] of logs) {
      const empId = await getAssignee(taskId);
      if (empId) {
        await query(
          `INSERT INTO daily_progress_updates (task_id, employee_id, project_id, sprint_id, update_date, work_completed, completion_pct, hours_spent, remaining_work, blockers, status, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [taskId, empId, projId, spId, uDate, work, pct, hrs, rem, blk, st, `${uDate}T17:30:00Z`]
        );
      }
    }

    await recalculateProjectMetrics(p1Id);
    await recalculateProjectMetrics(p2Id);
    await recalculateProjectMetrics(p3Id);

    await logActivity({ projectId: p1Id, actor: { id: uid['EMP-101'], full_name: 'Marcus Chen', role: 'TEAM_LEADER' }, action: 'PROJECT_APPROVED', entityType: 'PROJECT', entityId: p1Id, summary: 'Launched Enterprise Billing & Portal (EBP-401) with 3 sprints and 8 tasks.' });
    await logActivity({ projectId: p2Id, actor: { id: uid['EMP-301'], full_name: "Liam O'Connor", role: 'EMPLOYEE' }, action: 'TASK_BLOCKED', entityType: 'TASK', entityId: p2t3, summary: 'Flagged SP2-T1 as Blocked due to external LLM rate-limit spikes.' });
    await logActivity({ projectId: p3Id, actor: { id: uid['EMP-101'], full_name: 'Marcus Chen', role: 'TEAM_LEADER' }, action: 'PROJECT_COMPLETED', entityType: 'PROJECT', entityId: p3Id, summary: 'SSO & Auth Security Upgrade (SSO-119) completed 100% on schedule.' });

    console.log('PostgreSQL seed completed successfully!');
  });
}

if (require.main === module) {
  seed()
    .then(() => closePool())
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await closePool();
      process.exit(1);
    });
}

module.exports = { seed };
