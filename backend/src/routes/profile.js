
import express from "express";
import { profileDataset } from "../services/dataProfiler.js";

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const result = await profileDataset();

    res.json({
      status: "success",
      handover_ref: "NOC-3356",
      ...result,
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
