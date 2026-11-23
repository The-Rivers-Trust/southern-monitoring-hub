// =====================================================================
// SELECTED WATERBODY OUTLINE
// When the header's waterbody drop-down has a waterbody chosen, each map
// outlines it, so it is clear which one the tab is showing.
// =====================================================================

import { getTheme } from "../theme.js";

const layers = new WeakMap(); // map element -> its outline layer

// A fine, slightly see-through line: enough to find the waterbody, not to
// shout over the map.
const OUTLINE = { dark: [255, 255, 255, 0.75], light: [40, 55, 75, 0.7] };
const OUTLINE_WIDTH = 1.5;

// Draws the waterbody ({ rings }) on the map, or clears it for null. Does
// nothing for a map that isn't ready yet; call it again when it is.
export async function outlineWaterbody(mapEl, waterbody) {
  if (!mapEl.ready) return;
  const [GraphicsLayer, Graphic] = await $arcgis.import(["@arcgis/core/layers/GraphicsLayer.js", "@arcgis/core/Graphic.js"]);
  let layer = layers.get(mapEl);
  if (!layer) {
    layer = new GraphicsLayer({ title: "Selected waterbody", listMode: "hide" });
    layers.set(mapEl, layer);
  }
  // On top of everything, including layers added since.
  if (mapEl.map.layers.indexOf(layer) !== mapEl.map.layers.length - 1) mapEl.map.add(layer);
  layer.removeAll();
  if (!waterbody) return;
  layer.add(new Graphic({
    geometry: { type: "polygon", rings: waterbody.rings, spatialReference: { wkid: 4326 } },
    symbol: { type: "simple-fill", color: [0, 0, 0, 0], outline: { color: OUTLINE[getTheme()], width: OUTLINE_WIDTH } },
  }));
}
