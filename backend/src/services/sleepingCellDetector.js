
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OUTPUT_DIR = path.resolve(__dirname, "../../output");
const ORIGINAL_DIR = path.join(OUTPUT_DIR, "original");
const PROCESSED_DIR = path.join(ORIGINAL_DIR, "processed");

const WORKER_COUNT = 4;
const INTERVAL_MS = 5 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const MIN_BASELINE_ACTIVE_SLOTS = 12;
const MIN_MATCHED_SLOTS = 12;
const MIN_ZERO_TRAFFIC_RATIO = 0.80;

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

  for (const file of files) {
    if (!fs.existsSync(file)) {
      throw new Error(`Processed file missing: ${file}`);
    }
  }

  // Pass 1: Find dataset start and end.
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
    throw new Error("No processed readings found");
  }

  const day1Start = minTimestamp;
  const day2Start = day1Start + DAY_MS;

  console.log("Dataset starts:", new Date(minTimestamp).toISOString());
  console.log("Dataset ends:", new Date(maxTimestamp).toISOString());

  const cellStats = new Map();

  // Pass 2: Store matching Day 1 and Day 2 slots.
  for (const file of files) {
    for await (const row of readProcessedRows(file)) {
      const timestamp = Date.parse(row.ts);
      const traffic = Number(row.traffic_bytes);
      const available = Number(row.avail_sec) > 0;

      if (!Number.isFinite(traffic)) continue;

      let period;
      let slot;

      if (timestamp >= day1Start && timestamp < day2Start) {
        period = "day1";
        slot = Math.floor(
          (timestamp - day1Start) / INTERVAL_MS
        );
      } else if (
        timestamp >= day2Start &&
        timestamp < day2Start + DAY_MS
      ) {
        period = "day2";
        slot = Math.floor(
          (timestamp - day2Start) / INTERVAL_MS
        );
      } else {
        continue;
      }

      if (!cellStats.has(row.cell_id)) {
        cellStats.set(row.cell_id, {
          day1: new Map(),
          day2: new Map()
        });
      }

      cellStats.get(row.cell_id)[period].set(slot, {
        available,
        traffic
      });
    }
  }

  const suspects = [];
  const diagnostics = [];

  // Pass 3: Compare Day 2 against Day 1.
  for (const [cellId, stats] of cellStats) {
    let baselineActiveSlots = 0;
    let matchedActiveSlots = 0;
    let zeroTrafficSlots = 0;

    let baselineTraffic = 0;
    let day2Traffic = 0;

    for (const [slot, day1] of stats.day1) {
      if (!day1.available || day1.traffic <= 0) continue;

      baselineActiveSlots++;
      baselineTraffic += day1.traffic;

      const day2 = stats.day2.get(slot);

      if (!day2 || !day2.available) continue;

      matchedActiveSlots++;
      day2Traffic += day2.traffic;

      if (day2.traffic === 0) {
        zeroTrafficSlots++;
      }
    }

    if (matchedActiveSlots === 0) continue;

    const zeroTrafficRatio =
      zeroTrafficSlots / matchedActiveSlots;

    const evidence = {
      cellId,
      day1ActiveSlots: baselineActiveSlots,
      matchedDay2Slots: matchedActiveSlots,
      day2ZeroTrafficSlots: zeroTrafficSlots,
      day2ZeroTrafficRatio: Number(
        zeroTrafficRatio.toFixed(3)
      ),
      day1TrafficGB: Number(
        (baselineTraffic / 1_000_000_000).toFixed(3)
      ),
      day2TrafficGB: Number(
        (day2Traffic / 1_000_000_000).toFixed(3)
      )
    };

    diagnostics.push(evidence);

    if (
      baselineActiveSlots >= MIN_BASELINE_ACTIVE_SLOTS &&
      matchedActiveSlots >= MIN_MATCHED_SLOTS &&
      zeroTrafficRatio >= MIN_ZERO_TRAFFIC_RATIO
    ) {
      suspects.push({
        cellId,
        evidence
      });
    }
  }

  // Show candidates even if no cell meets the detection threshold.
  diagnostics.sort(
    (a, b) =>
      b.day2ZeroTrafficRatio - a.day2ZeroTrafficRatio
  );

  console.log("\nTop 20 sleeping-cell candidates:");
  console.table(diagnostics.slice(0, 20));

  const result = {
    handover_ref: "NOC-3356",
    method: {
      baseline: "Day 1 active time slots",
      comparison: "Same time slots on Day 2",
      minimumBaselineActiveSlots: MIN_BASELINE_ACTIVE_SLOTS,
      minimumMatchedDay2Slots: MIN_MATCHED_SLOTS,
      minimumZeroTrafficRatio: MIN_ZERO_TRAFFIC_RATIO
    },
    totalSuspects: suspects.length,
    suspects
  };

  await fs.promises.writeFile(
    path.join(ORIGINAL_DIR, "sleeping-cells.json"),
    JSON.stringify(result, null, 2)
  );

  return result;
}
