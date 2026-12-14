
import path from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { readKpiFiles } from "./services/kpiStreamReader.js";
import { WorkerManager } from "./services/workerManager.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OUTPUT_DIR = path.resolve(__dirname, "../output/benchmark");

async function benchmark(workerCount) {
  const outputDir = path.join(OUTPUT_DIR, `${workerCount}-workers`);

  const manager = new WorkerManager({
    workerCount,
    outputDir
  });

  let inputRows = 0;
  const start = performance.now();

  try {
    await manager.start();

    for await (const row of readKpiFiles()) {
      await manager.add(row);
      inputRows++;
    }

    const results = await manager.finish();
    const elapsedSeconds = (performance.now() - start) / 1000;
    const rowsPerSecond = Math.round(inputRows / elapsedSeconds);

    console.log(`\n${workerCount} WORKER(S)`);
    console.log("--------------------");
    console.log("Input rows:", inputRows);
    console.log("Clean rows:", results.reduce((sum, r) => sum + r.totalReadings, 0));
    console.log("Time:", elapsedSeconds.toFixed(2), "seconds");
    console.log("Throughput:", rowsPerSecond, "rows/second");
  } catch (error) {
    console.error(`Benchmark failed with ${workerCount} worker(s):`, error);
    process.exitCode = 1;
  }
}

await benchmark(1);
await benchmark(4);
