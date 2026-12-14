
import express from "express";
import cors from "cors";
import dashboardRoutes from "./routes/dashboard.js";

// Routes
import pipelineRoutes from "./routes/pipeline.js";
import profileRoutes from "./routes/profile.js";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/pipeline", pipelineRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api", dashboardRoutes);

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "OK",
    message: "Network Monitor backend is running",
    handover_ref: "NOC-3356",
  });
});

const PORT = 5000;

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
