
import { calculateKpis } from "./services/kpiCalculator.js";

try {
  const result = await calculateKpis();

  console.log("\nKPI calculation completed!");
  console.log("\nSummary:");
  console.log(result.summary);

  console.log("\nFirst 5 incidents:");
  console.log(result.incidents.slice(0, 5));
} catch (error) {
  console.error("KPI calculation failed:", error);
  process.exitCode = 1;
}
