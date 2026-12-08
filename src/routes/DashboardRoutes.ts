import { Router } from "express";
import * as dashboard from "../controllers/DashboardController.js";

const router = Router();

router.get("/report.csv", dashboard.downloadCsv);
router.get("/", dashboard.show);

export default router;
