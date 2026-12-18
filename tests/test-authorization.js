
import {
  resolveCaller,
  assertStudentAccess,
  getAccessibleStudents,
} from "./services/authorization.service.js";

const test = async (description, callback) => {
  try {
    await callback();
    console.log(`PASS: ${description}`);
  } catch (error) {
    console.log(`FAIL: ${description}`);
    console.log(error.message);
  }
};

await test("Parent can access both children", async () => {
  const caller = await resolveCaller("P004", "parent");
  const students = await getAccessibleStudents(caller);

  console.log(
    "Accessible students:",
    students.map((student) => student.student_id)
  );

  if (students.length !== 2) {
    throw new Error("Expected two accessible students");
  }
});

await test("Parent cannot access another parent's child", async () => {
  const caller = await resolveCaller("P004", "parent");

  try {
    await assertStudentAccess(caller, "ST001");
    throw new Error("Unauthorized access was allowed");
  } catch (error) {
    if (error.code !== "forbidden") throw error;
  }
});

await test("Teen can access their own information", async () => {
  const caller = await resolveCaller("ST001", "teen");

  await assertStudentAccess(caller, "ST001");
});

await test("Teen cannot access another teen's information", async () => {
  const caller = await resolveCaller("ST001", "teen");

  try {
    await assertStudentAccess(caller, "ST002");
    throw new Error("Unauthorized access was allowed");
  } catch (error) {
    if (error.code !== "forbidden") throw error;
  }
});

await test("Coach can access an assigned student", async () => {
  const caller = await resolveCaller("C01", "coach");

  await assertStudentAccess(caller, "ST001");
});

await test("Coach cannot access another coach's student", async () => {
  const caller = await resolveCaller("C01", "coach");

  try {
    await assertStudentAccess(caller, "ST003");
    throw new Error("Unauthorized access was allowed");
  } catch (error) {
    if (error.code !== "forbidden") throw error;
  }
});

await test("Invalid caller is rejected", async () => {
  try {
    await resolveCaller("P999", "parent");
    throw new Error("Invalid caller was accepted");
  } catch (error) {
    if (error.code !== "forbidden") throw error;
  }
});
