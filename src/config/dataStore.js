import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, "../../data");

const DATA_FILES = {
  students: "students.json",
  parents: "parents.json",
  coaches: "coaches.json",
  roadmaps: "roadmaps.json",
  sessions: "sessions.json",
  progressLogs: "progress_logs.json",
  faqs: "faqs.json",
  meta: "meta.json",
  sampleCalls: "sample_calls.json",
};

const RUNTIME_FILE = path.join(DATA_DIR, "runtime-state.json");
const ACTIONS_FILE = path.join(DATA_DIR, "actions_log.jsonl");

const DEFAULT_RUNTIME_STATE = {
  sessionOverrides: {},
  tasks: [],
  feedback: [],
};

// Read a JSON file
export const readJsonFile = async (filePath) => {
  try {
    const content = await fs.readFile(filePath, "utf-8");
    return JSON.parse(content);
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(`Required data file not found: ${filePath}`);
    }

    if (error instanceof SyntaxError) {
      throw new Error(`Invalid JSON in file: ${filePath}`);
    }

    throw error;
  }
};

// Write JSON safely using a temporary file
const writeJsonFile = async (filePath, data) => {
  const tempPath = `${filePath}.tmp`;

  await fs.writeFile(tempPath, JSON.stringify(data, null, 2), "utf-8");

  await fs.rename(tempPath, filePath);
};

// Initialize runtime files if they don't exist
export const initializeDataStore = async () => {
  await fs.mkdir(DATA_DIR, { recursive: true });

  try {
    await fs.access(RUNTIME_FILE);
  } catch {
    await writeJsonFile(RUNTIME_FILE, DEFAULT_RUNTIME_STATE);
  }

  try {
    await fs.access(ACTIONS_FILE);
  } catch {
    await fs.writeFile(ACTIONS_FILE, "", "utf-8");
  }
};

// Read one original dataset
export const getData = async (key) => {
  const fileName = DATA_FILES[key];

  if (!fileName) {
    throw new Error(`Unknown dataset: ${key}`);
  }

  return readJsonFile(path.join(DATA_DIR, fileName));
};

// Read all original datasets
export const getAllData = async () => {
  const entries = await Promise.all(
    Object.keys(DATA_FILES).map(async (key) => [key, await getData(key)]),
  );

  return Object.fromEntries(entries);
};

// Read runtime state
export const getRuntimeState = async () => {
  try {
    return await readJsonFile(RUNTIME_FILE);
  } catch (error) {
    if (error.code === "ENOENT") {
      await initializeDataStore();
      return { ...DEFAULT_RUNTIME_STATE };
    }

    throw error;
  }
};

// Serialize runtime writes to avoid overlapping updates
let writeQueue = Promise.resolve();

export const updateRuntimeState = (updater) => {
  const operation = writeQueue.then(async () => {
    const currentState = await getRuntimeState();

    const updatedState = await updater(structuredClone(currentState));

    await writeJsonFile(RUNTIME_FILE, updatedState);

    return updatedState;
  });

  writeQueue = operation.catch(() => {});

  return operation;
};

// Merge updated sessions with the original session dataset
export const mergeSessionOverrides = (originalSessions, sessionOverrides) => {
  if (!Array.isArray(originalSessions)) {
    throw new Error("Sessions dataset must be an array");
  }

  return originalSessions.map((session) => ({
    ...session,
    ...(sessionOverrides[session.session_id] || {}),
  }));
};

// Append successful actions to the action log
export const appendActionLog = async (action) => {
  await initializeDataStore();

  const logEntry = {
    ...action,
    logged_at: new Date().toISOString(),
  };

  await fs.appendFile(ACTIONS_FILE, `${JSON.stringify(logEntry)}\n`, "utf-8");

  return logEntry;
};

// Reset all runtime changes
export const resetDataStore = async () => {
  await writeQueue;

  await writeJsonFile(RUNTIME_FILE, structuredClone(DEFAULT_RUNTIME_STATE));

  await fs.writeFile(ACTIONS_FILE, "", "utf-8");

  return {
    message: "Dataset restored to original state",
  };
};
