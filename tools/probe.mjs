import { heightAt, masksAt, WATER_LEVEL, ROADS, canyonCenter, surfaceAt, surfaceDef } from '../src/worldgen.js';
import { LANDMARKS, START } from '../src/config.js';

for (const lm of LANDMARKS) {
  const h = heightAt(lm.x, lm.z);
  const offs = [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4], [0.28, 0.28], [-0.28, 0.28], [0.28, -0.28], [-0.28, -0.28]].map(([fx, fz]) => +heightAt(lm.x + fx * lm.radius, lm.z + fz * lm.radius).toFixed(1));
  const wet = offs.filter((v) => v < WATER_LEVEL).length;
  console.log(lm.id.padEnd(8), 'h=', h.toFixed(1), 'ring=', offs.join(','), 'wetCells=', wet, 'surf=', surfaceDef(surfaceAt(lm.x, lm.z, h)).id);
}
console.log('START', heightAt(START.x, START.z).toFixed(1));
// canyon profile at landmark z
for (const z of [300, 380, 440, 470, 520, 600, 700, 800]) {
  const cx = canyonCenter(z);
  let s = `canyon z=${z} center=${cx.toFixed(0)}: `;
  for (let d = -70; d <= 70; d += 14) s += heightAt(cx + d, z).toFixed(1) + ' ';
  console.log(s);
}
// roads
for (const road of ROADS) {
  let minH = 1e9, wet = 0, maxSlope = 0;
  for (let i = 0; i < road.pts.length; i++) {
    const [x, z] = road.pts[i];
    const h = heightAt(x, z);
    minH = Math.min(minH, h);
    if (h < WATER_LEVEL + 0.6) wet++;
    if (i) { const [px, pz] = road.pts[i - 1]; const d = Math.hypot(x - px, z - pz) || 1; maxSlope = Math.max(maxSlope, Math.abs(h - heightAt(px, pz)) / d); }
  }
  console.log('road', road.id || road.name, 'pts', road.pts.length, 'minH', minH.toFixed(1), 'wet(<' + (WATER_LEVEL + 0.6) + ')', wet, 'maxSlope', maxSlope.toFixed(2));
}
