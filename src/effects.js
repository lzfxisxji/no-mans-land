// ============================================================
//  effects.js — post-processing pipeline (HDR bloom + film grade)
// ============================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const GradeShader = {
  name: 'FilmGrade',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.55 },
    uGrain: { value: 0.035 },
    uCA: { value: 0.35 },
    uSpeed: { value: 0 },
    uLetterbox: { value: 0 },
    uFade: { value: 0 },
    uFadeColor: { value: new THREE.Color(0, 0, 0) },
    uSat: { value: 1.1 },
    uContrast: { value: 1.055 },
    uFlash: { value: 0 },
    uWarmth: { value: 0 },
    uExposure: { value: 1.0 },
    uWet: { value: 0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uCA, uSpeed, uLetterbox, uFade, uSat, uContrast, uFlash, uWarmth, uExposure, uWet;
    uniform vec3 uFadeColor;
    varying vec2 vUv;
    float hash(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
    void main(){
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float r2 = dot(c, c);
      float amt = (0.004 * uCA + 0.018 * uSpeed * r2) * r2 * 4.0;
      vec2 dir = normalize(c + 1e-5) * sqrt(r2);
      // radial speed smear (very subtle) + chromatic aberration
      vec3 col = vec3(0.0);
      float blur = uSpeed * 0.012 * r2;
      if (uSpeed > 0.02) {
        for (int i = 0; i < 5; i++) {
          float f = float(i) / 4.0 - 0.5;
          vec2 s = uv + dir * blur * f;
          col.r += texture2D(tDiffuse, s + c * amt * 2.0).r;
          col.g += texture2D(tDiffuse, s).g;
          col.b += texture2D(tDiffuse, s - c * amt * 2.0).b;
        }
        col /= 5.0;
      } else {
        col.r = texture2D(tDiffuse, uv + c * amt * 2.0).r;
        col.g = texture2D(tDiffuse, uv).g;
        col.b = texture2D(tDiffuse, uv - c * amt * 2.0).b;
      }
      col *= uExposure;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);
      col = (col - 0.5) * uContrast + 0.5;
      // split toning: cool shadows, warm highlights
      col += (1.0 - smoothstep(0.0, 0.55, l)) * vec3(-0.012, 0.002, 0.032);
      col += smoothstep(0.45, 1.0, l) * vec3(0.032, 0.012, -0.02) * (0.6 + uWarmth);
      // wet cool tint
      col = mix(col, col * vec3(0.92, 0.98, 1.06), uWet * 0.6);
      // vignette
      float vig = smoothstep(0.95, 0.22, r2 * 2.2);
      col *= mix(1.0, mix(0.35, 1.0, vig), uVignette);
      // film grain
      float n = hash(uv * vec2(1920.0, 1080.0) + fract(uTime * 7.3) * vec2(37.0, 91.0));
      col += (n - 0.5) * uGrain * (0.55 + 0.45 * (1.0 - l));
      // flash / fade
      col += uFlash * vec3(0.75, 0.82, 1.0);
      col = mix(col, uFadeColor, clamp(uFade, 0.0, 1.0));
      // letterbox
      if (uLetterbox > 0.001) {
        float bar = step(uv.y, uLetterbox) + step(1.0 - uLetterbox, uv.y);
        col = mix(col, vec3(0.0), clamp(bar, 0.0, 1.0));
      }
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

export class PostFX {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    const size = renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(renderer.getPixelRatio());
    this.composer.setSize(size.x, size.y);
    this.renderPass = new RenderPass(scene, camera);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.3, 0.42, 0.9);
    this.outputPass = new OutputPass();
    this.gradePass = new ShaderPass(GradeShader);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);
    this.composer.addPass(this.gradePass);
    this.u = this.gradePass.uniforms;
    this.bloomBase = 0.3;
  }
  setSize(w, h, pr) {
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
  }
  render(dt) {
    this.u.uTime.value += dt;
    this.composer.render(dt);
  }
}
