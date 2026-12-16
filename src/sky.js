// ============================================================
//  sky.js — atmosphere: sky dome shader, sun/moon, fog, lights
// ============================================================
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from './utils.js';

const C = (hex) => new THREE.Color(hex);

const SKY_VERT = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * wp;
    gl_Position.z = gl_Position.w; // keep at far plane
  }`;

const SKY_FRAG = /* glsl */`
  precision highp float;
  varying vec3 vDir;
  uniform vec3 uSunDir, uMoonDir;
  uniform vec3 uZenith, uMid, uHorizon, uSunColor, uGlowColor, uFogColor;
  uniform vec3 uCloudLit, uCloudShade;
  uniform float uTime, uCloudCover, uNight, uSunVis, uMoonVis, uGolden, uBright, uStars;

  float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float hash31(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vnoise(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p){
    float a = 0.5, s = 0.0;
    for(int i = 0; i < 5; i++){ s += a * vnoise(p); p = p * 2.03 + vec2(11.7, 5.3); a *= 0.5; }
    return s / 0.96875;
  }
  void main() {
    vec3 dir = normalize(vDir);
    float up = dir.y;
    float h = clamp(up, 0.0, 1.0);

    // base vertical gradient
    float t1 = pow(h, 0.42);
    vec3 sky = mix(uHorizon, uMid, smoothstep(0.0, 0.42, t1));
    sky = mix(sky, uZenith, smoothstep(0.32, 0.95, t1));
    if (up < 0.0) sky = mix(uHorizon, uFogColor, clamp(-up * 6.0, 0.0, 1.0));

    vec3 s = normalize(uSunDir);
    float sd = max(dot(dir, s), 0.0);
    float az = max(dot(normalize(vec3(dir.x, 0.0001, dir.z)), normalize(vec3(s.x, 0.0001, s.z))), 0.0);

    // sunset horizon fire
    float horizonBand = exp(-abs(up) * 7.5);
    sky += uGlowColor * pow(az, 3.2) * horizonBand * uGolden * 0.85;
    sky += uGlowColor * 0.12 * pow(az, 1.6) * uGolden * smoothstep(-0.1, 0.35, up);

    // sun halo + disc
    float halo = pow(sd, 6.0) * 0.14 + pow(sd, 48.0) * 0.34 + pow(sd, 420.0) * 1.15;
    sky += uSunColor * halo * uSunVis;
    float disc = smoothstep(0.99955, 0.99982, sd);
    sky += uSunColor * disc * 5.0 * uSunVis;

    // moon
    vec3 m = normalize(uMoonDir);
    float md = max(dot(dir, m), 0.0);
    float moonDisc = smoothstep(0.99940, 0.99976, md);
    // slight crescent shading
    vec3 mSide = normalize(cross(m, vec3(0.0, 1.0, 0.0)));
    float crescent = smoothstep(-0.15, 0.65, dot(dir - m * 0.9996, mSide) * 90.0 + 0.3);
    vec3 moonCol = vec3(0.86, 0.91, 1.0) * (0.5 + 0.6 * crescent);
    sky = mix(sky, moonCol * 1.6, moonDisc * uMoonVis * (1.0 - uCloudCover * 0.7));
    sky += vec3(0.25, 0.36, 0.62) * pow(md, 70.0) * 0.35 * uMoonVis;

    // stars
    if (uStars > 0.01 && up > -0.02) {
      vec3 sp = dir * 190.0;
      vec3 cell = floor(sp);
      vec3 fp = fract(sp) - 0.5;
      float r = hash31(cell);
      float star = step(0.9922, r) * smoothstep(0.38, 0.05, length(fp));
      float tw = 0.55 + 0.45 * sin(uTime * (1.2 + fract(r * 37.0) * 4.0) + r * 80.0);
      float bright = 0.5 + (r - 0.9922) * 150.0;
      sky += vec3(0.78, 0.86, 1.0) * star * tw * bright * uStars * smoothstep(0.0, 0.18, up) * (1.0 - uCloudCover * 0.85);
    }

    // clouds (two scrolling layers)
    if (up > 0.005) {
      vec2 cuv = dir.xz / (up + 0.17);
      vec2 wind = vec2(uTime * 0.0045, uTime * 0.0018);
      float n = fbm(cuv * 1.15 + wind);
      float n2 = fbm(cuv * 2.9 - wind * 1.7 + 4.2);
      float shape = n * 0.74 + n2 * 0.26;
      float threshold = 1.0 - uCloudCover;
      float dens = smoothstep(threshold * 0.92 + 0.02, threshold * 0.92 + 0.34, shape);
      dens *= smoothstep(0.01, 0.16, up);
      float lightF = fbm(cuv * 1.7 + wind * 0.6 + vec2(2.3, 7.1));
      float shadeK = clamp((lightF - 0.35) * 1.9 + (shape - 0.5) * 1.2, 0.0, 1.0);
      vec3 cc = mix(uCloudShade, uCloudLit, shadeK);
      // silver lining toward sun
      cc += uSunColor * pow(sd, 5.0) * 0.55 * (1.0 - dens * 0.45);
      sky = mix(sky, cc, dens * 0.94);
    }

    sky *= uBright;
    gl_FragColor = vec4(max(sky, vec3(0.0)), 1.0);
  }`;

// palette (sRGB source -> linear working space)
const PAL = {
  nightZen: C('#02050e'), nightMid: C('#071022'), nightHor: C('#101c33'),
  dayZen: C('#1a56b0'), dayMid: C('#4e92d8'), dayHor: C('#a9cdea'),
  goldZen: C('#243a76'), goldMid: C('#8d4d6a'), goldHor: C('#ff9e58'),
  cloudDayLit: C('#f6f8fc'), cloudDayShade: C('#9eacbf'),
  cloudGoldLit: C('#ffd3a4'), cloudGoldShade: C('#6d5577'),
  cloudNightLit: C('#26334f'), cloudNightShade: C('#0d1424'),
  sunDay: C('#fff3df'), sunGold: C('#ffac5e'), moon: C('#9ab8ff'),
  nightHemiSky: C('#1b2a4a'), nightHemiGround: C('#0d1018'),
  dayHemiSky: C('#b8d4ff'), dayHemiGround: C('#5e4d3a'),
  goldHemiSky: C('#ffb98a'), goldHemiGround: C('#4a3226'),
};

export class Atmosphere {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.time = 16.2; // game hours
    this.timeScale = 24 / 1080; // game hours per real second (1h = 45s)

    this.uniforms = {
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
      uZenith: { value: new THREE.Color() },
      uMid: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uSunColor: { value: new THREE.Color() },
      uGlowColor: { value: new THREE.Color('#ff7a3c') },
      uFogColor: { value: new THREE.Color() },
      uCloudLit: { value: new THREE.Color() },
      uCloudShade: { value: new THREE.Color() },
      uTime: { value: 0 },
      uCloudCover: { value: 0.2 },
      uNight: { value: 0 },
      uSunVis: { value: 1 },
      uMoonVis: { value: 0 },
      uGolden: { value: 0 },
      uBright: { value: 1 },
      uStars: { value: 0 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
      side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
    });
    mat.toneMapped = false;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(4800, 48, 28), mat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -100;
    this.sky.matrixAutoUpdate = true;
    scene.add(this.sky);

    scene.fog = new THREE.FogExp2(0x9fbdd8, 0.0005);

    // key light (sun or moon)
    const sun = new THREE.DirectionalLight(0xffffff, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 620;
    sun.shadow.camera.left = -120; sun.shadow.camera.right = 120;
    sun.shadow.camera.top = 120; sun.shadow.camera.bottom = -120;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.45;
    scene.add(sun);
    scene.add(sun.target);
    this.sun = sun;

    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x5a4a38, 0.8);
    scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0x8090b0, 0.12);
    scene.add(this.ambient);

    this.env = {
      sunDir: new THREE.Vector3(0, 1, 0), moonDir: new THREE.Vector3(0, -1, 0),
      daylight: 1, golden: 0, night: 0, sunElev: 1, brightness: 1,
      fogColor: new THREE.Color(), horizon: new THREE.Color(), zenith: new THREE.Color(),
      sunColor: new THREE.Color(), keyDir: new THREE.Vector3(), moonVis: 0,
    };
    this._tmpA = new THREE.Color(); this._tmpB = new THREE.Color(); this._tmpC = new THREE.Color();
  }

  static sunDirection(time, out) {
    const phase = ((time - 6) / 12) * Math.PI; // 6h -> 0, 12h -> pi/2, 18h -> pi
    const x = Math.cos(phase) * 0.92;
    const y = Math.sin(phase) * 0.93;
    const z = Math.sin(phase) * 0.34 + 0.12; // southern tilt
    out.set(x, y, z).normalize();
    return out;
  }

  update(dt, time, weather, focus) {
    this.time = time;
    const sunDir = this.env.sunDir, moonDir = this.env.moonDir;
    Atmosphere.sunDirection(time, sunDir);
    // moon roughly opposite, slightly offset
    moonDir.set(-sunDir.x * 0.9 + 0.15, -sunDir.y, -sunDir.z + 0.2).normalize();
    if (moonDir.y < 0.12) { // keep moon above horizon at night artificially
      const ml = Math.hypot(moonDir.x, moonDir.z) || 1;
      const k = Math.sqrt(Math.max(0, 1 - 0.38 * 0.38));
      moonDir.set((moonDir.x / ml) * k, 0.38, (moonDir.z / ml) * k);
    }

    const e = sunDir.y;
    const day = smoothstep(-0.14, 0.2, e);
    const golden = Math.exp(-Math.pow((e - 0.02) / 0.16, 2));
    const night = 1 - smoothstep(-0.22, 0.06, e);
    const cloud = clamp(weather.cloud, 0, 1);
    const brightW = weather.brightness;
    const tint = weather.tint;

    const z = this._tmpA, m = this._tmpB, h = this._tmpC;
    z.copy(PAL.nightZen).lerp(PAL.dayZen, day).lerp(PAL.goldZen, golden * 0.78);
    m.copy(PAL.nightMid).lerp(PAL.dayMid, day).lerp(PAL.goldMid, golden * 0.8);
    h.copy(PAL.nightHor).lerp(PAL.dayHor, day).lerp(PAL.goldHor, golden * 0.86);

    // overcast desaturation & dimming of sky
    const overcast = cloud * 0.62;
    const gray = (h.r + h.g + h.b) / 3;
    z.lerp(this._tmpA.clone().setRGB(gray * 0.55, gray * 0.58, gray * 0.62), overcast * 0.55);
    m.lerp(this._tmpA.clone().setRGB(gray * 0.72, gray * 0.75, gray * 0.8), overcast * 0.62);
    h.lerp(this._tmpA.clone().setRGB(gray * 0.9, gray * 0.93, gray * 0.97), overcast * 0.68);

    // weather tint
    z.multiply(new THREE.Color(tint[0], tint[1], tint[2]));
    m.multiply(new THREE.Color(tint[0], tint[1], tint[2]));
    h.multiply(new THREE.Color(tint[0], tint[1], tint[2]));

    // brightness on direct sky colors (keep some horizon glow at dusk)
    const skyBright = 0.35 + 0.65 * brightW;
    z.multiplyScalar(skyBright * (0.85 + 0.15 * day));
    m.multiplyScalar(skyBright * (0.8 + 0.2 * day));
    h.multiplyScalar(skyBright);

    const fogColor = this.env.fogColor;
    fogColor.copy(h).multiplyScalar(0.92);
    // at night keep fog darker than horizon to avoid glowing ground fog
    fogColor.lerp(this._tmpA.copy(PAL.nightHor).multiplyScalar(0.75), night * 0.45);

    const u = this.uniforms;
    u.uSunDir.value.copy(sunDir);
    u.uMoonDir.value.copy(moonDir);
    u.uZenith.value.copy(z);
    u.uMid.value.copy(m);
    u.uHorizon.value.copy(h);
    u.uFogColor.value.copy(fogColor);
    u.uCloudCover.value = cloud;
    u.uNight.value = night;
    u.uGolden.value = golden;
    u.uTime.value += dt;
    u.uBright.value = skyBright;
    u.uStars.value = night * (1 - cloud * 0.85);
    const sunVis = smoothstep(-0.06, 0.02, e);
    u.uSunVis.value = sunVis;
    u.uMoonVis.value = smoothstep(0.02, -0.1, e) * (1 - cloud * 0.5);

    // sun / cloud colours
    const sunCol = this.env.sunColor;
    sunCol.copy(PAL.sunDay).lerp(PAL.sunGold, golden);
    u.uSunColor.value.copy(sunCol).multiplyScalar(0.65 + 0.35 * brightW);
    const cloudLit = this._tmpA.copy(PAL.cloudNightLit).lerp(PAL.cloudDayLit, day).lerp(PAL.cloudGoldLit, golden * 0.85 * day);
    const cloudShade = this._tmpB.copy(PAL.cloudNightShade).lerp(PAL.cloudDayShade, day).lerp(PAL.cloudGoldShade, golden * 0.85 * day);
    cloudLit.multiply(new THREE.Color(tint[0], tint[1], tint[2])).multiplyScalar(0.55 + 0.45 * brightW);
    cloudShade.multiply(new THREE.Color(tint[0], tint[1], tint[2])).multiplyScalar(0.6 + 0.4 * brightW);
    u.uCloudLit.value.copy(cloudLit);
    u.uCloudShade.value.copy(cloudShade);
    u.uGlowColor.value.copy(PAL.sunGold).lerp(new THREE.Color('#ff5a2a'), clamp(golden * 0.5, 0, 1));

    // fog
    const fog = this.scene.fog;
    fog.color.copy(fogColor);
    // night fog slightly darker
    fog.density = weather.fog * (1 + cloud * 0.15);

    // key light
    const useSun = e > -0.03;
    const keyDir = this.env.keyDir.copy(useSun ? sunDir : moonDir);
    if (keyDir.y < 0.08) { keyDir.y = 0.1; keyDir.normalize(); }
    const sunI = smoothstep(-0.06, 0.2, e) * 3.1 * (1 - golden * 0.25) * brightW * (1 - cloud * 0.35);
    const moonI = (1 - smoothstep(-0.1, 0.04, e)) * 0.5 * brightW * (1 - cloud * 0.45);
    const light = this.sun;
    if (useSun) {
      light.color.copy(PAL.sunDay).lerp(PAL.sunGold, clamp(golden * 1.1, 0, 1));
      light.intensity = Math.max(sunI, 0.0) + 0.02;
    } else {
      light.color.copy(PAL.moon);
      light.intensity = Math.max(moonI, 0.02);
    }
    if (focus) {
      light.position.set(focus.x + keyDir.x * 240, focus.y + keyDir.y * 240, focus.z + keyDir.z * 240);
      light.target.position.set(focus.x, focus.y, focus.z);
      light.target.updateMatrixWorld();
    }

    // ambient / hemisphere
    const hemiSky = this._tmpA.copy(PAL.nightHemiSky).lerp(PAL.dayHemiSky, day).lerp(PAL.goldHemiSky, golden * 0.7);
    const hemiGround = this._tmpB.copy(PAL.nightHemiGround).lerp(PAL.dayHemiGround, day).lerp(PAL.goldHemiGround, golden * 0.7);
    this.hemi.color.copy(hemiSky).multiply(new THREE.Color(tint[0], tint[1], tint[2]));
    this.hemi.groundColor.copy(hemiGround);
    this.hemi.intensity = (0.32 + 0.92 * day) * (0.6 + 0.4 * brightW);
    this.ambient.intensity = 0.08 + 0.08 * cloud;
    this.ambient.color.copy(hemiSky);

    // keep the dome centred on camera
    if (focus) this.sky.position.set(focus.x, focus.y - 40, focus.z);

    // export
    const env = this.env;
    env.daylight = day;
    env.golden = golden;
    env.night = night;
    env.sunElev = e;
    env.brightness = brightW;
    env.horizon.copy(h);
    env.zenith.copy(z);
    env.moonVis = u.uMoonVis.value;
    env.sunVis = sunVis;
    env.cloudCover = cloud;
    env.tint = tint;
    this.renderer.toneMappingExposure = lerp(1.14, 0.97, day) + golden * 0.03 + night * 0.1;
    return env;
  }
}
