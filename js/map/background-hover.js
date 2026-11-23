// =====================================================================
// BACKGROUND HOVER
// While the National Soil Map or the CEH Land Cover Map is showing, a small
// label next to the pointer names the soil or land cover under it. The soil
// map is a feature layer, so it is read from the features under the pointer;
// land cover is a WMS, so it asks the service (GetFeatureInfo).
// =====================================================================

const SOIL_FIELD = "SOILSCAPE";
const SOIL = /National Soil Map/i;
const LAND_COVER = /Land Cover/i;

async function landCoverAt(view, layer, point) {
  const e = view.extent;
  const name = layer.allSublayers?.getItemAt(0)?.name ?? layer.sublayers?.getItemAt(0)?.name;
  const params = new URLSearchParams({
    service: "WMS", version: "1.3.0", request: "GetFeatureInfo",
    layers: name, query_layers: name, styles: "",
    crs: "EPSG:3857", bbox: [e.xmin, e.ymin, e.xmax, e.ymax].join(","),
    width: Math.round(view.width), height: Math.round(view.height),
    i: Math.round(point.x), j: Math.round(point.y), info_format: "text/plain",
  });
  const text = await (await fetch(`${layer.url.split("?")[0]}?${params}`)).text();
  return /^\s*class = '([^']*)'/m.exec(text)?.[1] ?? "";
}

export function initBackgroundHover(mapEl) {
  const find = (pattern) => mapEl.map.allLayers.find((layer) => pattern.test(layer.title ?? ""));
  const soil = find(SOIL);
  const landCover = find(LAND_COVER);
  if (!soil && !landCover) return;

  const tip = document.createElement("div");
  tip.className = "mapHoverTip";
  tip.hidden = true;
  mapEl.parentElement.append(tip);
  let latest = 0;
  let shown = "";
  const hide = () => { latest++; tip.hidden = true; shown = ""; };
  const showing = (layer) => layer?.visible && (layer.minScale === 0 || mapEl.view.scale <= layer.minScale);

  mapEl.addEventListener("arcgisViewPointerMove", async (event) => {
    const useSoil = showing(soil);
    const useLandCover = !useSoil && showing(landCover);
    if (!useSoil && !useLandCover) {
      if (!tip.hidden) hide();
      return;
    }
    const point = event.detail;
    const request = ++latest;
    if (!useSoil) await new Promise((resolve) => setTimeout(resolve, 120)); // not on every pixel moved
    if (request !== latest) return;
    let name = "";
    try {
      if (useSoil) {
        const { results } = await mapEl.hitTest(point, { include: [soil] });
        name = results.find((result) => result.type === "graphic")?.graphic.attributes?.[SOIL_FIELD] ?? "";
      } else {
        name = await landCoverAt(mapEl.view, landCover, point);
      }
    } catch {
      return;
    }
    if (request !== latest) return;
    if (!name) {
      hide();
      return;
    }
    if (name !== shown) {
      tip.textContent = name;
      shown = name;
    }
    const box = mapEl.getBoundingClientRect();
    const parent = tip.parentElement.getBoundingClientRect();
    tip.hidden = false;
    // Beside the pointer, flipped to the left near the right-hand edge.
    const flip = point.x + tip.offsetWidth + 24 > box.width;
    tip.style.left = `${box.left - parent.left + point.x + (flip ? -tip.offsetWidth - 14 : 14)}px`;
    tip.style.top = `${box.top - parent.top + point.y + 14}px`;
  });
  mapEl.addEventListener("pointerleave", hide);
}
