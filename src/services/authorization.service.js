
import { getData } from "../config/dataStore.js";
import { ApiError } from "../utils/ApiError.js";

const normalizeId = (id) =>
  typeof id === "string" ? id.trim().toUpperCase() : "";

const VALID_ROLES = ["teen", "parent", "coach"];

// Resolve the caller from the supplied identity and role.
export const resolveCaller = async (callerId, role) => {
  if (
    callerId === undefined ||
    callerId === null ||
    typeof callerId !== "string" ||
    !callerId.trim()
  ) {
    throw new ApiError(
      400,
      "invalid_request",
      "caller_id is required"
    );
  }

  // Validate role independently.
  if (
    role === undefined ||
    role === null ||
    typeof role !== "string" ||
    !role.trim()
  ) {
    throw new ApiError(
      400,
      "invalid_request",
      "role is required"
    );
  }


   if (!VALID_ROLES.includes(role.trim())) {
    throw new ApiError(
      400,
      "invalid_request",
      "Invalid role. Allowed roles: teen, parent, coach"
    );
  }

  const normalizedId = normalizeId(callerId);

  const collectionByRole = {
    teen: "students",
    parent: "parents",
    coach: "coaches",
  };

  const idFieldByRole = {
    teen: "student_id",
    parent: "parent_id",
    coach: "coach_id",
  };

  const records = await getData(collectionByRole[role]);

  const caller = records.find(
    (record) =>
      normalizeId(record[idFieldByRole[role]]) === normalizedId
  );

  if (!caller) {
    throw new ApiError(
      403,
      "forbidden",
      "Caller identity does not match the supplied role"
    );
  }

  return {
    id: normalizedId,
    role,
    record: caller,
  };
};

// Verify whether the caller can access a particular student.
export const assertStudentAccess = async (caller, studentId) => {
  const normalizedStudentId = normalizeId(studentId);

  if (!normalizedStudentId) {
    throw new ApiError(
      400,
      "invalid_request",
      "student_id is required"
    );
  }

  const students = await getData("students");

  const student = students.find(
    (item) =>
      normalizeId(item.student_id) === normalizedStudentId
  );

  if (!student) {
    throw new ApiError(
      404,
      "not_found",
      "Student not found"
    );
  }

  let hasAccess = false;

  switch (caller.role) {
    case "teen":
      hasAccess = caller.id === normalizedStudentId;
      break;

    case "parent": {
      const parent = caller.record;

      hasAccess =
        parent.student_ids.some(
          (id) => normalizeId(id) === normalizedStudentId
        ) &&
        student.parent_ids.some(
          (id) => normalizeId(id) === caller.id
        );

      break;
    }

    case "coach": {
      const coach = caller.record;

      hasAccess =
        coach.student_ids.some(
          (id) => normalizeId(id) === normalizedStudentId
        ) &&
        normalizeId(student.coach_id) === caller.id;

      break;
    }
  }

  if (!hasAccess) {
    throw new ApiError(
      403,
      "forbidden",
      "You do not have access to this student's information"
    );
  }

  return student;
};

// Return all students accessible to the caller.
export const getAccessibleStudents = async (caller) => {
  const students = await getData("students");

  switch (caller.role) {
    case "teen":
      return students.filter(
        (student) =>
          normalizeId(student.student_id) === caller.id
      );

    case "parent":
      return students.filter(
        (student) =>
          caller.record.student_ids.some(
            (id) => normalizeId(id) === normalizeId(student.student_id)
          ) &&
          student.parent_ids.some(
            (id) => normalizeId(id) === caller.id
          )
      );

    case "coach":
      return students.filter(
        (student) =>
          caller.record.student_ids.some(
            (id) => normalizeId(id) === normalizeId(student.student_id)
          ) &&
          normalizeId(student.coach_id) === caller.id
      );

    default:
      return [];
  }
};
