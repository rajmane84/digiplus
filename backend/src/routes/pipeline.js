
import express from "express";
import { inspectCsv } from "../services/csvInspector.js";

const router = express.Router();

router.get("/inspect-metadata", async (req, res) => {
  try {
    const [cells, maintenance] = await Promise.all([
      inspectCsv("cells.csv"),
      inspectCsv("maintenance.csv"),
    ]);

    res.json({
      status: "success",
      handover_ref: "NOC-3356",
      files: {
        cells,
        maintenance,
      },
    });
  } catch (error) {
    res.status(500).json({
      status: "error",
      handover_ref: "NOC-3356",
      message: error.message,
    });
  }
});

export default router;
