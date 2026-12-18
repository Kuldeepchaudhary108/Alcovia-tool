
import { getAccessibleStudents } from "../services/authorization.service.js";
import { ApiError } from "../utils/ApiError.js";

export const listStudents = async (caller, args = {}) => {
  const { name } = args;

  if (
    name !== undefined &&
    (typeof name !== "string" || !name.trim())
  ) {
    throw new ApiError(
      400,
      "invalid_request",
      "name must be a non-empty string"
    );
  }

  const students = await getAccessibleStudents(caller);

  let filteredStudents = students;

  if (name) {
    const searchName = name.trim().toLowerCase();

    filteredStudents = students.filter((student) =>
      student.name.trim().toLowerCase().includes(searchName)
    );
  }

  return {
    students: filteredStudents.map((student) => ({
      student_id: student.student_id,
      name: student.name.trim(),
      grade: student.grade,
      coach_id: student.coach_id,
      status: student.status,
    })),
  };
};
