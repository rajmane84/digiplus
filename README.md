## RECEIPT: DGP1.eyJ2IjoxLCJyIjoiMjMxMDY1IiwibiI6IlJhaiBSYW9zYWhlYiBNYW5lIiwicyI6MTc5NzIyNjk0NDI3MSwiYSI6eyJhMSI6IjI3MywzMzIiLCJhMiI6IjY3LDI2MC42NyBHQiIsImEzIjoiMjAiLCJhNCI6IjQyLjA0JSIsImE2IjoiNjcsMjYzLjM3IEdCIiwiYTciOiIxNiIsImE1IjoiTUg3MDM0LTIsTUg0MTAyLTIsTUgxMzUyLTMsTUg2NzIxLTIsTUgxODUyLTEifSwidCI6eyJhMSI6Wzk0MjA3ODcsOTQyMDc4N10sImEyIjpbOTQzMTc1Myw5NDMxNzUzXSwiYTMiOls5NDQ5MjU4LDk0NDkyNThdLCJhNCI6Wzk0NjIwODAsOTQ2MjA4MF0sImE2IjpbOTQ3NTE3MCw5NDc1MTcwXSwiYTciOls5NTMxMTMxLDk1MzExMzFdLCJhNSI6Wzk4NDI0NTUsOTg0MjQ1NV19LCJjciI6NDQwMjUzNywiZyI6OTg4NTMxM30.1y5i6mi

# Network KPI Analysis Dashboard

## 1. Project Overview

This project processes network KPI data to calculate network performance metrics, detect incidents, identify potential sleeping cells, and display the results through a dashboard.

The application uses:
- **Backend:** Node.js, Express.js
- **Frontend:** React
- **Data processing:** CSV streaming and Node.js worker threads
- **Data format:** CSV and JSON

## 2. Project Structure

```text
digiplus/
├── data/
│   ├── kpi_5min.csv
│   ├── kpi_late.csv
│   ├── cells.csv
│   └── maintenance.csv
├── backend/
│   ├── src/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── workers/
│   │   └── ...
│   ├── output/
│   └── package.json
├── frontend/
│   └── ...
└── README.md
```

## 3. Setup and Execution

### Prerequisites
- Node.js
- pnpm

### Backend

```bash
cd backend
pnpm install
```

Run the backend using the start script defined in `backend/package.json`.

### Frontend

```bash
cd frontend
pnpm install
```

Run the frontend using the development script defined in `frontend/package.json`.

### Data Processing

The KPI processing pipeline uses streaming CSV reading and worker threads.

Relevant scripts:

```bash
# Process the combined KPI dataset
pnpm exec node src/testWorkers.js

# Calculate combined KPI results
pnpm exec node src/testCombinedKpis.js

# Process original KPI dataset
pnpm exec node src/testOriginalWorkers.js

# Calculate original KPI results
pnpm exec node src/testOriginalKpis.js

# Run sleeping-cell analysis
pnpm exec node src/testSleepingCells.js
```

Run backend scripts from the `backend` directory.

## 4. Processing Rules Implemented

- **R1 – Deduplication:** Duplicate readings for the same cell and timestamp retain the reading with the highest `ingest_seq`.
- **R2 – Late data:** Original and late KPI files are combined for updated calculations.
- **R3 – Traffic:** Traffic is calculated from consecutive cumulative counter readings. Counter resets use the current counter value. The first reading contributes zero.
- **R4 – Availability:** A cell is considered down when `avail_sec = 0`. Missing readings are not treated as downtime.
- **R5 – Incident detection:** Original calculations use two consecutive down intervals; updated calculations use three.
- **R6 – Maintenance:** Incidents are classified as planned only when they fall fully within an approved maintenance window.
- **R7 – PRB:** Empty PRB readings are excluded from the average. CHARLIE vendor values are normalized from ratios to percentages.

## 5. KPI Results

### Original Dataset – A1 to A5

| KPI | Calculated result |
|---|---:|
| A1 – Clean readings | 273332 |
| A2 – Total traffic | 67260.67 GB |
| A3 – Unplanned incidents | 20 |
| A4 – Mean PRB | 42.04% |
| A5 – Sleeping-cell candidates | See note below |

**A5 note:** The current analysis identified the following five strongest active-cell traffic-drop candidates:

`MH7034-2, MH4102-2, MH1352-3, MH6721-2, MH1852-1`

These are evidence-based candidates, not independently confirmed ground-truth sleeping cells.

### Combined Dataset – A6 and A7

| KPI | Calculated result |
|---|---:|
| A6 – Total traffic | 67263.37 GB |
| A7 – Unplanned incidents | 16 |

Additional combined results:
- Processed readings: 273398
- Total incidents: 22
- Planned incidents: 6
- Unplanned incidents: 16
- Mean PRB: 42.04%

## 6. API Endpoints

The backend exposes the following endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/summary` | KPI summary |
| GET | `/api/incidents?classification=unplanned` | Incident details |
| GET | `/api/sleeping-cells` | Sleeping-cell candidates |
| GET | `/api/cells` | Cell information |
| GET | `/api/cells/:cellId/readings?limit=100` | Readings for a selected cell |

The API responses include the handover reference `NOC-3356`.

## 7. Data Dictionary Correction

**Incorrect dictionary entry:** [PASTE THE EXACT INCORRECT LINE FROM THE PROVIDED DATA DICTIONARY]

**Correction:** [WRITE THE VERIFIED CORRECT MEANING HERE]

The PRB data requires vendor-specific normalization: ALPHA and BRAVO values are already percentages, while CHARLIE values are ratios and must be multiplied by 100.

## 8. Performance Benchmark

| Configuration | Input rows | Processing time | Throughput |
|---|---:|---:|---:|
| 1 worker | [Fill after benchmark] | [Fill after benchmark] | [Fill rows/sec] |
| 4 workers | [Fill after benchmark] | [Fill after benchmark] | [Fill rows/sec] |

Throughput is calculated as:

`Rows processed / Processing time in seconds`

## 9. Scope and Limitations

- The dashboard focuses on the requested KPI metrics and network analysis.
- Sleeping-cell candidates require validation against the assignment's intended detection criteria.
- [Mention any additional features or optimizations that were cut due to the available development time.]

## How to Run the Project

### 1. Clone the Repository

```bash
git clone <repository-url>
cd digiplus
```

### 2. Start the Backend

```bash
cd backend
pnpm install
pnpm dev
```

The backend server will start on the configured port (check your `.env` or server configuration).

### 3. Start the Frontend

Open a new terminal:

```bash
cd frontend
pnpm install
pnpm dev
```

Open the local URL displayed in the terminal (usually `http://localhost:5173`).

### 4. Run Data Processing

From the backend directory:

```bash
pnpm exec node src/testWorkers.js
pnpm exec node src/testCombinedKpis.js
```

The first command processes the combined KPI CSV files using worker threads. The second calculates the updated KPI results.

### 5. Verify API Endpoints

Once the backend is running, test:

- `GET /api/summary`
- `GET /api/incidents?classification=unplanned`
- `GET /api/sleeping-cells`
- `GET /api/cells`
- `GET /api/cells/:cellId/readings?limit=100`
