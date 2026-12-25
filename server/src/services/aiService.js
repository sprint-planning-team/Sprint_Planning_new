const config = require('../config');

const TECH_DICTIONARY = [
  { key: 'react', skill: 'React', category: 'frontend' },
  { key: 'next.js', skill: 'Next.js', category: 'frontend' },
  { key: 'vue', skill: 'Vue.js', category: 'frontend' },
  { key: 'angular', skill: 'Angular', category: 'frontend' },
  { key: 'typescript', skill: 'TypeScript', category: 'frontend' },
  { key: 'tailwind', skill: 'Tailwind CSS', category: 'frontend' },
  { key: 'ui/ux', skill: 'UI/UX Design', category: 'design' },
  { key: 'figma', skill: 'Figma', category: 'design' },
  { key: 'mobile', skill: 'React Native', category: 'mobile' },
  { key: 'flutter', skill: 'Flutter', category: 'mobile' },
  { key: 'ios', skill: 'iOS', category: 'mobile' },
  { key: 'android', skill: 'Android', category: 'mobile' },
  { key: 'node', skill: 'Node.js', category: 'backend' },
  { key: 'express', skill: 'Express', category: 'backend' },
  { key: 'python', skill: 'Python', category: 'backend' },
  { key: 'fastapi', skill: 'FastAPI', category: 'backend' },
  { key: 'django', skill: 'Django', category: 'backend' },
  { key: 'java', skill: 'Java', category: 'backend' },
  { key: 'spring', skill: 'Spring Boot', category: 'backend' },
  { key: 'graphql', skill: 'GraphQL', category: 'backend' },
  { key: 'rest api', skill: 'REST APIs', category: 'backend' },
  { key: 'microservice', skill: 'Microservices', category: 'backend' },
  { key: 'websocket', skill: 'WebSockets', category: 'backend' },
  { key: 'postgres', skill: 'PostgreSQL', category: 'database' },
  { key: 'mysql', skill: 'MySQL', category: 'database' },
  { key: 'mongodb', skill: 'MongoDB', category: 'database' },
  { key: 'sqlite', skill: 'SQLite', category: 'database' },
  { key: 'redis', skill: 'Redis', category: 'database' },
  { key: 'sql', skill: 'SQL', category: 'database' },
  { key: 'database', skill: 'SQL', category: 'database' },
  { key: 'docker', skill: 'Docker', category: 'devops' },
  { key: 'kubernetes', skill: 'Kubernetes', category: 'devops' },
  { key: 'aws', skill: 'AWS', category: 'devops' },
  { key: 'azure', skill: 'Azure', category: 'devops' },
  { key: 'ci/cd', skill: 'CI/CD', category: 'devops' },
  { key: 'cloud', skill: 'Cloud Infrastructure', category: 'devops' },
  { key: 'machine learning', skill: 'Machine Learning', category: 'ai' },
  { key: 'llm', skill: 'LLM Integration', category: 'ai' },
  { key: 'nlp', skill: 'NLP', category: 'ai' },
  { key: 'ai', skill: 'AI/ML', category: 'ai' },
  { key: 'analytics', skill: 'Data Analytics', category: 'data' },
  { key: 'dashboard', skill: 'Data Visualization', category: 'frontend' },
  { key: 'chart', skill: 'Data Visualization', category: 'frontend' },
  { key: 'payment', skill: 'Payment Integration', category: 'backend' },
  { key: 'stripe', skill: 'Payment Integration', category: 'backend' },
  { key: 'auth', skill: 'Security & Auth', category: 'security' },
  { key: 'jwt', skill: 'Security & Auth', category: 'security' },
  { key: 'oauth', skill: 'Security & Auth', category: 'security' },
  { key: 'encryption', skill: 'Security & Auth', category: 'security' },
  { key: 'security', skill: 'Security & Auth', category: 'security' },
  { key: 'notification', skill: 'Notifications', category: 'backend' },
  { key: 'email', skill: 'Notifications', category: 'backend' },
  { key: 'testing', skill: 'QA Automation', category: 'qa' },
  { key: 'qa', skill: 'QA Automation', category: 'qa' },
  { key: 'playwright', skill: 'Playwright', category: 'qa' },
  { key: 'jest', skill: 'Unit Testing', category: 'qa' },
  { key: 'performance', skill: 'Performance Testing', category: 'qa' },
];

const MODULE_PATTERNS = [
  { regex: /(auth|login|sign[- ]?in|sso|rbac|role|permission|user management|identity)/i, name: 'Authentication & Access Control', skills: ['Security & Auth', 'Node.js', 'REST APIs'], complexity: 'HIGH', priority: 'CRITICAL' },
  { regex: /(dashboard|analytics|report|kpi|chart|visualiz|executive|monitoring|insight)/i, name: 'Analytics & Executive Dashboards', skills: ['React', 'Data Visualization', 'SQL'], complexity: 'MEDIUM', priority: 'HIGH' },
  { regex: /(payment|billing|invoice|checkout|subscription|stripe|razorpay|wallet|order)/i, name: 'Billing & Payment Processing', skills: ['Payment Integration', 'Node.js', 'Security & Auth'], complexity: 'EXPERT', priority: 'CRITICAL' },
  { regex: /(ai|llm|machine learning|nlp|predict|recommend|model|chatbot|classif|generat)/i, name: 'AI & Intelligent Processing Engine', skills: ['AI/ML', 'Python', 'REST APIs'], complexity: 'EXPERT', priority: 'HIGH' },
  { regex: /(notification|alert|email|sms|push|webhook|messaging|chat|real[- ]?time|websocket)/i, name: 'Notifications & Real-Time Sync', skills: ['WebSockets', 'Node.js', 'Notifications'], complexity: 'MEDIUM', priority: 'HIGH' },
  { regex: /(search|filter|index|catalog|inventory|discovery|recommend)/i, name: 'Search, Filtering & Indexing', skills: ['SQL', 'REST APIs', 'React'], complexity: 'MEDIUM', priority: 'MEDIUM' },
  { regex: /(upload|file|document|pdf|storage|media|attachment|export|import)/i, name: 'Document & File Management', skills: ['Node.js', 'REST APIs', 'Cloud Infrastructure'], complexity: 'MEDIUM', priority: 'MEDIUM' },
  { regex: /(workflow|approval|pipeline|automat|schedul|task|sprint|ticket|kanban)/i, name: 'Workflow & Execution Engine', skills: ['Node.js', 'React', 'SQL'], complexity: 'HIGH', priority: 'HIGH' },
  { regex: /(mobile|android|ios|app|responsive|pwa|offline)/i, name: 'Responsive & Mobile Experience', skills: ['React', 'UI/UX Design', 'Tailwind CSS'], complexity: 'MEDIUM', priority: 'MEDIUM' },
  { regex: /(integrat|third[- ]?party|erp|crm|webhook|sync|external api|gateway)/i, name: 'External Integrations & API Gateway', skills: ['REST APIs', 'Node.js', 'Docker'], complexity: 'HIGH', priority: 'MEDIUM' },
  { regex: /(audit|compliance|log|history|backup|governance|gdpr|hipaa|encryption)/i, name: 'Audit Logging & Compliance', skills: ['Security & Auth', 'SQL', 'Node.js'], complexity: 'MEDIUM', priority: 'MEDIUM' },
];

function diffDays(startIso, endIso) {
  const s = new Date(`${startIso}T00:00:00Z`);
  const e = new Date(`${endIso}T00:00:00Z`);
  return Math.max(7, Math.round((e - s) / 86400000));
}

function addDays(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function splitSentences(text) {
  return (text || '')
    .replace(/\r\n/g, '\n')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((s) => s.length >= 18);
}

function buildPrompt({ projectName, description, abstractText, startDate, deadline, teamSkills }) {
  return `You are a senior Technical Program Manager and Software Architect.
Analyze the following project abstract and generate a realistic, structured Agile Sprint Plan strictly as valid JSON (no markdown fences, no prose outside JSON).

Project Name: ${projectName}
Description: ${description || 'N/A'}
Start Date: ${startDate}
Deadline: ${deadline}
Total Duration Days: ${diffDays(startDate, deadline)}
Available Team Skills: ${teamSkills.join(', ') || 'General Software Engineering'}

Project Abstract:
"""
${abstractText}
"""

Return a JSON object matching this exact schema:
{
  "analysis": {
    "objectives": ["string"],
    "functional_requirements": ["string"],
    "technical_requirements": ["string"],
    "major_modules": [{ "name": "string", "description": "string", "complexity": "LOW|MEDIUM|HIGH|EXPERT" }],
    "dependencies": ["string"],
    "development_phases": [{ "phase": "string", "focus": "string", "estimated_weeks": 2 }],
    "potential_risks": [{ "risk": "string", "severity": "LOW|MEDIUM|HIGH", "mitigation": "string" }]
  },
  "sprints": [
    {
      "sprint_number": 1,
      "name": "string",
      "objective": "string",
      "duration_days": 14,
      "deliverables": ["string"],
      "tasks": [
        {
          "task_code": "SP1-T1",
          "title": "string",
          "description": "string",
          "priority": "CRITICAL|HIGH|MEDIUM|LOW",
          "complexity": "LOW|MEDIUM|HIGH|EXPERT",
          "required_skills": ["string"],
          "dependency_codes": [],
          "estimated_hours": 12,
          "deliverable": "string",
          "acceptance_criteria": "string"
        }
      ]
    }
  ]
}

Rules:
- Generate 3 to 5 sprints covering the full timeline from ${startDate} to ${deadline}.
- Each sprint must have 3 to 5 concrete, specific tasks derived from the abstract.
- Use valid dependency_codes referencing earlier task_codes only (no circular dependencies).
- Keep estimated_hours realistic (4 to 24 hours per task).`;
}

function extractJsonObject(raw) {
  const cleaned = String(raw || '').trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : cleaned;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('LLM response did not contain a JSON object.');
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

async function callOllama(prompt) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.llm.timeoutMs);
  try {
    const res = await fetch(`${config.llm.baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.llm.model,
        prompt,
        stream: false,
        format: 'json',
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Ollama returned HTTP ${res.status}`);
    const data = await res.json();
    return extractJsonObject(data.response);
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAI(prompt) {
  if (!config.llm.apiKey) throw new Error('LLM_API_KEY is not configured for OpenAI provider.');
  const baseUrl = config.llm.baseUrl.includes('11434')
    ? 'https://api.openai.com/v1'
    : config.llm.baseUrl;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.llm.timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.llm.apiKey}`,
      },
      body: JSON.stringify({
        model: config.llm.model || 'gpt-4o-mini',
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'You output strictly valid JSON sprint plans.' },
          { role: 'user', content: prompt },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`OpenAI-compatible API returned HTTP ${res.status}`);
    const data = await res.json();
    return extractJsonObject(data.choices?.[0]?.message?.content);
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(prompt) {
  if (!config.llm.apiKey) throw new Error('LLM_API_KEY is not configured for Gemini provider.');
  const model = config.llm.model && !config.llm.model.includes('llama') ? config.llm.model : 'gemini-2.0-flash';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.llm.timeoutMs);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(config.llm.apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Gemini API returned HTTP ${res.status}`);
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return extractJsonObject(text);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Deterministic NLP-based abstract analyzer used when external LLM is unavailable or set to "local".
 * Extracts real sentences, technologies, modules, requirements, dependencies, phases, and risks directly from the submitted abstract.
 */
function runLocalAbstractAnalyzer({ projectName, description, abstractText, startDate, deadline, teamSkills }) {
  const combined = `${projectName}. ${description || ''}\n${abstractText}`.trim();
  const lower = combined.toLowerCase();
  const sentences = splitSentences(`${description || ''}\n${abstractText}`);

  // Detect skills/technologies mentioned in the abstract
  const detectedSkills = new Set();
  for (const entry of TECH_DICTIONARY) {
    if (lower.includes(entry.key)) {
      detectedSkills.add(entry.skill);
    }
  }
  if (detectedSkills.size === 0) {
    ['React', 'Node.js', 'REST APIs', 'SQL', 'QA Automation'].forEach((s) => detectedSkills.add(s));
  }
  // Ensure we also note available team skills that align
  const teamSkillSet = new Set(teamSkills.map((s) => s.toLowerCase()));
  const skillsList = Array.from(detectedSkills);

  // Detect modules dynamically from abstract text
  const modules = [];
  for (const pattern of MODULE_PATTERNS) {
    if (pattern.regex.test(combined)) {
      const relevantSentence = sentences.find((s) => pattern.regex.test(s));
      modules.push({
        name: pattern.name,
        description:
          relevantSentence ||
          `Design, implement, and verify ${pattern.name.toLowerCase()} capabilities for ${projectName}.`,
        complexity: pattern.complexity,
        priority: pattern.priority,
        skills: pattern.skills.map((s) => {
          const match = teamSkills.find((ts) => ts.toLowerCase() === s.toLowerCase());
          return match || s;
        }),
      });
    }
  }

  if (modules.length < 3) {
    const coreFallbacks = [
      {
        name: 'Core Domain API & Data Layer',
        description: `Model database schema, business validations, and REST APIs for ${projectName}.`,
        complexity: 'HIGH',
        priority: 'CRITICAL',
        skills: skillsList.filter((s) => ['Node.js', 'Python', 'SQL', 'PostgreSQL', 'SQLite', 'REST APIs'].includes(s)).slice(0, 2).concat(['Node.js', 'SQL']).slice(0, 3),
      },
      {
        name: 'Interactive User Interface',
        description: `Build responsive user-facing screens, forms, and state management for ${projectName}.`,
        complexity: 'MEDIUM',
        priority: 'HIGH',
        skills: skillsList.filter((s) => ['React', 'TypeScript', 'Tailwind CSS', 'UI/UX Design'].includes(s)).slice(0, 2).concat(['React', 'Tailwind CSS']).slice(0, 3),
      },
      {
        name: 'Integration, Security & Validation',
        description: `Ensure end-to-end data integrity, input validation, and role-based protection.`,
        complexity: 'HIGH',
        priority: 'HIGH',
        skills: ['Security & Auth', 'REST APIs', 'QA Automation'],
      },
    ];
    for (const fb of coreFallbacks) {
      if (!modules.some((m) => m.name === fb.name)) modules.push(fb);
      if (modules.length >= 4) break;
    }
  }

  const selectedModules = modules.slice(0, 6);

  // Extract objectives directly from abstract sentences
  const objectiveSentences = sentences.filter((s) =>
    /(build|create|develop|enable|provide|automate|streamline|deliver|improve|allow|design|platform|system|solution|goal|objective)/i.test(s)
  );
  const objectives = (objectiveSentences.length ? objectiveSentences : sentences)
    .slice(0, 4)
    .map((s) => (s.length > 180 ? `${s.slice(0, 177)}...` : s));
  if (objectives.length === 0) {
    objectives.push(`Deliver a production-ready ${projectName} meeting all stated functional and timeline goals.`);
  }

  const functionalRequirements = sentences
    .filter((s) => /(must|should|allow|support|enable|track|manage|display|generate|upload|notify|search|approve|export|dashboard|role|login|report)/i.test(s))
    .slice(0, 6)
    .map((s) => (s.length > 180 ? `${s.slice(0, 177)}...` : s));
  if (functionalRequirements.length < 3) {
    selectedModules.forEach((m) => {
      if (functionalRequirements.length < 5) {
        functionalRequirements.push(`Provide complete ${m.name.toLowerCase()} workflows with server-side validation.`);
      }
    });
  }

  const technicalRequirements = [
    `Core stack and technical competencies identified: ${skillsList.join(', ')}.`,
    'Relational data persistence with foreign-key integrity, indexed lookups, and transactional updates.',
    'RESTful API contracts with centralized input validation, structured error handling, and audit logging.',
    'Automated testing coverage across critical workflows prior to production deployment.',
  ];
  if (/real[- ]?time|live|sync|websocket|stream/i.test(lower)) {
    technicalRequirements.push('Real-time event synchronization between backend state mutations and connected dashboards.');
  }
  if (/pdf|file|upload|document|csv|export/i.test(lower)) {
    technicalRequirements.push('Secure file upload parsing, MIME/size validation, and structured text extraction pipeline.');
  }
  if (/ai|llm|nlp|model|predict/i.test(lower)) {
    technicalRequirements.push('Pluggable LLM/AI service layer with strict schema validation and deterministic guardrails.');
  }

  const dependencies = [
    'System architecture and database schema must be finalized before feature module APIs.',
    selectedModules.length > 1
      ? `${selectedModules[1].name} depends on core data contracts and API endpoints established in Sprint 1.`
      : 'Frontend integration depends on stable backend API specifications.',
    'End-to-end QA, security audit, and deployment verification depend on completion of all core modules.',
  ];
  if (modules.some((m) => /Authentication/i.test(m.name))) {
    dependencies.unshift('Authentication & RBAC middleware must be complete before protected endpoints are exposed.');
  }

  const totalDays = diffDays(startDate, deadline);
  const sprintCount = totalDays >= 60 ? 4 : totalDays >= 32 ? 3 : 2;
  const baseDays = Math.floor(totalDays / sprintCount);

  const phases = [
    { phase: 'Phase 1: Discovery & Architecture', focus: 'Requirements sign-off, schema design, project scaffolding, and core auth/data foundation.', estimated_weeks: Math.max(1, Math.round(baseDays / 7)) },
    { phase: 'Phase 2: Core Feature Engineering', focus: 'Primary backend services, domain business logic, and modular UI implementation.', estimated_weeks: Math.max(1, Math.round(baseDays / 7)) },
    { phase: 'Phase 3: Integration & Intelligence', focus: 'Advanced modules, cross-feature workflows, dashboards, and real-time sync.', estimated_weeks: Math.max(1, Math.round(baseDays / 7)) },
  ];
  if (sprintCount >= 4) {
    phases.push({ phase: 'Phase 4: Hardening, QA & Launch', focus: 'Integration testing, performance tuning, security review, documentation, and release.', estimated_weeks: Math.max(1, Math.round(baseDays / 7)) });
  }

  const risks = [
    {
      risk: 'Scope creep or ambiguous abstract requirements across dependent modules.',
      severity: 'HIGH',
      mitigation: 'Freeze Sprint 1 schema and acceptance criteria early; track change requests per sprint review.',
    },
    {
      risk: 'Developer capacity bottlenecks on high-complexity backend or integration tasks.',
      severity: 'MEDIUM',
      mitigation: 'Enforce workload-aware allocation rules and break tasks larger than 20 hours into smaller deliverables.',
    },
  ];
  if (/ai|llm|nlp/i.test(lower)) {
    risks.push({
      risk: 'Non-deterministic AI output formatting or latency during peak usage.',
      severity: 'HIGH',
      mitigation: 'Enforce strict JSON schema validation, request timeouts, and deterministic backend rule checks.',
    });
  }
  if (/payment|security|auth|compliance|pii|hipaa|gdpr/i.test(lower)) {
    risks.push({
      risk: 'Security vulnerabilities in authentication, authorization, or sensitive data flows.',
      severity: 'HIGH',
      mitigation: 'Apply parameterized queries, RBAC middleware on every route, password hashing, and security testing.',
    });
  }
  if (totalDays < 30) {
    risks.push({
      risk: `Aggressive ${totalDays}-day delivery timeline increases schedule slip probability.`,
      severity: 'HIGH',
      mitigation: 'Prioritize CRITICAL/HIGH tasks in early sprints and defer low-priority polish until core acceptance passes.',
    });
  }

  const pickSkill = (preferred, fallback = 'Node.js') => {
    for (const p of preferred) {
      if (teamSkillSet.has(p.toLowerCase())) {
        return teamSkills.find((s) => s.toLowerCase() === p.toLowerCase());
      }
    }
    return preferred[0] || fallback;
  };

  // Build dynamic sprints fitted to actual modules
  const sprints = [];

  // Sprint 1: Foundation & Architecture
  sprints.push({
    sprint_number: 1,
    name: 'Foundation & System Architecture',
    objective: `Establish database schema, core API architecture, and environment setup for ${projectName}.`,
    duration_days: baseDays,
    deliverables: ['Approved database schema & ERD', 'Base API server & health checks', 'UI shell & design tokens'],
    tasks: [
      {
        task_code: 'SP1-T1',
        title: `Design database schema & API contracts for ${projectName}`,
        description: `Define normalized tables, foreign keys, indexes, and REST endpoint specs based on the project abstract: "${objectives[0].slice(0, 120)}"`,
        priority: 'CRITICAL',
        complexity: 'HIGH',
        required_skills: [pickSkill(['SQL', 'PostgreSQL', 'SQLite', 'Database']), pickSkill(['REST APIs', 'Node.js', 'Python'])],
        dependency_codes: [],
        estimated_hours: 12,
        deliverable: 'Schema migration scripts & OpenAPI/contract doc',
        acceptance_criteria: 'All entities, constraints, and relationships pass migration without errors and cover core abstract requirements.',
      },
      {
        task_code: 'SP1-T2',
        title: modules.some((m) => /Authentication/i.test(m.name))
          ? 'Implement authentication, password hashing & RBAC middleware'
          : 'Bootstrap backend service layer & input validation middleware',
        description: `Configure backend server, secure middleware, centralized error handling, and core request validation rules.`,
        priority: 'CRITICAL',
        complexity: 'HIGH',
        required_skills: [pickSkill(['Security & Auth', 'Node.js', 'Python']), pickSkill(['Node.js', 'FastAPI', 'Express'])],
        dependency_codes: ['SP1-T1'],
        estimated_hours: 14,
        deliverable: 'Operational backend skeleton with validated middleware',
        acceptance_criteria: 'Protected endpoints reject unauthorized or malformed payloads with appropriate 400/401/403 HTTP statuses.',
      },
      {
        task_code: 'SP1-T3',
        title: 'Scaffold responsive frontend layout & navigation shell',
        description: `Set up React/Vite routing, shared UI components, theme tokens, API client wrapper, and loading/error states.`,
        priority: 'HIGH',
        complexity: 'MEDIUM',
        required_skills: [pickSkill(['React', 'TypeScript', 'Vue.js']), pickSkill(['Tailwind CSS', 'UI/UX Design', 'React'])],
        dependency_codes: ['SP1-T1'],
        estimated_hours: 10,
        deliverable: 'Navigable frontend shell wired to backend health check',
        acceptance_criteria: 'Responsive layout renders cleanly on desktop and mobile breakpoints with zero console errors.',
      },
    ],
  });

  // Middle sprints: distribute identified modules cleanly
  const middleCount = sprintCount === 4 ? 2 : sprintCount === 3 ? 1 : 0;
  const modChunks = [];
  if (middleCount > 0) {
    const perSprint = Math.ceil(selectedModules.length / middleCount);
    for (let i = 0; i < middleCount; i++) {
      modChunks.push(selectedModules.slice(i * perSprint, (i + 1) * perSprint));
    }
  }

  let prevLastTaskCode = 'SP1-T2';
  for (let idx = 0; idx < modChunks.length; idx++) {
    const sprintNum = idx + 2;
    const chunk = modChunks[idx];
    if (chunk.length === 0) continue;
    const tasks = [];
    chunk.forEach((mod, mIdx) => {
      const tIdx = mIdx * 2 + 1;
      const apiCode = `SP${sprintNum}-T${tIdx}`;
      const uiCode = `SP${sprintNum}-T${tIdx + 1}`;
      const primarySkill = pickSkill(mod.skills, 'Node.js');

      tasks.push({
        task_code: apiCode,
        title: `Build ${mod.name} backend services & logic`,
        description: mod.description,
        priority: mod.priority || 'HIGH',
        complexity: mod.complexity || 'MEDIUM',
        required_skills: [primarySkill, pickSkill(['REST APIs', 'SQL', 'Node.js'])].filter((v, i, a) => a.indexOf(v) === i),
        dependency_codes: [prevLastTaskCode],
        estimated_hours: mod.complexity === 'EXPERT' ? 18 : mod.complexity === 'HIGH' ? 14 : 10,
        deliverable: `Tested service endpoints for ${mod.name}`,
        acceptance_criteria: `All CRUD/business operations for ${mod.name} persist accurately with validation and error handling.`,
      });

      tasks.push({
        task_code: uiCode,
        title: `Develop ${mod.name} UI views & workflows`,
        description: `Create interactive frontend screens, forms, state updates, and feedback indicators for ${mod.name}.`,
        priority: mIdx === 0 ? 'HIGH' : 'MEDIUM',
        complexity: 'MEDIUM',
        required_skills: [pickSkill(['React', 'TypeScript']), pickSkill(['Tailwind CSS', 'UI/UX Design', 'Data Visualization'])].filter((v, i, a) => a.indexOf(v) === i),
        dependency_codes: [apiCode],
        estimated_hours: 10,
        deliverable: `Connected UI views for ${mod.name}`,
        acceptance_criteria: `Users can complete ${mod.name} workflows end-to-end with live backend data and graceful empty/error states.`,
      });
      prevLastTaskCode = apiCode;
    });

    sprints.push({
      sprint_number: sprintNum,
      name: chunk.length === 1 ? chunk[0].name : `${chunk[0].name} & Core Modules`,
      objective: `Deliver complete backend services and interactive UI for ${chunk.map((c) => c.name).join(', ')}.`,
      duration_days: baseDays,
      deliverables: chunk.map((c) => `Working ${c.name} module`),
      tasks: tasks.slice(0, 5),
    });
  }

  // Final Sprint: QA, Hardening, Integration & Deployment
  const finalNum = sprints.length + 1;
  const finalDays = Math.max(5, totalDays - baseDays * sprints.length);
  sprints.push({
    sprint_number: finalNum,
    name: 'Integration Testing, Hardening & Release',
    objective: `Verify end-to-end reliability, resolve edge cases, finalize documentation, and deploy ${projectName}.`,
    duration_days: finalDays,
    deliverables: ['Automated QA test suite report', 'Security & performance checklist', 'Production deployment package'],
    tasks: [
      {
        task_code: `SP${finalNum}-T1`,
        title: 'Execute end-to-end integration & regression testing',
        description: `Write and run automated checks covering all user journeys, invalid inputs, edge cases, and role permissions in ${projectName}.`,
        priority: 'CRITICAL',
        complexity: 'MEDIUM',
        required_skills: [pickSkill(['QA Automation', 'Playwright', 'Unit Testing', 'Testing']), pickSkill(['REST APIs', 'React'])],
        dependency_codes: [prevLastTaskCode],
        estimated_hours: 12,
        deliverable: 'Passing test report with defect log resolved',
        acceptance_criteria: 'All critical flows pass automated verification with zero P1/P2 defects open.',
      },
      {
        task_code: `SP${finalNum}-T2`,
        title: 'Security hardening, validation audit & performance tuning',
        description: 'Audit access controls, sanitize inputs, optimize database queries, and verify responsive UX under realistic load.',
        priority: 'HIGH',
        complexity: 'HIGH',
        required_skills: [pickSkill(['Security & Auth', 'Performance Testing', 'SQL']), pickSkill(['Node.js', 'Docker'])],
        dependency_codes: [prevLastTaskCode],
        estimated_hours: 10,
        deliverable: 'Security & performance verification summary',
        acceptance_criteria: 'No unauthorized data leaks, API latency stays well within SLA targets, and build passes cleanly.',
      },
      {
        task_code: `SP${finalNum}-T3`,
        title: 'Prepare deployment setup, monitoring & handoff documentation',
        description: `Document environment setup, API endpoints, deployment steps, and release runbook for ${projectName}.`,
        priority: 'MEDIUM',
        complexity: 'LOW',
        required_skills: [pickSkill(['Docker', 'CI/CD', 'Cloud Infrastructure', 'DevOps']), pickSkill(['Node.js', 'React'])],
        dependency_codes: [`SP${finalNum}-T1`, `SP${finalNum}-T2`],
        estimated_hours: 8,
        deliverable: 'Production build, deployment guide & runbook',
        acceptance_criteria: 'Application builds reproducibly and starts cleanly with documented environment variables.',
      },
    ],
  });

  return {
    analysis: {
      objectives,
      functional_requirements: functionalRequirements,
      technical_requirements: technicalRequirements,
      major_modules: selectedModules.map(({ name, description: desc, complexity }) => ({ name, description: desc, complexity })),
      dependencies,
      development_phases: phases,
      potential_risks: risks,
    },
    sprints,
  };
}

function normalizeAndFitPlan(rawPlan, startDate, deadline) {
  const totalDays = diffDays(startDate, deadline);
  const rawSprints = Array.isArray(rawPlan?.sprints) && rawPlan.sprints.length > 0 ? rawPlan.sprints : [];
  const validPriorities = new Set(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);
  const validComplexities = new Set(['LOW', 'MEDIUM', 'HIGH', 'EXPERT']);

  const allTaskCodes = new Set();
  const sumDuration = rawSprints.reduce((acc, s) => acc + (Number(s.duration_days) || 14), 0) || 1;
  let cursorDate = startDate;

  const sprints = rawSprints.map((s, idx) => {
    const sprintNumber = idx + 1;
    let durationDays;
    let endDate;
    if (idx === rawSprints.length - 1) {
      endDate = deadline;
      durationDays = Math.max(1, diffDays(cursorDate, deadline));
    } else {
      const proportion = (Number(s.duration_days) || 14) / sumDuration;
      durationDays = Math.max(3, Math.round(totalDays * proportion));
      endDate = addDays(cursorDate, durationDays - 1);
      if (endDate >= deadline) endDate = addDays(deadline, -1);
    }
    const sprintStart = cursorDate;
    cursorDate = addDays(endDate, 1);
    if (cursorDate > deadline) cursorDate = deadline;

    const rawTasks = Array.isArray(s.tasks) ? s.tasks : [];
    const tasks = rawTasks.map((t, tIdx) => {
      let code = String(t.task_code || `SP${sprintNumber}-T${tIdx + 1}`).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      while (allTaskCodes.has(code)) code = `${code}_${tIdx + 1}`;
      allTaskCodes.add(code);

      const priority = validPriorities.has(String(t.priority || '').toUpperCase())
        ? String(t.priority).toUpperCase()
        : 'MEDIUM';
      const complexity = validComplexities.has(String(t.complexity || '').toUpperCase())
        ? String(t.complexity).toUpperCase()
        : 'MEDIUM';
      const estimatedHours = Math.max(1, Math.min(80, Number(t.estimated_hours) || 8));
      const requiredSkills = Array.isArray(t.required_skills)
        ? t.required_skills.map((sk) => String(sk).trim()).filter(Boolean).slice(0, 6)
        : [];
      const depCodes = Array.isArray(t.dependency_codes)
        ? t.dependency_codes.map((d) => String(d).trim().toUpperCase()).filter((d) => d && d !== code)
        : [];

      return {
        task_code: code,
        title: String(t.title || `Task ${tIdx + 1}`).trim(),
        description: String(t.description || '').trim(),
        priority,
        complexity,
        required_skills: requiredSkills,
        dependency_codes: depCodes,
        estimated_hours: estimatedHours,
        due_date: endDate,
        deliverable: String(t.deliverable || '').trim(),
        acceptance_criteria: String(t.acceptance_criteria || '').trim(),
        sort_order: tIdx,
      };
    });

    return {
      sprint_number: sprintNumber,
      name: String(s.name || `Sprint ${sprintNumber}`).trim(),
      objective: String(s.objective || '').trim(),
      duration_days: durationDays,
      start_date: sprintStart,
      end_date: endDate,
      deliverables: Array.isArray(s.deliverables) ? s.deliverables.map(String).filter(Boolean) : [],
      tasks,
    };
  });

  // Strip dependencies referencing non-existent task codes
  for (const s of sprints) {
    for (const t of s.tasks) {
      t.dependency_codes = t.dependency_codes.filter((d) => allTaskCodes.has(d));
    }
  }

  const analysis = rawPlan?.analysis || {};
  return {
    analysis: {
      objectives: Array.isArray(analysis.objectives) ? analysis.objectives.map(String) : [],
      functional_requirements: Array.isArray(analysis.functional_requirements)
        ? analysis.functional_requirements.map(String)
        : [],
      technical_requirements: Array.isArray(analysis.technical_requirements)
        ? analysis.technical_requirements.map(String)
        : [],
      major_modules: Array.isArray(analysis.major_modules) ? analysis.major_modules : [],
      dependencies: Array.isArray(analysis.dependencies) ? analysis.dependencies.map(String) : [],
      development_phases: Array.isArray(analysis.development_phases) ? analysis.development_phases : [],
      potential_risks: Array.isArray(analysis.potential_risks) ? analysis.potential_risks : [],
    },
    sprints,
  };
}

async function generateSprintPlan({ projectName, description, abstractText, startDate, deadline, teamSkills = [] }) {
  const prompt = buildPrompt({ projectName, description, abstractText, startDate, deadline, teamSkills });
  const providerPref = config.llm.provider;
  let usedProvider = 'local-nlp-engine';
  let llmNote = '';
  let rawPlan = null;

  const tryExternal = async (name, fn) => {
    try {
      const result = await fn(prompt);
      if (result && Array.isArray(result.sprints) && result.sprints.length > 0) {
        usedProvider = name;
        return result;
      }
      throw new Error('Returned empty sprint plan');
    } catch (err) {
      llmNote = `${name} unavailable (${err.message}); used built-in NLP analyzer.`;
      return null;
    }
  };

  if (providerPref === 'ollama') {
    rawPlan = await tryExternal(`ollama:${config.llm.model}`, callOllama);
  } else if (providerPref === 'openai') {
    rawPlan = await tryExternal(`openai:${config.llm.model}`, callOpenAI);
  } else if (providerPref === 'gemini') {
    rawPlan = await tryExternal(`gemini:${config.llm.model || 'gemini-2.0-flash'}`, callGemini);
  } else if (providerPref === 'auto') {
    if (config.llm.apiKey && /gemini/i.test(config.llm.model)) {
      rawPlan = await tryExternal(`gemini:${config.llm.model}`, callGemini);
    } else if (config.llm.apiKey) {
      rawPlan = await tryExternal(`openai:${config.llm.model}`, callOpenAI);
    }
    if (!rawPlan && config.llm.baseUrl.includes('11434')) {
      rawPlan = await tryExternal(`ollama:${config.llm.model}`, callOllama);
    }
  }

  if (!rawPlan) {
    rawPlan = runLocalAbstractAnalyzer({
      projectName,
      description,
      abstractText,
      startDate,
      deadline,
      teamSkills,
    });
    usedProvider = 'local-nlp-engine';
    if (!llmNote) {
      llmNote = 'Analyzed abstract with built-in deterministic NLP engine. Configure Ollama/OpenAI/Gemini in .env for external LLM generation.';
    }
  }

  const normalized = normalizeAndFitPlan(rawPlan, startDate, deadline);
  return {
    provider: usedProvider,
    note: llmNote,
    ...normalized,
  };
}

function getAiStatus() {
  return {
    configuredProvider: config.llm.provider,
    model: config.llm.model,
    baseUrl: config.llm.baseUrl,
    hasApiKey: Boolean(config.llm.apiKey),
    fallbackAvailable: true,
    fallbackEngine: 'local-nlp-engine',
  };
}

module.exports = { generateSprintPlan, getAiStatus };
