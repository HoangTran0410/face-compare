// YuNet (face_detection_yunet_2023mar.onnx) raw-output decoder + input prep.
// Mirrors OpenCV FaceDetectorYN: score = sqrt(cls·obj), box/keypoints decoded
// per feature-map cell at strides 8/16/32, then IoU NMS.

const STRIDES = [8, 16, 32];

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function iou(a, b) {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return inter / (a.w * a.h + b.w * b.h - inter);
}

export function decodeYunet(outputs, w, h, scoreThr = 0.6, nmsThr = 0.3) {
  const cands = [];
  for (const s of STRIDES) {
    const cols = w / s;
    const rows = h / s;
    const cls = outputs[`cls_${s}`].data;
    const obj = outputs[`obj_${s}`].data;
    const bbox = outputs[`bbox_${s}`].data;
    const kps = outputs[`kps_${s}`].data;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const score = Math.sqrt(clamp01(cls[i]) * clamp01(obj[i]));
        if (score < scoreThr) continue;
        const cx = (c + bbox[i * 4]) * s;
        const cy = (r + bbox[i * 4 + 1]) * s;
        const bw = Math.exp(bbox[i * 4 + 2]) * s;
        const bh = Math.exp(bbox[i * 4 + 3]) * s;
        const landmarks5 = [];
        for (let k = 0; k < 5; k++) {
          landmarks5.push([
            (c + kps[i * 10 + k * 2]) * s,
            (r + kps[i * 10 + k * 2 + 1]) * s,
          ]);
        }
        cands.push({
          score,
          box: { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh },
          landmarks5,
        });
      }
    }
  }

  cands.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const cand of cands) {
    if (kept.every((k) => iou(k.box, cand.box) < nmsThr)) kept.push(cand);
  }
  return kept;
}

// Letterbox source into the fixed 640×640 input this YuNet ONNX export
// requires and emit a 1×3×640×640 BGR 0-255 Float32Array.
// Returned scale maps original-image coords → tensor coords.
export function prepInput(source, side = 640) {
  const sw = source.naturalWidth ?? source.width;
  const sh = source.naturalHeight ?? source.height;
  const scale = side / Math.max(sw, sh);
  const rw = Math.round(sw * scale);
  const rh = Math.round(sh * scale);
  const w = side;
  const h = side;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, rw, rh);

  const { data: rgba } = ctx.getImageData(0, 0, w, h);
  const plane = w * h;
  const out = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    out[i] = rgba[i * 4 + 2];             // B
    out[plane + i] = rgba[i * 4 + 1];     // G
    out[2 * plane + i] = rgba[i * 4];     // R
  }
  return { data: out, w, h, scale: rw / sw };
}
