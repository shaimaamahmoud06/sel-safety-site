/* Keeps a 3D canvas smooth: when frames run slow it lowers the canvas's sharpness step by step.
 * If that doesn't help (a 30 fps power-saving mode, say) it goes back up and leaves it alone.
 * If the lowest step is still under ~18 fps, onFail() is called once. */
export function governor(renderer, max, onFail) {
  const steps = [1, 0.75, 0.56, 0.42].map((k) => Math.max(max * k, 0.7)).filter((v, i, a) => !i || v < a[i - 1] - 0.05);
  let i = 0, times = [], skip = 40, before = 0, settled = false, last = 0;
  const apply = () => { renderer.setPixelRatio(steps[i]); skip = 12; times = []; };
  return {
    get ratio() { return steps[i]; },
    pause() { last = 0; skip = Math.max(skip, 12); }, // off screen: the next gap is not a slow frame
    tick(now) {
      const dt = last ? now - last : 0;
      last = now;
      if (settled || !dt || dt > 250) return;        // a throttled or covered tab says nothing about the device
      if (skip-- > 0) return;
      times.push(dt);
      if (times.length < 45) return;
      const mid = times.sort((a, b) => a - b)[22];   // median: single hiccups don't count
      times = [];
      if (before && mid > before * 0.9 && mid < 55) { i--; settled = true; return apply(); }
      if (mid < 21) { before = 0; return; }
      if (i < steps.length - 1) { before = mid; i++; return apply(); }
      settled = true;
      if (mid > 55) onFail();
    },
  };
}
