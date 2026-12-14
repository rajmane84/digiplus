
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PROCESSED_DIR = path.resolve(
  __dirname,
  "../../output/processed"
);

const OUTPUT_DIR = path.resolve(__dirname, "../../output");

const WORKER_COUNT = 4;
const INTERVAL_MS = 5 * 60 * 1000;

const MIN_BASELINE_ACTIVE_INTERVALS = 12;
const MIN_DAY2_AVAILABLE_INTERVALS = 12;
const MIN_BASELINE_ACTIVITY_RATIO = 0.20;
const MIN_DAY2_ZERO_TRAFFIC_RATIO = 0.90;

async function* readProcessedRows(filePath) {
  const input = readline.createInterface({
    input: fs.createReadStream(filePath),
    crlfDelay: Infinity
  });

  for await (const line of input) {
    if (line.trim()) {
      yield JSON.parse(line);
    }
  }
}

function getWorkerFiles() {
  return Array.from(
    { length: WORKER_COUNT },
    (_, index) =>
      path.join(PROCESSED_DIR, `worker-${index}.jsonl`)
  );
}

export async function detectSleepingCells() {
  const files = getWorkerFiles();

  // Verify that all processed files exist.
  for (const file of files) {
    if (!fs.existsSync(file)) {
      throw new Error(`Processed file missing: ${file}`);
    }
  }

  // First pass: find the dataset's starting timestamp.
  let minTimestamp = Infinity;
  let maxTimestamp = -Infinity;

  for (const file of files) {
    for await (const row of readProcessedRows(file)) {
      const timestamp = Date.parse(row.ts);

      if (!Number.isFinite(timestamp)) {
        throw new Error(`Invalid timestamp: ${row.ts}`);
      }

      minTimestamp = Math.min(minTimestamp, timestamp);
      maxTimestamp = Math.max(maxTimestamp, timestamp);
    }
  }

  if (!Number.isFinite(minTimestamp)) {
    throw new Error("No processed KPI readings found");
  }

  const day1Start = minTimestamp;
  const day2Start = day1Start + 24 * 60 * 60 * 1000;
  const day2End = day1Start + 48 * 60 * 60 * 1000;

  const cellStats = new Map();

  // Second pass: aggregate day 1 and day 2 statistics.
  for (const file of files) {
    for await (const row of readProcessedRows(file)) {
      const timestamp = Date.parse(row.ts);
      const available = Number(row.avail_sec) > 0;
      const traffic = Number(row.traffic_bytes);

      if (!available || !Number.isFinite(traffic)) {
        continue;
      }

      let period;

      if (timestamp >= day1Start && timestamp < day2Start) {
        period = "day1";
      } else if (timestamp >= day2Start && timestamp < day2End) {
        period = "day2";
      } else {
        continue;
      }

      if (!cellStats.has(row.cell_id)) {
        cellStats.set(row.cell_id, {
          day1: {
            availableIntervals: 0,
            activeIntervals: 0,
            totalTrafficBytes: 0
          },
          day2: {
            availableIntervals: 0,
            zeroTrafficIntervals: 0,
            totalTrafficBytes: 0
          }
        });
      }

      const stats = cellStats.get(row.cell_id)[period];

      stats.availableIntervals++;
      stats.totalTrafficBytes += traffic;

      if (period === "day1" && traffic > 0) {
        stats.activeIntervals++;
      }

      if (period === "day2" && traffic === 0) {
        stats.zeroTrafficIntervals++;
      }
    }
  }

  const suspects = [];

  for (const [cellId, stats] of cellStats) {
    const day1 = stats.day1;
    const day2 = stats.day2;

    if (
      day1.availableIntervals === 0 ||
      day2.availableIntervals < MIN_DAY2_AVAILABLE_INTERVALS
    ) {
      continue;
    }

    const baselineActivityRatio =
      day1.activeIntervals / day1.availableIntervals;

    const day2ZeroTrafficRatio =
      day2.zeroTrafficIntervals / day2.availableIntervals;

    if (
      day1.activeIntervals >= MIN_BASELINE_ACTIVE_INTERVALS &&
      baselineActivityRatio >= MIN_BASELINE_ACTIVITY_RATIO &&
      day2ZeroTrafficRatio >= MIN_DAY2_ZERO_TRAFFIC_RATIO
    ) {
      suspects.push({
        cellId,
        evidence: {
          day1AvailableIntervals: day1.availableIntervals,
          day1ActiveIntervals: day1.activeIntervals,
          day1ActivityRatio: Number(
            baselineActivityRatio.toFixed(3)
          ),
          day1TotalTrafficGB: Number(
            (day1.totalTrafficBytes / 1_000_000_000).toFixed(3)
          ),
          day2AvailableIntervals: day2.availableIntervals,
          day2ZeroTrafficIntervals: day2.zeroTrafficIntervals,
          day2ZeroTrafficRatio: Number(
            day2ZeroTrafficRatio.toFixed(3)
          ),
          day2TotalTrafficGB: Number(
            (day2.totalTrafficBytes / 1_000_000_000).toFixed(3)
          )
        }
      });
    }
  }

  const result = {
    handover_ref: "NOC-3356",
    method: {
      baseline: "First 24 hours of the dataset",
      comparison: "Second 24 hours of the dataset",
      minimumBaselineActiveIntervals:
        MIN_BASELINE_ACTIVE_INTERVALS,
      minimumBaselineActivityRatio:
        MIN_BASELINE_ACTIVITY_RATIO,
      minimumDay2AvailableIntervals:
        MIN_DAY2_AVAILABLE_INTERVALS,
      minimumDay2ZeroTrafficRatio:
        MIN_DAY2_ZERO_TRAFFIC_RATIO
    },
    suspects
  };

  await fs.promises.writeFile(
    path.join(OUTPUT_DIR, "sleeping-cells.json"),
    JSON.stringify(result, null, 2)
  );

  return result;
}
