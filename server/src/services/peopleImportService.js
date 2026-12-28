const XLSX = require('xlsx');
const path = require('node:path');

const IMPORT_FIELD_DEFS = [
  { key: 'employee_id', label: 'Employee ID', required: false, hint: 'e.g. EMP-501 (auto-generated if blank)' },
  { key: 'full_name', label: 'Full Name', required: true, hint: 'Required member name' },
  { key: 'first_name', label: 'First Name', required: false, hint: 'Combined with Last Name if Full Name missing' },
  { key: 'last_name', label: 'Last Name', required: false, hint: 'Combined with First Name if Full Name missing' },
  { key: 'email', label: 'Email Address', required: true, hint: 'Required unique work email' },
  { key: 'role', label: 'Role / Classification', required: false, hint: 'Employee, Trainee, or Team Lead' },
  { key: 'designation', label: 'Designation / Job Title', required: false, hint: 'e.g. Senior Backend Engineer' },
  { key: 'department', label: 'Department', required: false, hint: 'e.g. Engineering, Product, QA' },
  { key: 'team', label: 'Team Assignment', required: false, hint: 'Team name (created automatically if new)' },
  { key: 'experience_level', label: 'Experience Level', required: false, hint: 'JUNIOR, MID, SENIOR, or LEAD' },
  { key: 'skills', label: 'Skills', required: false, hint: 'Comma/semicolon separated list' },
  { key: 'max_capacity_hours', label: 'Max Capacity Hours', required: false, hint: 'Sprint capacity in hours (1–400)' },
  { key: 'team_members', label: 'Team Members (for Leads)', required: false, hint: 'Names, emails, or IDs of team members' },
];

const HEADER_ALIASES = {
  employee_id: [
    'employee id', 'employee_id', 'emp id', 'emp_id', 'empid', 'emp no', 'emp_no',
    'emp code', 'emp_code', 'employee code', 'staff id', 'staff_id', 'id', 'code', 'badge id', 'badge',
  ],
  full_name: [
    'full name', 'full_name', 'fullname', 'name', 'employee name', 'employee_name',
    'staff name', 'member name', 'person name', 'emp name', 'display name', 'employee',
  ],
  first_name: ['first name', 'first_name', 'firstname', 'given name', 'fname'],
  last_name: ['last name', 'last_name', 'lastname', 'surname', 'family name', 'lname'],
  email: [
    'email', 'email address', 'email_address', 'e-mail', 'e mail', 'work email',
    'work_email', 'mail', 'official email', 'company email', 'email id', 'email_id',
  ],
  role: [
    'role', 'user role', 'org role', 'account role', 'classification', 'type',
    'member role', 'role type', 'category', 'staff type', 'employee type', 'is lead', 'team lead',
  ],
  designation: [
    'designation', 'job title', 'title', 'position', 'job role', 'role title',
    'designation / role', 'designation/role', 'role / designation', 'role/designation',
  ],
  department: ['department', 'dept', 'division', 'unit', 'business unit', 'function', 'vertical'],
  team: [
    'team', 'assigned team', 'team name', 'team_name', 'squad', 'group', 'pod', 'project team',
  ],
  experience_level: [
    'experience level', 'experience_level', 'experience', 'exp level', 'exp_level',
    'seniority', 'level', 'exp', 'grade', 'band', 'years experience', 'years of experience',
  ],
  skills: [
    'skills', 'skill', 'skill set', 'skillset', 'tech stack', 'technologies',
    'expertise', 'competencies', 'primary skills', 'technical skills', 'tools',
  ],
  max_capacity_hours: [
    'max capacity hours', 'max_capacity_hours', 'max capacity', 'capacity hours',
    'capacity_hours', 'capacity', 'sprint capacity', 'max hours', 'available hours',
    'weekly hours', 'hours', 'workload capacity',
  ],
  team_members: [
    'team members', 'team_members', 'members', 'direct reports', 'managed members',
    'subordinates', 'reportees', 'assigned members',
  ],
};

const VALID_EXPERIENCE_LEVELS = ['JUNIOR', 'MID', 'SENIOR', 'LEAD'];

function normalizeHeader(value) {
  return String(value || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^\w\s/.-]/g, ' ')
    .replace(/[_.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCellValue(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' && !Number.isFinite(val)) return '';
  return String(val).trim();
}

/**
 * Parse an uploaded .xlsx, .xls, or .csv multer file buffer.
 */
function parseSpreadsheetBuffer(file, preferredSheet = null) {
  if (!file || !file.buffer) {
    throw new Error('No file uploaded.');
  }

  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!['.xlsx', '.xls', '.csv', '.tsv', '.ods'].includes(ext)) {
    throw new Error('Unsupported file format. Please upload .xlsx, .xls, .csv, .tsv, or .ods.');
  }

  let workbook;
  if (ext === '.csv' || ext === '.tsv') {
    const rawText = file.buffer.toString('utf8').replace(/^\uFEFF/, '');
    workbook = XLSX.read(rawText, {
      type: 'string',
      raw: false,
      defval: '',
      FS: ext === '.tsv' ? '\t' : undefined,
    });
  } else {
    workbook = XLSX.read(file.buffer, { type: 'buffer', raw: false, defval: '' });
  }

  const sheetNames = workbook.SheetNames || [];
  if (sheetNames.length === 0) {
    throw new Error('The uploaded file contains no worksheets or readable rows.');
  }

  const sheetName =
    preferredSheet && sheetNames.includes(preferredSheet) ? preferredSheet : sheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: false });

  if (!matrix || matrix.length === 0) {
    throw new Error('The uploaded spreadsheet appears to be empty.');
  }

  // Locate header row: pick the first row within the top 5 rows with at least 2 non-empty cells
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(5, matrix.length); i += 1) {
    const nonEmpty = (matrix[i] || []).filter((c) => normalizeCellValue(c) !== '').length;
    if (nonEmpty >= 2) {
      headerRowIdx = i;
      break;
    }
  }

  const rawHeaders = (matrix[headerRowIdx] || []).map((h, idx) => {
    const cleaned = normalizeCellValue(h).replace(/^\uFEFF/, '');
    return cleaned || `Column ${idx + 1}`;
  });

  // Deduplicate identical header names safely
  const seenHeaders = new Map();
  const headers = rawHeaders.map((h) => {
    const count = seenHeaders.get(h) || 0;
    seenHeaders.set(h, count + 1);
    return count === 0 ? h : `${h} (${count + 1})`;
  });

  const rows = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r += 1) {
    const arr = matrix[r] || [];
    const obj = {};
    let hasData = false;
    for (let c = 0; c < headers.length; c += 1) {
      const val = normalizeCellValue(arr[c]);
      if (val !== '') hasData = true;
      obj[headers[c]] = val;
    }
    if (hasData) {
      rows.push({
        sourceRowNumber: r + 1,
        values: obj,
      });
    }
  }

  if (rows.length === 0) {
    throw new Error('The uploaded file has column headers but no data rows to import.');
  }

  return {
    filename: file.originalname,
    extension: ext,
    sheetName,
    sheetNames,
    headers,
    rows,
    totalRows: rows.length,
  };
}

/**
 * Automatically map spreadsheet headers to internal DB fields using alias matching + data sampling.
 */
function detectColumnMapping(headers = [], sampleRows = []) {
  const mapping = {};
  const usedHeaders = new Set();

  const headerNorms = headers.map((h) => ({ raw: h, norm: normalizeHeader(h) }));

  // Pass 1: Exact normalized alias match
  for (const field of Object.keys(HEADER_ALIASES)) {
    const aliases = HEADER_ALIASES[field];
    const match = headerNorms.find(
      (h) => !usedHeaders.has(h.raw) && aliases.includes(h.norm)
    );
    if (match) {
      mapping[field] = match.raw;
      usedHeaders.add(match.raw);
    }
  }

  // Pass 2: Contains / substring match for remaining unmapped fields
  for (const field of Object.keys(HEADER_ALIASES)) {
    if (mapping[field]) continue;
    const aliases = HEADER_ALIASES[field];
    const match = headerNorms.find(
      (h) =>
        !usedHeaders.has(h.raw) &&
        h.norm.length >= 2 &&
        aliases.some((alias) => alias.length >= 3 && (h.norm.includes(alias) || alias.includes(h.norm)))
    );
    if (match) {
      mapping[field] = match.raw;
      usedHeaders.add(match.raw);
    }
  }

  // Pass 3: Handle combined "Designation / Role" cleanly (if role mapped, keep designation too if separate)
  // Pass 4: Content-based fallback detection on sample rows
  const samples = sampleRows.slice(0, 15).map((r) => r.values || r);
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!mapping.email) {
    let bestHeader = '';
    let bestHits = 0;
    for (const h of headers) {
      if (usedHeaders.has(h)) continue;
      const hits = samples.filter((s) => emailRegex.test(normalizeCellValue(s[h]))).length;
      if (hits > bestHits) {
        bestHits = hits;
        bestHeader = h;
      }
    }
    if (bestHeader && bestHits >= Math.max(1, Math.floor(samples.length * 0.4))) {
      mapping.email = bestHeader;
      usedHeaders.add(bestHeader);
    }
  }

  if (!mapping.employee_id) {
    const empIdRegex = /^(emp|staff|id|usr|eng)[-_]?\d{2,}$/i;
    for (const h of headers) {
      if (usedHeaders.has(h)) continue;
      const hits = samples.filter((s) => empIdRegex.test(normalizeCellValue(s[h]))).length;
      if (hits >= Math.max(1, Math.floor(samples.length * 0.5))) {
        mapping.employee_id = h;
        usedHeaders.add(h);
        break;
      }
    }
  }

  if (!mapping.skills) {
    // Only pick unmapped column with obvious comma-separated tech keywords
    const techHint = /\b(react|node|python|java|sql|postgres|aws|docker|typescript|javascript|css|html|api|figma|ml|ai|devops|qa|testing|git)\b/i;
    for (const h of headers) {
      if (usedHeaders.has(h)) continue;
      const hits = samples.filter((s) => techHint.test(normalizeCellValue(s[h]))).length;
      if (hits >= Math.max(1, Math.floor(samples.length * 0.5))) {
        mapping.skills = h;
        usedHeaders.add(h);
        break;
      }
    }
  }

  return mapping;
}

function classifyRole(rawRole, rawDesignation, hasTeamMembers = false) {
  const combined = `${rawRole || ''} ${rawDesignation || ''}`.trim().toLowerCase();
  if (
    /\b(team[\s_-]*lead|team[\s_-]*leader|tl|tech[\s_-]*lead|engineering[\s_-]*manager|eng[\s_-]*manager|project[\s_-]*manager|scrum[\s_-]*master|delivery[\s_-]*manager|department[\s_-]*head|manager)\b/.test(
      rawRole ? String(rawRole).toLowerCase() : combined
    )
  ) {
    return 'TEAM_LEADER';
  }
  if (/\b(trainee|intern|apprentice|fresher)\b/.test(combined)) {
    return 'TRAINEE';
  }
  if (
    !rawRole &&
    /\b(team[\s_-]*lead|team[\s_-]*leader|tech[\s_-]*lead|engineering[\s_-]*manager|scrum[\s_-]*master)\b/.test(
      combined
    )
  ) {
    return 'TEAM_LEADER';
  }
  if (hasTeamMembers) {
    return 'TEAM_LEADER';
  }
  if (String(rawRole || '').trim().toLowerCase() === 'yes' || String(rawRole || '').trim().toLowerCase() === 'true') {
    return 'TEAM_LEADER';
  }
  return 'EMPLOYEE';
}

function normalizeExperienceLevel(rawExp, role, rawDesignation = '') {
  const text = String(rawExp || '').trim().toUpperCase();
  if (VALID_EXPERIENCE_LEVELS.includes(text)) return text;
  if (/^(JR|JUNIOR|INTERN|TRAINEE|ENTRY|FRESHER|ASSOCIATE|L1|0|1)/.test(text)) return 'JUNIOR';
  if (/^(MID|MIDDLE|INTERMEDIATE|REGULAR|STANDARD|L2|L3|2|3|4)/.test(text)) return 'MID';
  if (/^(SR|SENIOR|L4|5|6|7)/.test(text)) return 'SENIOR';
  if (/^(LEAD|PRINCIPAL|STAFF|ARCH|MANAGER|HEAD|L5|8|9|\d{2})/.test(text)) return 'LEAD';

  // Fallback based on role / designation
  if (role === 'TEAM_LEADER') return 'LEAD';
  if (role === 'TRAINEE') return 'JUNIOR';
  const desig = String(rawDesignation || '').toLowerCase();
  if (/\b(senior|sr\.?)\b/.test(desig)) return 'SENIOR';
  if (/\b(junior|jr\.?|intern|trainee)\b/.test(desig)) return 'JUNIOR';
  if (/\b(lead|principal|staff|architect|manager)\b/.test(desig)) return 'LEAD';
  return 'MID';
}

function parseSkillsList(raw) {
  if (Array.isArray(raw)) {
    return Array.from(new Set(raw.map((s) => String(s || '').trim()).filter(Boolean)));
  }
  const text = String(raw || '').trim();
  if (!text) return [];
  const parts = text.split(/[,;|/]+/).map((s) => s.trim()).filter(Boolean);
  return Array.from(new Set(parts));
}

function parseMembersList(raw) {
  if (Array.isArray(raw)) {
    return Array.from(new Set(raw.map((s) => String(s || '').trim()).filter(Boolean)));
  }
  const text = String(raw || '').trim();
  if (!text) return [];
  return Array.from(new Set(text.split(/[,;\n|]+/).map((s) => s.trim()).filter(Boolean)));
}

/**
 * Normalize and validate spreadsheet rows against a column mapping and existing DB records.
 */
function normalizeAndValidateRows({
  rows = [],
  columnMapping = {},
  existingEmails = new Set(),
  existingEmployeeIds = new Set(),
  defaultRole = 'EMPLOYEE',
}) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const seenEmailsInFile = new Map(); // lower email -> first rowNumber
  const seenEmpIdsInFile = new Map(); // upper empId -> first rowNumber

  const pick = (values, field) => {
    const col = columnMapping[field];
    if (!col || !values) return '';
    return normalizeCellValue(values[col]);
  };

  const previewRows = rows.map((entry, idx) => {
    const values = entry.values || entry;
    const rowNumber = entry.sourceRowNumber || idx + 2;

    const rawEmpId = pick(values, 'employee_id').toUpperCase();
    let fullName = pick(values, 'full_name');
    if (!fullName) {
      const first = pick(values, 'first_name');
      const last = pick(values, 'last_name');
      fullName = `${first} ${last}`.trim();
    }
    const email = pick(values, 'email').toLowerCase();
    const rawRole = pick(values, 'role');
    const rawDesignation = pick(values, 'designation');
    const department = pick(values, 'department') || 'Engineering';
    const teamName = pick(values, 'team');
    const rawExp = pick(values, 'experience_level');
    const skills = parseSkillsList(pick(values, 'skills'));
    const rawCapacity = pick(values, 'max_capacity_hours');
    const teamMembers = parseMembersList(pick(values, 'team_members'));

    const role = rawRole || rawDesignation || teamMembers.length > 0
      ? classifyRole(rawRole, rawDesignation, teamMembers.length > 0)
      : defaultRole;

    const experienceLevel = normalizeExperienceLevel(rawExp, role, rawDesignation);
    const title =
      rawDesignation ||
      (role === 'TEAM_LEADER' ? 'Team Lead' : role === 'TRAINEE' ? 'Trainee' : 'Software Engineer');

    const errors = [];
    const warnings = [];
    let isDuplicate = false;

    if (!fullName || fullName.length < 2) {
      errors.push('Missing or invalid full name (min 2 characters).');
    }

    if (!email) {
      errors.push('Missing email address.');
    } else if (!emailRegex.test(email)) {
      errors.push(`Invalid email format: "${email}".`);
    } else if (existingEmails.has(email)) {
      isDuplicate = true;
      warnings.push('Email already exists in database (will be skipped).');
    } else if (seenEmailsInFile.has(email)) {
      isDuplicate = true;
      warnings.push(`Duplicate email in file (matches row ${seenEmailsInFile.get(email)}; will be skipped).`);
    } else {
      seenEmailsInFile.set(email, rowNumber);
    }

    if (rawEmpId) {
      if (existingEmployeeIds.has(rawEmpId)) {
        errors.push(`Employee ID "${rawEmpId}" already exists in database.`);
      } else if (seenEmpIdsInFile.has(rawEmpId)) {
        errors.push(`Duplicate Employee ID "${rawEmpId}" in file (matches row ${seenEmpIdsInFile.get(rawEmpId)}).`);
      } else {
        seenEmpIdsInFile.set(rawEmpId, rowNumber);
      }
    }

    let maxCapacityHours = role === 'TRAINEE' || experienceLevel === 'JUNIOR' ? 60 : 80;
    if (rawCapacity !== '') {
      const parsedCap = Number(String(rawCapacity).replace(/[^\d.-]/g, ''));
      if (!Number.isFinite(parsedCap) || parsedCap <= 0 || parsedCap > 400) {
        errors.push(`Invalid max capacity hours "${rawCapacity}" (must be between 1 and 400).`);
      } else {
        maxCapacityHours = Math.round(parsedCap * 10) / 10;
      }
    }

    if (!teamName && role === 'TEAM_LEADER') {
      warnings.push('No team specified — will default to department name or Core Engineering.');
    }

    const status = errors.length > 0 ? 'ERROR' : isDuplicate ? 'DUPLICATE' : 'VALID';

    return {
      rowNumber,
      status,
      include: status === 'VALID',
      data: {
        employee_id: rawEmpId,
        full_name: fullName,
        email,
        role, // TEAM_LEADER | EMPLOYEE | TRAINEE
        title,
        department,
        team_name: teamName,
        experience_level: experienceLevel,
        skills,
        max_capacity_hours: maxCapacityHours,
        team_members: teamMembers,
      },
      errors,
      warnings,
      raw: values,
    };
  });

  const summary = {
    total: previewRows.length,
    valid: previewRows.filter((r) => r.status === 'VALID').length,
    duplicates: previewRows.filter((r) => r.status === 'DUPLICATE').length,
    errors: previewRows.filter((r) => r.status === 'ERROR').length,
    teamLeads: previewRows.filter((r) => r.status === 'VALID' && r.data.role === 'TEAM_LEADER').length,
    employees: previewRows.filter((r) => r.status === 'VALID' && r.data.role !== 'TEAM_LEADER').length,
  };

  return { previewRows, summary };
}

/**
 * Re-validate already-normalized/edited rows (sent by user from preview screen before import).
 */
function validateConfirmedRows({ rows = [], existingEmails = new Set(), existingEmployeeIds = new Set() }) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const seenEmails = new Set();
  const seenEmpIds = new Set();

  return rows.map((raw, idx) => {
    const rowNumber = raw.rowNumber || idx + 1;
    const d = raw.data || raw;
    const employeeId = String(d.employee_id || '').trim().toUpperCase();
    const fullName = String(d.full_name || d.fullName || '').trim();
    const email = String(d.email || '').trim().toLowerCase();
    const rawRole = String(d.role || 'EMPLOYEE').trim().toUpperCase();
    const role = rawRole === 'TEAM_LEADER' || rawRole === 'TEAM_LEAD'
      ? 'TEAM_LEADER'
      : rawRole === 'TRAINEE'
      ? 'TRAINEE'
      : 'EMPLOYEE';
    const title = String(
      d.title || d.designation || (role === 'TEAM_LEADER' ? 'Team Lead' : role === 'TRAINEE' ? 'Trainee' : 'Software Engineer')
    ).trim().slice(0, 100);
    const department = String(d.department || 'Engineering').trim() || 'Engineering';
    const teamName = String(d.team_name || d.teamName || '').trim();
    const expRaw = String(d.experience_level || d.experienceLevel || (role === 'TEAM_LEADER' ? 'LEAD' : role === 'TRAINEE' ? 'JUNIOR' : 'MID')).trim().toUpperCase();
    const experienceLevel = VALID_EXPERIENCE_LEVELS.includes(expRaw) ? expRaw : 'MID';
    const skills = parseSkillsList(d.skills);
    const teamMembers = parseMembersList(d.team_members || d.teamMembers);
    const rawCap = d.max_capacity_hours ?? d.maxCapacityHours;
    const defaultCap = role === 'TRAINEE' || experienceLevel === 'JUNIOR' ? 60 : 80;
    const maxCapacityHours = rawCap === undefined || rawCap === null || rawCap === '' ? defaultCap : Number(rawCap);

    const errors = [];
    let isDuplicate = false;

    if (fullName.length < 2 || fullName.length > 100) {
      errors.push('Full name must be between 2 and 100 characters.');
    }
    if (!email || !emailRegex.test(email)) {
      errors.push(`Invalid email address: "${email}".`);
    } else if (existingEmails.has(email) || seenEmails.has(email)) {
      isDuplicate = true;
    } else {
      seenEmails.add(email);
    }

    if (employeeId) {
      if (existingEmployeeIds.has(employeeId) || seenEmpIds.has(employeeId)) {
        errors.push(`Employee ID "${employeeId}" already exists.`);
      } else {
        seenEmpIds.add(employeeId);
      }
    }

    if (!Number.isFinite(maxCapacityHours) || maxCapacityHours <= 0 || maxCapacityHours > 400) {
      errors.push('Max capacity hours must be between 1 and 400.');
    }

    return {
      rowNumber,
      status: errors.length > 0 ? 'ERROR' : isDuplicate ? 'DUPLICATE' : 'VALID',
      data: {
        employee_id: employeeId,
        full_name: fullName,
        email,
        role,
        title,
        department,
        team_name: teamName,
        experience_level: experienceLevel,
        skills,
        max_capacity_hours: Math.round(maxCapacityHours * 10) / 10,
        team_members: teamMembers,
      },
      errors,
    };
  });
}

/**
 * Parse raw text pasted directly from Google Sheets, Excel, LibreOffice (TSV) or CSV.
 */
function parsePastedSheetText(rawText, sourceName = 'Pasted Sheet Data') {
  const cleaned = String(rawText || '').replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    throw new Error('Please paste rows copied from Excel, Google Sheets, or CSV.');
  }
  const firstLine = cleaned.split(/\r?\n/)[0] || '';
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const ext = tabCount >= Math.max(commaCount, semiCount) && tabCount > 0 ? '.tsv' : '.csv';
  const normalized =
    ext === '.csv' && semiCount > commaCount
      ? cleaned.replace(/;/g, ',')
      : cleaned;

  return parseSpreadsheetBuffer({
    originalname: `${sourceName}${ext}`,
    buffer: Buffer.from(normalized, 'utf8'),
  });
}

/**
 * Strictly validate a Google Sheets URL and convert it to a direct CSV export URL.
 * Only permits https://docs.google.com/spreadsheets/d/<ID>... to prevent SSRF.
 */
function buildGoogleSheetExportUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('Please enter a valid Google Sheets URL.');
  }

  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'docs.google.com') {
    throw new Error('Only Google Sheets URLs (https://docs.google.com/spreadsheets/d/...) are supported.');
  }

  const match = /^\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,})/.exec(parsed.pathname);
  if (!match) {
    throw new Error('Invalid Google Sheets link. Copy the full URL containing /spreadsheets/d/...');
  }

  const sheetId = match[1];
  let gid = parsed.searchParams.get('gid') || '';
  if (!gid && parsed.hash) {
    const hashMatch = /gid=(\d+)/.exec(parsed.hash);
    if (hashMatch) gid = hashMatch[1];
  }

  const gidParam = /^\d+$/.test(gid) ? `&gid=${gid}` : '';
  return {
    sheetId,
    exportUrl: `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv${gidParam}`,
  };
}

/**
 * Fetch a publicly shared Google Sheet as CSV and parse it using parseSpreadsheetBuffer.
 */
async function fetchAndParseGoogleSheet(rawUrl) {
  const { sheetId, exportUrl } = buildGoogleSheetExportUrl(rawUrl);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  let response;
  try {
    response = await fetch(exportUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.1' },
    });
  } catch (err) {
    throw new Error(
      err.name === 'AbortError'
        ? 'Timed out while reading the Google Sheet. Please try again or download it as CSV/XLSX.'
        : 'Could not reach Google Sheets. Download the sheet as CSV/XLSX or paste rows directly.'
    );
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        'This Google Sheet is private. Change sharing to "Anyone with the link can view", or paste the rows directly.'
      );
    }
    throw new Error(`Could not download Google Sheet (HTTP ${response.status}). Make sure the link is shared publicly.`);
  }

  const contentType = String(response.headers.get('content-type') || '').toLowerCase();
  const body = await response.text();
  if (contentType.includes('text/html') || /^\s*<!doctype html/i.test(body)) {
    throw new Error(
      'This Google Sheet requires sign-in (private). Set sharing to "Anyone with the link can view", or use Paste from Sheet / Upload File.'
    );
  }

  return parseSpreadsheetBuffer({
    originalname: `google-sheet-${sheetId.slice(0, 8)}.csv`,
    buffer: Buffer.from(body, 'utf8'),
  });
}

module.exports = {
  IMPORT_FIELD_DEFS,
  parseSpreadsheetBuffer,
  parsePastedSheetText,
  buildGoogleSheetExportUrl,
  fetchAndParseGoogleSheet,
  detectColumnMapping,
  classifyRole,
  normalizeExperienceLevel,
  normalizeAndValidateRows,
  validateConfirmedRows,
  parseSkillsList,
};
