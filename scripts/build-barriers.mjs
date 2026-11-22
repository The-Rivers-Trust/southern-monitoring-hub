// =====================================================================
// BUILD BARRIERS
// Counts the river barriers in each waterbody and measures the river
// length there, so the scorecard can rate barrier density without
// loading about 6,600 obstacles and 11,000 river segments in the browser.
//
//   npm run build:barriers
//
// Writes data/barriers.json. Nothing is written unless every request
// succeeds, so a failed run leaves the last good file in place.
//
// What counts as a barrier (set in data/scorecard.json, "barriers"):
//   - artificial obstacles only (natural ones such as waterfalls are left out)
//   - not removed or collapsed
//   - height is ignored: it is recorded for only about 4% of them
// River length is the Open River Network length inside the waterbody. A
// segment belongs to the waterbody that holds its midpoint.
// =====================================================================

import { readFileSync, writeFileSync } from "node:fs";

const OBSTACLES = "https://services3.arcgis.com/Bb8lfThdhugyc4G3/arcgis/rest/services/River_Obstacles_Hub_-_Obstacles_Data_Public_View/FeatureServer/0";
const RIVERS = "https://services3.arcgis.com/Bb8lfThdhugyc4G3/arcgis/rest/services/OpenRiverNetwork_CaBA_ID/FeatureServer/0";
const PAGE = 1000;
const RETRIES = 3;

const waterbodies = Object.values(JSON.parse(readFileSync("data/waterbodies.json", "utf8")).waterbodies);
const { extent } = JSON.parse(readFileSync("data/clip-area.json", "utf8"));
const rules = JSON.parse(readFileSync("data/scorecard.json", "utf8")).measures.barriers.rating;
const envelope = JSON.stringify({ ...extent, spatialReference: { wkid: 4326 } });

async function getJson(url, params) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(`${url}/query?${new URLSearchParams(params)}`);
      const json = await response.json();
      if (json.error) throw new Error(json.error.message);
      return json;
    } catch (error) {
      if (attempt === RETRIES) throw error;
    }
  }
}

// Every feature in the area, a page at a time.
async function queryAll(url, params) {
  const found = [];
  for (let offset = 0; ; offset += PAGE) {
    const json = await getJson(url, {
      where: "1=1", geometry: envelope, geometryType: "esriGeometryEnvelope", inSR: "4326", outSR: "4326",
      resultOffset: String(offset), resultRecordCount: String(PAGE), f: "json", ...params,
    });
    found.push(...json.features);
    if (json.features.length < PAGE && !json.exceededTransferLimit) return found;
  }
}

const inRing = (x, y, ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

const boxes = waterbodies.map((waterbody) => {
  const points = waterbody.rings.flat();
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
});

// The index of the waterbody holding the point, or -1.
function waterbodyAt(x, y) {
  for (let i = 0; i < waterbodies.length; i++) {
    const [x0, y0, x1, y1] = boxes[i];
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    if (waterbodies[i].rings.some((ring) => inRing(x, y, ring))) return i;
  }
  return -1;
}

const kilometres = (a, b) => Math.hypot(
  (b[0] - a[0]) * 111.32 * Math.cos((a[1] * Math.PI) / 180),
  (b[1] - a[1]) * 110.57);

const [obstacles, rivers] = await Promise.all([
  queryAll(OBSTACLES, { outFields: "obstacle_type,origin,status", geometryPrecision: "6" }),
  queryAll(RIVERS, { outFields: "OBJECTID", geometryPrecision: "5" }),
]);

const riverKm = new Array(waterbodies.length).fill(0);
for (const river of rivers) {
  for (const path of river.geometry?.paths ?? []) {
    for (let i = 1; i < path.length; i++) {
      const middle = [(path[i][0] + path[i - 1][0]) / 2, (path[i][1] + path[i - 1][1]) / 2];
      const index = waterbodyAt(middle[0], middle[1]);
      if (index >= 0) riverKm[index] += kilometres(path[i - 1], path[i]);
    }
  }
}

const barriers = waterbodies.map(() => ({ total: 0, types: {} }));
let counted = 0;
for (const { attributes: a, geometry } of obstacles) {
  if (!geometry || !rules.origins.includes(a.origin)) continue;
  if (rules.leaveOutStatuses.includes(a.status)) continue;
  const index = waterbodyAt(geometry.x, geometry.y);
  if (index < 0) continue;
  const type = a.obstacle_type ?? "unknown";
  barriers[index].total++;
  barriers[index].types[type] = (barriers[index].types[type] ?? 0) + 1;
  counted++;
}

const output = {
  generatedOn: new Date().toISOString().slice(0, 10),
  about: "Counted barriers and river length per waterbody, from the River Obstacles layer and the Open River Network. Built by scripts/build-barriers.mjs; the rules are in data/scorecard.json (barriers).",
  waterbodies: Object.fromEntries(waterbodies.map((waterbody, i) => [waterbody.id, {
    riverKm: Math.round(riverKm[i] * 100) / 100,
    barriers: barriers[i].total,
    types: barriers[i].types,
  }])),
};
writeFileSync("data/barriers.json", `${JSON.stringify(output)}\n`);
console.log(`${obstacles.length} obstacles read, ${counted} counted in ${waterbodies.length} waterbodies, ${rivers.length} river segments.`);
