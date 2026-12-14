
import { readKpiFiles } from "./services/kpiStreamReader.js";
import { WorkerManager } from "./services/workerManager.js";

const manager = new WorkerManager();

let totalRows = 0;

try {
  await manager.start();

  for await (const row of readKpiFiles()) {
    await manager.add(row);
    totalRows++;
  }

  const results = await manager.finish();

  const totalCleanRows = results.reduce(
    (sum, result) => sum + result.totalReadings,
    0
  );

  console.log("\nProcessing completed!");
  console.log("Input rows:", totalRows);
  console.log("Deduplicated rows:", totalCleanRows);
  console.log("Duplicates removed:", totalRows - totalCleanRows);
  console.log("\nWorker results:", results);
} catch (error) {
  console.error("Pipeline failed:", error);

  await manager.stop();
  process.exitCode = 1;
}
