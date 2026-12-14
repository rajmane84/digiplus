
import path from "node:path";
import { fileURLToPath } from "node:url";
import { calculateKpis } from "./services/kpiCalculator.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OUTPUT_DIR = path.resolve(__dirname, "../output");

try {
  const result = await calculateKpis({
    inputDir: OUTPUT_DIR,
    resultDir: OUTPUT_DIR,
    incidentThreshold: 3
  });

  console.log("\nCOMBINED DATASET RESULTS");
  console.log("========================");
  console.log("A6 - Total traffic (GB):", result.summary.totalTrafficGB);
  console.log("A7 - Unplanned incidents:", result.summary.unplannedIncidents);
  console.log("Total incidents:", result.summary.totalIncidents);
  console.log("Planned incidents:", result.summary.plannedIncidents);
  console.log("Processed readings:", result.summary.processedRows);
  console.log("Mean PRB (%):", result.summary.meanPrbPercent);

} catch (error) {
  console.error("Combined KPI calculation failed:", error);
  process.exitCode = 1;
}
