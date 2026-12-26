/**
 * Blurred print is misread without any warning. In a sharp photo, neighbouring dots differ almost as much as neighbouring patches of dots do.
 * Takes what a canvas gives: { data, width, height }.
 */
export function isBlurry({ data: px, width: w, height: h }) {
  const contrast = (step) => {
    const W = Math.floor(w / step), H = Math.floor(h / step), g = new Float32Array(W * H), steps = new Uint32Array(256);
    for (let y = 0; y < H * step; y++) for (let x = 0; x < W * step; x++) { const i = 4 * (y * w + x); g[Math.floor(y / step) * W + Math.floor(x / step)] += (0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2]) / (step * step); }
    for (let y = 0; y < H; y++) for (let x = 1; x < W; x++) steps[Math.min(255, Math.round(Math.abs(g[y * W + x] - g[y * W + x - 1])))]++;
    let left = 0.03 * H * (W - 1), v = 255; while (v > 0 && (left -= steps[v]) > 0) v--; // the strongest 3%
    return v;
  };
  const dots = contrast(1), patches = contrast(4);
  // In the worst blur both are a few shades out of 255, too few for the ratio to mean anything. Print is never that faint.
  return dots < 4 || patches < 8 || dots / patches < 0.29;
}
