
import { detectSleepingCells } from "./services/sleepingCellDetector.js";

try {
  const result = await detectSleepingCells();

  console.log("\nSleeping-cell detection completed!");
  console.log("Suspect count:", result.totalSuspects);
  console.log("Suspects:");
  console.log(JSON.stringify(result.suspects, null, 2));

} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
