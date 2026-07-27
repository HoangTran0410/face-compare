// App shell: engine registry, deferred model loading, tab switching.
// Adapter modules are tiny JS — importing them is free; model downloads only
// happen inside engine.load(), which runs when a compare actually needs it.

import { initCompare } from "./compare.js";
import { initBatch } from "./batch.js";
import faceapiEngine from "./engines/faceapi.js";
import humanEngine from "./engines/human.js";
import onnxEngine from "./engines/onnx.js";
import insightEngine from "./engines/insight.js";

const ENGINES = {
  faceapi: faceapiEngine,
  human: humanEngine,
  onnx: onnxEngine,
  insight: insightEngine,
};

// approximate vendor bytes each engine fetches on first load (drives the bar;
// browser-cached loads finish instantly and skip straight to "ready")
const ENGINE_TOTALS = {
  faceapi: 13.2e6,
  human: 12.1e6,
  onnx: 51.9e6,
  insight: 26.8e6,
};

const statusEl = document.getElementById("engine-status");
const radios = [...document.querySelectorAll('input[name="engine"]')];

let selectedId = radios.find((r) => r.checked).value;
let currentEngine = null; // loaded engine matching the selection
const loadedIds = new Set();
let inflight = null; // { id, promise }
const changeListeners = [];

export function getEngine() {
  return currentEngine?.id === selectedId ? currentEngine : null;
}

export function onEngineChange(cb) {
  changeListeners.push(cb);
}

function setStatus(text, kind = "") {
  statusEl.textContent = text;
  statusEl.className = `engine-status mono ${kind}`;
}

function idleStatus() {
  const engine = ENGINES[selectedId];
  setStatus(loadedIds.has(selectedId)
    ? `${engine.label} ready.`
    : `${engine.label} selected — ${engine.downloadNote} downloads on first compare.`);
}

// ---------- model download progress ----------

const progressEl = document.getElementById("engine-progress");
const progressFill = document.getElementById("progress-fill");
const progressText = document.getElementById("progress-text");
window.__progressLog = []; // test/debug hook

const fmtMB = (b) => (b / 1e6).toFixed(1);

function showProgress(total) {
  progressFill.style.width = "0%";
  progressText.textContent = `0.0 / ${fmtMB(total)} MB`;
  progressEl.classList.remove("hidden");
}

function hideProgress() {
  progressEl.classList.add("hidden");
}

// Wrap fetch while fn runs: count streamed bytes of same-origin vendor files
// (model weights, wasm) and report them. Dynamic-imported JS bundles bypass
// fetch, so the bar tops out slightly early — it snaps to done on "ready".
async function withDownloadProgress(engineId, total, fn) {
  const origFetch = window.fetch;
  let received = 0;
  let frameQueued = false;
  const report = () => {
    window.__progressLog.push({ engine: engineId, bytes: received });
    if (frameQueued) return; // paint at most once per frame
    frameQueued = true;
    requestAnimationFrame(() => {
      frameQueued = false;
      const frac = Math.min(received / total, 1);
      progressFill.style.width = `${(frac * 100).toFixed(1)}%`;
      progressText.textContent = `${fmtMB(Math.min(received, total))} / ${fmtMB(total)} MB`;
    });
  };
  window.fetch = async (...args) => {
    const resp = await origFetch(...args);
    try {
      const url = typeof args[0] === "string" ? args[0] : args[0]?.url ?? "";
      if (!url.includes("vendor/") || !resp.ok || !resp.body) return resp;
      const counter = new TransformStream({
        transform(chunk, controller) {
          received += chunk.byteLength;
          report();
          controller.enqueue(chunk);
        },
      });
      return new Response(resp.body.pipeThrough(counter), {
        status: resp.status,
        statusText: resp.statusText,
        headers: resp.headers,
      });
    } catch {
      return resp;
    }
  };
  try {
    return await fn();
  } finally {
    window.fetch = origFetch;
  }
}

// ---------- deferred engine loading ----------

// Load the currently selected engine on demand. Called by the tabs the moment
// an analysis actually needs a model — never on page load or radio click.
export async function ensureEngine() {
  const id = selectedId;
  const engine = ENGINES[id];
  if (loadedIds.has(id)) {
    currentEngine = engine;
    return engine;
  }
  if (inflight?.id === id) return inflight.promise;

  const promise = (async () => {
    setStatus(`Loading ${engine.label} (${engine.downloadNote}, first time only)…`, "busy");
    showProgress(ENGINE_TOTALS[id]);
    radios.forEach((r) => (r.disabled = true));
    try {
      await withDownloadProgress(id, ENGINE_TOTALS[id], () => engine.load());
      loadedIds.add(id);
      if (selectedId !== id) return null; // user switched away mid-download
      currentEngine = engine;
      setStatus(`${engine.label} ready.`);
      return engine;
    } catch (err) {
      console.error(err);
      setStatus(`Failed to load ${engine.label} (${err?.message ?? err}) — pick another engine.`, "err");
      return null;
    } finally {
      hideProgress();
      radios.forEach((r) => (r.disabled = false));
      if (inflight?.promise === promise) inflight = null;
    }
  })();
  inflight = { id, promise };
  return promise;
}

radios.forEach((r) =>
  r.addEventListener("change", () => {
    if (!r.checked) return;
    selectedId = r.value;
    idleStatus();
    // tabs re-analyze; slots without images do nothing, so no download starts
    // until there is actual work for the engine
    changeListeners.forEach((cb) => cb());
  })
);

// ---------- tabs ----------

const tabs = [...document.querySelectorAll(".tab")];
tabs.forEach((btn) =>
  btn.addEventListener("click", () => {
    tabs.forEach((b) => {
      b.classList.toggle("active", b === btn);
      b.setAttribute("aria-selected", String(b === btn));
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${btn.dataset.tab}`);
    });
  })
);

export function activeTab() {
  return document.querySelector(".tab.active").dataset.tab;
}

// ---------- boot ----------

const app = { getEngine, ensureEngine, onEngineChange, activeTab };
initCompare(app);
initBatch(app);
idleStatus();
