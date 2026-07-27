// Image slot: file picker + drag-drop + face-box overlay + face selection.
// Used by both Compare slots and the Batch reference slot.

export function createSlot(root, { ensureEngine, onChange }) {
  const input = root.querySelector("input[type=file]");
  const drop = root.querySelector(".drop");
  const hint = root.querySelector(".drop-hint");
  const stage = root.querySelector(".stage");
  const img = stage.querySelector("img");
  const boxesEl = stage.querySelector(".boxes");
  const msgEl = root.querySelector(".slot-msg");

  const state = { img: null, faces: [], selected: -1, analyzing: false, engineId: null };

  function msg(text, err = false) {
    msgEl.textContent = text;
    msgEl.className = `slot-msg mono${err ? " err" : ""}`;
  }

  function renderBoxes() {
    boxesEl.innerHTML = "";
    if (!state.img) return;
    const nw = state.img.naturalWidth;
    const nh = state.img.naturalHeight;
    state.faces.forEach((face, i) => {
      const el = document.createElement("div");
      el.className = `face-box${i === state.selected ? " selected" : ""}`;
      el.style.left = `${(face.box.x / nw) * 100}%`;
      el.style.top = `${(face.box.y / nh) * 100}%`;
      el.style.width = `${(face.box.w / nw) * 100}%`;
      el.style.height = `${(face.box.h / nh) * 100}%`;
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        state.selected = i;
        renderBoxes();
        msg("Face selected.");
        onChange("selection");
      });
      boxesEl.appendChild(el);
    });
  }

  async function analyze() {
    state.faces = [];
    state.selected = -1;
    state.engineId = null;
    renderBoxes();
    if (!state.img) return;
    msg("Loading engine…");
    const engine = await ensureEngine(); // downloads models on first use
    if (!engine) {
      msg("Engine not available — pick another engine.", true);
      return;
    }
    state.analyzing = true;
    msg("Detecting faces…");
    try {
      state.faces = await engine.analyze(state.img);
      state.engineId = engine.id;
    } catch (err) {
      console.error(err);
      msg(`Detection failed: ${err?.message ?? err}`, true);
      state.analyzing = false;
      return;
    }
    state.analyzing = false;
    if (state.faces.length === 0) {
      msg("No face found — try a clearer image.", true);
    } else if (state.faces.length === 1) {
      state.selected = 0;
      msg("1 face — auto-selected.");
    } else {
      msg(`${state.faces.length} faces — click the one to use.`);
    }
    renderBoxes();
    onChange("faces");
  }

  async function setFile(file) {
    if (!file || !file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    const el = new Image();
    el.src = url;
    try {
      await el.decode();
    } catch {
      msg("Cannot read this file as an image.", true);
      URL.revokeObjectURL(url);
      return;
    }
    if (state.img) URL.revokeObjectURL(img.src);
    state.img = el;
    img.src = url;
    hint.classList.add("hidden");
    stage.classList.remove("hidden");
    drop.classList.add("has-image");
    onChange("image");
    await analyze();
  }

  // interactions
  drop.addEventListener("click", () => input.click());
  input.addEventListener("change", () => input.files[0] && setFile(input.files[0]));
  drop.addEventListener("dragover", (ev) => {
    ev.preventDefault();
    drop.classList.add("dragover");
  });
  drop.addEventListener("dragleave", () => drop.classList.remove("dragover"));
  drop.addEventListener("drop", (ev) => {
    ev.preventDefault();
    drop.classList.remove("dragover");
    const file = ev.dataTransfer?.files?.[0];
    if (file) setFile(file);
  });

  return {
    root,
    setFile,
    reanalyze: analyze,
    hasImage: () => !!state.img,
    getImage: () => state.img,
    getSelected: () => (state.selected >= 0 ? state.faces[state.selected] : null),
    engineId: () => state.engineId,
    faceCount: () => state.faces.length,
  };
}
