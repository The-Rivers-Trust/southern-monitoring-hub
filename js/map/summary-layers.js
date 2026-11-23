// =====================================================================
// SUMMARY LAYERS
// Zoomed out, each waterbody is shaded by its mean. Zoomed in, each
// waterbody splits into hexagons cut to its boundary, getting smaller
// with each zoom step. Each layer has its own scale range, so the map
// swaps them as you zoom. A hexagon level is only prepared once it's
// on screen, because cutting hexagons to shape is the slow part.
// =====================================================================

import {
  HEXAGON_LEVELS,
  WATERBODY_MAX_SCALE,
  hexagonKey,
  hexagonMayCrossBoundary,
  hexagonWidthLabel,
  summariseHexagons,
  summariseWaterbodies,
  toMercator,
} from "../aggregation.js";
import { PLACED_LAT_FIELD, PLACED_LON_FIELD, readingsFor, SITE_ID_FIELD, WATERBODY_FIELD, YEAR_FIELD } from "../data/readings-store.js";
import { estimateOf, isOnScale, mappedValue, stepIndex } from "../readings.js";
import { BAND_COLOURS, NEUTRAL, markerRing } from "../palette.js";
import { summarySourcesContent, summaryYearContent, comparisonContent as comparison } from "./popup.js";
import { appendHistory } from "./history.js";
import { detailSections } from "../ui/detail-sections.js";

const MERCATOR = { wkid: 3857 };
const FILL_OPACITY = 0.6; // see-through, so the basemap shows beneath

let fillLayer = null;
let hexagonLayers = [];
let outlineGraphics = [];
let waterbodiesById = new Map();
let sdk = null;
let drawn = null; // what the hexagons are showing, and which levels are ready
const mercatorRings = new Map();
const mercatorPolygons = new Map();

function colourWithAlpha(hex, alpha) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255, alpha];
}

async function ensureLayers(mapEl, waterbodies) {
  if (fillLayer) return;
  const [GraphicsLayer, Graphic, Polygon, intersectionOperator] = await $arcgis.import([
    "@arcgis/core/layers/GraphicsLayer.js",
    "@arcgis/core/Graphic.js",
    "@arcgis/core/geometry/Polygon.js",
    "@arcgis/core/geometry/operators/intersectionOperator.js",
  ]);
  sdk = { Graphic, Polygon, intersectionOperator };
  waterbodiesById = new Map(waterbodies.map((waterbody) => [waterbody.id, waterbody]));

  fillLayer = new GraphicsLayer({ title: "Waterbody summaries", maxScale: WATERBODY_MAX_SCALE });
  hexagonLayers = HEXAGON_LEVELS.map((level) => new GraphicsLayer({
    title: `Hexagons ${hexagonWidthLabel(level.widthMetres)}`,
    minScale: level.minScale,
    maxScale: level.maxScale,
  }));
  outlineGraphics = waterbodies.map((waterbody) => new Graphic({
    geometry: { type: "polygon", rings: waterbody.rings, spatialReference: { wkid: 4326 } },
    attributes: { partnership: waterbody.partnership, waterbodyId: waterbody.id },
    symbol: { type: "simple-fill", color: [0, 0, 0, 0], outline: { color: colourWithAlpha(NEUTRAL, 0.6), width: 0.5 } },
  }));
  const outlineLayer = new GraphicsLayer({ title: "Waterbody outlines", graphics: outlineGraphics });
  mapEl.map.layers.addMany([fillLayer, ...hexagonLayers, outlineLayer], 0);
}

// Every usable reading of this metric, pooled across datasets.
function summaryRows(loaded, sources, conventions, filters) {
  return sources.flatMap((source) =>
    readingsFor(loaded, source, conventions, filters).flatMap((graphic) => {
      const value = mappedValue(graphic.attributes[source.mapping.field], source.mapping);
      if (value === null) return [];
      const placedLon = graphic.attributes[PLACED_LON_FIELD];
      const estimate = estimateOf(graphic.attributes[source.mapping.field], source.mapping);
      return [{
        lon: placedLon ?? graphic.geometry.x,
        lat: graphic.attributes[PLACED_LAT_FIELD] ?? graphic.geometry.y,
        value,
        year: graphic.attributes[YEAR_FIELD],
        isEstimate: estimate !== null,
        estimate,
        isBeside: placedLon !== null,
        // Only the Environment Agency's sites are named in the summaries.
        siteName: graphic.attributes[source.dataset.fields.site] || null,
        isEa: source.dataset.id === "environment_agency",
        eaSiteName: source.dataset.id === "environment_agency" ? graphic.attributes[source.dataset.fields.site] || null : null,
        eaSiteId: source.dataset.id === "environment_agency" ? graphic.attributes[SITE_ID_FIELD] || null : null,
        waterbodyId: graphic.attributes[WATERBODY_FIELD],
        record: graphic,
        source,
        sourceLabel: source.dataset.label,
      }];
    }));
}

function waterbodyInMercator(id) {
  if (!mercatorRings.has(id)) {
    mercatorRings.set(id, waterbodiesById.get(id).rings.map((ring) => ring.map(([lon, lat]) => toMercator(lon, lat))));
  }
  return mercatorRings.get(id);
}

function waterbodyPolygon(id) {
  if (!mercatorPolygons.has(id)) {
    mercatorPolygons.set(id, new sdk.Polygon({ rings: waterbodyInMercator(id), spatialReference: MERCATOR }));
  }
  return mercatorPolygons.get(id);
}

function hexagonShape(summary) {
  const hexagon = new sdk.Polygon({ rings: [summary.ring], spatialReference: MERCATOR });
  if (!hexagonMayCrossBoundary(summary.ring, waterbodyInMercator(summary.waterbodyId))) return hexagon;
  return sdk.intersectionOperator.execute(hexagon, waterbodyPolygon(summary.waterbodyId));
}

function fillHexagonLevel(index) {
  if (!drawn || drawn.ready.has(index)) return;
  drawn.ready.add(index);
  const { widthMetres } = HEXAGON_LEVELS[index];
  const place = `this ${hexagonWidthLabel(widthMetres)} hexagon of the waterbody`;
  hexagonLayers[index].graphics.addMany(summariseHexagons(drawn.rows, widthMetres).map((summary) =>
    drawn.graphicFor(summary, hexagonShape(summary), place, widthMetres)));
}

// The summary graphic for a place clicked earlier, in what is drawn now:
// { waterbodyId, cellKey, widthMetres }, with the last two empty for a
// whole waterbody. Null if that place has no readings in this view.
export function findSummaryGraphic({ waterbodyId, cellKey, widthMetres }) {
  if (!drawn) return null;
  if (!widthMetres) return fillLayer.graphics.find((graphic) => graphic.attributes.waterbodyId === waterbodyId) ?? null;
  const index = HEXAGON_LEVELS.findIndex((level) => level.widthMetres === widthMetres);
  if (index === -1) return null;
  fillHexagonLevel(index);
  return hexagonLayers[index].graphics.find((graphic) => graphic.attributes.cellKey === cellKey) ?? null;
}

// Prepares the hexagon level for a map scale, if there is one.
export function fillVisibleHexagons(scale) {
  const index = HEXAGON_LEVELS.findIndex((level) => scale <= level.minScale && scale > level.maxScale);
  if (index !== -1) fillHexagonLevel(index);
}

// Redraws the summaries for a metric, year and partnership.
export async function showSummaries(mapEl, { catalog, loaded, metric, sources, theme, year, partnership, waterbody = null, waterbodies }) {
  const { conventions } = catalog;
  await ensureLayers(mapEl, waterbodies);

  outlineGraphics.forEach((graphic) => {
    graphic.visible = (partnership === null || graphic.attributes.partnership === partnership)
      && (waterbody === null || graphic.attributes.waterbodyId === waterbody);
  });
  fillLayer.graphics.removeAll();
  hexagonLayers.forEach((layer) => layer.graphics.removeAll());
  drawn = null;
  if (!sources.every(({ mapping }) => isOnScale(mapping, metric))) return { active: false, outsideCount: 0, besideCount: 0 };

  const rows = summaryRows(loaded, sources, conventions, { year, partnership, waterbody });
  const inWaterbody = rows.filter((row) => row.waterbodyId !== null);

  // Everything ever recorded in one place, whatever the year filter.
  const placeHistory = ({ waterbodyId, cellKey, widthMetres }) => summaryRows(loaded, sources, conventions, {})
    .filter((row) => row.waterbodyId === waterbodyId && (!widthMetres || hexagonKey(row, widthMetres) === cellKey));

  const graphicFor = (summary, geometry, place, widthMetres = null) => {
    const waterbody = waterbodiesById.get(summary.waterbodyId);
    const { ring, ...attributes } = summary;
    return new sdk.Graphic({
      geometry,
      attributes: { ...attributes, place, waterbodyName: waterbody.name, widthMetres, reportedYear: year },
      symbol: {
        type: "simple-fill",
        color: colourWithAlpha(BAND_COLOURS[stepIndex(summary.mean, metric.scale.breaks)], FILL_OPACITY),
        outline: { color: markerRing(theme), width: 0.5 },
      },
      popupTemplate: {
        title: "", // the panel shows its sections without a title
        content: ({ graphic }) => detailSections(
          [
            { title: "Data sources", content: summarySourcesContent(graphic.attributes) },
            { title: year === null ? "All years" : `${year}`, content: summaryYearContent(graphic.attributes, metric) },
            ...(comparison(graphic.attributes, metric) ? [{ title: "Environment Agency vs Citizen Science / Local Monitoring", content: comparison(graphic.attributes, metric) }] : []),
          ],
          (container) => appendHistory(container, {
            catalog,
            loaded,
            metric,
            placeName: graphic.attributes.widthMetres ? "this hexagon" : "this waterbody",
            startYear: null, // the whole record, whatever year is picked
            getRows: () => placeHistory(graphic.attributes),
          }),
        ),
      },
    });
  };

  fillLayer.graphics.addMany(summariseWaterbodies(inWaterbody).map((summary) => graphicFor(
    summary,
    { type: "polygon", rings: waterbodiesById.get(summary.waterbodyId).rings, spatialReference: { wkid: 4326 } },
    "this waterbody",
  )));

  drawn = { rows: inWaterbody, graphicFor, ready: new Set() };
  fillVisibleHexagons(mapEl.scale);

  return {
    active: true,
    outsideCount: rows.length - inWaterbody.length,
    besideCount: inWaterbody.filter((row) => row.isBeside).length,
  };
}
