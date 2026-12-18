
import assert from "node:assert/strict";
import fs from "node:fs/promises";

const BASE = "http://localhost:8000";
const DATA = new URL("../data/", import.meta.url);
let passed = 0;
let failed = 0;

async function call(method, url, body) {
  const response = await fetch(BASE + url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });

  return {
    status: response.status,
    body: await response.json(),
  };
}

async function tool(name, caller, role, args = {}) {
  return call("POST", `/tools/${name}`, {
    caller_id: caller,
    role,
    args,
  });
}

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log("PASS:", name);
  } catch (e) {
    failed++;
    console.log("FAIL:", name);
    console.log("     ", e.message);
  }
}

function ok(res, status = 200) {
  assert.equal(res.status, status, JSON.stringify(res.body));
  assert.equal(res.body.ok, true);
  assert.ok(res.body.data !== undefined);
  return res.body.data;
}

function err(res, code, status) {
  assert.equal(res.status, status, JSON.stringify(res.body));
  assert.equal(res.body.ok, false);
  assert.equal(res.body.error.code, code);
  assert.ok(res.body.error.message);
}

async function reset() {
  ok(await call("POST", "/tools/reset"));
}

async function main() {
  console.log("\n--- ALCOVIA API TESTS ---");

  // WARNING: reset clears runtime data and action history.
  if (!process.argv.includes("--reset")) {
    console.log("Run with: node tests/api.test.js --reset");
    process.exitCode = 1;
    return;
  }

  try {
    ok(await call("GET", "/tools"));
  } catch (e) {
    console.log("Server is not running. Start it using npm run dev.");
    process.exitCode = 1;
    return;
  }

  await reset();

  console.log("\n--- TOOL DISCOVERY ---");

  await test("GET /tools returns eight tools", async () => {
    const data = ok(await call("GET", "/tools"));
    assert.equal(data.tools.length, 8);
  });

  await test("Unknown tool is rejected", async () => {
    err(await tool("unknown_tool", "P001", "parent"), "invalid_request", 400);
  });

  console.log("\n--- AUTHORIZATION ---");

  await test("Missing caller_id", async () => {
    err(
      await call("POST", "/tools/list_students", {
        role: "parent",
        args: {},
      }),
      "invalid_request",
      400
    );
  });

  await test("Missing role", async () => {
    err(
      await call("POST", "/tools/list_students", {
        caller_id: "P001",
        args: {},
      }),
      "invalid_request",
      400
    );
  });

  await test("Empty caller_id", async () => {
    err(await tool("list_students", " ", "parent"), "invalid_request", 400);
  });

  await test("Invalid role", async () => {
    err(await tool("list_students", "P001", "admin"), "invalid_request", 400);
  });

  await test("Unknown caller", async () => {
    err(await tool("list_students", "P999", "parent"), "forbidden", 403);
  });

  await test("Wrong role for caller", async () => {
    err(await tool("list_students", "P001", "teen"), "forbidden", 403);
  });

  console.log("\n--- STUDENT TOOLS ---");

  await test("Parent can list students", async () => {
    const data = ok(await tool("list_students", "P001", "parent"));
    assert.ok(Array.isArray(data.students));
  });

  await test("Teen can list own student record", async () => {
    const data = ok(await tool("list_students", "ST001", "teen"));
    assert.ok(data.students.length > 0);
  });

  console.log("\n--- ROADMAP ---");

  await test("Teen can get own roadmap", async () => {
    const data = ok(
      await tool("get_roadmap", "ST001", "teen", {
        student_id: "ST001",
      })
    );
    assert.ok(data);
  });

  await test("Missing roadmap student_id", async () => {
    err(
      await tool("get_roadmap", "ST001", "teen", {}),
      "invalid_request",
      400
    );
  });

  await test("Unknown roadmap student", async () => {
    err(
      await tool("get_roadmap", "ST001", "teen", {
        student_id: "ST999",
      }),
      "not_found",
      404
    );
  });

  await test("Teen cannot access another student's roadmap", async () => {
    err(
      await tool("get_roadmap", "ST001", "teen", {
        student_id: "ST002",
      }),
      "forbidden",
      403
    );
  });

  await test("Student without roadmap returns not_found", async () => {
    err(
      await tool("get_roadmap", "ST015", "teen", {
        student_id: "ST015",
      }),
      "not_found",
      404
    );
  });

  console.log("\n--- SESSIONS ---");

  await test("Upcoming sessions return correct records", async () => {
    const data = ok(
      await tool("list_sessions", "ST001", "teen", {
        student_id: "ST001",
        status: "upcoming",
      })
    );

    const ids = data.sessions.map(x => x.session_id);
    assert.deepEqual(ids, ["S001", "S016"]);
  });

  await test("Missing session student_id", async () => {
    err(
      await tool("list_sessions", "ST001", "teen", {
        status: "upcoming",
      }),
      "invalid_request",
      400
    );
  });

  await test("Unknown session student", async () => {
    err(
      await tool("list_sessions", "ST001", "teen", {
        student_id: "ST999",
        status: "upcoming",
      }),
      "not_found",
      404
    );
  });

  console.log("\n--- PROGRESS ---");

  await test("Parent can access linked student's progress", async () => {
    const data = ok(
      await tool("get_progress", "P012", "parent", {
        student_id: "ST012",
        from: "2026-11-01",
        to: "2026-12-21",
      })
    );
    assert.ok(Array.isArray(data.logs));
  });

  await test("Missing progress student_id", async () => {
    err(
      await tool("get_progress", "P012", "parent", {
        from: "2026-11-01",
        to: "2026-12-21",
      }),
      "invalid_request",
      400
    );
  });

  await test("Unknown progress student", async () => {
    err(
      await tool("get_progress", "P012", "parent", {
        student_id: "ST999",
        from: "2026-11-01",
        to: "2026-12-21",
      }),
      "not_found",
      404
    );
  });

  await test("Invalid progress date range", async () => {
    err(
      await tool("get_progress", "P012", "parent", {
        student_id: "ST012",
        from: "2026-12-21",
        to: "2026-11-01",
      }),
      "invalid_request",
      400
    );
  });

  console.log("\n--- FAQ ---");

  await test("FAQ search returns results", async () => {
    const data = ok(
      await tool("search_faqs", "ST004", "teen", {
        query: "how long is a mentor session",
      })
    );
    assert.ok(data.results.length > 0);
    assert.equal(data.results[0].faq_id, "F004");
  });

  await test("Missing FAQ query", async () => {
    err(
      await tool("search_faqs", "ST004", "teen", {}),
      "invalid_request",
      400
    );
  });

  await test("Teen cannot see internal FAQs", async () => {
    const data = ok(
      await tool("search_faqs", "ST004", "teen", {
        query: "internal",
      })
    );
    assert.ok(
      data.results.every(x => x.audience !== "internal")
    );
  });

  console.log("\n--- RESCHEDULE ---");

  await test("Missing session_id", async () => {
    err(
      await tool("reschedule_session", "P014", "parent", {
        new_datetime: "2026-12-28T17:30:00+05:30",
      }),
      "invalid_request",
      400
    );
  });

  await test("Unknown session", async () => {
    err(
      await tool("reschedule_session", "P014", "parent", {
        session_id: "S999",
        new_datetime: "2026-12-28T17:30:00+05:30",
      }),
      "not_found",
      404
    );
  });

  await test("Invalid datetime", async () => {
    err(
      await tool("reschedule_session", "P014", "parent", {
        session_id: "S005",
        new_datetime: "tomorrow",
      }),
      "invalid_request",
      400
    );
  });

  await test("Datetime without timezone", async () => {
    err(
      await tool("reschedule_session", "P014", "parent", {
        session_id: "S005",
        new_datetime: "2026-12-28T17:30:00",
      }),
      "invalid_request",
      400
    );
  });

  await test("Past reschedule time rejected", async () => {
    err(
      await tool("reschedule_session", "P014", "parent", {
        session_id: "S005",
        new_datetime: "2026-12-20T10:00:00+05:30",
      }),
      "invalid_request",
      400
    );
  });

  await test("Unrelated parent cannot reschedule", async () => {
    err(
      await tool("reschedule_session", "P001", "parent", {
        session_id: "S005",
        new_datetime: "2026-12-28T17:30:00+05:30",
      }),
      "forbidden",
      403
    );
  });

  console.log("\n--- ESCALATION ---");

  await test("Missing escalation reason", async () => {
    err(
      await tool("escalate_to_coach", "P009", "parent", {
        student_id: "ST009",
        summary: "Please review this request.",
      }),
      "invalid_request",
      400
    );
  });

  await test("Unknown escalation student", async () => {
    err(
      await tool("escalate_to_coach", "P009", "parent", {
        student_id: "ST999",
        reason: "mentor_change",
        summary: "Please review this request.",
      }),
      "not_found",
      404
    );
  });

  await test("Unrelated parent cannot escalate", async () => {
    err(
      await tool("escalate_to_coach", "P001", "parent", {
        student_id: "ST009",
        reason: "mentor_change",
        summary: "Please review this request.",
      }),
      "forbidden",
      403
    );
  });

  console.log("\n--- FEEDBACK ---");

  await test("Missing feedback text", async () => {
    err(
      await tool("log_feedback", "ST010", "teen", {
        student_id: "ST010",
      }),
      "invalid_request",
      400
    );
  });

  await test("Unknown feedback student", async () => {
    err(
      await tool("log_feedback", "ST010", "teen", {
        student_id: "ST999",
        text: "Some feedback",
      }),
      "not_found",
      404
    );
  });

  await test("Teen cannot submit feedback for another student", async () => {
    err(
      await tool("log_feedback", "ST010", "teen", {
        student_id: "ST011",
        text: "Some feedback",
      }),
      "forbidden",
      403
    );
  });

  console.log("\n--- SUCCESSFUL ACTIONS ---");

  await test("Valid reschedule succeeds", async () => {
    const data = ok(
      await tool("reschedule_session", "P014", "parent", {
        session_id: "S005",
        new_datetime: "2026-12-28T17:30:00+05:30",
      })
    );
    assert.equal(data.session_id, "S005");
    assert.ok(!Object.hasOwn(data, "internal_note"));
  });

  await test("Valid escalation succeeds", async () => {
    const data = ok(
      await tool("escalate_to_coach", "P009", "parent", {
        student_id: "ST009",
        reason: "mentor_change",
        summary: "Requesting a mentor change.",
      })
    );
    assert.ok(data.task_id);
  });

  await test("Valid feedback succeeds", async () => {
    const data = ok(
      await tool("log_feedback", "ST010", "teen", {
        student_id: "ST010",
        text: "API test feedback.",
      })
    );
    assert.ok(data.feedback_id);
  });

  await test("Action log contains successful actions", async () => {
    const raw = await fs.readFile(
      new URL("actions_log.jsonl", DATA),
      "utf8"
    );
    const entries = raw.trim().split(/\r?\n/).filter(Boolean);
    assert.equal(entries.length, 3);
  });

  console.log("\n--- RESET ---");

  await test("Reset endpoint clears runtime actions", async () => {
    await reset();

    const raw = await fs.readFile(
      new URL("actions_log.jsonl", DATA),
      "utf8"
    );

    assert.equal(raw.trim(), "");

    const runtime = JSON.parse(
      await fs.readFile(
        new URL("runtime-state.json", DATA),
        "utf8"
      )
    );

    assert.deepEqual(runtime.tasks, []);
    assert.deepEqual(runtime.feedback, []);
    assert.deepEqual(runtime.sessionOverrides, {});
  });

  console.log("\n================================");
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${passed + failed}`);
  console.log("================================");

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error("Test runner error:", error);
  process.exitCode = 1;
});
