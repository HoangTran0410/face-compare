// Engine adapter: @vladmandic/human — BlazeFace detector + FaceRes embedding.
// Human's own normalized similarity (0..1), same >= 0.5.

let human = null;

const THRESHOLD = 0.5;

export default {
  id: "human",
  label: "Human",
  downloadNote: "~12 MB",
  thresholdPercent: THRESHOLD * 100,

  async load() {
    if (human) return;
    const { Human } = await import("../../vendor/human/human.esm.js");
    const h = new Human({
      modelBasePath: "vendor/human/models/",
      filter: { enabled: false },
      face: {
        enabled: true,
        detector: { maxDetected: 20 },
        mesh: { enabled: true },
        iris: { enabled: false },
        description: { enabled: true },
        emotion: { enabled: false },
        antispoof: { enabled: false },
        liveness: { enabled: false },
      },
      body: { enabled: false },
      hand: { enabled: false },
      gesture: { enabled: false },
      segmentation: { enabled: false },
    });
    await h.load();
    human = h;
  },

  async analyze(source) {
    const res = await human.detect(source);
    return res.face
      .filter((f) => f.embedding?.length)
      .map((f) => ({
        box: { x: f.box[0], y: f.box[1], w: f.box[2], h: f.box[3] },
        embedding: Float32Array.from(f.embedding),
      }));
  },

  compare(a, b) {
    const va = Array.from(a);
    const vb = Array.from(b);
    const sim = human.match?.similarity
      ? human.match.similarity(va, vb)
      : human.similarity(va, vb);
    return {
      score: sim,
      metric: "similarity",
      threshold: THRESHOLD,
      samePerson: sim >= THRESHOLD,
      percent: Math.max(0, sim) * 100,
    };
  },
};
