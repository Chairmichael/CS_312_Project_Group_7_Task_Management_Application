import type { NextFunction, Request, Response } from "express";
import * as Tasks from "../models/TaskModel.js";

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function normalizeStatus(status: string): string {
  return status.trim().toLowerCase().replace(/[_-]+/g, " ");
}

export function show(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.userId) {
    res.redirect("/login");
    return;
  }

  try {
    const tasks = Tasks.findAll();

    const completedTasks = tasks.filter(
      (task) => normalizeStatus(task.status) === "closed",
    );

    const inProgressTasks = tasks.filter(
      (task) => normalizeStatus(task.status) === "in progress",
    );

    const openTasks = tasks.filter((task) => {
      const status = normalizeStatus(task.status);
      return status === "open" || status === "pending" || status === "new";
    });

    const today = new Date();
    const lastDay = new Date(today);
    lastDay.setDate(lastDay.getDate() + 6);

    const todayKey = dateKey(today);
    const lastDayKey = dateKey(lastDay);

    const unfinishedTasks = tasks.filter(
      (task) => normalizeStatus(task.status) !== "closed",
    );

    const overdueCount = unfinishedTasks.filter(
      (task) => task.due_date && task.due_date < todayKey,
    ).length;

    const upcomingTasks = unfinishedTasks
      .filter(
        (task) =>
          task.due_date &&
          task.due_date >= todayKey &&
          task.due_date <= lastDayKey,
      )
      .sort((first, second) =>
        (first.due_date ?? "").localeCompare(second.due_date ?? ""),
      );

    const completionPercent =
      tasks.length === 0
        ? 0
        : Math.round((completedTasks.length / tasks.length) * 100);

    res.header("Refresh", "5");
    res.render("dashboard", {
      totalCount: tasks.length,
      openCount: openTasks.length,
      inProgressCount: inProgressTasks.length,
      completedCount: completedTasks.length,
      overdueCount,
      completionPercent,
      upcomingTasks,
    });
  } catch (error) {
    next(error);
  }
}
