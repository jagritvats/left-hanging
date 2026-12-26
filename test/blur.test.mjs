import test from "node:test";
import assert from "node:assert/strict";
import { isBlurry } from "../public/blur.js";

const W = 480, H = 320;
/** Something like print: rows of thin dark strokes, unevenly spaced. Softened by averaging `soft` dots each way, three times over. */
function page({ soft = 0, ink = 0, paper = 255, noise = 0 } = {}) {
  let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let g = new Float32Array(W * H).fill(1);
  for (let top = 10; top + 14 < H; top += 26) for (let x = 10; x < W - 10; x += 4 + Math.floor(random() * 6)) for (let y = top; y < top + 14; y++) g[y * W + x] = g[y * W + x + 1] = 0;
  for (let n = 0; soft && n < 6; n++) {
    const next = new Float32Array(W * H), step = n % 2 ? W : 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let sum = 0; for (let d = -soft; d <= soft; d++) { const at = step === 1 ? y * W + Math.min(W - 1, Math.max(0, x + d)) : Math.min(H - 1, Math.max(0, y + d)) * W + x; sum += g[at]; } next[y * W + x] = sum / (2 * soft + 1); }
    g = next;
  }
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) data[4 * i] = data[4 * i + 1] = data[4 * i + 2] = ink + g[i] * (paper - ink) + (random() - 0.5) * noise;
  return { data, width: W, height: H };
}

test("sharp print is let through, in good light and in bad", () => {
  assert.equal(isBlurry(page()), false); assert.equal(isBlurry(page({ ink: 50, paper: 110 })), false); assert.equal(isBlurry(page({ ink: 50, paper: 110, noise: 8 })), false);
});
test("the more it is blurred, the more surely it is caught", () => { for (const soft of [4, 6, 9, 14, 20]) assert.equal(isBlurry(page({ soft })), true, `softened by ${soft}`); });
test("a grainy camera doesn't make a blurred page look sharp", () => { for (const soft of [9, 14, 20]) assert.equal(isBlurry(page({ soft, noise: 12 })), true, `softened by ${soft}`); });
test("a blank photo is not print", () => assert.equal(isBlurry(page({ ink: 255 })), true));
