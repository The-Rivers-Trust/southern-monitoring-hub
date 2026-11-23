// =====================================================================
// TOOL PANELS
// A map's Map layers, Basemap and Legend panels, as on the AQuA
// dashboard. Each has a button on the map (top right) and a panel that
// opens over the map, closed until its button is pressed. Only one is
// open at a time: opening one closes the others. Pressing an open
// panel's button, or its close icon, closes it.
//
// The legend can be docked with its pin button: it then stays open while
// the others open and close, beside them (.legendBeside), so it can be read
// while the layers are changed.
//
// Markup, in the map's tab <section>: a <calcite-action> per tool inside
// the <arcgis-map> (.layersAction, .basemapAction, .legendAction) and,
// after the map, a <calcite-panel> each (.layersPanel, .basemapPanel,
// .legendPanel).
// =====================================================================

const TOOLS = [
  { panel: ".layersPanel", action: ".layersAction" },
  { panel: ".basemapPanel", action: ".basemapAction" },
  { panel: ".legendPanel", action: ".legendAction" },
  { panel: ".datasetPanel", action: ".datasetAction" },
];

export function setupToolPanels(mapEl) {
  const view = mapEl.closest(".view");
  if (!view) return;
  const tools = TOOLS
    .map((tool) => ({ panel: view.querySelector(tool.panel), action: mapEl.querySelector(tool.action) }))
    .filter((tool) => tool.panel && tool.action);

  const legend = tools.find((tool) => tool.panel.classList.contains("legendPanel"))?.panel;
  let docked = false;
  const pin = document.createElement("calcite-action");
  pin.slot = "header-actions-end";
  pin.className = "dockAction";
  pin.scale = "s";

  // The legend moves aside only when another panel is open beside it.
  const sync = () => {
    tools.forEach((tool) => { tool.action.active = !tool.panel.closed; });
    if (legend) legend.classList.toggle("legendBeside", docked && !legend.closed && tools.some((tool) => tool.panel !== legend && !tool.panel.closed));
  };

  if (legend) {
    const showPin = () => {
      pin.icon = docked ? "pin-tear-f" : "pin-tear";
      pin.text = docked ? "Undock the legend" : "Dock the legend";
      pin.title = pin.text;
      pin.active = docked;
    };
    showPin();
    pin.addEventListener("click", () => { docked = !docked; showPin(); sync(); });
    legend.append(pin);
  }

  for (const tool of tools) {
    tool.action.addEventListener("click", () => {
      const open = tool.panel.closed;
      // A docked legend stays open while another panel is opened.
      const keepLegend = docked && tool.panel !== legend && !legend.closed;
      tools.forEach((other) => {
        other.panel.closed = other === tool ? !open : !(keepLegend && other.panel === legend);
      });
      sync();
    });
    tool.panel.addEventListener("calcitePanelClose", sync);
  }
}
