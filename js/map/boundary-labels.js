// =====================================================================
// BOUNDARY LABELS
// The names on the Map Explorer's boundary layers: catchment partnerships,
// Rivers Trusts and Wildlife Trusts. The web map gives them in its own
// colours and fonts, which suit only a light map. These follow the theme:
// pale on the dark basemap, dark on the light one, in capitals with a soft
// halo. Each layer keeps the zoom range the web map gave its labels.
// =====================================================================

import { getTheme, onThemeChange } from "../theme.js";

// The layer is found by its address; the label is this field in capitals.
const BOUNDARIES = [
  { url: /CaBA_Partnerships/, field: "CaBA_Catchment" },
  { url: /Rivers_Trusts_England_Wales_Ireland/, field: "OrgName" },
  { url: /Wildlife_Trust_Boundaries/, field: "Trust" },
];

const COLOURS = {
  dark: { text: [226, 232, 240, 1], halo: [18, 22, 28, 0.85] },
  light: { text: [38, 56, 82, 1], halo: [255, 255, 255, 0.85] },
};

// Restyles each boundary layer's labels now, and again on a theme change.
export async function styleBoundaryLabels(map) {
  const [LabelClass] = await $arcgis.import(["@arcgis/core/layers/support/LabelClass.js"]);
  for (const { url, field } of BOUNDARIES) {
    const layer = map.allLayers.find((candidate) => url.test(candidate.url ?? ""));
    if (!layer) continue;
    await layer.load(); // its labels are read from the web map, with their zoom range
    const { minScale = 0, maxScale = 0 } = layer.labelingInfo?.[0] ?? {};
    const apply = () => {
      const { text, halo } = COLOURS[getTheme()];
      layer.labelingInfo = [new LabelClass({
        labelExpressionInfo: { expression: `Upper($feature.${field})` },
        labelPlacement: "always-horizontal",
        minScale,
        maxScale,
        symbol: {
          type: "text",
          color: text,
          haloColor: halo,
          haloSize: 1.5,
          font: { family: "Noto Sans", size: 9, weight: "bold" },
        },
      })];
      layer.labelsVisible = true;
    };
    apply();
    onThemeChange(apply);
  }
}
