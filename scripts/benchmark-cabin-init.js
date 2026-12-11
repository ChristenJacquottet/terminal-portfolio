// Installed by Playwright before Three starts. Nothing here ships to the portfolio.
window.__THREE_DEVTOOLS__ = new EventTarget();
window.__THREE_DEVTOOLS__.addEventListener(
  "observe",
  ({ detail: renderer }) => {
    if (!renderer.isWebGLRenderer) return;
    window.probe = { renderer, draws: [] };
    const render = renderer.render.bind(renderer);
    renderer.render = (scene, camera) => {
      const frame = !renderer.getRenderTarget() && camera.isPerspectiveCamera;
      if (frame && probe.recording) probe.draws.push(performance.now());
      const result = render(scene, camera);
      if (frame) Object.assign(probe, { scene, camera });
      return result;
    };
  },
);

// Sample the same visible, enabled controls a visitor can actually use.
const openingControls = new MutationObserver(() => {
  const menu = document.querySelector('select[aria-label="Explore cabin"]');
  const hint = document.querySelector('#desk-hint');
  if (!menu || menu.disabled || !hint || hint.hidden) return;
  window.deskInteractiveAt = performance.now();
  openingControls.disconnect();
});
openingControls.observe(document, {attributes:true, childList:true, subtree:true});

// Count immutable WebGL2 texture storage including mip tails, cube faces, and depth attachments.
// Excludes driver overhead, geometry and textures allocated with texImage2D.
const storage = new Map();
const bytesPerTexel = new Map([
  [0x8058, 4],
  [0x8c43, 4],
  [0x881a, 8],
  [0x8814, 16],
  [0x81a5, 2],
  [0x81a6, 4],
  [0x88f0, 4],
  [0x8229, 1],
  [0x822b, 2],
]);
const blockSize = new Map([
  [0x83f0, 8],
  [0x83f1, 8],
  [0x83f2, 16],
  [0x83f3, 16],
  [0x8c4c, 8],
  [0x8c4d, 8],
  [0x8c4e, 16],
  [0x8c4f, 16],
  [0x8e8c, 16],
  [0x8e8d, 16],
  [0x9274, 8],
  [0x9275, 8],
  [0x9278, 16],
  [0x9279, 16],
  [0x93b0, 16],
  [0x93d0, 16],
]);
const proto = WebGL2RenderingContext.prototype;
const allocate = proto.texStorage2D,
  remove = proto.deleteTexture;
proto.texStorage2D = function (target, levels, format, width, height) {
  const result = allocate.apply(this, arguments);
  const pixel = bytesPerTexel.get(format),
    block = blockSize.get(format);
  if (!pixel && !block) return result;
  let bytes = 0;
  for (let level = 0; level < levels; level++) {
    const w = Math.max(1, width >> level),
      h = Math.max(1, height >> level);
    bytes += block
      ? Math.ceil(w / 4) * Math.ceil(h / 4) * block
      : w * h * pixel;
  }
  const cube = target === this.TEXTURE_CUBE_MAP;
  storage.set(
    this.getParameter(
      cube ? this.TEXTURE_BINDING_CUBE_MAP : this.TEXTURE_BINDING_2D,
    ),
    bytes * (cube ? 6 : 1),
  );
  return result;
};
proto.deleteTexture = function (texture) {
  storage.delete(texture);
  return remove.call(this, texture);
};
window.snapshot = () => {
  const { renderer, scene, camera } = probe;
  renderer.render(scene, camera);
  renderer.render(scene, camera);
  const { calls, triangles } = renderer.info.render;
  return {
    calls,
    triangles,
    textureMiB: [...storage.values()].reduce((a, b) => a + b, 0) / 1048576,
    transferMiB:
      performance
        .getEntriesByType("resource")
        .reduce((sum, r) => sum + r.encodedBodySize, 0) / 1048576,
    eye: camera.position.toArray(),
    quaternion: camera.quaternion.toArray(),
  };
};
window.beginMotion = () => {
  probe.draws = [];
  probe.recording = true;
  probe.frames = [];
  let last = performance.now();
  function tick(t) {
    if (!probe.recording) return;
    if (t > last) probe.frames.push(t - last);
    last = t;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
};
window.endMotion = () => {
  probe.recording = false;
  const intervals = probe.draws.slice(1).map((t, i) => t - probe.draws[i]);
  const p95 = (a) => a.sort((x, y) => x - y)[Math.floor(a.length * 0.95)];
  return {
    drawP95ms: p95(intervals),
    rafP95ms: p95(probe.frames),
    samples: intervals.length,
  };
};

// Measure from station selection through asset settlement. Keep this separate
// from input pacing: the on-demand renderer deliberately sleeps between updates.
let transitionFrames = null;
window.beginTransition = () => {
  const gaps = [];
  transitionFrames = gaps;
  let last = performance.now();
  function tick(now) {
    if (transitionFrames !== gaps) return;
    if (now > last) gaps.push(now - last);
    last = now;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
};
window.endTransition = () => {
  const gaps = transitionFrames.sort((a, b) => a - b);
  transitionFrames = null;
  return {
    rafMaxMs: gaps.at(-1),
    rafP95ms: gaps[Math.floor(gaps.length * 0.95)],
    over50ms: gaps.filter(gap => gap > 50).length,
  };
};
