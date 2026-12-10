import { randomUUID } from "node:crypto";
import db from "../db/Connection.js";
import type {
    NewTask,
    ParsedTasksQuery,
    SortField,
    SortOrder,
    Task,
    TaskFormFields,
    TaskPriority,
    TaskStatus,
} from "../types.js";

// SQL expression used for each sort field
const SORT_COLUMNS: Record<SortField, string> = {
    created: "creation_timestamp",
    title: "title COLLATE NOCASE",
    // Rank priorities so "high" sorts above "medium" above "low".
    priority: `CASE LOWER(priority)
        WHEN 'high' THEN 3 WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END`,
    // Rank statuses in workflow order rather than alphabetically.
    status: `CASE LOWER(status)
        WHEN 'new' THEN 1 WHEN 'open' THEN 2 WHEN 'in-progress' THEN 3
        WHEN 'blocked' THEN 4 WHEN 'closed' THEN 5 ELSE 6 END`,
};

const SORT_DIRECTIONS: Record<SortOrder, string> = {
    asc: "ASC",
    desc: "DESC",
};

// ISO 8601 duration, e.g. P7D, PT12H, P1Y2M, P2W, P1DT6H30M.
const ISO_DURATION = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i;

/**
 * Converts an ISO 8601 duration into SQLite datetime() modifiers that
 * subtract it from now, e.g. "P1DT6H" -> ["-1 days", "-6 hours"].
 * Returns null if the duration is invalid.
 */
function durationToModifiers(duration: string): string[] | null {
    const match = ISO_DURATION.exec(duration);
    if (!match || /T$/i.test(duration)) {
        return null;
    }

    const [, years, months, weeks, days, hours, minutes, seconds] = match;
    if ([years, months, weeks, days, hours, minutes, seconds].every((part) => part === undefined)) {
        return null;
    }

    const modifiers: string[] = [];
    if (years !== undefined) modifiers.push(`-${years} years`);
    if (months !== undefined) modifiers.push(`-${months} months`);
    if (weeks !== undefined || days !== undefined) {
        modifiers.push(`-${Number(weeks ?? 0) * 7 + Number(days ?? 0)} days`);
    }
    if (hours !== undefined) modifiers.push(`-${hours} hours`);
    if (minutes !== undefined) modifiers.push(`-${minutes} minutes`);
    if (seconds !== undefined) modifiers.push(`-${seconds} seconds`);
    return modifiers;
}

// loading saved tasks from the database.
export function findAll(): Task[] {
    return db.prepare<[], Task>(`
    SELECT *
    FROM tasks
    ORDER BY creation_timestamp DESC, id DESC
  `).all();
}

// Loads tasks matching the given filters, sorted by a single field.
export function findFromQuery({ filters, sort, order }: ParsedTasksQuery): Task[] {
    const conditions: string[] = [];
    const params: string[] = [];

    // Text filters are compared in lowercase; the controller already lowercased the values.
    if (filters.priority !== undefined) {
        conditions.push("LOWER(priority) = ?");
        params.push(filters.priority);
    }
    if (filters.status !== undefined) {
        conditions.push("LOWER(status) = ?");
        params.push(filters.status);
    }
    if (filters.assignee !== undefined) {
        conditions.push("LOWER(assignee_email) = ?");
        params.push(filters.assignee);
    }
    // Team IDs are matched exactly.
    if (filters.team !== undefined) {
        conditions.push("team_id = ?");
        params.push(filters.team);
    }

    // Only tasks created within the duration. An invalid duration is ignored,
    // like other invalid filter values.
    if (filters.age !== undefined) {
        const modifiers = durationToModifiers(filters.age);
        if (modifiers) {
            const placeholders = modifiers.map(() => "?").join(", ");
            conditions.push(`creation_timestamp >= datetime('now', ${placeholders})`);
            params.push(...modifiers);
        }
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    return db.prepare<string[], Task>(`
    SELECT *
    FROM tasks
    ${where}
    ORDER BY ${SORT_COLUMNS[sort]} ${SORT_DIRECTIONS[order]}
  `).all(...params);
}

export function insertTask(task: NewTask): void {
    db.prepare<[
        string,
        string | null,
        string,
        TaskPriority,
        string,
        string,
        string | null,
    ]>(`
    INSERT INTO tasks (id, due_date, title, priority, body, creator_email, team_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
        randomUUID(),
        task.due_date,
        task.title,
        task.priority,
        task.body,
        task.creator_email,
        task.team_id,
    );
}

// Returns false if no task has the given id.
export function updateStatus(id: string, status: TaskStatus): boolean {
    const result = db.prepare<[TaskStatus, string]>(
        "UPDATE tasks SET status = ? WHERE id = ?"
    ).run(status, id);
    return result.changes > 0;
}

// Returns false if no task has the given id.
export function deleteTask(id: string): boolean {
    const result = db.prepare<[string]>(
        "DELETE FROM tasks WHERE id = ?"
    ).run(id);
    return result.changes > 0;
}
// Pass null to unassign. Returns false if no task has the given id.
export function updateAssignee(id: string, assigneeEmail: string | null): boolean {
    const result = db.prepare<[string | null, string]>(
        "UPDATE tasks SET assignee_email = ? WHERE id = ?"
    ).run(assigneeEmail, id);
    return result.changes > 0;
}

// Returns false if no task has the given id.
export function updateTask(id: string, task: TaskFormFields): boolean {
    const result = db.prepare<[string, string | null, TaskPriority, string, string | null, string]>(`
    UPDATE tasks
    SET title = ?, due_date = ?, priority = ?, body = ?, team_id = ?
    WHERE id = ?
  `).run(task.title, task.due_date, task.priority, task.body, task.team_id, id);
    return result.changes > 0;
}
