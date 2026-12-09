import { randomUUID } from "node:crypto";
import db from "../db/Connection.js";
import type { Team } from "../types.js";

// Creates a team, adds its creator as the first member, and returns the new team.
export function create(name: string, creatorEmail: string): Team {
    const team: Team = { team_id: randomUUID(), name };

    // Insert the team and its first member together, so neither exists without the other.
    db.transaction(() => {
        db.prepare<[string, string]>(
            "INSERT INTO teams (team_id, name) VALUES (?, ?)"
        ).run(team.team_id, team.name);
        addUser(team.team_id, creatorEmail);
    })();

    return team;
}

// Loads every team, sorted by name.
export function getAll(): Team[] {
    return db.prepare<[], Team>(`
    SELECT team_id, name
    FROM teams
    ORDER BY name COLLATE NOCASE
  `).all();
}

export function isMember(teamId: string, userEmail: string): boolean {
    return db.prepare<[string, string], { found: 1 }>(
        "SELECT 1 AS found FROM team_members WHERE team_id = ? AND user_email = ?"
    ).get(teamId, userEmail) !== undefined;
}

// Returns false if the user was already a member of the team.
// Throws if the team or user does not exist (foreign keys are enforced).
export function addUser(teamId: string, userEmail: string): boolean {
    const result = db.prepare<[string, string]>(
        "INSERT OR IGNORE INTO team_members (team_id, user_email) VALUES (?, ?)"
    ).run(teamId, userEmail);
    return result.changes > 0;
}

// Returns false if the user was not a member of the team.
export function removeUser(teamId: string, userEmail: string): boolean {
    const result = db.prepare<[string, string]>(
        "DELETE FROM team_members WHERE team_id = ? AND user_email = ?"
    ).run(teamId, userEmail);
    return result.changes > 0;
}
