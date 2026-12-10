// Values allowed in the tasks.priority and tasks.status columns.
// tasks.status defaults to 'new' in the database schema.
export type TaskPriority = "low" | "medium" | "high";
export type TaskStatus = "new" | "open" | "closed" | "in-progress" | "blocked";

export const PRIORITY_VALUES: readonly TaskPriority[] = ["low", "medium", "high"];
export const STATUS_VALUES: readonly TaskStatus[] = ["new", "open", "closed", "in-progress", "blocked"];

export interface Task {
    id: string;
    creation_timestamp: string;
    due_date: string | null;
    title: string;
    priority: TaskPriority;
    status: TaskStatus;
    body: string;
    creator_email: string;
    assignee_email: string | null;
    team_id: string | null;
}

export type TaskPreview = Pick<
    Task,
    "title" | "body" | "due_date" | "priority" | "status" | "assignee_email"
>;

export type NewTask = Pick<
    Task,
    "title" | "due_date" | "priority" | "body" | "creator_email" | "team_id"
>;

// The fields on the new/edit task form.
export type TaskFormFields = Omit<NewTask, "creator_email">;

export const FILTERABLE_FIELDS = ["priority", "age", "status", "assignee", "team"] as const;
export type FilterField = (typeof FILTERABLE_FIELDS)[number];
export type TaskFilters = Partial<Record<FilterField, string>>;

export const SORTABLE_FIELDS = ["priority", "title", "created", "status"] as const;
export type SortField = (typeof SORTABLE_FIELDS)[number];
export type SortOrder = "asc" | "desc";

// Shape of req.query, e.g. /tasks?priority=high&status=open&sort=-created
export type TasksQuery = Record<string, unknown> & { sort?: unknown };

// Validated result of parsing a TasksQuery.
export interface ParsedTasksQuery {
    filters: TaskFilters;
    sort: SortField;
    order: SortOrder;
}

export interface CreateTaskRequestBody {
    title?: unknown;
    due_date?: unknown;
    priority?: unknown;
    body?: unknown;
    team_id?: unknown;
}

export interface AuthRequestBody {
    email?: unknown;
    password?: unknown;
    name?: unknown;
}

export interface Team {
    team_id: string;
    name: string;
}

export interface User {
    email: string;
    name: string;
}

export interface UserCredentials {
    passwordHash: string;
}

export type NewUser = User & UserCredentials;
