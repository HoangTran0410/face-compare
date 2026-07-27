// Compare tab (1 vs 1): two slots, per-engine result + accumulation table.

import { createSlot } from "./slot.js";

export function initCompare(app) {
  const resultPanel = document.getElementById("compare-result");
  const pctEl = document.getElementById("cmp-pct");
  const captionEl = document.getElementById("cmp-caption");
  const verdictEl = document.getElementById("cmp-verdict");
  const rawEl = document.getElementById("cmp-raw");
  const historyTable = document.getElementById("cmp-history");
  const historyBody = historyTable.querySelector("tbody");
  const historyRows = new Map(); // engine id -> tr

  function clearResults() {
    resultPanel.classList.add("hidden");
    historyTable.classList.add("hidden");
    historyBody.innerHTML = "";
    historyRows.clear();
  }

  function renderResult(engine, res) {
    pctEl.textContent = res.percent.toFixed(1);
    captionEl.textContent = `above ~${Math.round(engine.thresholdPercent)}% ⇒ likely same person`;
    verdictEl.textContent = res.samePerson ? "SAME PERSON" : "DIFFERENT PERSON";
    verdictEl.className = `verdict ${res.samePerson ? "match" : "nomatch"}`;
    rawEl.textContent =
      `${engine.label} · ${res.metric} = ${res.score.toFixed(4)} · threshold ${res.threshold}`;
    resultPanel.classList.remove("hidden");

    const tr = historyRows.get(engine.id) ?? document.createElement("tr");
    tr.className = res.samePerson ? "pass" : "";
    tr.innerHTML =
      `<td>${engine.label}</td><td class="num">${res.metric}</td>` +
      `<td class="num">${res.score.toFixed(4)}</td><td class="num">${res.percent.toFixed(1)}%</td>` +
      `<td><span class="tag ${res.samePerson ? "match" : "nomatch"}">` +
      `${res.samePerson ? "same" : "different"}</span></td>`;
    if (!historyRows.has(engine.id)) {
      historyBody.appendChild(tr);
      historyRows.set(engine.id, tr);
    }
    historyTable.classList.remove("hidden");
  }

  function update(reason) {
    if (reason === "image") clearResults();
    if (reason === "selection") {
      // a different face invalidates rows computed for the previous face
      historyBody.innerHTML = "";
      historyRows.clear();
      historyTable.classList.add("hidden");
    }
    const engine = app.getEngine();
    const a = slotA.getSelected();
    const b = slotB.getSelected();
    // embeddings from different engines are not comparable
    if (!engine || !a || !b ||
        slotA.engineId() !== engine.id || slotB.engineId() !== engine.id) return;
    const res = engine.compare(a.embedding, b.embedding);
    window.__lastResult = {
      engine: engine.id,
      score: res.score,
      percent: res.percent,
      samePerson: res.samePerson,
    };
    renderResult(engine, res);
  }

  const opts = { ensureEngine: app.ensureEngine, onChange: update };
  const slotA = createSlot(document.getElementById("slot-a"), opts);
  const slotB = createSlot(document.getElementById("slot-b"), opts);

  app.onEngineChange(async () => {
    await slotA.reanalyze();
    await slotB.reanalyze();
  });

  document.addEventListener("paste", (ev) => {
    if (app.activeTab() !== "compare") return;
    const file = [...(ev.clipboardData?.files ?? [])][0];
    if (!file) return;
    const target = !slotA.hasImage() ? slotA : !slotB.hasImage() ? slotB : slotB;
    target.setFile(file);
  });
}
