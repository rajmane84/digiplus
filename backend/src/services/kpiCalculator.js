
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

import { loadMetadata } from "./metadataLoader.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OUTPUT_DIR = path.resolve(__dirname, "../../output");
const PROCESSED_DIR = path.join(OUTPUT_DIR, "processed");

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

export async function calculateKpis() {
  await fs.promises.mkdir(PROCESSED_DIR, {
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
      OUTPUT_DIR,
      `worker-${workerId}.jsonl`
    );

    if (!fs.existsSync(inputPath)) {
      throw new Error(`Missing worker file: ${inputPath}`);
    }

    const outputPath = path.join(
      PROCESSED_DIR,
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
    let previousTimestamp = null;
    let downRun = null;

    function finishDownRun() {
      if (downRun && downRun.count >= 3) {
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

        // Start processing a new cell.
        if (row.cell_id !== currentCellId) {
          finishDownRun();

          currentCellId = row.cell_id;
          previousCounter = null;
          previousTimestamp = null;
        }

        // Traffic calculation.
        let trafficBytes = 0;

        if (previousCounter !== null) {
          trafficBytes =
            counter >= previousCounter
              ? counter - previousCounter
              : counter;
        }

        previousCounter = counter;

        totalTrafficBytes += trafficBytes;

        // PRB normalization.
        const prbPercent = normalizePrb(
          row.prb_util,
          cell.vendor
        );

        if (prbPercent !== null) {
          prbSum += prbPercent;
          prbCount++;
        }

        // Incident detection.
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
            finishDownRun();

            downRun = {
              startTime: timestamp,
              lastTime: timestamp,
              count: 1
            };
          }
        }

        previousTimestamp = timestamp;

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

  // Merge overlapping incidents at site level.
  const incidents = mergeSiteIncidents(
    cellIncidents,
    maintenanceBySite
  );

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

  const incidentsPath = path.join(
    OUTPUT_DIR,
    "incidents.json"
  );

  const summaryPath = path.join(
    OUTPUT_DIR,
    "summary.json"
  );

  await fs.promises.writeFile(
    incidentsPath,
    JSON.stringify({
      handover_ref: HANDOVER_REF,
      incidents
    }, null, 2)
  );

  await fs.promises.writeFile(
    summaryPath,
    JSON.stringify(summary, null, 2)
  );

  return {
    summary,
    incidents
  };
}
