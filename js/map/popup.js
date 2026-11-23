// =====================================================================
// POP-UP
// One reading: what was recorded, how it was mapped, and what we do and
// don't know about how it was measured.
// =====================================================================

import { el } from "../dom.js";
import { provenanceText } from "../catalog.js";
import { describeReading } from "../readings.js";
import { PARTNERSHIP_FIELD } from "../data/readings-store.js";
import { summaryStrip } from "./summary-strip.js";

function formatDate(epoch, time) {
  if (epoch === null || epoch === undefined) return "Not recorded";
  // UTC, so a midnight date can't slip to the previous day.
  const date = new Date(epoch).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return time ? `${date}, ${time}` : date;
}

function safePhotoUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch (e) {
    return null;
  }
}

const popupRoot = () => el("div", "readingPopup");

function detailsTable(rows) {
  const table = el("table");
  for (const [label, value] of rows) {
    const row = el("tr");
    const cell = el("td");
    cell.append(value instanceof Node ? value : document.createTextNode(String(value ?? "")));
    row.append(el("th", null, label), cell);
    table.append(row);
  }
  return table;
}

const roundValue = (value) => String(Number(value.toPrecision(3)));

const readings = (count) => `${count} reading${count === 1 ? "" : "s"}`;

// One line per way a reading fell short of exact: what was recorded, and
// what it counts as.
function estimateLine(group, unitText) {
  const limits = group.limits.slice(0, 3).map((limit) => `${roundValue(limit)}${unitText}`);
  const limitText = (word) => (limits.length ? `, recorded as ${word} ${limits.join(" or ")}` : "");
  const sources = group.sources.map(([label, count]) => `${label} (${count})`).join(", ");
  const text = {
    range: ["Recorded as a range", `${readings(group.count)}. Counted at the bottom of each range, so 2–5 would count as 2.`],
    step: ["Read off a colour chart", `${readings(group.count)}. Counted at the step read.`],
    below: ["Below the limit of detection", `${readings(group.count)}${limitText("below")}. Counted as 0.`],
    above: ["Beyond the limit of detection", `${readings(group.count)}${limitText("above")}. Counted at the limit, so the true value is higher.`],
  }[group.kind];
  const line = el("li");
  line.append(el("strong", null, `${text[0]}: `), `${text[1]} From ${sources}.`);
  return line;
}

// Where citizen science or local readings weren't exact values.
// Laboratory datasets with reliable limits are never counted here.
function estimatesNote(summary, unitText) {
  const total = summary.estimates.reduce((sum, group) => sum + group.count, 0);
  const note = el("div", "rangesNote");
  note.setAttribute("role", "note");
  const list = el("ul");
  summary.estimates.forEach((group) => list.append(estimateLine(group, unitText)));
  note.append(
    el("p", "rangesNoteTitle", `Not exact values: ${total} of ${readings(summary.count)}`),
    list,
    el("p", null, "So the mean may be lower than the true value."),
  );
  return note;
}

// The Environment Agency's sites behind the readings: name and how many
// readings, longest first, with the rest counted.
const MAX_SITES_SHOWN = 12;
const EA_SAMPLING_POINT_URL = "https://environment.data.gov.uk/water-quality/sampling-point/";
function eaSiteRows(sites) {
  if (!sites?.length) return [];
  // Each site links to its page on the Environment Agency's water quality site.
  const list = el("span");
  sites.slice(0, MAX_SITES_SHOWN).forEach(([name, count, id], i) => {
    if (i) list.append(", ");
    if (id) {
      const link = el("a", null, name);
      link.href = `${EA_SAMPLING_POINT_URL}${encodeURIComponent(id)}`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.title = `${id} on the Environment Agency's water quality site`;
      list.append(link);
    } else {
      list.append(name);
    }
    list.append(` (${count})`);
  });
  if (sites.length > MAX_SITES_SHOWN) list.append(`, and ${sites.length - MAX_SITES_SHOWN} more`);
  return [[sites.length === 1 ? "EA site" : `EA sites (${sites.length})`, list]];
}

// Section 1: where the readings come from.
export function summarySourcesContent(summary) {
  const root = popupRoot();
  root.append(detailsTable([
    ["Waterbody", summary.waterbodyName],
    ["Waterbody ID", summary.waterbodyId],
    ["Area", summary.widthMetres ? `${summary.widthMetres} m hexagon` : "Whole waterbody"],
    ...summary.sourceCounts.map(([label, count]) => [label, `${count} reading${count === 1 ? "" : "s"}`]),
    ...eaSiteRows(summary.eaSites),
  ]));
  return root;
}

// Section 2: the readings in the year chosen (or all years), on the strip.
export function summaryYearContent(summary, metric) {
  const root = popupRoot();
  root.append(summaryStrip(summary, metric));
  root.append(el("p", "readingNote", `From ${summary.count} reading${summary.count === 1 ? "" : "s"} in ${summary.place}. Zoom in for more detail.`));
  if (summary.estimates.length) root.append(estimatesNote(summary, ` ${metric.unit}`));
  if (summary.besideCount) {
    root.append(el("p", "readingNote", `Includes ${summary.besideCount} reading${summary.besideCount === 1 ? "" : "s"} from just outside the waterbody boundary, such as a tidal river channel.`));
  }
  return root;
}

// How far apart the two means are, as a share of the Environment Agency's.
const GAP_LEVELS = [
  { upTo: 5, key: "same", title: "Broadly the same", icon: "check-circle" },
  { upTo: 20, key: "small", title: "Slightly different", icon: "information" },
  { upTo: 50, key: "large", title: "Noticeably different", icon: "exclamation-mark-circle" },
  { upTo: Infinity, key: "major", title: "Very different", icon: "exclamation-mark-triangle" },
];

function gapCard(eaMean, localMean, unit) {
  const difference = localMean - eaMean;
  // With nothing from the Environment Agency to compare against, any
  // difference is the largest.
  const percent = difference === 0 ? 0 : eaMean === 0 ? Infinity : (Math.abs(difference) / Math.abs(eaMean)) * 100;
  const level = GAP_LEVELS.find((candidate) => percent <= candidate.upTo);
  const higher = difference > 0;

  const card = el("div", `gapCard gapCard--${level.key}`);
  card.setAttribute("role", "note");
  const icon = document.createElement("calcite-icon");
  icon.icon = level.icon;
  icon.scale = "l";
  icon.className = "gapIcon";
  const text = el("div", "gapText");
  text.append(el("div", "gapTitle", level.title));
  if (level.key === "same") {
    text.append(el("div", "gapDetail", `The means are within 5% of each other (${roundValue(Math.abs(difference))}${unit} apart).`));
  } else {
    const how = percent === Infinity ? "" : ` (${Math.round(percent)}%)`;
    const arrow = document.createElement("calcite-icon");
    arrow.icon = higher ? "arrow-up" : "arrow-down";
    arrow.scale = "s";
    const line = el("div", "gapDetail");
    line.append(arrow, ` Citizen Science / Local Monitoring averages ${roundValue(Math.abs(difference))}${unit} ${higher ? "higher" : "lower"} than the Environment Agency${how}.`);
    text.append(line);
  }
  card.append(icon, text);
  return card;
}

// Section 3: the Environment Agency's readings beside everyone else's (citizen
// science and local monitoring), as means. Null unless both are here.
export function comparisonContent(summary, metric) {
  const ea = summary.readings.filter((reading) => reading.ea);
  const local = summary.readings.filter((reading) => !reading.ea);
  if (!ea.length || !local.length) return null;
  const mean = (list) => list.reduce((sum, reading) => sum + reading.value, 0) / list.length;
  const unit = metric.unit ? ` ${metric.unit}` : "";
  const eaMean = mean(ea);
  const localMean = mean(local);
  const line = (list, average) => `${roundValue(average)}${unit} (from ${readings(list.length)})`;

  const root = popupRoot();
  root.append(detailsTable([
    ["Environment Agency", line(ea, eaMean)],
    ["Citizen Science / Local Monitoring", line(local, localMean)],
  ]));
  root.append(gapCard(eaMean, localMean, unit));
  return root;
}

export const reportTitle = (metric, year) => `${metric.label}, ${year === null ? "all years" : year}`;

export function popupContent(attributes, { dataset, mapping, metric, conventions }) {
  const { fields } = dataset;
  const { unknownText } = conventions;
  const reading = describeReading(attributes[mapping.field], mapping, conventions);
  const asBasis = metric.basis ? ` as ${metric.basis}` : "";

  const root = popupRoot();

  root.append(el("p", "readingValue", reading ? `${reading.headline}${asBasis}` : "No reading"));
  if (reading?.note) root.append(el("p", "readingNote", reading.note));
  if (reading?.originalHeadline) {
    root.append(el("p", "readingNote", `Recorded as ${reading.originalHeadline} as ${mapping.basis.value}, converted to ${metric.basis} (× ${mapping.toMetricUnit}).`));
  }
  if (reading?.isFlagged) root.append(el("p", "readingFlag", "This value looks suspect and may not be a real reading."));

  const rows = [
    ["Site", attributes[fields.site] || "Not recorded"],
    ["Sampled", formatDate(attributes[fields.date], attributes[fields.time])],
    ...(fields.river ? [["River", attributes[fields.river] || "Not recorded"]] : []),
    ...(fields.group ? [["Group", attributes[fields.group] || "Not recorded"]] : []),
    ["Partnership", attributes[PARTNERSHIP_FIELD]],
    ["Dataset", dataset.label],
    ["Equipment", provenanceText(mapping.equipment, mapping.equipment.name, unknownText.equipment)],
    ["Unit", provenanceText(mapping.unit, mapping.unit.value, unknownText.unit)],
  ];
  if (mapping.basis) {
    rows.push(["Recorded as", provenanceText(mapping.basis, mapping.basis.value, unknownText.basis)]);
  }
  root.append(detailsTable(rows));

  const photo = fields.photo ? safePhotoUrl(attributes[fields.photo]) : null;
  if (photo) {
    const link = el("a", "photoLink", "View photo");
    link.href = photo;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    root.append(link);
  }
  return root;
}
