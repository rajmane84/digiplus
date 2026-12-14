
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import csv from "csv-parser";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, "../../../data");

export function inspectCsv(fileName) {
  return new Promise((resolve, reject) => {
    const filePath = path.join(DATA_DIR, fileName);

    if (!fs.existsSync(filePath)) {
      return reject(new Error(`${fileName} not found`));
    }

    let totalRows = 0;
    let headers = [];
    const sampleRows = [];

    const stream = fs.createReadStream(filePath);
    const parser = csv({
      mapHeaders: ({ header }) =>
        header.replace(/^\uFEFF/, "").trim(),
    });

    parser.on("headers", (receivedHeaders) => {
      headers = receivedHeaders;
    });

    parser.on("data", (row) => {
      totalRows++;

      if (sampleRows.length < 3) {
        sampleRows.push(row);
      }
    });

    parser.on("error", reject);
    stream.on("error", reject);

    parser.on("end", () => {
      resolve({
        file: fileName,
        totalRows,
        headers,
        sampleRows,
      });
    });

    stream.pipe(parser);
  });
}
