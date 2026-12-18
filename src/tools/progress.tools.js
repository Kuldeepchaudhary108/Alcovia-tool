
import { getData } from "../config/dataStore.js";
import { assertStudentAccess } from "../services/authorization.service.js";
import { ApiError } from "../utils/ApiError.js";

const normalizeId = (id) =>
  typeof id === "string" ? id.trim().toUpperCase() : "";

const isValidDate = (value) => {
  if (typeof value !== "string") return false;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
};

export const getProgress = async (caller, args = {}) => {
  const { student_id, from, to } = args;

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

  if (from !== undefined && !isValidDate(from)) {
    throw new ApiError(
      400,
      "invalid_request",
      "from must be a valid YYYY-MM-DD date"
    );
  }

  if (to !== undefined && !isValidDate(to)) {
    throw new ApiError(
      400,
      "invalid_request",
      "to must be a valid YYYY-MM-DD date"
    );
  }

  if (from && to && from > to) {
    throw new ApiError(
      400,
      "invalid_request",
      "from cannot be later than to"
    );
  }

  const student = await assertStudentAccess(caller, student_id);

  const progressLogs = await getData("progressLogs");

  let entries = progressLogs.filter(
    (entry) =>
      normalizeId(entry.student_id) ===
      normalizeId(student.student_id)
  );

  if (from) {
    entries = entries.filter((entry) => entry.date >= from);
  }

  if (to) {
    entries = entries.filter((entry) => entry.date <= to);
  }

  entries.sort((a, b) => a.date.localeCompare(b.date));

  return {
  
  logs: entries.map((entry) => ({
    log_id: entry.log_id,
    student_id: student.student_id,
    date: entry.date,
    text: entry.text,
  })),
  };
};
