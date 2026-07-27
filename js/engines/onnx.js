// Engine adapter: YuNet + SFace via onnxruntime-web — same models and
// thresholds as OpenCV's FaceDetectorYN/FaceRecognizerSF. Cosine >= 0.363.
// SFace input: BGR 0-255 on the ArcFace-aligned 112×112 crop.

import { loadOrt, createSession, detectFaces, preloadDetector, alignedRgba, cosineCompare } from "./ort-common.js";

let ort = null;
let sface = null;

const THRESHOLD = 0.363;

async function embedFace(source, landmarks5) {
  const rgba = alignedRgba(source, landmarks5);
  const plane = 112 * 112;
  const blob = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    blob[i] = rgba[i * 4 + 2];             // B
    blob[plane + i] = rgba[i * 4 + 1];     // G
    blob[2 * plane + i] = rgba[i * 4];     // R
  }
  const out = await sface.run({
    [sface.inputNames[0]]: new ort.Tensor("float32", blob, [1, 3, 112, 112]),
  });
  return Float32Array.from(out[sface.outputNames[0]].data);
}

export default {
  id: "onnx",
  label: "ONNX (YuNet + SFace)",
  downloadNote: "~50 MB",
  thresholdPercent: THRESHOLD * 100,

  async load() {
    if (sface) return;
    ort = await loadOrt();
    await preloadDetector();
    sface = await createSession("vendor/onnx/sface.onnx");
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
