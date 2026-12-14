
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const DIR = path.resolve("output/original/processed");
const stats = new Map();

for (let i = 0; i < 4; i++) {
  const file = path.join(DIR, `worker-${i}.jsonl`);
  const rl = readline.createInterface({
    input: fs.createReadStream(file),
    crlfDelay: Infinity
  });

  for await (const line of rl) {
    if (!line.trim()) continue;

    const r = JSON.parse(line);
    const day = r.ts.slice(0, 10);
    const id = r.cell_id;

    if (!stats.has(id)) {
      stats.set(id, {
        cellId: id,
        day1Traffic: 0,
        day2Traffic: 0,
        day1Available: 0,
        day2Available: 0
      });
    }

    const s = stats.get(id);
    const traffic = Number(r.traffic_bytes) || 0;
    const available = Number(r.avail_sec) > 0;

    if (day === "2026-12-07") {
      s.day1Traffic += traffic;
      if (available) s.day1Available++;
    } else if (day === "2026-12-08") {
      s.day2Traffic += traffic;
      if (available) s.day2Available++;
    }
  }
}

const candidates = [...stats.values()]
  .filter(s =>
    s.day1Traffic > 0 &&
    s.day1Available >= 100 &&
    s.day2Available >= 100
  )
  .map(s => ({
    cellId: s.cellId,
    day1GB: +(s.day1Traffic / 1e9).toFixed(3),
    day2GB: +(s.day2Traffic / 1e9).toFixed(3),
    trafficRatio: +(s.day2Traffic / s.day1Traffic).toFixed(4),
    availabilityDay2: s.day2Available
  }))
  .sort((a, b) => a.trafficRatio - b.trafficRatio);

console.table(candidates.slice(0, 25));
