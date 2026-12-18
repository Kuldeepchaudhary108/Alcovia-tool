import { randomUUID } from "node:crypto";

import {
  getData,
  getRuntimeState,
  mergeSessionOverrides,
  updateRuntimeState,
  appendActionLog,
} from "../config/dataStore.js";

import { assertStudentAccess } from "../services/authorization.service.js";

import { ApiError } from "../utils/ApiError.js";

const normalizeId = (id) =>
  typeof id === "string" ? id.trim().toUpperCase() : "";

const isValidDateTime = (value) => {
  if (typeof value !== "string") return false;

  // Require an ISO datetime with an explicit timezone.
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(
      value,
    )
  ) {
    return false;
  }

  return !Number.isNaN(new Date(value).getTime());
};

// ---------------------------------------------
// RESCHEDULE SESSION
// ---------------------------------------------

export const rescheduleSession = async (caller, args = {}) => {
  const { session_id, new_datetime } = args;

  if (typeof session_id !== "string" || !session_id.trim()) {
    throw new ApiError(400, "invalid_request", "session_id is required");
  }

  if (!isValidDateTime(new_datetime)) {
    throw new ApiError(
      400,
      "invalid_request",
      "new_datetime must be a valid ISO datetime with timezone",
    );
  }

  const [originalSessions, runtime, meta] = await Promise.all([
    getData("sessions"),
    getRuntimeState(),
    getData("meta"),
  ]);

  const sessions = mergeSessionOverrides(
    originalSessions,
    runtime.sessionOverrides || {},
  );

  const session = sessions.find(
    (item) => normalizeId(item.session_id) === normalizeId(session_id),
  );

  if (!session) {
    throw new ApiError(404, "not_found", "Session not found");
  }

  const student = await assertStudentAccess(caller, session.student_id);

  if (session.status !== "scheduled") {
    throw new ApiError(
      400,
      "invalid_request",
      "Only scheduled sessions can be rescheduled",
    );
  }

  const now = new Date(meta.now);
  const currentStart = new Date(session.start);
  const requestedStart = new Date(new_datetime);

  if (Number.isNaN(now.getTime()) || Number.isNaN(currentStart.getTime())) {
    throw new Error("Invalid session or application date");
  }

  // The FAQ's latest published policy requires 12 hours' notice.
  const noticeHours =
    (currentStart.getTime() - now.getTime()) / (1000 * 60 * 60);

  if (noticeHours < 12) {
    throw new ApiError(
      400,
      "invalid_request",
      "Rescheduling requires at least 12 hours' notice",
    );
  }

  if (requestedStart <= now) {
    throw new ApiError(
      400,
      "invalid_request",
      "New session time must be in the future",
    );
  }

  // Prevent two scheduled sessions for the same student
  // from starting at exactly the same time.
  const conflictingSession = sessions.find(
    (item) =>
      normalizeId(item.student_id) === normalizeId(student.student_id) &&
      normalizeId(item.session_id) !== normalizeId(session_id) &&
      item.status === "scheduled" &&
      new Date(item.start).getTime() === requestedStart.getTime(),
  );

  if (conflictingSession) {
    throw new ApiError(
      400,
      "invalid_request",
      "The student already has a session at that time",
    );
  }

  // Count successful reschedules for this student
  // during the application-current calendar month.
  const currentMonth = meta.now.slice(0, 7);

  const history = runtime.rescheduleHistory || [];

  const monthlyCount = history.filter(
    (item) =>
      normalizeId(item.student_id) === normalizeId(student.student_id) &&
      item.month === currentMonth,
  ).length;

  if (monthlyCount >= 3) {
    throw new ApiError(
      400,
      "invalid_request",
      "The student has reached the monthly reschedule limit",
    );
  }

  const updatedSession = {
    ...session,
    start: new_datetime,
  };

  const historyEntry = {
    session_id: session.session_id,
    student_id: student.student_id,
    month: currentMonth,
    old_datetime: session.start,
    new_datetime,
  };

  await updateRuntimeState((state) => {
    state.sessionOverrides ||= {};
    state.rescheduleHistory ||= [];

    state.sessionOverrides[session.session_id] = {
      ...(state.sessionOverrides[session.session_id] || {}),
      start: new_datetime,
    };

    state.rescheduleHistory.push(historyEntry);

    return state;
  });

  await appendActionLog({
    action: "reschedule_session",
    caller_id: caller.id,
    role: caller.role,
    session_id: session.session_id,
    student_id: student.student_id,
    old_datetime: session.start,
    new_datetime,
  });

  return {
    session_id: updatedSession.session_id,
    student_id: updatedSession.student_id,
    type: updatedSession.type,
    mentor_name: updatedSession.mentor_name,
    start: updatedSession.start,
    duration_min: updatedSession.duration_min,
    status: updatedSession.status,
    summary: updatedSession.summary_for_family || null,
  };
};

// ---------------------------------------------
// ESCALATE TO COACH
// ---------------------------------------------

export const escalateToCoach = async (caller, args = {}) => {
  const { student_id, reason, summary } = args;

  if (typeof student_id !== "string" || !student_id.trim()) {
    throw new ApiError(400, "invalid_request", "student_id is required");
  }

  if (typeof reason !== "string" || !reason.trim()) {
    throw new ApiError(400, "invalid_request", "reason is required");
  }

  if (typeof summary !== "string" || !summary.trim()) {
    throw new ApiError(400, "invalid_request", "summary is required");
  }

  if (reason.length > 100 || summary.length > 2000) {
    throw new ApiError(
      400,
      "invalid_request",
      "reason or summary exceeds the allowed length",
    );
  }

  const student = await assertStudentAccess(caller, student_id);

  const task = {
    task_id: `T-${randomUUID()}`,
    student_id: student.student_id,
    coach_id: student.coach_id,
    reason: reason.trim(),
    summary: summary.trim(),
    created_by: caller.id,
    created_at: new Date().toISOString(),
    status: "open",
  };

  await updateRuntimeState((state) => {
    state.tasks ||= [];
    state.tasks.push(task);

    return state;
  });

  await appendActionLog({
    action: "escalate_to_coach",
    caller_id: caller.id,
    role: caller.role,
    task_id: task.task_id,
    student_id: student.student_id,
    coach_id: student.coach_id,
    reason: task.reason,
  });

  return {
    task_id: task.task_id,
    student_id: task.student_id,
    coach_id: task.coach_id,
    reason: task.reason,
    status: task.status,
  };
};

// ---------------------------------------------
// LOG FEEDBACK
// ---------------------------------------------

export const logFeedback = async (caller, args = {}) => {
  const { student_id, text } = args;

  if (typeof student_id !== "string" || !student_id.trim()) {
    throw new ApiError(400, "invalid_request", "student_id is required");
  }

  if (typeof text !== "string" || !text.trim()) {
    throw new ApiError(400, "invalid_request", "Feedback text is required");
  }

  if (text.trim().length > 5000) {
    throw new ApiError(
      400,
      "invalid_request",
      "Feedback cannot exceed 5000 characters",
    );
  }

  const student = await assertStudentAccess(caller, student_id);

  const feedback = {
    feedback_id: `FB-${randomUUID()}`,
    student_id: student.student_id,
    text: text.trim(),
    submitted_by: caller.id,
    submitted_at: new Date().toISOString(),
  };

  await updateRuntimeState((state) => {
    state.feedback ||= [];
    state.feedback.push(feedback);

    return state;
  });

  await appendActionLog({
    action: "log_feedback",
    caller_id: caller.id,
    role: caller.role,
    feedback_id: feedback.feedback_id,
    student_id: student.student_id,
  });

  return {
    feedback_id: feedback.feedback_id,
    student_id: feedback.student_id,
  };
};
