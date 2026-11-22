// =====================================================================
// BARRIERS
// Each waterbody's mapped artificial barriers and river length, counted
// ahead of time by scripts/build-barriers.mjs into data/barriers.json.
// The rules for what counts and how it is rated are in data/scorecard.json
// (barriers).
// =====================================================================

import { SCORECARD } from "./config.js";

let loading = null;

function loadFile() {
  if (!loading) {
    loading = fetch("data/barriers.json", { cache: "no-cache" })
      .then((response) => {
        if (!response.ok) throw new Error(`data/barriers.json returned ${response.status}`);
        return response.json();
      })
      .catch((error) => {
        loading = null; // tried again next time
        throw error;
      });
  }
  return loading;
}

// { count, riverKm, per10, rated, types: [{ type, count }] } for a
// waterbody, or null if the file could not be loaded.
export async function barriersFor(waterBodyId) {
  let file;
  try {
    file = await loadFile();
  } catch (error) {
    console.error("Scorecards: barriers failed to load:", error);
    return null;
  }
  const entry = file.waterbodies[waterBodyId];
  if (!entry) return null;
  const minKm = SCORECARD.barriers?.minRiverKm ?? 0;
  const rated = entry.riverKm >= minKm && entry.riverKm > 0;
  return {
    count: entry.barriers,
    riverKm: entry.riverKm,
    per10: entry.riverKm > 0 ? (10 * entry.barriers) / entry.riverKm : null,
    rated,
    types: Object.entries(entry.types).map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count),
  };
}
