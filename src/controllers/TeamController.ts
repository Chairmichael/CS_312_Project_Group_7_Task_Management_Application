import type { NextFunction, Request, Response } from "express";
import * as Teams from "../models/TeamModel.js";

// Team forms live in a modal on several pages, so send the user back where they came from.
function back(req: Request): string {
    return req.get("Referer") ?? "/tasks";
}

// Creates a team from a form post. The signed-in user becomes its first member.
export function create(
    req: Request<Record<string, string>, unknown, { name?: unknown }>,
    res: Response,
    next: NextFunction,
): void {
    const userEmail = req.session.userId;
    if (!userEmail) {
        res.redirect("/login");
        return;
    }

    const { name: rawName } = req.body ?? {};
    const name = typeof rawName === "string" ? rawName.trim() : "";
    if (!name) {
        res.status(400).send("Team name is required.");
        return;
    }

    try {
        Teams.create(name, userEmail);
        res.redirect(303, back(req));
    } catch (error) {
        next(error);
    }
}

// Adds the signed-in user to the team picked in the join form. Anyone can join any team.
export function join(
    req: Request<Record<string, string>, unknown, { team_id?: unknown }>,
    res: Response,
    next: NextFunction,
): void {
    const userEmail = req.session.userId;
    if (!userEmail) {
        res.redirect("/login");
        return;
    }

    const { team_id: teamId } = req.body ?? {};
    if (typeof teamId !== "string" || !teamId) {
        res.status(400).send("Pick a team to join.");
        return;
    }

    try {
        Teams.addUser(teamId, userEmail);
        res.redirect(303, back(req));
    } catch (error) {
        next(error);
    }
}

// Removes the signed-in user from the team picked in the leave form.
export function leave(
    req: Request<Record<string, string>, unknown, { team_id?: unknown }>,
    res: Response,
    next: NextFunction,
): void {
    const userEmail = req.session.userId;
    if (!userEmail) {
        res.redirect("/login");
        return;
    }

    const { team_id: teamId } = req.body ?? {};
    if (typeof teamId !== "string" || !teamId) {
        res.status(400).send("Pick a team to leave.");
        return;
    }

    try {
        Teams.removeUser(teamId, userEmail);
        res.redirect(303, back(req));
    } catch (error) {
        next(error);
    }
}
