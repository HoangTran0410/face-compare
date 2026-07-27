// Batch tab (1 vs N): reference face vs every face in every added image.

import { createSlot } from "./slot.js";

export function initBatch(app) {
  const dropzone = document.getElementById("batch-drop");
  const input = dropzone.querySelector("input[type=file]");
  const progressEl = document.getElementById("batch-progress");
  const table = document.getElementById("batch-table");
  const tbody = table.querySelector("tbody");

  // { file, img, faces: [{box, embedding, thumb}], error, engineId }
  const items = [];
  let runToken = 0;

  const refSlot = createSlot(document.getElementById("slot-ref"), {
    ensureEngine: app.ensureEngine,
    onChange: () => render(),
  });

  function cropThumb(img, box) {
    const pad = 0.2;
    const sx = Math.max(0, box.x - box.w * pad);
    const sy = Math.max(0, box.y - box.h * pad);
    const sw = Math.min(img.naturalWidth - sx, box.w * (1 + 2 * pad));
    const sh = Math.min(img.naturalHeight - sy, box.h * (1 + 2 * pad));
    const c = document.createElement("canvas");
    c.width = 96;
    c.height = 96;
    c.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, 96, 96);
    return c.toDataURL("image/jpeg", 0.8);
  }

  async function processItem(item, engine) {
    item.error = null;
    if (!item.img) {
      const url = URL.createObjectURL(item.file);
      const img = new Image();
      img.src = url;
      try {
        await img.decode();
        item.img = img;
      } catch {
        item.error = "unreadable file";
        return;
      }
    }
    try {
      const faces = await engine.analyze(item.img);
      item.faces = faces.map((f) => ({ ...f, thumb: cropThumb(item.img, f.box) }));
      item.engineId = engine.id;
      if (faces.length === 0) item.error = "no face found";
    } catch (err) {
      console.error(err);
      item.error = `analysis failed: ${err?.message ?? err}`;
    }
  }

  async function process() {
    const myToken = ++runToken;
    for (const item of items) {
      if (myToken !== runToken) return; // superseded (engine switch / new run)
      const engine = await app.ensureEngine(); // downloads models on first use
      if (myToken !== runToken) return;
      if (!engine) break;
      if (item.engineId === engine.id && (item.faces || item.error)) continue;
      await processItem(item, engine);
      render();
    }
    render();
  }

  function render() {
    const engine = app.getEngine();
    const done = items.filter((it) => it.error || it.engineId === engine?.id).length;
    const nFaces = items.reduce(
      (n, it) => n + (it.engineId === engine?.id ? it.faces?.length ?? 0 : 0), 0);
    progressEl.textContent = items.length
      ? `${done}/${items.length} images · ${nFaces} faces`
      : "";

    const ref = refSlot.getSelected();
    if (!engine || items.length === 0) {
      table.classList.add("hidden");
      return;
    }
    if (ref && refSlot.engineId() !== engine.id) return; // reference re-analysis pending
    if (!ref) {
      if (items.length) progressEl.textContent += " — add a reference face to rank them";
      table.classList.add("hidden");
      return;
    }

    const rows = [];
    const errRows = [];
    for (const item of items) {
      if (item.error) {
        errRows.push(
          `<tr><td></td><td>${item.file.name}</td><td class="num">–</td>` +
          `<td><span class="tag err">${item.error}</span></td></tr>`);
        continue;
      }
      if (item.engineId !== engine.id || !item.faces) continue;
      for (const face of item.faces) {
        const res = engine.compare(ref.embedding, face.embedding);
        rows.push({ res, html:
          `<td><img class="face-thumb" src="${face.thumb}" alt=""></td>` +
          `<td>${item.file.name}</td>` +
          `<td class="num">${res.percent.toFixed(1)}% <span style="opacity:.5">(${res.metric} ${res.score.toFixed(3)})</span></td>` +
          `<td><span class="tag ${res.samePerson ? "match" : "nomatch"}">` +
          `${res.samePerson ? "same" : "different"}</span></td>` });
      }
    }
    rows.sort((a, b) => b.res.percent - a.res.percent);
    tbody.innerHTML =
      rows.map((r) => `<tr class="${r.res.samePerson ? "pass" : ""}">${r.html}</tr>`).join("") +
      errRows.join("");
    table.classList.toggle("hidden", rows.length + errRows.length === 0);
  }

  function addFiles(files) {
    const imgs = [...files].filter((f) => f.type.startsWith("image/"));
    if (!imgs.length) return;
    for (const file of imgs) items.push({ file, img: null, faces: null, error: null, engineId: null });
    process();
  }

  dropzone.addEventListener("click", () => input.click());
  input.addEventListener("change", () => {
    addFiles(input.files);
    input.value = "";
  });
  dropzone.addEventListener("dragover", (ev) => {
    ev.preventDefault();
    dropzone.classList.add("dragover");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
  dropzone.addEventListener("drop", (ev) => {
    ev.preventDefault();
    dropzone.classList.remove("dragover");
    addFiles(ev.dataTransfer?.files ?? []);
  });

  document.addEventListener("paste", (ev) => {
    if (app.activeTab() !== "batch") return;
    const files = [...(ev.clipboardData?.files ?? [])];
    if (!files.length) return;
    if (!refSlot.hasImage()) refSlot.setFile(files[0]);
    else addFiles(files);
  });

  app.onEngineChange(async () => {
    await refSlot.reanalyze();
    process(); // engineId mismatch makes every item recompute with the new engine
  });
}
