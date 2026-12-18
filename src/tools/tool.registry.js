
import { ApiError } from "../utils/ApiError.js";

import { listStudents } from "./student.tools.js";
import { getRoadmap } from "./roadmap.tools.js";
import { listSessions } from "./session.tools.js";
import { getProgress } from "./progress.tools.js";
import { searchFaqs } from "./faq.tools.js";

import {
  rescheduleSession,
  escalateToCoach,
  logFeedback,
} from "./action.tools.js";

// ---------------------------------------------
// TOOL DEFINITIONS
// ---------------------------------------------

const toolRegistry = {
  list_students: {
    description:
      "Lists students that the authenticated caller is authorized to access. Parents see their children, teens see themselves, and coaches see their assigned students. An optional name can filter the results.",

    inputSchema: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "Optional student name to filter by.",
        },
      },
      additionalProperties: false,
    },

    handler: listStudents,
  },

  get_roadmap: {
    description:
      "Retrieves a student's personal roadmap, including goals, milestones, their statuses, and due dates. The caller must be authorized to access that student.",

    inputSchema: {
      type: "object",
      properties: {
        student_id: {
          type: "string",
          description: "Unique ID of the student.",
        },
      },
      required: ["student_id"],
      additionalProperties: false,
    },

    handler: getRoadmap,
  },

  list_sessions: {
    description:
      "Lists a student's mentor sessions. Results are sorted by start time, earliest first. Upcoming returns future scheduled sessions; past returns completed or past sessions, excluding cancelled sessions.",

    inputSchema: {
      type: "object",
      properties: {
        student_id: {
          type: "string",
          description: "Unique ID of the student.",
        },
        status: {
          type: "string",
          enum: ["upcoming", "past"],
          description: "Optional session time filter.",
        },
      },
      required: ["student_id"],
      additionalProperties: false,
    },

    handler: listSessions,
  },

  get_progress: {
    description:
      "Retrieves a student's progress log entries. Optional from and to dates filter results inclusively. Results are sorted by date, earliest first.",

    inputSchema: {
      type: "object",
      properties: {
        student_id: {
          type: "string",
          description: "Unique ID of the student.",
        },
        from: {
          type: "string",
          format: "date",
          description: "Optional inclusive start date (YYYY-MM-DD).",
        },
        to: {
          type: "string",
          format: "date",
          description: "Optional inclusive end date (YYYY-MM-DD).",
        },
      },
      required: ["student_id"],
      additionalProperties: false,
    },

    handler: getProgress,
  },

  search_faqs: {
    description:
      "Searches frequently asked questions using natural-language keywords. Internal FAQs are visible only to coaches; teens and parents receive public FAQs only.",

    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Question or keywords to search for.",
        },
      },
      required: ["query"],
      additionalProperties: false,
    },

    handler: searchFaqs,
  },

  reschedule_session: {
    description:
      "Reschedules an existing scheduled session to a new ISO datetime with timezone. Requires authorization for the student, at least 12 hours' notice, and compliance with the monthly reschedule limit.",

    inputSchema: {
      type: "object",
      properties: {
        session_id: {
          type: "string",
          description: "Unique ID of the session to reschedule.",
        },
        new_datetime: {
          type: "string",
          format: "date-time",
          description:
            "New session datetime in ISO 8601 format with timezone.",
        },
      },
      required: ["session_id", "new_datetime"],
      additionalProperties: false,
    },

    handler: rescheduleSession,
  },

  escalate_to_coach: {
    description:
      "Creates an escalation task for the student's assigned coach. Use this when a concern or request needs coach attention. The task is persisted for later handling.",

    inputSchema: {
      type: "object",
      properties: {
        student_id: {
          type: "string",
          description: "Unique ID of the student.",
        },
        reason: {
          type: "string",
          description: "Short reason for escalation.",
        },
        summary: {
          type: "string",
          description: "Detailed explanation of the concern or request.",
        },
      },
      required: ["student_id", "reason", "summary"],
      additionalProperties: false,
    },

    handler: escalateToCoach,
  },

  log_feedback: {
    description:
      "Records feedback or a complaint submitted by an authorized student, parent, or coach about a student. The feedback is persisted for later review.",

    inputSchema: {
      type: "object",
      properties: {
        student_id: {
          type: "string",
          description: "Unique ID of the student.",
        },
        text: {
          type: "string",
          description: "Feedback or complaint text.",
        },
      },
      required: ["student_id", "text"],
      additionalProperties: false,
    },

    handler: logFeedback,
  },
};

// ---------------------------------------------
// EXECUTE TOOL
// ---------------------------------------------

export const executeRegisteredTool = async (
  toolName,
  caller,
  args = {}
) => {
  const tool = toolRegistry[toolName];

  if (!tool) {
    throw new ApiError(
      400,
      "invalid_request",
      `Unknown tool: ${toolName}`
    );
  }

  if (
    !args ||
    typeof args !== "object" ||
    Array.isArray(args)
  ) {
    throw new ApiError(
      400,
      "invalid_request",
      "args must be a JSON object"
    );
  }

  return tool.handler(caller, args);
};

// ---------------------------------------------
// LIST AVAILABLE TOOLS
// ---------------------------------------------

export const getToolDefinitions = () => {
  return Object.entries(toolRegistry).map(
    ([name, tool]) => ({
      name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    })
  );
};
