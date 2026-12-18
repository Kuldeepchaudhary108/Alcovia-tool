
import {
  getData,
  getRuntimeState,
  mergeSessionOverrides,
} from "../config/dataStore.js";

import { assertStudentAccess } from "../services/authorization.service.js";
import { ApiError } from "../utils/ApiError.js";

const normalizeId = (id) =>
  typeof id === "string" ? id.trim().toUpperCase() : "";

export const listSessions = async (caller, args = {}) => {
  const { student_id, status } = args;

  if (
    typeof student_id !== "string" ||
    !student_id.trim()
  ) {
    throw new ApiError(
      400,
      "invalid_request",
      "student_id is required"
    );
  }

  if (
    status !== undefined &&
    !["upcoming", "past"].includes(status)
  ) {
    throw new ApiError(
      400,
      "invalid_request",
      "status must be either upcoming or past"
    );
  }

  const student = await assertStudentAccess(caller, student_id);

  const [originalSessions, runtime, meta] = await Promise.all([
    getData("sessions"),
    getRuntimeState(),
    getData("meta"),
  ]);

  const sessions = mergeSessionOverrides(
    originalSessions,
    runtime.sessionOverrides || {}
  );

  const now = new Date(meta.now);

  if (Number.isNaN(now.getTime())) {
    throw new Error("Invalid application time in meta.json");
  }

  let studentSessions = sessions.filter(
    (session) =>
      normalizeId(session.student_id) ===
      normalizeId(student.student_id)
  );

  if (status === "upcoming") {
    studentSessions = studentSessions.filter(
      (session) =>
        session.status === "scheduled" &&
        new Date(session.start) >= now
    );
  }

  if (status === "past") {
    studentSessions = studentSessions.filter(
      (session) =>
        session.status !== "cancelled" &&
        (
          session.status === "completed" ||
          new Date(session.start) < now
        )
    );
  }

  studentSessions.sort(
    (a, b) =>
      new Date(a.start).getTime() -
      new Date(b.start).getTime()
  );

  return {
    sessions: studentSessions.map((session) => ({
      session_id: session.session_id,
      student_id: session.student_id,
      type: session.type,
      mentor_name: session.mentor_name,
      start: session.start,
      duration_min: session.duration_min,
      status: session.status,
      summary: session.summary_for_family || null,
    })),
  };
};
