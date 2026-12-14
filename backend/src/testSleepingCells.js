
import { detectSleepingCells } from "./services/sleepingCellDetector.js";

try {
  const result = await detectSleepingCells();

  console.log("Sleeping-cell detection completed!");
  console.log("Suspect count:", result.suspects.length);

  console.log("\nSuspects:");
  console.log(JSON.stringify(result.suspects, null, 2));
} catch (error) {
  console.error("Sleeping-cell detection failed:", error);
  process.exitCode = 1;
}
