// CPU particle pool rendered as soft point sprites (dust, snow spray, water, sparks)
import * as THREE from 'three';

export class Particles {
  constructor(scene, max = 480) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.data = [];
    for (let i = 0; i < max; i++) {
      this.data.push({ life: 0, maxLife: 1, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 1, a0: 0.5, r: 1, g: 1, b: 1, grav: 0, drag: 0.5, fadeIn: 0.1 });
    }
    this.cursor = 0;

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.geometry = g;

    this.material = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: Math.min(window.devicePixelRatio || 1, 2) } },
      vertexShader: /* glsl */`
        attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        varying vec3 vColor; varying float vAlpha;
        uniform float uPx;
        void main(){
          vColor = aColor; vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPx * (340.0 / max(0.6, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vColor; varying float vAlpha;
        void main(){
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.05, d);
          a *= a;
          gl_FragColor = vec4(vColor, a * vAlpha);
        }`,
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    scene.add(this.points);
  }

  spawn(o) {
    const p = this.data[this.cursor];
    this.cursor = (this.cursor + 1) % this.max;
    p.life = p.maxLife = o.life || 1.2;
    p.x = o.x; p.y = o.y; p.z = o.z;
    p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
    p.s0 = o.s0 || 0.6; p.s1 = o.s1 || 3.0; p.a0 = o.a0 ?? 0.45;
    p.r = o.r ?? 0.7; p.g = o.g ?? 0.65; p.b = o.b ?? 0.55;
    p.grav = o.grav ?? 0; p.drag = o.drag ?? 0.8; p.fadeIn = o.fadeIn ?? 0.08;
  }

  burst(n, make) {
    for (let i = 0; i < n; i++) this.spawn(make(i));
  }

  update(dt) {
    const d = this.data, pos = this.pos, col = this.col, size = this.size, alpha = this.alpha;
    for (let i = 0; i < this.max; i++) {
      const p = d[i];
      if (p.life <= 0) { size[i] = 0; alpha[i] = 0; pos[i * 3 + 1] = -999; continue; }
      p.life -= dt;
      const k = 1 - Math.max(p.life, 0) / p.maxLife;
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr + p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      col[i * 3] = p.r; col[i * 3 + 1] = p.g; col[i * 3 + 2] = p.b;
      size[i] = p.s0 + (p.s1 - p.s0) * Math.pow(k, 0.65);
      const fadeOut = 1 - k;
      alpha[i] = p.a0 * Math.min(1, k / p.fadeIn) * Math.pow(fadeOut, 1.35);
    }
    const a = this.geometry.attributes;
    a.position.needsUpdate = true; a.aColor.needsUpdate = true; a.aSize.needsUpdate = true; a.aAlpha.needsUpdate = true;
  }
}
