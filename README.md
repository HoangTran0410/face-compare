# Face Compare

Client-side face similarity tool. Compare two faces (Compare tab) or rank every face
in a batch of images against one reference face (Batch tab). **Everything runs in your
browser — images are never uploaded anywhere.** No server, no build step, no CDN:
all libraries and model weights are vendored in this folder, so it works offline and
deploys as plain static files.

## Engines

Pick one of four recognition engines. Nothing downloads on page load — the selected
engine's models are fetched (with a progress bar) the moment you add the first image,
and each engine is only downloaded once:

| Engine | Detector | Embedding | Metric | "Same person" when | Download |
|---|---|---|---|---|---|
| face-api.js (default) | SSD Mobilenet | 128d descriptor | Euclidean distance | < 0.6 (≈ above 40%) | ~13 MB |
| Human | BlazeFace | FaceRes | normalized similarity | ≥ 0.5 (above 50%) | ~12 MB |
| ONNX (YuNet + SFace) | YuNet | SFace 128d | cosine | ≥ 0.363 (≈ above 36%) | ~50 MB |
| InsightFace | YuNet | MobileFaceNet 512d (ArcFace) | cosine | ≥ 0.32 (≈ above 32%) | ~27 MB |

The ONNX and InsightFace engines share the onnxruntime wasm + YuNet detector, so
loading the second one only fetches its embedding model.

Reading the %: face-recognition scores are not "percent identical". Same-person pairs
photographed in different conditions typically land mid-range; the per-engine caption
under the score shows the threshold that actually decides the verdict. When engines
disagree, low-resolution or heavily different photos are usually why — the ONNX engine
(OpenCV Zoo models) is a good tie-breaker.

## Run locally

```bash
python3 -m http.server 8321
# open http://localhost:8321
```

(Any static file server works; opening index.html via file:// does not, because ES
modules and wasm need HTTP.)

## Deploy to GitHub Pages

```bash
cd face-compare
git init && git add -A && git commit -m "face compare tool"
gh repo create face-compare --public --source=. --push
```

Then on GitHub: **Settings → Pages → Build and deployment → Deploy from a branch →
`main` / `/ (root)`** — the tool will be at `https://<you>.github.io/face-compare/`.
(Without `gh`: create an empty repo on github.com and `git push` to it, then enable
Pages the same way.)

## Credits & licenses

- [@vladmandic/face-api](https://github.com/vladmandic/face-api) (MIT) — face-api.js engine + models
- [@vladmandic/human](https://github.com/vladmandic/human) (MIT) — Human engine + models
- [onnxruntime-web](https://github.com/microsoft/onnxruntime) (MIT) — wasm runtime for the ONNX engine
- [OpenCV Zoo](https://github.com/opencv/opencv_zoo): YuNet face detection (MIT),
  SFace face recognition (Apache-2.0)
- [InsightFace](https://github.com/deepinsight/insightface) — MobileFaceNet
  `w600k_mbf` from the buffalo_s pack. ⚠️ InsightFace pretrained models are for
  **non-commercial research use only**; remove the InsightFace engine if you deploy
  this commercially.
