import { randomInt, randomUUID } from "node:crypto";
import argon2 from "argon2";
import db from "./Connection.js";
import * as Users from "../models/UserModel.js";
import * as Teams from "../models/TeamModel.js";
import { PRIORITY_VALUES, STATUS_VALUES } from "../types.js";

// Test data for npm start -- --mock-data. Emails are made from the names, e.g. Jon Doe -> jondoe@a.com.
const NAMES = [
    "Jon Doe", "Jane Smith", "Alex Brown", "Maria Garcia", "Sam Lee",
    "Chris Young", "Pat Kim", "Taylor Reed", "Jordan Hall", "Casey Wood",
    "Riley Scott", "Morgan Price", "Drew Adams", "Jamie Cruz", "Avery Long",
    "Quinn Bell", "Robin Ford", "Blake Hill", "Devon Shaw", "Emery Cole",
];
const TEAM_NAMES = ["Design", "Backend", "Frontend", "Testing", "Docs"];
const TITLES = [
    "Fix the login bug", "Write unit tests", "Update the README", "Review a pull request",
    "Plan the next sprint", "Clean up the CSS", "Add form validation",
    "Check the dashboard numbers", "Meet with the client", "Refactor the task model",
];
const LOREM_IPSUM = "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor "
    + "incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation "
    + "ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit "
    + "in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat "
    + "non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.";

function pick<T>(items: readonly T[]): T {
    return items[randomInt(items.length)] as T;
}

// A date some days from today as YYYY-MM-DD (negative days are in the past).
// The en-CA locale happens to format dates as YYYY-MM-DD.
function daysFromToday(days: number): string {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return date.toLocaleDateString("en-CA");
}

export async function insertMockData(): Promise<void> {
    if (Users.findByEmail("jondoe@a.com")) {
        console.log("Mock data is already loaded.");
        return;
    }

    // 20 users, all with the password "password123".
    const passwordHash = await argon2.hash("password123");
    const users = NAMES.map((name) => ({
        name,
        email: name.replace(" ", "").toLowerCase() + "@a.com",
    }));
    for (const user of users) {
        Users.insert({ ...user, passwordHash });
    }

    // 5 teams. Users take turns joining them, so user i is on team i % 5 (4 members each).
    const teams = TEAM_NAMES.map((name, i) => Teams.create(name, users[i]!.email));
    users.forEach((user, i) => Teams.addUser(teams[i % teams.length]!.team_id, user.email));

    // 50 tasks: 8 with no due date, 31 due in the future and 11 past due, in random order.
    const today = daysFromToday(0);
    const dueDates = [
        ...Array<null>(8).fill(null),
        ...Array.from({ length: 31 }, () => daysFromToday(randomInt(1, 31))),
        ...Array.from({ length: 11 }, () => daysFromToday(-randomInt(1, 31))),
    ].sort(() => Math.random() - 0.5);

    const insertTask = db.prepare(`
        INSERT INTO tasks (id, title, body, due_date, priority, status, creator_email, assignee_email, team_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    dueDates.forEach((dueDate, i) => {
        // The first 10 tasks go to a random team with no user. The other 40 go to a
        // random user, on that user's team so they show in the team's reassign menu.
        const userIndex = randomInt(users.length);
        const assignee = i < 10 ? null : users[userIndex]!;
        const team = assignee ? teams[userIndex % teams.length]! : pick(teams);

        // Past due tasks are never closed, so they count as overdue on the dashboard.
        const pastDue = dueDate !== null && dueDate < today;
        const status = pick(pastDue ? STATUS_VALUES.filter((s) => s !== "closed") : STATUS_VALUES);

        // 30% of tasks get a longer body.
        const body = `Mock task ${i + 1} for testing.` + (Math.random() < 0.3 ? " " + LOREM_IPSUM : "");

        insertTask.run(
            randomUUID(), pick(TITLES), body, dueDate,
            pick(PRIORITY_VALUES), status, pick(users).email, assignee?.email ?? null, team.team_id,
        );
    });

    console.log("Mock data loaded: 20 users, 5 teams, 50 tasks. Password: password123");
}
