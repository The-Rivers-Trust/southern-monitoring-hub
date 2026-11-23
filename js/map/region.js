// =====================================================================
// REGION
// The shape the header's filters narrow the maps to: the whole southern
// region, one catchment partnership, or one waterbody. Pulled in a little
// from the edge, so a neighbour that only touches the edge, or sits on it, is
// left out. Anything with a real part inside is still found.
// =====================================================================

const EDGE_INSET_METRES = 50;

// A Polygon in longitude and latitude. waterbody is { rings }, or null.
export async function regionGeometry(area, partnership, waterbody) {
  const [Polygon, geodesicBufferOperator] = await $arcgis.import([
    "@arcgis/core/geometry/Polygon.js",
    "@arcgis/core/geometry/operators/geodesicBufferOperator.js",
  ]);
  await geodesicBufferOperator.load();
  const rings = waterbody
    ? waterbody.rings
    : area.partnerships.filter((candidate) => partnership === null || candidate.name === partnership).flatMap((shape) => shape.rings);
  const polygon = new Polygon({ rings, spatialReference: { wkid: 4326 } });
  return geodesicBufferOperator.execute(polygon, -EDGE_INSET_METRES, { unit: "meters" }) ?? polygon;
}
