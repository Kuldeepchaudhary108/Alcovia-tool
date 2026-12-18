import { resolveCaller } from "../services/authorization.service.js";
import {
  executeRegisteredTool,
  getToolDefinitions,
} from "../tools/tool.registry.js";
import { resetDataStore } from "../config/dataStore.js";

export const executeTool = async (req, res, next) => {
  try {
    const { caller_id, role, args = {} } = req.body ?? {};

    // Validate caller identity and role.
    const caller = await resolveCaller(caller_id, role);

    // Execute the requested tool.
    const data = await executeRegisteredTool(
      req.params.tool_name,
      caller,
      args,
    );

    return res.status(200).json({
      ok: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const listTools = (req, res) => {
  return res.status(200).json({
    ok: true,
    data: {
      tools: getToolDefinitions(),
    },
  });
};

export const resetTools = async (req, res, next) => {
  try {
    await resetDataStore();

    return res.status(200).json({
      ok: true,
      data: {
        message: "Data store has been reset successfully",
      },
    });
  } catch (error) {
    next(error);
  }
};