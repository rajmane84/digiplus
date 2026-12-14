
import path from "node:path";
import { fileURLToPath } from "node:url";

import { readKpiFiles } from "./services/kpiStreamReader.js";
import { WorkerManager } from "./services/workerManager.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ORIGINAL_OUTPUT_DIR = path.resolve(
  __dirname,
  "../output/original"
);

const manager = new WorkerManager({
  workerCount: 4,
  outputDir: ORIGINAL_OUTPUT_DIR
});

let totalRows = 0;

try {
  await manager.start();

  // Original dataset only. Do NOT include kpi_late.csv.
  for await (const row of readKpiFiles(["kpi_5min.csv"])) {
    await manager.add(row);
    totalRows++;
  }

  const results = await manager.finish();

  const totalCleanRows = results.reduce(
    (sum, result) => sum + result.totalReadings,
    0
  );

  console.log("\nOriginal dataset processing completed!");
  console.log("Input rows:", totalRows);
  console.log("Deduplicated rows:", totalCleanRows);
  console.log("Duplicates removed:", totalRows - totalCleanRows);
  console.log("Output directory:", ORIGINAL_OUTPUT_DIR);
  console.log("\nWorker results:", results);

} catch (error) {
  console.error("Original dataset processing failed:", error);

  await manager.stop();
  process.exitCode = 1;
}
