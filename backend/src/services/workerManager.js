
import { Worker } from "node:worker_threads";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const WORKER_FILE = new URL("../workers/kpiWorker.js", import.meta.url);
const DEFAULT_OUTPUT_DIR = path.resolve(__dirname, "../../output");

const DEFAULT_WORKER_COUNT = 4;
const BATCH_SIZE = 500;

export class WorkerManager {
  constructor({
    workerCount = DEFAULT_WORKER_COUNT,
    outputDir = DEFAULT_OUTPUT_DIR
  } = {}) {
    this.workerCount = workerCount;
    this.outputDir = outputDir;

    this.workers = [];
    this.pending = [];

    this.batchBuffers = Array.from(
      { length: workerCount },
      () => []
    );

    this.batchId = 0;
    this.closed = false;
  }

  async start() {
    await fs.promises.mkdir(this.outputDir, { recursive: true });

    for (let i = 0; i < this.workerCount; i++) {
      const worker = new Worker(WORKER_FILE, {
        workerData: {
          workerId: i,
          outputDir: this.outputDir
        }
      });

      this.workers.push(worker);
      this.pending.push(null);

      worker.on("error", (error) => {
        const pending = this.pending[i];

        if (pending) {
          pending.reject(error);
          this.pending[i] = null;
        }
      });

      worker.on("exit", (code) => {
        if (code !== 0) {
          const pending = this.pending[i];

          if (pending) {
            pending.reject(
              new Error(`Worker ${i} exited with code ${code}`)
            );
            this.pending[i] = null;
          }
        }
      });

      worker.on("message", (message) => {
        const pending = this.pending[i];

        if (!pending) return;

        if (message.type === "error") {
          pending.reject(new Error(message.message));
          this.pending[i] = null;
          return;
        }

        if (message.type === "ack") {
          if (message.batchId !== pending.batchId) return;

          pending.resolve();
          this.pending[i] = null;
        }

        if (message.type === "completed") {
          pending.resolve(message.result);
          this.pending[i] = null;
        }
      });
    }
  }

  getWorkerIndex(cellId) {
    let hash = 0;

    for (let i = 0; i < cellId.length; i++) {
      hash = (hash * 31 + cellId.charCodeAt(i)) >>> 0;
    }

    return hash % this.workerCount;
  }

  send(workerIndex, message, batchId = null) {
    return new Promise((resolve, reject) => {
      this.pending[workerIndex] = {
        resolve,
        reject,
        batchId
      };

      this.workers[workerIndex].postMessage(message);
    });
  }

  async add(row) {
    if (this.closed) {
      throw new Error("Worker manager is already closed");
    }

    const workerIndex = this.getWorkerIndex(row.cell_id);
    const buffer = this.batchBuffers[workerIndex];

    buffer.push(row);

    if (buffer.length >= BATCH_SIZE) {
      await this.flushWorker(workerIndex);
    }
  }

  async flushWorker(workerIndex) {
    const buffer = this.batchBuffers[workerIndex];

    if (buffer.length === 0) return;

    const rows = buffer.splice(0, buffer.length);
    const batchId = ++this.batchId;

    await this.send(
      workerIndex,
      {
        type: "batch",
        batchId,
        rows
      },
      batchId
    );
  }

  async finish() {
    if (this.closed) {
      throw new Error("Worker manager is already closed");
    }

    for (let i = 0; i < this.workerCount; i++) {
      await this.flushWorker(i);
    }

    const results = await Promise.all(
      this.workers.map((worker, index) =>
        this.send(index, { type: "finalize" })
      )
    );

    this.closed = true;

    await Promise.all(
      this.workers.map((worker) => worker.terminate())
    );

    return results;
  }

  async stop() {
    this.closed = true;

    await Promise.all(
      this.workers.map((worker) => worker.terminate())
    );
  }
}
