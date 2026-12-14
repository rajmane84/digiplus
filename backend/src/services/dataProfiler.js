
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import csv from "csv-parser";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, "../../../data");

const TWO_HOURS = 2 * 60 * 60 * 1000;

function readSmallCsv(fileName) {
  return new Promise((resolve, reject) => {
    const rows = [];

    fs.createReadStream(path.join(DATA_DIR, fileName))
      .pipe(csv())
      .on("data", row => rows.push(row))
      .on("end", () => resolve(rows))
      .on("error", reject);
  });
}

function toUtcFromIst(value) {
  const [date, time] = value.split(" ");
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);

  return Date.UTC(year, month - 1, day, hour, minute) -
    (5 * 60 + 30) * 60 * 1000;
}

function createVendorStats() {
  return {
    total: 0,
    empty: 0,
    invalid: 0,
    min: Infinity,
    max: -Infinity,
    greaterThan1: 0,
    greaterThan100: 0,
  };
}

export async function profileDataset() {
  // These files are small enough to keep in memory.
  const [cells, maintenance] = await Promise.all([
    readSmallCsv("cells.csv"),
    readSmallCsv("maintenance.csv"),
  ]);

  const cellMap = new Map(
    cells.map(cell => [cell.cell_id, cell])
  );

  // Validate maintenance records.
  const siteIds = new Set(cells.map(cell => cell.site_id));
  const maintenanceBySite = new Map();
  const invalidMaintenance = [];

  for (const record of maintenance) {
    const start = toUtcFromIst(record.start_ist);
    const end = toUtcFromIst(record.end_ist);

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      end <= start ||
      !siteIds.has(record.site_id)
    ) {
      invalidMaintenance.push(record.ticket);
      continue;
    }

    if (!maintenanceBySite.has(record.site_id)) {
      maintenanceBySite.set(record.site_id, []);
    }

    maintenanceBySite.get(record.site_id).push({
      ticket: record.ticket,
      start,
      end,
    });
  }

  let overlappingMaintenance = 0;

  for (const windows of maintenanceBySite.values()) {
    windows.sort((a, b) => a.start - b.start);

    for (let i = 1; i < windows.length; i++) {
      if (windows[i].start < windows[i - 1].end) {
        overlappingMaintenance++;
      }
    }
  }

  // Stream the large KPI file.
  return new Promise((resolve, reject) => {
    const vendorStats = new Map();

    let totalRows = 0;
    let unknownCells = 0;
    let invalidTimestamps = 0;
    let nonIncreasingSequences = 0;
    let previousSeq = null;

    let maxTimestamp = -Infinity;
    let lateBeyondTwoHours = 0;
    let duplicateRows = 0;
    let duplicateHigherSequence = 0;

    // At most the accepted two-hour event-time window
    // is retained for duplicate tracking.
    const buckets = new Map();

    const stream = fs.createReadStream(
      path.join(DATA_DIR, "kpi_5min.csv")
    );

    const parser = csv();

    parser.on("data", row => {
      totalRows++;

      const seq = Number(row.ingest_seq);

      if (Number.isFinite(seq)) {
        if (previousSeq !== null && seq <= previousSeq) {
          nonIncreasingSequences++;
        }
        previousSeq = seq;
      }

      const timestamp = Date.parse(row.ts);

      if (!Number.isFinite(timestamp)) {
        invalidTimestamps++;
        return;
      }

      maxTimestamp = Math.max(maxTimestamp, timestamp);
      const watermark = maxTimestamp - TWO_HOURS;

      // Discard buckets that are now outside the
      // allowed lateness window.
      for (const [time] of buckets) {
        if (time < watermark) {
          buckets.delete(time);
        }
      }

      if (timestamp < watermark) {
        lateBeyondTwoHours++;
      } else {
        if (!buckets.has(timestamp)) {
          buckets.set(timestamp, new Map());
        }

        const interval = buckets.get(timestamp);
        const previous = interval.get(row.cell_id);

        if (previous !== undefined) {
          duplicateRows++;

          if (seq > previous) {
            duplicateHigherSequence++;
            interval.set(row.cell_id, seq);
          }
        } else {
          interval.set(row.cell_id, seq);
        }
      }

      const cell = cellMap.get(row.cell_id);

      if (!cell) {
        unknownCells++;
        return;
      }

      const vendor = cell.vendor;

      if (!vendorStats.has(vendor)) {
        vendorStats.set(vendor, createVendorStats());
      }

      const stats = vendorStats.get(vendor);
      stats.total++;

      if (row.prb_util === "") {
        stats.empty++;
        return;
      }

      const prb = Number(row.prb_util);

      if (!Number.isFinite(prb) || prb < 0 || prb > 100) {
        stats.invalid++;
        return;
      }

      stats.min = Math.min(stats.min, prb);
      stats.max = Math.max(stats.max, prb);

      if (prb > 1) stats.greaterThan1++;
      if (prb > 100) stats.greaterThan100++;
    });

    parser.on("error", reject);
    stream.on("error", reject);

    parser.on("end", () => {
      const formattedVendorStats = Object.fromEntries(
        [...vendorStats].map(([vendor, stats]) => [
          vendor,
          {
            ...stats,
            min: stats.min === Infinity ? null : stats.min,
            max: stats.max === -Infinity ? null : stats.max,
          },
        ])
      );

      resolve({
        kpi: {
          totalRows,
          nonIncreasingSequences,
          invalidTimestamps,
          lateBeyondTwoHours,
          duplicateRows,
          duplicateHigherSequence,
          unknownCells,
          prbByVendor: formattedVendorStats,
        },
        metadata: {
          cells: cells.length,
          maintenanceRecords: maintenance.length,
          invalidMaintenanceTickets: invalidMaintenance,
          overlappingMaintenanceWindows: overlappingMaintenance,
        },
      });
    });

    stream.pipe(parser);
  });
}
