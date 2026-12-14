
import { parentPort, workerData } from "node:worker_threads";
import fs from "node:fs";
import path from "node:path";
import { once } from "node:events";

const { workerId, outputDir } = workerData;

const readings = new Map();

function getKey(row) {
  return `${row.cell_id}\u0000${row.ts}`;
}

function processBatch(rows) {
  for (const row of rows) {
    const sequence = Number(row.ingest_seq);

    if (!row.cell_id || !row.ts || !Number.isFinite(sequence)) {
      throw new Error("Invalid KPI row received by worker");
    }

    const key = getKey(row);
    const existing = readings.get(key);

    if (
      !existing ||
      sequence > Number(existing.ingest_seq)
    ) {
      readings.set(key, row);
    }
  }
}

async function writeOutput() {
  await fs.promises.mkdir(outputDir, { recursive: true });

  const finalPath = path.join(
    outputDir,
    `worker-${workerId}.jsonl`
  );

  const tempPath = `${finalPath}.tmp`;

  const sortedRows = [...readings.values()].sort((a, b) => {
    const cellComparison = a.cell_id.localeCompare(b.cell_id);

    if (cellComparison !== 0) return cellComparison;

    return new Date(a.ts) - new Date(b.ts);
  });

  const output = fs.createWriteStream(tempPath, {
    encoding: "utf8"
  });

  try {
    for (const row of sortedRows) {
      if (!output.write(`${JSON.stringify(row)}\n`)) {
        await once(output, "drain");
      }
    }

    output.end();
    await once(output, "finish");

    await fs.promises.rename(tempPath, finalPath);

    return {
      workerId,
      totalReadings: sortedRows.length,
      outputFile: finalPath
    };
  } catch (error) {
    output.destroy();
    await fs.promises.rm(tempPath, { force: true });
    throw error;
  }
}

parentPort.on("message", async (message) => {
  try {
    if (message.type === "batch") {
      processBatch(message.rows);

      parentPort.postMessage({
        type: "ack",
        batchId: message.batchId
      });
    }

    if (message.type === "finalize") {
      const result = await writeOutput();

      parentPort.postMessage({
        type: "completed",
        result
      });
    }
  } catch (error) {
    parentPort.postMessage({
      type: "error",
      message: error.message,
      batchId: message.batchId
    });
  }
});
