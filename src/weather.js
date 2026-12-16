// ============================================================
//  weather.js — dynamic weather state machine + precipitation FX
// ============================================================
import * as THREE from 'three';
import { WEATHERS, WEATHER_BY_ID } from './config.js';
import { masksAt } from './worldgen.js';
import { clamp, lerp, damp } from './utils.js';

const MAX_RAIN = 2400, MAX_SNOW = 2600, MAX_DUST = 1600;

function wrapGLSL() {
  return /* glsl */`
    vec3 wrapAroundCam(vec3 p, vec3 cam, vec3 size) {
      p.x = mod(p.x - cam.x, size.x) - size.x * 0.5 + cam.x;
      p.z = mod(p.z - cam.z, size.z) - size.z * 0.5 + cam.z;
      p.y = mod(p.y - cam.y, size.y) - size.y * 0.5 + cam.y;
      return p;
    }`;
}

export class WeatherSystem {
  constructor(scene, onNotify) {
    this.scene = scene;
    this.onNotify = onNotify || (() => {});
    this.currentId = 'clear';
    this.targetId = 'clear';
    this.timer = 85;
    this.params = {
      cloud: 0.16, fog: 0.00048, rain: 0, snow: 0, dust: 0, wind: 0.25,
      brightness: 1, tint: [1, 1, 1], temp: 0, grip: 1,
    };
    this.flash = 0;
    this._lightningTimer = 5;
    this.windDir = new THREE.Vector2(1, 0.35).normalize();
    this.windAngle = 0.6;
    this._buildFX();
  }

  _buildFX() {
    // ---------- rain streaks ----------
    {
      const g = new THREE.BufferGeometry();
      const seeds = new Float32Array(MAX_RAIN * 2 * 3), ends = new Float32Array(MAX_RAIN * 2), rnds = new Float32Array(MAX_RAIN * 2);
      for (let i = 0; i < MAX_RAIN; i++) {
        const sx = Math.random(), sy = Math.random(), sz = Math.random(), sr = Math.random();
        for (let k = 0; k < 2; k++) {
          seeds[(i * 2 + k) * 3] = sx; seeds[(i * 2 + k) * 3 + 1] = sy; seeds[(i * 2 + k) * 3 + 2] = sz;
          ends[i * 2 + k] = k; rnds[i * 2 + k] = sr;
        }
      }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_RAIN * 2 * 3), 3));
      g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
      g.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
      g.setAttribute('aRnd', new THREE.BufferAttribute(rnds, 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      this.rainU = {
        uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uSize: { value: new THREE.Vector3(64, 44, 64) },
        uVel: { value: new THREE.Vector3(4, -34, 2) }, uLen: { value: 1.3 }, uColor: { value: new THREE.Color(0.72, 0.82, 0.95) },
        uOpacity: { value: 0 }, uBright: { value: 1 },
      };
      const m = new THREE.ShaderMaterial({
        uniforms: this.rainU, transparent: true, depthWrite: false, blending: THREE.NormalBlending,
        vertexShader: /* glsl */`
          attribute vec3 aSeed; attribute float aEnd; attribute float aRnd;
          uniform vec3 uCam, uSize, uVel; uniform float uTime, uLen;
          varying float vA;
          ${wrapGLSL()}
          void main(){
            vec3 p = aSeed * uSize + uVel * uTime * (0.75 + 0.5 * aRnd);
            p = wrapAroundCam(p, uCam, uSize);
            p += normalize(uVel) * uLen * (0.5 + aRnd) * aEnd;
            vA = 0.45 + 0.55 * aRnd;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: /* glsl */`
          uniform vec3 uColor; uniform float uOpacity, uBright; varying float vA;
          void main(){ gl_FragColor = vec4(uColor * uBright, uOpacity * vA); }`,
      });
      this.rain = new THREE.LineSegments(g, m);
      this.rain.frustumCulled = false; this.rain.renderOrder = 8; this.rain.visible = false;
      this.scene.add(this.rain);
    }

    // ---------- snow / dust point sprites ----------
    const buildPoints = (count, isDust) => {
      const g = new THREE.BufferGeometry();
      const seeds = new Float32Array(count * 3), rnds = new Float32Array(count);
      for (let i = 0; i < count; i++) { seeds[i * 3] = Math.random(); seeds[i * 3 + 1] = Math.random(); seeds[i * 3 + 2] = Math.random(); rnds[i] = Math.random(); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
      g.setAttribute('aRnd', new THREE.BufferAttribute(rnds, 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const u = {
        uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uSize: { value: isDust ? new THREE.Vector3(70, 30, 70) : new THREE.Vector3(60, 36, 60) },
        uWind: { value: new THREE.Vector2(1, 0.3) }, uOpacity: { value: 0 }, uPx: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uColor: { value: isDust ? new THREE.Color(0.72, 0.52, 0.32) : new THREE.Color(0.92, 0.95, 1.0) },
        uFall: { value: isDust ? 0.6 : 2.8 }, uSizeK: { value: isDust ? 10.0 : 2.2 }, uStrength: { value: 1 },
      };
      const m = new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, blending: THREE.NormalBlending,
        vertexShader: /* glsl */`
          attribute vec3 aSeed; attribute float aRnd;
          uniform vec3 uCam, uSize; uniform vec2 uWind; uniform float uTime, uFall, uSizeK, uPx, uStrength;
          varying float vA;
          ${wrapGLSL()}
          void main(){
            float sp = 0.65 + 0.7 * aRnd;
            vec3 p = aSeed * uSize;
            p.y -= uTime * uFall * sp;
            p.x += uTime * uWind.x * sp * (${isDust ? '18.0' : '2.4'}) + sin(uTime * 0.6 + aRnd * 30.0) * ${isDust ? '2.0' : '1.2'};
            p.z += uTime * uWind.y * sp * (${isDust ? '18.0' : '2.4'}) + cos(uTime * 0.5 + aRnd * 21.0) * ${isDust ? '2.0' : '1.0'};
            p.y += sin(uTime * 0.9 + aRnd * 23.0) * ${isDust ? '1.4' : '0.35'};
            p = wrapAroundCam(p, uCam, uSize);
            vec4 mv = viewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            float dist = max(1.5, -mv.z);
            gl_PointSize = uSizeK * (0.55 + 0.75 * aRnd) * uPx * clamp(${isDust ? '34.0' : '13.0'} / dist, ${isDust ? '0.15' : '0.35'}, 2.6);
            vA = (${isDust ? '0.5 + 0.5 * aRnd' : '0.55 + 0.45 * aRnd'});
          }`,
        fragmentShader: /* glsl */`
          uniform vec3 uColor; uniform float uOpacity, uStrength; varying float vA;
          void main(){
            vec2 c = gl_PointCoord - 0.5; float d = length(c);
            if (d > 0.5) discard;
            float a = smoothstep(0.5, 0.0, d);
            a *= a;
            gl_FragColor = vec4(uColor, a * vA * uOpacity * uStrength);
          }`,
      });
      const pts = new THREE.Points(g, m);
      pts.frustumCulled = false; pts.renderOrder = 8; pts.visible = false;
      this.scene.add(pts);
      return { pts, u };
    };
    const snow = buildPoints(MAX_SNOW, false); this.snow = snow.pts; this.snowU = snow.u;
    const dust = buildPoints(MAX_DUST, true); this.dust = dust.pts; this.dustU = dust.u;
  }

  get label() { return WEATHER_BY_ID[this.targetId].name; }
  get labelEn() { return WEATHER_BY_ID[this.targetId].en; }

  setWeather(id, immediate = false, notify = true) {
    const w = WEATHER_BY_ID[id]; if (!w) return;
    const prev = this.targetId;
    this.targetId = id;
    this.timer = lerp(w.duration[0], w.duration[1], Math.random());
    if (immediate) {
      this.currentId = id;
      this.params.cloud = w.cloud; this.params.fog = w.fog; this.params.rain = w.rain; this.params.snow = w.snow; this.params.dust = w.dust;
      this.params.wind = w.wind; this.params.brightness = w.brightness; this.params.temp = w.temp; this.params.grip = w.grip;
      this.params.tint = [...w.tint];
    }
    if (notify && prev !== id) this.onNotify(w);
  }

  cycle() {
    const i = WEATHERS.findIndex((w) => w.id === this.targetId);
    const next = WEATHERS[(i + 1 + Math.floor(Math.random() * (WEATHERS.length - 1))) % WEATHERS.length];
    this.setWeather(next.id);
  }

  _pickNext(pos) {
    const m = masksAt(pos.x, pos.z);
    const weights = {};
    for (const w of WEATHERS) weights[w.id] = w.id === this.targetId ? 0 : 1;
    // base bias
    weights.sandstorm = 0.55 + m.gb * 3.0 + (m.lakeE < 1.2 ? 0.4 : 0);
    weights.snow = 0.5 + clamp((masksAt(pos.x, pos.z).mm + (pos.z < -300 ? 0.3 : 0)), 0, 1.3) * 3.2 + (m.passM || 0);
    weights.fog = 0.8 + m.lakeM * 2.5 + (m.lakeE < 1.15 ? 2.0 : 0);
    weights.rain = 0.7 + m.gm * 2.2;
    weights.cloudy = 1.1;
    weights.clear = 1.6;
    // avoid snowstorm in hot lake unless already... keep plausible
    if (m.lakeE < 1.15 || m.gb > 0.5) weights.snow *= 0.15;
    if (m.mm > 0.5) { weights.sandstorm *= 0.25; weights.snow *= 2.0; }
    let total = 0; for (const k in weights) total += weights[k];
    let r = Math.random() * total;
    for (const k in weights) { r -= weights[k]; if (r <= 0) return k; }
    return 'clear';
  }

  update(dt, camPos, pos, timeFlow = 1) {
    // timer & transitions
    this.timer -= dt * timeFlow;
    if (this.timer <= 0) {
      const next = this._pickNext(pos);
      this.setWeather(next);
    }
    const w = WEATHER_BY_ID[this.targetId];
    const p = this.params;
    const k = 1 - Math.exp(-0.55 * dt);
    p.cloud = lerp(p.cloud, w.cloud, k);
    p.fog = lerp(p.fog, w.fog, k);
    p.rain = lerp(p.rain, w.rain, 1 - Math.exp(-0.8 * dt));
    p.snow = lerp(p.snow, w.snow, 1 - Math.exp(-0.8 * dt));
    p.dust = lerp(p.dust, w.dust, 1 - Math.exp(-0.8 * dt));
    p.wind = lerp(p.wind, w.wind, k);
    p.brightness = lerp(p.brightness, w.brightness, k);
    p.temp = lerp(p.temp, w.temp, k);
    p.grip = lerp(p.grip, w.grip, 1 - Math.exp(-0.6 * dt));
    for (let i = 0; i < 3; i++) p.tint[i] = lerp(p.tint[i], w.tint[i], k);

    // wind slowly veers
    this.windAngle += dt * 0.035 * (0.6 + p.wind);
    this.windDir.set(Math.cos(this.windAngle), Math.sin(this.windAngle));

    // lightning in heavy rain
    if (p.rain > 0.5) {
      this._lightningTimer -= dt;
      if (this._lightningTimer <= 0) {
        this._lightningTimer = 5 + Math.random() * 11;
        this.flash = 0.55 + Math.random() * 0.45;
        if (this.onLightning) this.onLightning();
      }
    }
    this.flash = Math.max(0, this.flash - dt * 3.2 * (0.5 + this.flash));

    // update FX uniforms
    const t = performance.now() * 0.001;
    this.rain.visible = p.rain > 0.02;
    if (this.rain.visible) {
      this.rainU.uCam.value.copy(camPos); this.rainU.uTime.value = t;
      this.rainU.uVel.value.set(p.wind * -9 * this.windDir.x, -36, p.wind * -9 * this.windDir.y);
      this.rainU.uOpacity.value = Math.min(0.62, p.rain * 0.55);
      this.rainU.uBright.value = 0.35 + 0.65 * (this._envBright || 1);
    }
    this.snow.visible = p.snow > 0.02;
    if (this.snow.visible) {
      this.snowU.uCam.value.copy(camPos); this.snowU.uTime.value = t;
      this.snowU.uWind.value.copy(this.windDir);
      this.snowU.uOpacity.value = Math.min(0.9, p.snow * 0.85);
      this.snowU.uPx.value = Math.min(window.devicePixelRatio || 1, 2);
    }
    this.dust.visible = p.dust > 0.02;
    if (this.dust.visible) {
      this.dustU.uCam.value.copy(camPos); this.dustU.uTime.value = t;
      this.dustU.uWind.value.copy(this.windDir);
      this.dustU.uOpacity.value = Math.min(0.34, p.dust * 0.3);
    }
  }

  setEnvLight(env) {
    this._envBright = 0.25 + 0.75 * env.brightness * (0.4 + 0.6 * env.daylight);
    if (this.snowU) this.snowU.uStrength.value = 0.35 + 0.65 * env.daylight;
    if (this.dustU) this.dustU.uStrength.value = 1;
  }
}
