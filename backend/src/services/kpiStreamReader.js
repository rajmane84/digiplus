
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import csv from "csv-parser";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, "../../../data");

const KPI_FILES = [
  "kpi_5min.csv",
  "kpi_late.csv"
];

export async function* readKpiFiles(files = KPI_FILES) {
  for (const fileName of files) {
    const filePath = path.join(DATA_DIR, fileName);

    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    const stream = fs.createReadStream(filePath).pipe(
      csv({
        mapHeaders: ({ header }) =>
          header.replace(/^\uFEFF/, "").trim()
      })
    );

    for await (const row of stream) {
      yield {
        ...row,
        sourceFile: fileName
      };
    }
  }
}
