
import { calculateKpis } from "./services/kpiCalculator.js";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ORIGINAL_DIR = path.resolve(__dirname, "../output/original");

try {
  const result = await calculateKpis({
    inputDir: ORIGINAL_DIR,
    resultDir: ORIGINAL_DIR,
    incidentThreshold: 2
  });

  console.log("\nORIGINAL DATASET RESULTS");
  console.log("========================");
  console.log("A1 - Clean readings:", result.summary.processedRows);
  console.log("A2 - Total traffic (GB):", result.summary.totalTrafficGB);
  console.log("A3 - Unplanned incidents:", result.summary.unplannedIncidents);
  console.log("A4 - Mean PRB (%):", result.summary.meanPrbPercent);

  console.log("\nIncident breakdown:");
  console.log("Total:", result.summary.totalIncidents);
  console.log("Planned:", result.summary.plannedIncidents);
  console.log("Unplanned:", result.summary.unplannedIncidents);

} catch (error) {
  console.error("KPI calculation failed:", error);
  process.exitCode = 1;
}
