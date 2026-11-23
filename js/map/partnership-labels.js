// =====================================================================
// PARTNERSHIP LABELS
// The catchment partnership names on the Map Explorer. The web map gives them
// in dark blue bold Arial with a hard white halo, which suits only a light
// map. These follow the theme: pale on the dark basemap, dark on the light
// one, in capitals with a soft halo.
// =====================================================================

import { getTheme, onThemeChange } from "../theme.js";

const LAYER = /CaBA_Partnerships/;
const NAME_FIELD = "CaBA_Catchment";

const COLOURS = {
  dark: { text: [226, 232, 240, 1], halo: [18, 22, 28, 0.85] },
  light: { text: [38, 56, 82, 1], halo: [255, 255, 255, 0.85] },
};

// Restyles the partnership layer's labels now, and again on a theme change.
export async function stylePartnershipLabels(map) {
  const layer = map.allLayers.find((candidate) => LAYER.test(candidate.url ?? ""));
  if (!layer) return;
  const [LabelClass] = await $arcgis.import(["@arcgis/core/layers/support/LabelClass.js"]);
  const apply = () => {
    const { text, halo } = COLOURS[getTheme()];
    layer.labelingInfo = [new LabelClass({
      labelExpressionInfo: { expression: `Upper($feature.${NAME_FIELD})` },
      labelPlacement: "always-horizontal",
      maxScale: 226584,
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
