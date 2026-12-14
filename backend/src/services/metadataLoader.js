
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import csv from "csv-parser";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, "../../../data");

function readCsv(fileName) {
  return new Promise((resolve, reject) => {
    const filePath = path.join(DATA_DIR, fileName);
    const rows = [];

    fs.createReadStream(filePath)
      .pipe(csv({
        mapHeaders: ({ header }) =>
          header.replace(/^\uFEFF/, "").trim()
      }))
      .on("data", (row) => rows.push(row))
      .on("end", () => resolve(rows))
      .on("error", reject);
  });
}

// Convert IST maintenance timestamps to UTC.
function istToUtc(value) {
  if (!value) return null;

  const date = new Date(
    value.replace(" ", "T") + ":00+05:30"
  );

  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid maintenance timestamp: ${value}`);
  }

  return date.toISOString();
}

export async function loadMetadata() {
  const [cells, maintenance] = await Promise.all([
    readCsv("cells.csv"),
    readCsv("maintenance.csv")
  ]);

  const cellsById = new Map(
    cells.map((cell) => [cell.cell_id, {
      ...cell,
      decommissionedAt: cell.decommissioned_at
        ? new Date(cell.decommissioned_at)
        : null
    }])
  );

  const maintenanceBySite = new Map();

  for (const record of maintenance) {
    const window = {
      ...record,
      startUtc: istToUtc(record.start_ist),
      endUtc: istToUtc(record.end_ist)
    };

    if (!maintenanceBySite.has(record.site_id)) {
      maintenanceBySite.set(record.site_id, []);
    }

    maintenanceBySite.get(record.site_id).push(window);
  }

  return {
    cellsById,
    maintenanceBySite,
    totalCells: cells.length,
    totalMaintenanceWindows: maintenance.length
  };
}
