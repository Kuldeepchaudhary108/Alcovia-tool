
import { getData } from "../config/dataStore.js";
import { assertStudentAccess } from "../services/authorization.service.js";
import { ApiError } from "../utils/ApiError.js";

export const getRoadmap = async (caller, args = {}) => {
  const { student_id } = args;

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

  const student = await assertStudentAccess(caller, student_id);

  const roadmaps = await getData("roadmaps");

  const roadmap = roadmaps.find(
    (item) =>
      item.student_id.trim().toUpperCase() ===
      student.student_id.trim().toUpperCase()
  );

  if (!roadmap) {
    throw new ApiError(
      404,
      "not_found",
      "No roadmap found for this student"
    );
  }

  return roadmap;
};
