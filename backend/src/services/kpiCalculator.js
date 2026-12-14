
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

import { loadMetadata } from "./metadataLoader.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OUTPUT_DIR = path.resolve(__dirname, "../../output");

const WORKER_COUNT = 4;
const INTERVAL_MS = 5 * 60 * 1000;
const BYTES_PER_GB = 1_000_000_000;
const HANDOVER_REF = "NOC-3356";

async function writeLine(stream, data) {
  if (!stream.write(`${JSON.stringify(data)}\n`)) {
    await once(stream, "drain");
  }
}

function normalizePrb(value, vendor) {
  if (value === "" || value == null) return null;

  let prb = Number(value);

  if (!Number.isFinite(prb)) {
    throw new Error(`Invalid PRB value: ${value}`);
  }

  // CHARLIE stores PRB as a ratio between 0 and 1.
  if (vendor === "CHARLIE") {
    prb *= 100;
  }

  if (prb < 0 || prb > 100) {
    throw new Error(`PRB out of range for ${vendor}: ${prb}`);
  }

  return prb;
}

function mergeSiteIncidents(incidents, maintenanceBySite) {
  const sorted = incidents.sort(
    (a, b) =>
      a.siteId.localeCompare(b.siteId) ||
      a.startTime - b.startTime
  );

  const merged = [];

  for (const incident of sorted) {
    const current = merged[merged.length - 1];

    if (
      current &&
      current.siteId === incident.siteId &&
      incident.startTime < current.endTime
    ) {
      current.endTime = Math.max(
        current.endTime,
        incident.endTime
      );

      current.cellIds = [
        ...new Set([...current.cellIds, incident.cellId])
      ];
    } else {
      merged.push({
        siteId: incident.siteId,
        startTime: incident.startTime,
        endTime: incident.endTime,
        cellIds: [incident.cellId]
      });
    }
  }

  return merged.map((incident, index) => {
    const windows =
      maintenanceBySite.get(incident.siteId) || [];

    const planned = windows.some((window) => {
      const start = Date.parse(window.startUtc);
      const end = Date.parse(window.endUtc);

      return (
        incident.startTime >= start &&
        incident.endTime <= end
      );
    });

    return {
      incidentId: index + 1,
      siteId: incident.siteId,
      cellIds: incident.cellIds,
      start: new Date(incident.startTime).toISOString(),
      end: new Date(incident.endTime).toISOString(),
      durationMinutes:
        (incident.endTime - incident.startTime) / 60000,
      classification: planned ? "planned" : "unplanned"
    };
  });
}

export async function calculateKpis({
  inputDir = OUTPUT_DIR,
  resultDir = OUTPUT_DIR,
  incidentThreshold = 3
} = {}) {
  if (!Number.isInteger(incidentThreshold) || incidentThreshold < 1) {
    throw new Error("incidentThreshold must be a positive integer");
  }

  const processedDir = path.join(resultDir, "processed");

  await fs.promises.mkdir(processedDir, {
    recursive: true
  });

  const {
    cellsById,
    maintenanceBySite
  } = await loadMetadata();

  let totalTrafficBytes = 0;
  let prbSum = 0;
  let prbCount = 0;
  let processedRows = 0;

  const cellIncidents = [];

  for (let workerId = 0; workerId < WORKER_COUNT; workerId++) {
    const inputPath = path.join(
      inputDir,
      `worker-${workerId}.jsonl`
    );

    if (!fs.existsSync(inputPath)) {
      throw new Error(`Missing worker file: ${inputPath}`);
    }

    const outputPath = path.join(
      processedDir,
      `worker-${workerId}.jsonl`
    );

    const tempPath = `${outputPath}.tmp`;

    const input = readline.createInterface({
      input: fs.createReadStream(inputPath),
      crlfDelay: Infinity
    });

    const output = fs.createWriteStream(tempPath, {
      encoding: "utf8"
    });

    let currentCellId = null;
    let previousCounter = null;
    let downRun = null;

    function finishDownRun() {
      if (downRun && downRun.count >= incidentThreshold) {
        const cell = cellsById.get(currentCellId);

        if (!cell) {
          throw new Error(`Unknown cell: ${currentCellId}`);
        }

        cellIncidents.push({
          cellId: currentCellId,
          siteId: cell.site_id,
          startTime: downRun.startTime,
          endTime: downRun.lastTime + INTERVAL_MS
        });
      }

      downRun = null;
    }

    try {
      for await (const line of input) {
        if (!line.trim()) continue;

        const row = JSON.parse(line);
        const cell = cellsById.get(row.cell_id);

        if (!cell) {
          throw new Error(`Unknown cell: ${row.cell_id}`);
        }

        const timestamp = Date.parse(row.ts);
        const counter = Number(row.dl_bytes_total);

        if (!Number.isFinite(timestamp)) {
          throw new Error(`Invalid timestamp: ${row.ts}`);
        }

        if (!Number.isFinite(counter)) {
          throw new Error(
            `Invalid traffic counter: ${row.dl_bytes_total}`
          );
        }

        // Reset state when moving to another cell.
        if (row.cell_id !== currentCellId) {
          finishDownRun();

          currentCellId = row.cell_id;
          previousCounter = null;
        }

        // R3: Calculate traffic delta.
        // First reading = 0.
        // Counter reset = current counter.
        let trafficBytes = 0;

        if (previousCounter !== null) {
          trafficBytes =
            counter >= previousCounter
              ? counter - previousCounter
              : counter;
        }

        previousCounter = counter;
        totalTrafficBytes += trafficBytes;

        // R7: Normalize PRB.
        const prbPercent = normalizePrb(
          row.prb_util,
          cell.vendor
        );

        if (prbPercent !== null) {
          prbSum += prbPercent;
          prbCount++;
        }

        // R4: A cell is down only when avail_sec = 0.
        // Decommissioned cells are excluded.
        const decommissionedAt = cell.decommissionedAt;

        const isActive =
          !decommissionedAt ||
          timestamp < decommissionedAt.getTime();

        const isDown =
          isActive &&
          Number(row.avail_sec) === 0;

        if (!isDown) {
          finishDownRun();
        } else {
          if (
            downRun &&
            timestamp === downRun.lastTime + INTERVAL_MS
          ) {
            downRun.count++;
            downRun.lastTime = timestamp;
          } else {
            // A missing interval breaks the consecutive sequence.
            finishDownRun();

            downRun = {
              startTime: timestamp,
              lastTime: timestamp,
              count: 1
            };
          }
        }

        await writeLine(output, {
          ...row,
          traffic_bytes: trafficBytes,
          prb_percent: prbPercent
        });

        processedRows++;
      }

      finishDownRun();

      const finished = once(output, "finish");
      output.end();
      await finished;

      await fs.promises.rename(tempPath, outputPath);

    } catch (error) {
      input.close();
      output.destroy();

      await fs.promises.rm(tempPath, {
        force: true
      });

      throw error;
    }
  }

  // R5: Merge overlapping incidents at site level.
  const incidents = mergeSiteIncidents(
    cellIncidents,
    maintenanceBySite
  );

  // R6: Classify incidents as planned or unplanned.
  const unplannedIncidents = incidents.filter(
    (incident) => incident.classification === "unplanned"
  );

  const plannedIncidents = incidents.filter(
    (incident) => incident.classification === "planned"
  );

  const summary = {
    handover_ref: HANDOVER_REF,
    processedRows,

    totalTrafficGB: Number(
      (totalTrafficBytes / BYTES_PER_GB).toFixed(2)
    ),

    meanPrbPercent: Number(
      (prbCount ? prbSum / prbCount : 0).toFixed(2)
    ),

    prbReadingsCount: prbCount,
    totalIncidents: incidents.length,
    plannedIncidents: plannedIncidents.length,
    unplannedIncidents: unplannedIncidents.length
  };

  await fs.promises.writeFile(
    path.join(resultDir, "incidents.json"),
    JSON.stringify({
      handover_ref: HANDOVER_REF,
      incidents
    }, null, 2)
  );

  await fs.promises.writeFile(
    path.join(resultDir, "summary.json"),
    JSON.stringify(summary, null, 2)
  );

  return {
    summary,
    incidents
  };
}
