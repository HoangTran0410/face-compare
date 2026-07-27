// Least-squares similarity transform (2D Umeyama): rotation + uniform scale +
// translation mapping src points onto dst, reflection never included.
// Returns [a, b, c, d, e, f] for canvas setTransform:
//   x' = a·x + c·y + e ;  y' = b·x + d·y + f

// ArcFace canonical 5-point template on the 112×112 crop
// (left eye, right eye, nose tip, left mouth corner, right mouth corner).
export const ARCFACE_DST = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];

export function umeyama(src, dst) {
  const n = src.length;
  let msx = 0, msy = 0, mdx = 0, mdy = 0;
  for (const [x, y] of src) { msx += x; msy += y; }
  for (const [x, y] of dst) { mdx += x; mdy += y; }
  msx /= n; msy /= n; mdx /= n; mdy /= n;

  let dot = 0, cross = 0, varSrc = 0;
  for (let i = 0; i < n; i++) {
    const sx = src[i][0] - msx, sy = src[i][1] - msy;
    const dx = dst[i][0] - mdx, dy = dst[i][1] - mdy;
    dot += sx * dx + sy * dy;
    cross += sx * dy - sy * dx;
    varSrc += sx * sx + sy * sy;
  }

  const scale = Math.hypot(dot, cross) / varSrc;
  const alpha = Math.atan2(cross, dot);
  const a = Math.cos(alpha) * scale;
  const b = Math.sin(alpha) * scale;
  const e = mdx - (a * msx - b * msy);
  const f = mdy - (b * msx + a * msy);
  return [a, b, -b, a, e, f];
}
