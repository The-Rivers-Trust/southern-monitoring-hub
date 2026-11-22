// =====================================================================
// SCORECARD GUIDE
// The "Data and thresholds guide" dialog: how the scorecard rates a
// waterbody and, for each measure, what it is, its thresholds, where the
// data comes from and what it needs. The thresholds and minimums come from
// data/scorecard.json, data/catalog.json and the scorecard settings, read
// when the guide opens, so it always says what the scorecard does. The full
// detail is in docs/scorecards.md.
// =====================================================================

import { el } from "../dom.js";
import { CATCHMENT_HEALTH_SPOKES, INVASIVE_PLANT_FIELDS, METRICS, RATING_BANDS, SCORECARD } from "./config.js";
import { dateRangeDescription } from "./date-range.js";

const MEASURE_DESCRIPTIONS = {
  wildlife: "How often surveys record an indicator species, and how widely the sightings spread across the species.",
  invasives: "How many different invasive plant species have been seen in the waterbody.",
  invertebrates: "The share of Riverfly samples that show a confirmed breach of their trigger level.",
  action: "How many Nature-Based Solutions interventions have been delivered in the waterbody.",
  habitatCondition: "How varied and natural the river's physical habitat is, from Modular River Survey (MoRPh) surveys. Scored 0 to 10.",
  barriers: "How many mapped artificial barriers (weirs, culverts, sluices and similar) there are per 10 km of river.",
  visiblePollution: "The share of surveys that show at least one visible sign of pollution.",
};

const count = (value) => value.toLocaleString("en-GB");
const plural = (n, word, many = `${word}s`) => `${count(n)} ${n === 1 ? word : many}`;
const number = (value) => String(Number(value.toPrecision(4)));

// A rate as a fraction and a percentage: "1 in 20 (5%)".
function rateText(value) {
  if (value === 0) return "0%";
  const inverse = 1 / value;
  const percent = `${Number((value * 100).toPrecision(3))}%`;
  return Math.abs(inverse - Math.round(inverse)) < 1e-9 ? `1 in ${Math.round(inverse)} (${percent})` : percent;
}

function bandCell(rank) {
  const band = RATING_BANDS[rank];
  const cell = el("th");
  cell.scope = "row";
  const swatch = el("span", "guideSwatch");
  swatch.style.background = band.color;
  cell.append(swatch, band.label);
  return cell;
}

function table(headings, rows) {
  const node = el("table", "guideTable");
  const head = el("tr");
  headings.forEach((heading) => {
    const cell = el("th", null, heading);
    cell.scope = "col";
    head.append(cell);
  });
  node.append(head);
  rows.forEach((cells) => {
    const row = el("tr");
    cells.forEach((cell) => row.append(typeof cell === "string" ? el("td", null, cell) : cell));
    node.append(row);
  });
  return node;
}

// ---- Thresholds ----

// Nutrients: the catalogue's bands, worded as ratings.
function nutrientRows(catalogMetric) {
  const breaks = catalogMetric.scale.breaks;
  const unit = `${catalogMetric.unit}${catalogMetric.basis ? ` as ${catalogMetric.basis}` : ""}`;
  return RATING_BANDS.map((_, rank) => {
    let condition;
    if (rank === 0) condition = breaks[0] === 0 ? `0 ${unit} (only a true zero)` : `Up to ${breaks[0]} ${unit}`;
    else if (rank < breaks.length) condition = `Above ${breaks[rank - 1]}, up to ${breaks[rank]} ${unit}`;
    else condition = `Above ${breaks.at(-1)} ${unit}`;
    return [bandCell(rank), condition];
  });
}

// Counts where more is better (wildlife, action). steps: best first.
function higherRows(steps, noun, many, noneIsNoData) {
  const rows = RATING_BANDS.map((_, rank) => {
    if (rank === 0) return [bandCell(rank), `${plural(steps[0], noun, many)} or more`];
    if (rank < steps.length) {
      const low = steps[rank];
      const high = steps[rank - 1] - 1;
      return [bandCell(rank), low === high ? plural(low, noun, many) : `${count(low)} to ${plural(high, noun, many)}`];
    }
    const below = steps.at(-1);
    if (noneIsNoData) {
      if (below === 1) return [bandCell(rank), "Not used: none shows as no data (grey) instead"];
      return [bandCell(rank), below === 2 ? plural(1, noun, many) : `1 to ${plural(below - 1, noun, many)}`];
    }
    return [bandCell(rank), below === 1 ? "None" : `Fewer than ${plural(below, noun, many)}`];
  });
  // None at all, when that's no data rather than a rating.
  if (noneIsNoData) rows.push([noDataCell(), "None"]);
  return rows;
}

function noDataCell() {
  const cell = el("th");
  cell.scope = "row";
  cell.append(el("span", "guideSwatch isNoData"), "No data");
  return cell;
}

// Shares where more is better (the wildlife score), as percentages.
function higherRateRows(steps) {
  const percent = (value) => `${Number((value * 100).toPrecision(3))}%`;
  return RATING_BANDS.map((_, rank) => {
    if (rank === 0) return [bandCell(rank), `${percent(steps[0])} or more`];
    if (rank < steps.length) return [bandCell(rank), `${percent(steps[rank])} to under ${percent(steps[rank - 1])}`];
    return [bandCell(rank), `Under ${percent(steps.at(-1))}`];
  });
}

// Whole counts where less is better (invasives).
function lowerCountRows(steps, noun, many) {
  return RATING_BANDS.map((_, rank) => {
    if (rank === 0) return [bandCell(rank), steps[0] === 0 ? "None" : `${plural(steps[0], noun, many)} or fewer`];
    if (rank < steps.length) {
      const low = steps[rank - 1] + 1;
      const high = steps[rank];
      return [bandCell(rank), low === high ? plural(low, noun, many) : `${count(low)} to ${plural(high, noun, many)}`];
    }
    return [bandCell(rank), `${plural(steps.at(-1) + 1, noun, many)} or more`];
  });
}

// Rates where less is better (invertebrates).
function lowerRows(steps, format) {
  return RATING_BANDS.map((_, rank) => {
    if (rank === 0) return [bandCell(rank), steps[0] === 0 ? `None (${format(0)})` : `Up to ${format(steps[0])}`];
    if (rank < steps.length) return [bandCell(rank), `More than ${format(steps[rank - 1])}, up to ${format(steps[rank])}`];
    return [bandCell(rank), `More than ${format(steps.at(-1))}`];
  });
}

function thresholdTable(key, catalog) {
  const metric = METRICS.find((candidate) => candidate.key === key);
  if (metric) return table(["Rating", "Waterbody's " + metric.aggregation], nutrientRows(catalog.metrics.find((m) => m.id === metric.catalogId)));
  if (key === "wildlife") return table(["Rating", "Wildlife score"], higherRateRows(SCORECARD.wildlifeScoreMin));
  if (key === "invasives") return table(["Rating", "Invasive species seen"], lowerCountRows(SCORECARD.invasiveRichnessMax, "species", "species"));
  if (key === "invertebrates") return table(["Rating", "Samples with a confirmed breach"], lowerRows(SCORECARD.invertebrateBreachRateMax, rateText));
  if (key === "visiblePollution") return table(["Rating", "Surveys with any visible sign of pollution"], lowerRows(SCORECARD.visiblePollutionRateMax, rateText));
  if (key === "habitatCondition") {
    const steps = SCORECARD.habitatScoreMin;
    return table(["Rating", "Habitat complexity score (0-10)"], RATING_BANDS.map((_, rank) => {
      if (rank === 0) return [bandCell(rank), `${steps[0]} or more`];
      if (rank < steps.length) return [bandCell(rank), `${steps[rank]} to under ${steps[rank - 1]}`];
      return [bandCell(rank), `Under ${steps.at(-1)}`];
    }));
  }
  if (key === "barriers") return table(["Rating", "Artificial barriers per 10 km of river"], lowerRows(SCORECARD.barriersMax, (value) => `${value} per 10 km`));
  if (key === "action") return table(["Rating", "Delivered interventions"], higherRows(SCORECARD.actionCountMin, "intervention", "interventions", SCORECARD.actionNoneIsNoData));
  return el("p", "note", "No thresholds set.");
}

// ---- What each measure needs, and how it's counted ----

const NEEDS = {
  habitatCondition: () => `At least ${plural(SCORECARD.habitat.minSubreaches, "subreach", "subreaches")}, or one of ${SCORECARD.habitat.orModulesInOneSubreach} modules.`,
  invertebrates: () => `At least ${plural(SCORECARD.invertebrateMinSites, "site")} and ${plural(SCORECARD.invertebrateMinSamples, "sample")} in the period.`,
  barriers: () => `At least ${SCORECARD.barriers.minRiverKm} km of mapped river in the waterbody.`,
  action: () => "No minimum, but a waterbody with none delivered isn't rated.",
};
const needsLine = (key, isSurvey) => (NEEDS[key]
  ? NEEDS[key]()
  : `At least ${plural(SCORECARD.nrsMinSites, "site")} and ${plural(SCORECARD.nrsMinSurveys, isSurvey ? "survey" : "reading")} in the period.`);

function notes(key) {
  const metric = METRICS.find((candidate) => candidate.key === key);
  if (metric) return [`Rated on the ${metric.aggregation} of every reading in the waterbody.`];
  if (key === "wildlife") {
    return [
      `Indicator species: ${SCORECARD.wildlifeSpecies.join(", ")}.`,
      "The score is the share of surveys with an indicator species, weighted by how evenly the sightings spread across the species. Sightings of one species score far lower than the same number spread across many.",
    ];
  }
  if (key === "invasives") {
    return [`Looked for: ${INVASIVE_PLANT_FIELDS.map((field) => field.label).join(", ")}.`, "A species counts once if any survey or MoRPh module records it."];
  }
  if (key === "invertebrates") {
    const from = new Date(SCORECARD.riverflyFloor).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    return [`Only samples from ${from} on, taken and judged against the site's trigger level, count.`];
  }
  if (key === "visiblePollution") return ["A survey with several signs counts once."];
  if (key === "habitatCondition") {
    const h = SCORECARD.habitat;
    return [
      `Not limited to the period: the latest surveys from the last ${plural(h.withinYears, "year")} count.`,
      `Earlier surveys are replaced place by place. A module is left out only if a later survey has a module within ${h.supersededWithinMetres} m of it, so pre-project modules that haven't been surveyed again still count, even in a subreach where others have.`,
      "There is no official good or poor value, so the thresholds are set from the southern data.",
    ];
  }
  if (key === "action") return ["Counts interventions with status Delivered, whenever they were delivered."];
  if (key === "barriers") {
    return [
      "Natural obstacles and barriers recorded as removed or collapsed are left out. Height is ignored.",
      "Not limited to the period: barriers are counted as mapped now.",
      "The bands are centred on England's average of about 7.5 barriers per 10 km (Jones et al. 2019). It's a benchmark, not a standard.",
      "It counts mapped barriers only, so it's a minimum, and it doesn't show whether fish can pass them.",
    ];
  }
  return [];
}

function measureSection(spoke, sub, measure, catalog) {
  const section = el("section", "guideMeasure");
  section.id = `guide-${sub.key}`;
  section.append(el("h4", null, sub.label));
  const metric = METRICS.find((candidate) => candidate.key === sub.key);
  const catalogMetric = metric && catalog.metrics.find((m) => m.id === metric.catalogId);
  section.append(el("p", null, metric
    ? `The ${metric.aggregation} ${catalogMetric.label.toLowerCase()} across every reading, in ${catalogMetric.unit}${catalogMetric.basis ? ` as ${catalogMetric.basis}` : ""}.`
    : MEASURE_DESCRIPTIONS[sub.key] ?? ""));

  section.append(thresholdTable(sub.key, catalog));

  const isSurvey = measure?.sources.some((source) => source.signs || source.dataset === "morph");
  const list = el("ul");
  const names = (measure?.sources ?? []).map((source) => source.name);
  if (names.length) list.append(el("li", null, `Data: ${names.join(", ")}.`));
  list.append(el("li", null, needsLine(sub.key, isSurvey)));
  notes(sub.key).forEach((line) => list.append(el("li", null, line)));
  section.append(list);
  return section;
}

// ---- General sections ----

function bandKey() {
  const key = el("ul", "guideBandKey");
  RATING_BANDS.forEach((band) => {
    const item = el("li");
    const swatch = el("span", "guideSwatch");
    swatch.style.background = band.color;
    item.append(swatch, band.label);
    key.append(item);
  });
  const none = el("li");
  const swatch = el("span", "guideSwatch isNoData");
  none.append(swatch, "No data");
  key.append(none);
  return key;
}

function generalSections() {
  const parts = [];
  parts.push(el("h3", null, "How the scorecard works"));
  parts.push(el("p", null, "Each waterbody is rated on eight themes, each made of one or more measures. Every measure is rated on the same five-step scale:"));
  parts.push(bandKey());
  const how = el("ul");
  [
    "A measure without enough data isn't rated, and shows as no data (grey).",
    "A theme's rating is the average of its rated measures; the overall rating is the average of the rated themes. Themes not yet assessed don't count.",
    `Counts use the period chosen in the scorecard panel, currently ${dateRangeDescription()}. Habitat and Barriers are the exceptions, as explained below.`,
    "Only readings and surveys inside a waterbody's boundary count.",
    "Readings are converted to the measure's unit first. Ranges count at the bottom of the range, and readings below a detection limit count as 0.",
    "The Data sources panel can switch a dataset off for a measure. It's then left out of the rating, charts and PDF.",
  ].forEach((line) => how.append(el("li", null, line)));
  parts.push(how);
  parts.push(el("p", "guideProvisional", "These thresholds are a provisional first pass, not a reviewed standard. The nutrient bands are the agreed National River Survey bands."));
  return parts;
}

export function renderGuide(container, { file, catalog }) {
  const parts = [...generalSections()];
  const wired = CATCHMENT_HEALTH_SPOKES.filter((spoke) => spoke.wired);

  // Contents, to jump to a measure.
  const contents = el("nav", "guideContents");
  contents.setAttribute("aria-label", "Measures");
  contents.append(el("h3", null, "Measures"));
  const contentsList = el("ul");
  wired.forEach((spoke) => spoke.subs.filter((sub) => file.measures[sub.key]).forEach((sub) => {
    const item = el("li");
    const link = el("a", null, `${spoke.label}: ${sub.label}`);
    link.href = `#guide-${sub.key}`;
    link.addEventListener("click", (event) => {
      event.preventDefault();
      container.querySelector(`#guide-${sub.key}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    item.append(link);
    contentsList.append(item);
  }));
  contents.append(contentsList);
  parts.unshift(contents);

  for (const spoke of wired) {
    const theme = el("section", "guideTheme");
    theme.append(el("h3", null, spoke.label));
    spoke.subs.filter((sub) => file.measures[sub.key]).forEach((sub) => theme.append(measureSection(spoke, sub, file.measures[sub.key], catalog)));
    parts.push(theme);
  }

  parts.push(el("h3", null, "Measures not yet assessed"));
  const later = el("ul");
  CATCHMENT_HEALTH_SPOKES.forEach((spoke) => {
    const subs = spoke.subs.filter((sub) => !spoke.wired || !file.measures[sub.key]);
    if (subs.length) later.append(el("li", null, `${spoke.label}: ${subs.map((sub) => sub.label).join(", ")}`));
  });
  parts.push(later);

  container.replaceChildren(...parts);
}
