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

// Loads the teams a user belongs to, sorted by name.
export function getForUser(userEmail: string): Team[] {
    return db.prepare<[string], Team>(`
    SELECT teams.team_id, teams.name
    FROM teams
    JOIN team_members ON team_members.team_id = teams.team_id
    WHERE team_members.user_email = ?
    ORDER BY teams.name COLLATE NOCASE
  `).all(userEmail);
}

// Loads every team's member emails, e.g. { "team-id": ["a@x.com", "b@x.com"] }.
export function getMembersByTeam(): Record<string, string[]> {
    const rows = db.prepare<[], { team_id: string; user_email: string }>(
        "SELECT team_id, user_email FROM team_members ORDER BY user_email"
    ).all();

    const members: Record<string, string[]> = {};
    for (const row of rows) {
        (members[row.team_id] ??= []).push(row.user_email);
    }
    return members;
}
