import type { NextFunction, Request, Response } from "express";
import * as Tasks from "../models/TaskModel.js";
import * as Users from "../models/UserModel.js";
import {
    FILTERABLE_FIELDS,
    PRIORITY_VALUES,
    SORTABLE_FIELDS,
    STATUS_VALUES,
} from "../types.js";
import type {
    CreateTaskRequestBody,
    ParsedTasksQuery,
    SortOrder,
    TaskFilters,
    TaskFormFields,
    TaskPreview,
    TaskPriority,
    TaskStatus,
    TasksQuery,
} from "../types.js";

// Sample data used only for the layout preview.
const sampleTasks: TaskPreview[] = [
    {
        title: "Finish the task page",
        body: "Add the header and task cards.",
        due_date: "2026-11-20",
        priority: "high",
        status: "open",
        assignee_email: "member1@example.com",
    },
    {
        title: "Test the login form",
        body: "Check the login form and its error messages.",
        due_date: "2026-11-21",
        priority: "medium",
        status: "in-progress",
        assignee_email: "member2@example.com",
    },
    {
        title: "Review the project notes",
        body: "Read the setup instructions.",
        due_date: "2026-11-22",
        priority: "low",
        status: "closed",
        assignee_email: null,
    },
];

function parseTasksQuery(query: TasksQuery): ParsedTasksQuery {
    let order: SortOrder = "desc";
    let rawSort = typeof query.sort === "string" ? query.sort : "created";
    if (rawSort.startsWith("-")) {
        order = "desc";
        rawSort = rawSort.slice(1);
    }
    else if (rawSort.startsWith("+")) {
        order = "asc";
        rawSort = rawSort.slice(1);
    }

    // Match sort field case-insensitively (e.g. "Created" -> "created").
    const sort = SORTABLE_FIELDS.find((field) => field.toLowerCase() === rawSort.toLowerCase())
        ?? "created";

    // Keep only known filter fields with a non-empty string value.
    // Values are lowercased so matching ignores case; team IDs are left as-is.
    const filters: TaskFilters = {};
    for (const field of FILTERABLE_FIELDS) {
        const value = query[field];
        if (typeof value === "string" && value.trim() !== "") {
            const trimmed = value.trim();
            filters[field] = field === "team" ? trimmed : trimmed.toLowerCase();
        }
    }

    // Drop priority filter if it isn't a known priority value.
    if (filters.priority !== undefined && !isTaskPriority(filters.priority)) {
        delete filters.priority;
    }

    // Drop status filter if it isn't a known status value.
    if (filters.status !== undefined && !isTaskStatus(filters.status)) {
        delete filters.status;
    }

    return { filters, sort, order };
}

export function list(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    try {
        const isPreview = req.query.preview === "1";
        const view = req.query.partial ? "partials/tasklist" : "tasks";
        // Lets the task cards show names instead of emails, e.g. { "a@x.com": "Ann" }.
        const userNames = Object.fromEntries(Users.findAll().map((u) => [u.email, u.name]));
        if (isPreview) {
            res.render(view, {
                tasks: sampleTasks, isPreview, userNames,
            });
            return;
        }
        else {
            const parsedQuery = parseTasksQuery(req.query);
            res.render(view, {
                tasks: Tasks.findFromQuery(parsedQuery),
                isPreview,
                userNames,
                ...parsedQuery,
            });
        }

    } catch (error) {
        next(error);
    }
}

function isTaskPriority(value: unknown): value is TaskPriority {
    return (PRIORITY_VALUES as readonly unknown[]).includes(value);
}

function isTaskStatus(value: unknown): value is TaskStatus {
    return (STATUS_VALUES as readonly unknown[]).includes(value);
}

// Reads the new/edit task form. Returns null if a required field is missing.
function parseTaskForm(form: CreateTaskRequestBody): TaskFormFields | null {
    const { title: rawTitle, due_date: rawDueDate, priority, body: rawBody, team_id: rawTeamId } = form ?? {};
    const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
    const body = typeof rawBody === 'string' ? rawBody.trim() : '';
    if (!title || !body || !isTaskPriority(priority)) {
        return null;
    }

    const dueDate = typeof rawDueDate === 'string' && rawDueDate.trim() ? rawDueDate.trim() : null;
    const teamId = typeof rawTeamId === 'string' && rawTeamId.trim() ? rawTeamId.trim() : null;
    return { title, due_date: dueDate, priority, body, team_id: teamId };
}

export function create(
    req: Request<Record<string, string>, unknown, CreateTaskRequestBody>,
    res: Response,
    next: NextFunction,
): void {
    const creatorEmail = req.session.userId;
    if (!creatorEmail) {
        res.redirect('/login');
        return;
    }

    const fields = parseTaskForm(req.body);
    if (!fields) {
        res.status(400).send('Title, description, and a valid priority are required.');
        return;
    }

    try {
        Tasks.insertTask({ ...fields, creator_email: creatorEmail });
        res.redirect(303, '/tasks');
    } catch (error) {
        next(error);
    }
}

// Saves the edit task form (the same modal as the new task form).
export function update(
    req: Request<{ id: string }, unknown, CreateTaskRequestBody>,
    res: Response,
    next: NextFunction,
): void {
    const fields = parseTaskForm(req.body);
    if (!fields) {
        res.status(400).send('Title, description, and a valid priority are required.');
        return;
    }

    try {
        if (!Tasks.updateTask(req.params.id, fields)) {
            res.status(404).send('Task not found.');
            return;
        }
        res.redirect(303, '/tasks');
    } catch (error) {
        next(error);
    }
}

export function updateStatus(
    req: Request<{ id: string }, unknown, { status?: unknown }>,
    res: Response,
    next: NextFunction,
): void {
    const { status } = req.body ?? {};
    if (!isTaskStatus(status)) {
        res.status(400).send('A valid status is required.');
        return;
    }

    try {
        if (!Tasks.updateStatus(req.params.id, status)) {
            res.status(404).send('Task not found.');
            return;
        }
        // Tell htmx to reload the page, keeping the current filter and sort.
        res.set('HX-Refresh', 'true').status(200).end();
    } catch (error) {
        next(error);
    }
}

// Reassigns a task (sent by htmx as PATCH). An empty assignee unassigns it.
export function updateAssignee(
    req: Request<{ id: string }, unknown, { assignee?: unknown }>,
    res: Response,
    next: NextFunction,
): void {
    const { assignee } = req.body ?? {};
    const assigneeEmail = typeof assignee === 'string' && assignee ? assignee : null;

    try {
        if (!Tasks.updateAssignee(req.params.id, assigneeEmail)) {
            res.status(404).send('Task not found.');
            return;
        }
        // Tell htmx to reload the page, keeping the current filter and sort.
        res.set('HX-Refresh', 'true').status(200).end();
    } catch (error) {
        next(error);
    }
}
