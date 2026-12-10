import type { NextFunction, Request, Response } from "express";
import * as Tasks from "../models/TaskModel.js";
import * as Users from "../models/UserModel.js";
import * as Teams from "../models/TeamModel.js";

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function normalizeStatus(status: string): string {
  return String(status || "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function isCompleted(status: string): boolean {
  const value = normalizeStatus(status);
  return value === "closed" || value === "completed";
}

function statusLabel(status: string): string {
  const value = normalizeStatus(status);

  if (isCompleted(status)) return "Completed";
  if (value === "in progress") return "In Progress";
  if (value === "blocked") return "Blocked";
  if (["new", "pending", "open"].includes(value)) return "Open";

  return status || "Not set";
}

// Builds the dashboard for one of the user's teams: the one picked, or else their first team.
// Users on no team get an empty dashboard.
function buildDashboard(userEmail: string, team: unknown, member: unknown) {
  const myTeams = Teams.getForUser(userEmail);
  const selectedTeam = myTeams.find((item) => item.team_id === team) ?? myTeams[0];
  const teamId = selectedTeam?.team_id;
  const memberEmails = teamId ? (Teams.getMembersByTeam()[teamId] ?? []) : [];

  const tasks = Tasks.findAll().filter((task) => teamId && task.team_id === teamId);
  const users = Users.findAll().filter((user) => memberEmails.includes(user.email));
  const names = new Map(users.map((user) => [user.email, user.name]));

  const today = new Date();
  const lastDay = new Date(today);
  lastDay.setDate(lastDay.getDate() + 6);

  const todayKey = dateKey(today);
  const lastDayKey = dateKey(lastDay);

  const completedCount = tasks.filter((task) =>
    isCompleted(task.status),
  ).length;

  const openCount = tasks.filter((task) =>
    ["new", "pending", "open"].includes(normalizeStatus(task.status)),
  ).length;

  const inProgressCount = tasks.filter(
    (task) => normalizeStatus(task.status) === "in progress",
  ).length;

  const blockedCount = tasks.filter(
    (task) => normalizeStatus(task.status) === "blocked",
  ).length;

  const unfinished = tasks.filter((task) => !isCompleted(task.status));

  const overdueCount = unfinished.filter(
    (task) => task.due_date && task.due_date < todayKey,
  ).length;

  const upcomingTasks = unfinished
    .filter(
      (task) =>
        task.due_date &&
        task.due_date >= todayKey &&
        task.due_date <= lastDayKey,
    )
    .sort((first, second) =>
      (first.due_date ?? "").localeCompare(second.due_date ?? ""),
    )
    .map((task) => ({
      ...task,
      assigneeName: task.assignee_email
        ? names.get(task.assignee_email) || task.assignee_email
        : "Unassigned",
      statusLabel: statusLabel(task.status),
    }));

  const reportMembers = users.map((user) => ({
    value: user.email,
    name: user.name,
  }));

  reportMembers.push({
    value: "__unassigned__",
    name: "Unassigned tasks",
  });

  const selectedMember =
    typeof member === "string" &&
    reportMembers.some((item) => item.value === member)
      ? member
      : "";

  const reportTasks = tasks.filter((task) => {
    if (!selectedMember) return true;

    if (selectedMember === "__unassigned__") {
      return !task.assignee_email;
    }

    return task.assignee_email === selectedMember;
  });

  const rows = new Map<
    string,
    {
      name: string;
      email: string;
      assigned: number;
      completed: number;
      overdue: number;
    }
  >();

  for (const user of users) {
    if (!selectedMember || selectedMember === user.email) {
      rows.set(user.email, {
        name: user.name,
        email: user.email,
        assigned: 0,
        completed: 0,
        overdue: 0,
      });
    }
  }

  for (const task of reportTasks) {
    const key = task.assignee_email || "__unassigned__";

    let row = rows.get(key);

    if (!row) {
      row = {
        name: task.assignee_email
          ? names.get(task.assignee_email) || task.assignee_email
          : "Unassigned",
        email: task.assignee_email || "",
        assigned: 0,
        completed: 0,
        overdue: 0,
      };

      rows.set(key, row);
    }

    row.assigned += 1;

    if (isCompleted(task.status)) {
      row.completed += 1;
    } else if (task.due_date && task.due_date < todayKey) {
      row.overdue += 1;
    }
  }

  return {
    selectedTeam,
    totalCount: tasks.length,
    openCount,
    inProgressCount,
    blockedCount,
    completedCount,
    overdueCount,
    upcomingCount: upcomingTasks.length,
    completionPercent:
      tasks.length === 0
        ? 0
        : Math.round((completedCount / tasks.length) * 100),
    upcomingTasks,
    reportMembers,
    selectedMember,
    reportTaskCount: reportTasks.length,
    reportRows: Array.from(rows.values()).sort((first, second) =>
      first.name.localeCompare(second.name),
    ),
  };
}

export function show(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.userId) {
    res.redirect("/login");
    return;
  }

  try {
    res.render("dashboard", buildDashboard(req.session.userId, req.query.team, req.query.member));
  } catch (error) {
    next(error);
  }
}

// Quote CSV values and prevent names from becoming spreadsheet formulas.
function csvCell(value: string | number): string {
  let text = String(value);

  if (/^\s*[=+\-@]/.test(text)) {
    text = "'" + text;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

export function downloadCsv(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!req.session.userId) {
    res.redirect("/login");
    return;
  }

  try {
    const data = buildDashboard(req.session.userId, req.query.team, req.query.member);

    const records: (string | number)[][] = [
      ["Member", "Email", "Assigned", "Completed", "Overdue"],
    ];

    if (data.reportTaskCount > 0) {
      for (const row of data.reportRows) {
        records.push([
          row.name,
          row.email,
          row.assigned,
          row.completed,
          row.overdue,
        ]);
      }
    }

    const csv = records
      .map((record) => record.map(csvCell).join(","))
      .join("\r\n");

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="team-task-report.csv"',
    );
    res.send("\uFEFF" + csv + "\r\n");
  } catch (error) {
    next(error);
  }
}
