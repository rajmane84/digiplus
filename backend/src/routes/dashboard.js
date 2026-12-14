
import express from "express";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

import { loadMetadata } from "../services/metadataLoader.js";

const router = express.Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OUTPUT_DIR = path.resolve(__dirname, "../../output");
const PROCESSED_DIR = path.join(OUTPUT_DIR, "processed");

const HANDOVER_REF = "NOC-3356";
const WORKER_COUNT = 4;

function success(res, data) {
  return res.json({
    status: "success",
    handover_ref: HANDOVER_REF,
    ...data
  });
}

function failure(res, error) {
  console.error(error);

  return res.status(500).json({
    status: "error",
    handover_ref: HANDOVER_REF,
    message: error.message
  });
}

function getWorkerIndex(cellId) {
  let hash = 0;

  for (let i = 0; i < cellId.length; i++) {
    hash = (hash * 31 + cellId.charCodeAt(i)) >>> 0;
  }

  return hash % WORKER_COUNT;
}

// GET /api/summary
router.get("/summary", async (req, res) => {
  try {
    const summary = JSON.parse(
      await fs.promises.readFile(
        path.join(OUTPUT_DIR, "summary.json"),
        "utf8"
      )
    );

    return success(res, { summary });
  } catch (error) {
    return failure(res, error);
  }
});

// GET /api/incidents?classification=unplanned
router.get("/incidents", async (req, res) => {
  try {
    const data = JSON.parse(
      await fs.promises.readFile(
        path.join(OUTPUT_DIR, "incidents.json"),
        "utf8"
      )
    );

    let incidents = data.incidents;

    const { classification } = req.query;

    if (classification) {
      incidents = incidents.filter(
        (item) => item.classification === classification
      );
    }

    return success(res, {
      total: incidents.length,
      incidents
    });
  } catch (error) {
    return failure(res, error);
  }
});

// GET /api/sleeping-cells
router.get("/sleeping-cells", async (req, res) => {
  try {
    const data = JSON.parse(
      await fs.promises.readFile(
        path.join(OUTPUT_DIR, "sleeping-cells.json"),
        "utf8"
      )
    );

    return success(res, {
      total: data.suspects.length,
      method: data.method,
      suspects: data.suspects
    });
  } catch (error) {
    return failure(res, error);
  }
});

// GET /api/cells
router.get("/cells", async (req, res) => {
  try {
    const { cellsById } = await loadMetadata();

    const cells = [...cellsById.values()].map((cell) => ({
      cell_id: cell.cell_id,
      site_id: cell.site_id,
      cluster: cell.cluster,
      vendor: cell.vendor,
      band_mhz: cell.band_mhz,
      status: cell.status,
      decommissioned_at: cell.decommissioned_at
    }));

    return success(res, {
      total: cells.length,
      cells
    });
  } catch (error) {
    return failure(res, error);
  }
});

// GET /api/cells/:cellId/readings?limit=100
router.get("/cells/:cellId/readings", async (req, res) => {
  try {
    const { cellId } = req.params;

    const limit = Math.min(
      Math.max(Number.parseInt(req.query.limit, 10) || 100, 1),
      500
    );

    const workerIndex = getWorkerIndex(cellId);

    const filePath = path.join(
      PROCESSED_DIR,
      `worker-${workerIndex}.jsonl`
    );

    const readings = [];

    const input = readline.createInterface({
      input: fs.createReadStream(filePath),
      crlfDelay: Infinity
    });

    for await (const line of input) {
      if (!line.trim()) continue;

      const row = JSON.parse(line);

      if (row.cell_id !== cellId) continue;

      readings.push(row);

      if (readings.length > limit) {
        readings.shift();
      }
    }

    return success(res, {
      cellId,
      totalReturned: readings.length,
      readings
    });
  } catch (error) {
    return failure(res, error);
  }
});

export default router;
