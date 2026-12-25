const { db } = require('./connection');

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('COMPANY_HEAD', 'TEAM_LEADER', 'EMPLOYEE')),
      title TEXT NOT NULL DEFAULT '',
      experience_level TEXT NOT NULL DEFAULT 'MID' CHECK (experience_level IN ('JUNIOR', 'MID', 'SENIOR', 'LEAD')),
      years_experience REAL NOT NULL DEFAULT 2,
      avatar_color TEXT NOT NULL DEFAULT '#4F46E5',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_permissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      permission_key TEXT NOT NULL,
      granted_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, permission_key),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (granted_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      department TEXT NOT NULL DEFAULT 'Engineering',
      description TEXT NOT NULL DEFAULT '',
      leader_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (leader_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS team_memberships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      team_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      member_role TEXT NOT NULL DEFAULT 'MEMBER' CHECK (member_role IN ('LEADER', 'MEMBER')),
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (team_id, user_id),
      FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS employee_skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      skill_name TEXT NOT NULL,
      proficiency INTEGER NOT NULL DEFAULT 3 CHECK (proficiency BETWEEN 1 AND 5),
      years_used REAL NOT NULL DEFAULT 1,
      UNIQUE (user_id, skill_name),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS employee_capacity (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      max_capacity_hours REAL NOT NULL DEFAULT 80 CHECK (max_capacity_hours > 0),
      hours_per_day REAL NOT NULL DEFAULT 8 CHECK (hours_per_day > 0 AND hours_per_day <= 16),
      working_days_per_week INTEGER NOT NULL DEFAULT 5 CHECK (working_days_per_week BETWEEN 1 AND 7),
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      team_id INTEGER NOT NULL,
      created_by INTEGER NOT NULL,
      start_date TEXT NOT NULL,
      deadline TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PLANNING', 'ACTIVE', 'COMPLETED', 'DELAYED', 'ON_HOLD')),
      completion_pct REAL NOT NULL DEFAULT 0 CHECK (completion_pct BETWEEN 0 AND 100),
      is_delayed INTEGER NOT NULL DEFAULT 0,
      ai_provider_used TEXT NOT NULL DEFAULT '',
      approved_at TEXT,
      approved_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE RESTRICT,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
      FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS project_abstracts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      raw_text TEXT NOT NULL,
      source_filename TEXT NOT NULL DEFAULT '',
      file_type TEXT NOT NULL DEFAULT 'TEXT',
      ai_analysis_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sprints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      sprint_number INTEGER NOT NULL,
      name TEXT NOT NULL,
      objective TEXT NOT NULL DEFAULT '',
      duration_days INTEGER NOT NULL DEFAULT 14 CHECK (duration_days > 0),
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PLANNED' CHECK (status IN ('PLANNED', 'ACTIVE', 'COMPLETED', 'DELAYED')),
      completion_pct REAL NOT NULL DEFAULT 0 CHECK (completion_pct BETWEEN 0 AND 100),
      is_delayed INTEGER NOT NULL DEFAULT 0,
      deliverables_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (project_id, sprint_number),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      sprint_id INTEGER NOT NULL,
      task_code TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
      complexity TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (complexity IN ('LOW', 'MEDIUM', 'HIGH', 'EXPERT')),
      required_skills_json TEXT NOT NULL DEFAULT '[]',
      dependency_codes_json TEXT NOT NULL DEFAULT '[]',
      estimated_hours REAL NOT NULL DEFAULT 8 CHECK (estimated_hours > 0),
      actual_hours REAL NOT NULL DEFAULT 0 CHECK (actual_hours >= 0),
      completion_pct REAL NOT NULL DEFAULT 0 CHECK (completion_pct BETWEEN 0 AND 100),
      status TEXT NOT NULL DEFAULT 'NOT_STARTED' CHECK (status IN ('NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED')),
      due_date TEXT,
      deliverable TEXT NOT NULL DEFAULT '',
      acceptance_criteria TEXT NOT NULL DEFAULT '',
      is_delayed INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (project_id, task_code),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (sprint_id) REFERENCES sprints(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS task_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER NOT NULL UNIQUE,
      employee_id INTEGER NOT NULL,
      assigned_by INTEGER,
      assignment_source TEXT NOT NULL DEFAULT 'AI' CHECK (assignment_source IN ('AI', 'MANUAL')),
      assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
      FOREIGN KEY (employee_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS allocation_explanations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER NOT NULL UNIQUE,
      employee_id INTEGER,
      match_score REAL NOT NULL DEFAULT 0,
      skill_score REAL NOT NULL DEFAULT 0,
      experience_score REAL NOT NULL DEFAULT 0,
      capacity_score REAL NOT NULL DEFAULT 0,
      fairness_score REAL NOT NULL DEFAULT 0,
      deadline_score REAL NOT NULL DEFAULT 0,
      matched_skills_json TEXT NOT NULL DEFAULT '[]',
      missing_skills_json TEXT NOT NULL DEFAULT '[]',
      workload_before REAL NOT NULL DEFAULT 0,
      workload_after REAL NOT NULL DEFAULT 0,
      remaining_capacity REAL NOT NULL DEFAULT 0,
      max_capacity REAL NOT NULL DEFAULT 0,
      selection_reason TEXT NOT NULL DEFAULT '',
      alternatives_json TEXT NOT NULL DEFAULT '[]',
      validation_warnings_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
      FOREIGN KEY (employee_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS daily_progress_updates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER NOT NULL,
      employee_id INTEGER NOT NULL,
      project_id INTEGER NOT NULL,
      sprint_id INTEGER NOT NULL,
      update_date TEXT NOT NULL,
      work_completed TEXT NOT NULL,
      completion_pct REAL NOT NULL CHECK (completion_pct BETWEEN 0 AND 100),
      hours_spent REAL NOT NULL CHECK (hours_spent >= 0),
      remaining_work TEXT NOT NULL DEFAULT '',
      blockers TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
      FOREIGN KEY (employee_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (sprint_id) REFERENCES sprints(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS project_activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER,
      actor_id INTEGER,
      actor_name TEXT NOT NULL DEFAULT 'System',
      actor_role TEXT NOT NULL DEFAULT 'SYSTEM',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      summary TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_team_memberships_user ON team_memberships(user_id);
    CREATE INDEX IF NOT EXISTS idx_team_memberships_team ON team_memberships(team_id);
    CREATE INDEX IF NOT EXISTS idx_projects_team ON projects(team_id);
    CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
    CREATE INDEX IF NOT EXISTS idx_sprints_project ON sprints(project_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_sprint ON tasks(sprint_id);
    CREATE INDEX IF NOT EXISTS idx_assignments_employee ON task_assignments(employee_id);
    CREATE INDEX IF NOT EXISTS idx_progress_task ON daily_progress_updates(task_id, update_date);
    CREATE INDEX IF NOT EXISTS idx_progress_employee ON daily_progress_updates(employee_id, update_date);
    CREATE INDEX IF NOT EXISTS idx_activity_project ON project_activity_logs(project_id, created_at);
  `);
}

module.exports = { initSchema };
