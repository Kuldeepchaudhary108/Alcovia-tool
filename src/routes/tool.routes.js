import { Router } from "express";

import {
  executeTool,
  listTools,
  resetTools,
} from "../controllers/tool.controller.js";

const router = Router();

// List all available tools.
router.get("/", listTools);

// Reset runtime data and action logs.
router.post("/reset", resetTools);

// Execute a specific tool.
router.post("/:tool_name", executeTool);

export default router;