import express from "express";
import session from "express-session";
import "./db/Schema.js";
import * as Tasks from "./models/TaskModel.js";
import * as Users from "./models/UserModel.js";
import * as Teams from "./models/TeamModel.js";
import taskRoutes from "./routes/TaskRoutes.js";
import userRoutes from "./routes/UserRoutes.js";
import dashboardRoutes from "./routes/DashboardRoutes.js";
import teamRoutes from "./routes/TeamRoutes.js";
import { emptyDb } from "./db/EmptyDb.js";
import { insertMockData } from "./db/MockData.js";

// Optional flags for testing, e.g. npm start -- --empty-db --mock-data
if (process.argv.includes("--empty-db")) {
  emptyDb();
}
if (process.argv.includes("--mock-data")) {
  await insertMockData();
}

const app = express();

app.set("view engine", "ejs");
app.use(express.urlencoded({ extended: true }));
app.use(express.static("public"));
app.use(
  session({
    secret: "dev-secret",
    resave: false,
    saveUninitialized: false,
  }),
);

// make the logged-in user and the team lists available in every EJS view
app.use((req, res, next) => {
  const email = req.session.userId;
  res.locals.user = email ? (Users.findByEmail(email) ?? null) : null;
  res.locals.myTeams = email ? Teams.getForUser(email) : [];
  res.locals.allTeams = email ? Teams.getAll() : [];
  res.locals.teamMembers = email ? Teams.getMembersByTeam() : {};
  next();
});

app.use("/tasks", taskRoutes);
app.use("/teams", teamRoutes);
app.use("/dashboard", dashboardRoutes);
app.use("/", userRoutes);

console.log("Users:");
console.table(Users.findAll());
console.log("Tasks:");
console.table(Tasks.findAll());

app.listen(3000);
