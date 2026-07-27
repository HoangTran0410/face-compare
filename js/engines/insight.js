// Engine adapter: YuNet + InsightFace MobileFaceNet (w600k_mbf, buffalo_s pack)
// via onnxruntime-web. ArcFace-style preprocessing: RGB, (px-127.5)/127.5 on the
// aligned 112×112 crop; 512d embedding, cosine >= 0.32 (deepface's ArcFace cut).

import { loadOrt, createSession, detectFaces, preloadDetector, alignedRgba, cosineCompare } from "./ort-common.js";

let ort = null;
let mbf = null;

const THRESHOLD = 0.32;

async function embedFace(source, landmarks5) {
  const rgba = alignedRgba(source, landmarks5);
  const plane = 112 * 112;
  const blob = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    blob[i] = (rgba[i * 4] - 127.5) / 127.5;                 // R
    blob[plane + i] = (rgba[i * 4 + 1] - 127.5) / 127.5;     // G
    blob[2 * plane + i] = (rgba[i * 4 + 2] - 127.5) / 127.5; // B
  }
  const out = await mbf.run({
    [mbf.inputNames[0]]: new ort.Tensor("float32", blob, [1, 3, 112, 112]),
  });
  return Float32Array.from(out[mbf.outputNames[0]].data);
}

export default {
  id: "insight",
  label: "InsightFace (MobileFaceNet)",
  downloadNote: "~27 MB",
  thresholdPercent: THRESHOLD * 100,

  async load() {
    if (mbf) return;
    ort = await loadOrt();
    await preloadDetector();
    mbf = await createSession("vendor/onnx/w600k_mbf.onnx");
  },

  async analyze(source) {
    const dets = await detectFaces(source);
    const faces = [];
    for (const d of dets) {
      faces.push({ box: d.box, embedding: await embedFace(source, d.landmarks5) });
    }
    return faces;
  },

  compare(a, b) {
    return cosineCompare(a, b, THRESHOLD);
  },
};
