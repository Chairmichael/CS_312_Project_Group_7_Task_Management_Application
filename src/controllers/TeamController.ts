import type { NextFunction, Request, Response } from "express";
import * as Teams from "../models/TeamModel.js";
import * as Users from "../models/UserModel.js";

type TeamParams = { id: string };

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
        res.redirect(303, "/tasks");
    } catch (error) {
        next(error);
    }
}

// Adds a user to a team from a form post. Only members of the team can add people.
export function addMember(
    req: Request<TeamParams, unknown, { email?: unknown }>,
    res: Response,
    next: NextFunction,
): void {
    const userEmail = req.session.userId;
    if (!userEmail) {
        res.redirect("/login");
        return;
    }

    const { email: rawEmail } = req.body ?? {};
    const email = typeof rawEmail === "string" ? rawEmail.trim() : "";
    if (!email) {
        res.status(400).send("An email address is required.");
        return;
    }

    try {
        if (!Teams.isMember(req.params.id, userEmail)) {
            res.status(403).send("You are not a member of this team.");
            return;
        }
        if (!Users.findByEmail(email)) {
            res.status(404).send("No user has that email address.");
            return;
        }

        // Adding someone who is already a member is not an error.
        Teams.addUser(req.params.id, email);
        res.redirect(303, "/tasks");
    } catch (error) {
        next(error);
    }
}

// Removes a user from a team (sent by htmx as DELETE). Members can remove
// anyone on the team, including themselves to leave it.
export function removeMember(
    req: Request<TeamParams & { email: string }>,
    res: Response,
    next: NextFunction,
): void {
    const userEmail = req.session.userId;
    if (!userEmail) {
        res.redirect("/login");
        return;
    }

    try {
        if (!Teams.isMember(req.params.id, userEmail)) {
            res.status(403).send("You are not a member of this team.");
            return;
        }
        if (!Teams.removeUser(req.params.id, req.params.email)) {
            res.status(404).send("That user is not a member of this team.");
            return;
        }
        // Tell htmx to reload the page.
        res.set("HX-Refresh", "true").status(200).end();
    } catch (error) {
        next(error);
    }
}
