
import {
  initializeDataStore,
  getData,
  getRuntimeState,
  getAllData,
} from "../src/config/dataStore.js";

try {
  await initializeDataStore();

  const students = await getData("students");
  const meta = await getData("meta");
  const runtime = await getRuntimeState();

  console.log("Data store initialized successfully");
  console.log("Students dataset:", students);
  console.log("Application time:", meta.now);
  console.log("Runtime state:", runtime);

  const allData = await getAllData();

  console.log(
    "Loaded datasets:",
    Object.keys(allData)
  );
} catch (error) {
  console.error("Data store error:", error.message);
}
