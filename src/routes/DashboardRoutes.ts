import { Router } from "express";
import * as dashboard from "../controllers/DashboardController.js";

const router = Router();

router.get("/", dashboard.show);

export default router;
