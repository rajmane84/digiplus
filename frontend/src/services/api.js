const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000/api";

async function request(endpoint) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`);

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error("The server returned an invalid response.");
  }

  if (!response.ok || data.status === "error") {
    throw new Error(data.message || `Request failed: ${endpoint}`);
  }

  return data;
}

export const dashboardApi = {
  getSummary: () => request("/summary"),

  getIncidents: (classification = "all") => {
    const query =
      classification === "all"
        ? ""
        : `?classification=${classification}`;

    return request(`/incidents${query}`);
  },

  getSleepingCells: () => request("/sleeping-cells"),

  getCells: () => request("/cells"),

  getCellReadings: (cellId, limit = 100) =>
    request(
      `/cells/${encodeURIComponent(cellId)}/readings?limit=${limit}`
    ),
};