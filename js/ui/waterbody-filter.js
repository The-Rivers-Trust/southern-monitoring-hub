// The waterbody drop-down in the header, beside the catchment partnership
// one. It lists the waterbodies of the chosen partnership (all of them when
// that is "All"), and picking one narrows every tab to it.
import { shortPartnershipName } from "./partnership-filter.js";

const ALL = "all";

// One label per waterbody id. A name used by more than one waterbody (the
// 68 "Coastal catchment"s) is numbered within its partnership, such as
// "Coastal catchment (Test & Itchen, 1)". The numbers only tell them apart.
export function waterbodyLabels(waterbodies) {
  const sameName = new Map();
  waterbodies.forEach((waterbody) => {
    sameName.set(waterbody.name, (sameName.get(waterbody.name) ?? 0) + 1);
  });
  const counters = new Map();
  const labels = new Map();
  [...waterbodies].sort((a, b) => a.id.localeCompare(b.id)).forEach((waterbody) => {
    if (sameName.get(waterbody.name) === 1) {
      labels.set(waterbody.id, waterbody.name);
      return;
    }
    const key = `${waterbody.partnership}|${waterbody.name}`;
    const number = (counters.get(key) ?? 0) + 1;
    counters.set(key, number);
    labels.set(waterbody.id, `${waterbody.name} (${shortPartnershipName(waterbody.partnership ?? "Outside the partnerships")}, ${number})`);
  });
  return labels;
}

// Fills the drop-down. onChange gets the chosen waterbody, or null for all.
// Returns { setPartnership(name), labelFor(id) }.
export function renderWaterbodyFilter(selectEl, waterbodies, partnership, onChange) {
  const labels = waterbodyLabels(waterbodies);
  const byId = new Map(waterbodies.map((waterbody) => [waterbody.id, waterbody]));
  const labelFor = (id) => labels.get(id) ?? id;

  function fill(name) {
    selectEl.replaceChildren();
    const addOption = (value, label) => {
      const option = document.createElement("calcite-option");
      option.value = value;
      option.label = label;
      selectEl.append(option);
    };
    addOption(ALL, "All waterbodies");
    // Waterbodies can only be chosen once a partnership has been.
    selectEl.disabled = name === null;
    if (name === null) {
      selectEl.value = ALL;
      return;
    }
    waterbodies
      .filter((waterbody) => waterbody.partnership === name)
      .sort((a, b) => labelFor(a.id).localeCompare(labelFor(b.id), "en-GB", { numeric: true }))
      .forEach((waterbody) => addOption(waterbody.id, labelFor(waterbody.id)));
    selectEl.value = ALL;
  }

  fill(partnership);
  selectEl.addEventListener("calciteSelectChange", () => {
    const chosen = selectEl.value === ALL ? null : byId.get(selectEl.value);
    onChange(chosen ? { ...chosen, label: labelFor(chosen.id) } : null);
  });

  return {
    // A different partnership: its waterbodies, with none chosen.
    setPartnership: fill,
    labelFor,
  };
}
