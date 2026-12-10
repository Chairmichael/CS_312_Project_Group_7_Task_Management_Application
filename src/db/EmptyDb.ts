import db from "./Connection.js";

// Empties every table, for starting tests from an empty database (npm start -- --empty-db).
// The tables are kept, so the server can keep using its open connection.
export function emptyDb(): void {
    db.exec(`
        DELETE FROM tasks;
        DELETE FROM team_members;
        DELETE FROM teams;
        DELETE FROM users;
    `);
    console.log("Database emptied.");
}
