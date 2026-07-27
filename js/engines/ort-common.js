// Shared onnxruntime-web plumbing for the ONNX-based engines (SFace, InsightFace):
// runtime + YuNet detector session (loaded once, reused) and ArcFace-template
// alignment producing 112×112 RGBA pixels.

import { umeyama, ARCFACE_DST } from "./umeyama.js";
import { decodeYunet, prepInput } from "./yunet.js";

let ortPromise = null;
let yunetPromise = null;

export function loadOrt() {
  ortPromise ??= (async () => {
    const ort = await import("../../vendor/onnx/ort.wasm.bundle.min.mjs");
    ort.env.wasm.wasmPaths = new URL("../../vendor/onnx/", import.meta.url).href;
    ort.env.wasm.numThreads = 1; // GitHub Pages: no COOP/COEP, no threads
    return ort;
  })();
  return ortPromise;
}

export async function createSession(url) {
  const ort = await loadOrt();
  return ort.InferenceSession.create(url, { executionProviders: ["wasm"] });
}

function loadYunet() {
  yunetPromise ??= createSession("vendor/onnx/yunet.onnx");
  return yunetPromise;
}

// Detect all faces; boxes + 5-point landmarks in original-image coords.
export async function detectFaces(source) {
  const ort = await loadOrt();
  const yunet = await loadYunet();
  const prep = prepInput(source);
  const res = await yunet.run({
    [yunet.inputNames[0]]: new ort.Tensor("float32", prep.data, [1, 3, prep.h, prep.w]),
  });
  const inv = 1 / prep.scale;
  return decodeYunet(res, prep.w, prep.h, 0.6, 0.3).map((d) => ({
    box: { x: d.box.x * inv, y: d.box.y * inv, w: d.box.w * inv, h: d.box.h * inv },
    landmarks5: d.landmarks5.map(([x, y]) => [x * inv, y * inv]),
  }));
}

// Warm the shared detector during engine.load() so model downloads happen
// under the loading progress UI, not on first image.
export function preloadDetector() {
  return loadYunet();
}

// RGBA pixel data of the face aligned to the ArcFace 112×112 template.
export function alignedRgba(source, landmarks5) {
  const M = umeyama(landmarks5, ARCFACE_DST);
  const canvas = document.createElement("canvas");
  canvas.width = 112;
  canvas.height = 112;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.setTransform(...M);
  ctx.drawImage(source, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return ctx.getImageData(0, 0, 112, 112).data;
}

export function cosineCompare(a, b, threshold) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const cos = dot / (Math.sqrt(na) * Math.sqrt(nb));
  return {
    score: cos,
    metric: "cosine",
    threshold,
    samePerson: cos >= threshold,
    percent: Math.max(0, cos) * 100,
  };
}
