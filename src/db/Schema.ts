import db from "./Connection.js";

db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        email TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS teams (
        team_id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS team_members (
        team_id TEXT NOT NULL,
        user_email TEXT NOT NULL,
        PRIMARY KEY (team_id, user_email),
        FOREIGN KEY (team_id)
            REFERENCES teams(team_id) ON DELETE CASCADE,
        FOREIGN KEY (user_email)
            REFERENCES users(email) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY NOT NULL,
        creation_timestamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        due_date TEXT,
        title TEXT NOT NULL,
        priority TEXT NOT NULL DEFAULT 'low',
        status TEXT NOT NULL DEFAULT 'new',
        body TEXT NOT NULL,
        creator_email TEXT NOT NULL,
        assignee_email TEXT,
        team_id TEXT,
        FOREIGN KEY (creator_email)
            REFERENCES users(email),
        FOREIGN KEY (assignee_email)
            REFERENCES users(email) ON DELETE SET NULL,
        FOREIGN KEY (team_id)
            REFERENCES teams(team_id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS tasks_assignee_email_idx
        ON tasks(assignee_email);

    CREATE INDEX IF NOT EXISTS tasks_team_id_idx
        ON tasks(team_id);

    CREATE INDEX IF NOT EXISTS team_members_user_email_idx
        ON team_members(user_email);
`);

// Update older databases that do not have a priority column.
const taskColumns = db
  .prepare<[], { name: string }>("PRAGMA table_info(tasks)")
  .all();

if (!taskColumns.some((column) => column.name === "priority")) {
  db.exec(`
        ALTER TABLE tasks
        ADD COLUMN priority TEXT NOT NULL DEFAULT 'low'
    `);
}

// Update older databases whose teams table was (id, team_lead_email).
const teamColumns = db
  .prepare<[], { name: string }>("PRAGMA table_info(teams)")
  .all();

// Renaming the column also updates the foreign keys in tasks and team_members.
if (teamColumns.some((column) => column.name === "id")) {
  db.exec("ALTER TABLE teams RENAME COLUMN id TO team_id");
}

// SQLite can't drop a column that has a foreign key, so rebuild the table.
// Foreign keys are switched off while the old table is dropped, so tasks and
// memberships that point at a team are kept.
if (teamColumns.some((column) => column.name === "team_lead_email")) {
  const hasName = teamColumns.some((column) => column.name === "name");
  db.pragma("foreign_keys = OFF");
  try {
    db.transaction(() => {
      db.exec(`
            CREATE TABLE teams_new (
                team_id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL
            );
            INSERT INTO teams_new (team_id, name)
                SELECT team_id, ${hasName ? "name" : "''"} FROM teams;
            DROP TABLE teams;
            ALTER TABLE teams_new RENAME TO teams;
        `);
    })();
  } finally {
    db.pragma("foreign_keys = ON");
  }
}
