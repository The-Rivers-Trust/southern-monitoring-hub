// =====================================================================
// GUIDED TOUR
// A short walk through the hub for first-time users: a dimmed page with a
// spotlight on one part of it and a card that explains it, with Back /
// Next / Skip. Wording is in STEPS below - edit it there.
//
// It is not offered on phones (the layout is different and there is no
// room for the spotlight). The first time the hub opens on a bigger screen
// a small card offers it (main.js calls offerTour); after that it is only
// the "?" button in the header. Ported from the National River Survey and
// AQuA dashboards' tours. "Seen it" is remembered in the browser
// (localStorage) - if that isn't available the offer just shows again next
// time.
//
// Keys while it is open: right / left arrow or Enter go forward / back,
// Esc closes it. Other keys do nothing.
// =====================================================================

const SEEN_KEY = "southern-hub-tour-seen";
const PHONE = "(max-width: 720px)";
const GAP = 14; // card to spotlight
const PAD = 6; // spotlight around its target

const $ = (selector, root = document) => root.querySelector(selector);

// What a step can point at. Each returns an element, or a rectangle
// ({ left, top, right, bottom }), or null for a step with no target.
const visibleView = () => $(".view:not([hidden])");
const tabTitle = (view) => () => $(`calcite-tab-title[data-view="${view}"]`);
// The box round several elements.
const around = (els) => {
  const found = els.filter(Boolean);
  if (!found.length) return null;
  const rects = found.map((e) => e.getBoundingClientRect());
  return {
    left: Math.min(...rects.map((r) => r.left)),
    top: Math.min(...rects.map((r) => r.top)),
    right: Math.max(...rects.map((r) => r.right)),
    bottom: Math.max(...rects.map((r) => r.bottom)),
  };
};
const mapButtons = (...selectors) => () => around(selectors.map((selector) => $(selector, visibleView())));

// tab: the tab to be on for this step. placement: where the card sits
// relative to the target (bottom, top, left, right, inside, or center for
// a step with no target).
const STEPS = [
  {
    tab: "map",
    placement: "center",
    title: "Welcome to the Southern Monitoring Hub",
    body: "The hub brings together water quality readings, surveys, interventions and ratings for rivers across 11 catchment partnerships in the south of England. This short tour shows you around - it takes about a minute.",
  },
  {
    tab: "map",
    target: () => around([$("#partnershipSelect"), $("#waterbodySelect")]),
    placement: "bottom",
    title: "Choose a partnership and waterbody",
    body: "Show everything for one catchment partnership, and narrow it to a single waterbody if you like. Both apply on every tab.",
  },
  {
    tab: "map",
    target: tabTitle("map"),
    placement: "bottom",
    title: "Map Explorer",
    body: "The Southern Data Hub map: monitoring schemes, interventions, Environment Agency data, storm overflows and more, all in one place. Click a feature on the map to see its details.",
  },
  {
    tab: "map",
    target: mapButtons(".basemapAction", ".layersAction", ".legendAction"),
    placement: "left",
    title: "Change the map",
    body: "Use these buttons to change the background map, to turn layers on and off (and colour the water bodies by any of their WFD classifications), and to see the legend. The river network and its flow direction appear as you zoom in.",
  },
  {
    tab: "monitoring",
    target: () => $(".pickerPanel", visibleView()),
    placement: "right",
    title: "Determinand explorer",
    body: "Pick a year and a determinand, such as orthophosphate or nitrate. Readings from every dataset are pooled, grouped into hexagons that get finer as you zoom in, and coloured by their mean.",
  },
  {
    tab: "monitoring",
    target: () => $("arcgis-map", visibleView()),
    placement: "inside",
    title: "Click for the readings",
    body: "Click a hexagon or a water body to open its summary along the bottom: where the readings come from (with links to the Environment Agency's sites), how they spread, and how they have changed over the years.",
  },
  {
    tab: "monitoring",
    target: mapButtons(".legendAction", ".datasetAction"),
    placement: "left",
    title: "Legend and dataset information",
    body: "The legend shows the bands that colour the map. Dataset information explains each dataset's equipment and units, and which Environment Agency sites are and aren't included.",
  },
  {
    tab: "classification",
    target: tabTitle("classification"),
    placement: "bottom",
    title: "EA Classification explorer",
    body: "The Environment Agency's WFD classification at each monitoring site, round by round. Use the Coverage, Change and Status questions on the left to see where sites have improved, got worse, or sit in each status.",
  },
  {
    tab: "scorecards",
    target: tabTitle("scorecards"),
    placement: "bottom",
    title: "Scorecards",
    body: "Click a water body on the map to see its Catchment Health scorecard: a wheel of ratings for nutrients, biodiversity, habitat, barriers and more, with the data behind each one and a PDF report to download.",
  },
  {
    tab: "scorecards",
    target: () => $("#scorecardGuideButton"),
    placement: "right",
    title: "How the ratings are worked out",
    body: "The data and thresholds guide lists each measure's thresholds, where its data comes from and how much it needs before it is rated.",
  },
  {
    tab: "scorecards",
    target: () => $("#themeToggle"),
    placement: "bottom",
    title: "Light or dark",
    body: "Switch between the dark and light themes.",
  },
  {
    tab: "map",
    placement: "center",
    title: "You're ready to explore",
    body: "You can take this tour again at any time from the ? button at the top right.",
  },
];

let state = null; // { index, els, opener, onKey, onResize } while the tour is open

export function isPhone() {
  return window.matchMedia(PHONE).matches;
}

// ---------------------------------------------------------------------
// Start / stop
// ---------------------------------------------------------------------

export function startTour() {
  if (state || isPhone()) return;
  dismissOffer();
  const opener = document.activeElement;

  const backdrop = el("div", "tourBackdrop");
  const spotlight = el("div", "tourSpotlight");
  const card = el("div", "tourCard");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-labelledby", "tourTitle");
  card.setAttribute("aria-describedby", "tourBody");
  card.innerHTML = `
    <button type="button" class="tourClose" data-tour="close" aria-label="Close the tour">&times;</button>
    <p class="tourProgress" data-progress></p>
    <h2 id="tourTitle" class="tourTitle"></h2>
    <p id="tourBody" class="tourText"></p>
    <div class="tourActions">
      <button type="button" class="tourBtn tourBtn--quiet" data-tour="close">Skip tour</button>
      <span class="tourDots" data-dots aria-hidden="true"></span>
      <button type="button" class="tourBtn" data-tour="back">Back</button>
      <button type="button" class="tourBtn tourBtn--primary" data-tour="next">Next</button>
    </div>`;
  document.body.append(backdrop, spotlight, card);

  const onKey = (event) => {
    // Nothing else (the map shortcuts, say) should react while the tour is open.
    event.stopPropagation();
    if (event.key === "Escape") { event.preventDefault(); stopTour(); }
    else if (event.key === "ArrowRight") { event.preventDefault(); go(1); }
    else if (event.key === "ArrowLeft") { event.preventDefault(); go(-1); }
    else if (event.key === "Tab") trapFocus(event, card);
  };
  const onResize = () => {
    if (isPhone()) stopTour();
    else show(state.index, { switchTab: false });
  };
  card.addEventListener("click", (event) => {
    const action = event.target.closest("[data-tour]")?.dataset.tour;
    if (action === "next") go(1);
    else if (action === "back") go(-1);
    else if (action === "close") stopTour();
  });
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("resize", onResize);

  state = { index: 0, els: { backdrop, spotlight, card }, opener, onKey, onResize };
  markSeen();
  show(0, { switchTab: true });
}

export function stopTour() {
  if (!state) return;
  const { els, opener, onKey, onResize } = state;
  window.removeEventListener("keydown", onKey, true);
  window.removeEventListener("resize", onResize);
  Object.values(els).forEach((e) => e.remove());
  state = null;
  if (opener?.isConnected) opener.focus?.();
}

function go(step) {
  const next = state.index + step;
  if (next < 0) return;
  if (next >= STEPS.length) { stopTour(); return; }
  state.index = next;
  show(next, { switchTab: true });
}

// ---------------------------------------------------------------------
// One step
// ---------------------------------------------------------------------

async function show(index, { switchTab }) {
  const step = STEPS[index];
  const { spotlight, card } = state.els;

  if (switchTab && step.tab) await selectTab(step.tab);
  if (!state || state.index !== index) return; // closed or moved on while the tab changed

  $("[data-progress]", card).textContent = `Step ${index + 1} of ${STEPS.length}`;
  $("#tourTitle", card).textContent = step.title;
  $("#tourBody", card).textContent = step.body;
  $("[data-dots]", card).innerHTML = STEPS.map((_, i) => `<i class="${i === index ? "isOn" : ""}"></i>`).join("");
  const back = $('[data-tour="back"]', card);
  const next = $('[data-tour="next"]', card);
  back.hidden = index === 0;
  next.textContent = index === STEPS.length - 1 ? "Done" : index === 0 ? "Start tour" : "Next";

  const rect = toRect(step.target?.());
  if (rect) {
    spotlight.hidden = false;
    Object.assign(spotlight.style, {
      left: `${rect.left - PAD}px`, top: `${rect.top - PAD}px`,
      width: `${rect.right - rect.left + PAD * 2}px`, height: `${rect.bottom - rect.top + PAD * 2}px`,
    });
  } else {
    spotlight.hidden = true;
  }
  // A target as wide as the screen (the side panel on a tablet, where it sits
  // under the map) has no room beside it, so the card goes above it.
  let placement = rect ? step.placement : "center";
  if ((placement === "left" || placement === "right") && rect.right - rect.left > window.innerWidth * 0.5) placement = "top";
  place(card, rect, placement);
  next.focus({ preventScroll: true });
}

// Makes the tab current the way a click would, and waits for it to show.
async function selectTab(view) {
  if (visibleView()?.dataset.view === view) return;
  tabTitle(view)()?.click();
  await new Promise((resolve) => setTimeout(resolve, 450));
}

function toRect(target) {
  if (!target) return null;
  const r = target.getBoundingClientRect ? target.getBoundingClientRect() : target;
  return r.right - r.left > 0 && r.bottom - r.top > 0 ? r : null;
}

// Puts the card next to the target, kept on screen; flips to the other
// side when there isn't room.
function place(card, rect, placement) {
  const margin = 12;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = card.offsetWidth;
  const h = card.offsetHeight;
  let left;
  let top;

  if (!rect || placement === "center") {
    left = (vw - w) / 2;
    top = (vh - h) / 2;
  } else if (placement === "inside") {
    left = rect.left + (rect.right - rect.left - w) / 2;
    top = rect.top + (rect.bottom - rect.top - h) / 2;
  } else if (placement === "left" || placement === "right") {
    const roomRight = vw - rect.right - GAP - margin;
    const roomLeft = rect.left - GAP - margin;
    const useRight = placement === "right" ? roomRight >= w || roomRight >= roomLeft : roomLeft < w && roomRight > roomLeft;
    left = useRight ? rect.right + GAP + PAD : rect.left - w - GAP - PAD;
    top = rect.top;
  } else {
    const roomBelow = vh - rect.bottom - GAP - margin;
    const below = placement === "bottom" ? roomBelow >= h || roomBelow >= rect.top : roomBelow >= h && rect.top < h;
    top = below ? rect.bottom + GAP + PAD : rect.top - h - GAP - PAD;
    left = rect.left + (rect.right - rect.left - w) / 2;
  }
  card.style.left = `${Math.min(Math.max(margin, left), Math.max(margin, vw - w - margin))}px`;
  card.style.top = `${Math.min(Math.max(margin, top), Math.max(margin, vh - h - margin))}px`;
}

function trapFocus(event, card) {
  const focusable = [...card.querySelectorAll("button:not([hidden])")];
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!card.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
  else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}

function el(tag, className) {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

// ---------------------------------------------------------------------
// First visit
// ---------------------------------------------------------------------

function markSeen() {
  try { localStorage.setItem(SEEN_KEY, "1"); } catch (error) { /* private window etc. - it will just be offered again */ }
}

function hasSeen() {
  try { return localStorage.getItem(SEEN_KEY) === "1"; } catch (error) { return false; }
}

function dismissOffer() {
  $(".tourOffer")?.remove();
}

// A small card in the corner, once, on a screen big enough for the tour.
export function offerTour() {
  if (hasSeen() || isPhone() || $(".tourOffer")) return;
  const offer = el("div", "tourOffer");
  offer.setAttribute("role", "region");
  offer.setAttribute("aria-label", "Hub tour");
  offer.innerHTML = `
    <p class="tourOfferTitle">New here?</p>
    <p class="tourOfferText">Take a one-minute tour of the hub.</p>
    <div class="tourOfferActions">
      <button type="button" class="tourBtn tourBtn--quiet" data-offer="no">Not now</button>
      <button type="button" class="tourBtn tourBtn--primary" data-offer="yes">Take the tour</button>
    </div>`;
  offer.addEventListener("click", (event) => {
    const choice = event.target.closest("[data-offer]")?.dataset.offer;
    if (choice === "yes") startTour();
    else if (choice === "no") { markSeen(); dismissOffer(); }
  });
  document.body.append(offer);
}

// Wires the header button.
export function initTour(buttonEl) {
  buttonEl?.addEventListener("click", startTour);
}
