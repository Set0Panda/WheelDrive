// Look straight down on the streets, to check how roads and pavements join.
// await import('/tools/check-camera.js'); await import('/tools/overhead.js'); await openPlace('valencia'); above(x, z, height)
// Stops the game's own drawing: reload the page afterwards.
const W = window.wheeldrive, w = W.world;
window.above = (x, z, h = 60, tilt = 0) => {
  window.requestAnimationFrame = () => 0; const c = w.camera; for (const [, , g] of w.town.tiles || []) g.visible = true;
  c.position.set(x, h, z + tilt); c.up.set(0, 0, -1); c.lookAt(x, 0, z); c.fov = 60; c.far = 3000; c.updateProjectionMatrix(); c.updateMatrixWorld();
  document.querySelectorAll('#hud, main, #drive').forEach((e) => { e.style.visibility = 'hidden'; }); w.renderer.render(w.scene, c);
};
// Junctions worth looking at, worst first: many arms, sharp angles, very different widths.
window.odd = (n = 12) => { const T = W.town; return T.nodes.filter((q) => q.ends.length > 2 && Math.abs(q.x) < T.box[0] - 60 && Math.abs(q.z) < T.box[1] - 60).map((q) => { const a = q.ends.map(([e, s]) => [T.leave(e, s), e]).sort((p, r) => p[0] - r[0]); let k = 0; a.forEach((p, i) => { const r = a[(i + 1) % a.length]; let g = r[0] - p[0]; if (g <= 0) g += 6.2832; if (g < 0.7) k += 2; k += Math.abs(p[1].hw - r[1].hw) / 4; if (p[1].len < 12) k++; }); return [+k.toFixed(1), Math.round(q.x), Math.round(q.z)]; }).sort((a, b) => b[0] - a[0]).slice(0, n); };
