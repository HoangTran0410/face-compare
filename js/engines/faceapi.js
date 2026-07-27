// Engine adapter: @vladmandic/face-api — SSD Mobilenet detector, 68-point
// landmarks, 128d FaceNet-style descriptor. Euclidean distance, same < 0.6.

let faceapi = null;

const THRESHOLD = 0.6;

export default {
  id: "faceapi",
  label: "face-api.js",
  downloadNote: "~13 MB",
  thresholdPercent: (1 - THRESHOLD) * 100,

  async load() {
    if (faceapi) return;
    const mod = await import("../../vendor/faceapi/face-api.esm.js");
    const uri = "vendor/faceapi/model";
    await Promise.all([
      mod.nets.ssdMobilenetv1.loadFromUri(uri),
      mod.nets.faceLandmark68Net.loadFromUri(uri),
      mod.nets.faceRecognitionNet.loadFromUri(uri),
    ]);
    faceapi = mod;
  },

  async analyze(source) {
    let dets = await faceapi
      .detectAllFaces(source)
      .withFaceLandmarks()
      .withFaceDescriptors();
    let ox = 0, oy = 0;
    if (dets.length === 0) {
      // SSD misses tightly-cropped faces; retry with neutral padding around
      // the image so the face sits in a "scene", then shift boxes back.
      const w = source.naturalWidth ?? source.width;
      const h = source.naturalHeight ?? source.height;
      ox = Math.round(w * 0.3);
      oy = Math.round(h * 0.3);
      const canvas = document.createElement("canvas");
      canvas.width = w + 2 * ox;
      canvas.height = h + 2 * oy;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(source, ox, oy, w, h);
      dets = await faceapi
        .detectAllFaces(canvas, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.4 }))
        .withFaceLandmarks()
        .withFaceDescriptors();
    }
    return dets.map((d) => ({
      box: {
        x: d.detection.box.x - ox,
        y: d.detection.box.y - oy,
        w: d.detection.box.width,
        h: d.detection.box.height,
      },
      embedding: d.descriptor,
    }));
  },

  compare(a, b) {
    const dist = faceapi.euclideanDistance(a, b);
    return {
      score: dist,
      metric: "euclidean",
      threshold: THRESHOLD,
      samePerson: dist < THRESHOLD,
      percent: Math.max(0, 1 - dist) * 100,
    };
  },
};
