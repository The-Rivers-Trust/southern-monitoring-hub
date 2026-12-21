// =====================================================================
// FEEDBACK
// The header's Feedback button opens a Survey123 form in a dialog - the
// same form as the National River Survey Data Dashboard. The form is shared by several
// apps, so it's told which app the feedback is from (the app_id question,
// free text). Clicking outside the dialog doesn't close it, so a
// half-written comment isn't lost by accident.
//
// The form is embedded with Survey123's JavaScript API rather than a
// plain iframe, so it can take the hub's dark or light colours
// (setTheme) - including when the theme is switched with it open.
//
// Survey123 takes a second or two to load a form, so it's loaded ahead of
// time: once the page has gone quiet, a form is built inside the (closed)
// dialog, ready to show. Closing the dialog throws it away and builds a
// fresh one the same way, so there's always a blank form after sending.
// Opened before one is ready, the dialog shows a spinner until it is. If
// the API can't load, the plain form is embedded instead.
//
// Survey123's page asks "Leave site? Changes you made may not be saved"
// on the way out, even for a form nobody has touched. The form is
// sandboxed without allow-modals, which stops it asking.
// =====================================================================

import { IS_DEVELOPMENT } from "../environment.js";
import { onThemeChange } from "../theme.js";

const ITEM_ID = "c2bef7836c3942b8a2a0186eed912ea3";
const FORM_URL = `https://survey123.arcgis.com/share/${ITEM_ID}`;
const API_URL = "https://survey123.arcgis.com/api/jsapi/";
// Test feedback from the development site is named apart, to filter out.
const APP_ID = IS_DEVELOPMENT ? "Southern Monitoring Hub (development)" : "Southern Monitoring Hub";
const CONTAINER_ID = "feedbackForm";
// How long after start-up (or after closing) to wait for a quiet moment.
const PRELOAD_DELAY_MS = 3000;
// Everything the form needs, but not allow-modals - see above.
const SANDBOX = "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads";

// Spaces as %20: Survey123 would keep a "+" as it is.
const formLink = `${FORM_URL}?field:app_id=${encodeURIComponent(APP_ID)}`;

let apiLoading = null;
let body = null; // the dialog's .feedbackBody
let loader = null; // its spinner
let form = null; // the current Survey123WebForm, ready or loading
let preloadTimer = 0;

// Loads the API script once; resolves false if it can't.
function loadApi() {
  apiLoading ??= new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = API_URL;
    script.onload = () => resolve(typeof window.Survey123WebForm === "function");
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
  return apiLoading;
}

// The form's colours, from the page's current Calcite (dark or light)
// colours - read live, so they follow the theme switch.
function formTheme() {
  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue(name).trim();
  const text = color("--calcite-color-text-1");
  const surface = color("--calcite-color-foreground-1");
  return {
    header: { backgroundColor: color("--calcite-color-foreground-2"), textColor: text },
    form: {
      backgroundColor: surface,
      backgroundOpacity: 1,
      textColor: text,
      primaryColor: color("--calcite-color-brand"),
      primaryTextColor: color("--calcite-color-text-inverse"),
      inputTextColor: text,
      inputBackgroundColor: color("--calcite-color-background"),
    },
    webpage: { backgroundColor: surface },
  };
}

function showLoader(show) {
  loader.hidden = !show;
}

function embedPlain() {
  const frame = document.createElement("iframe");
  frame.title = "Feedback form";
  frame.setAttribute("sandbox", SANDBOX);
  frame.src = formLink;
  body.querySelector(`#${CONTAINER_ID}`)?.remove();
  body.append(frame);
  showLoader(false);
}

// Sandboxes the iframe the API is about to add to the container. A sandbox
// only counts if it's set before the iframe starts loading, and the API
// has no option for it, so it's set as the iframe is being added.
function sandboxIframe(container) {
  container.appendChild = (node) => {
    if (node instanceof HTMLIFrameElement) node.setAttribute("sandbox", SANDBOX);
    return Node.prototype.appendChild.call(container, node);
  };
}

// Builds a form in the dialog (open or not). It stays hidden, with the
// spinner showing, until it has loaded and taken the theme's colours.
async function buildForm() {
  if (form || body.querySelector(`#${CONTAINER_ID}`)) return;
  const container = document.createElement("div");
  container.id = CONTAINER_ID;
  container.className = "feedbackForm isLoading";
  body.append(container);

  if (!(await loadApi())) {
    container.remove();
    return; // opening the dialog embeds the plain form instead
  }
  if (!container.isConnected) return; // closed and cleared meanwhile

  sandboxIframe(container);
  const instance = new window.Survey123WebForm({
    container: CONTAINER_ID,
    itemId: ITEM_ID,
    questionValue: { app_id: APP_ID },
    onFormLoaded: async () => {
      container.querySelector("iframe")?.setAttribute("title", "Feedback form");
      try {
        await instance.setTheme(formTheme());
      } finally {
        container.classList.remove("isLoading");
        showLoader(false);
      }
    },
  });
  form = instance;
}

// Builds the next form once the page is quiet, so it's ready to open.
function schedulePreload() {
  clearTimeout(preloadTimer);
  preloadTimer = setTimeout(() => {
    const build = () => buildForm().catch((error) => console.warn("Southern Monitoring Hub: couldn't preload the feedback form:", error));
    if ("requestIdleCallback" in window) requestIdleCallback(build, { timeout: 5000 });
    else build();
  }, PRELOAD_DELAY_MS);
}

export function initFeedback(button, dialog) {
  body = dialog.querySelector(".feedbackBody");
  loader = body.querySelector(".feedbackLoader");

  button.addEventListener("click", async () => {
    clearTimeout(preloadTimer);
    const container = body.querySelector(`#${CONTAINER_ID}`);
    showLoader(!container || container.classList.contains("isLoading"));
    dialog.open = true;
    if (container) return; // ready, or loading and will show itself
    try {
      await buildForm();
      if (!body.querySelector(`#${CONTAINER_ID}`) && dialog.open) embedPlain(); // API unavailable
    } catch (error) {
      console.warn("Southern Monitoring Hub: themed feedback form failed, using the plain one:", error);
      embedPlain();
    }
  });

  dialog.addEventListener("calciteDialogClose", () => {
    form = null;
    body.querySelectorAll(`#${CONTAINER_ID}, iframe`).forEach((el) => el.remove());
    schedulePreload(); // a fresh form for next time
  });

  // A form still loading takes the colours when it finishes, so a failure
  // here (not loaded yet) doesn't matter.
  onThemeChange(() => Promise.resolve(form?.setTheme(formTheme())).catch(() => {}));

  if (document.readyState === "complete") schedulePreload();
  else window.addEventListener("load", schedulePreload, { once: true });
}
