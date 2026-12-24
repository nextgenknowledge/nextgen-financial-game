'use client';
/**
 * Bloom: bright things (neon, headlights, street lamps, lit windows, the sun) bleed soft light into
 * their surroundings the way they do through a real camera lens. Subtle by day, stronger at night.
 * Then a light colour grade, like a film camera: a touch more contrast, warm highlights, cool
 * shadows and a soft vignette. High quality adds ambient occlusion. Medium and High only; Low
 * renders straight to the screen.
 */
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { rt } from './runtime';
import { moodOf } from './mood';

/** Runs on the final display colours (after tone mapping), so the numbers read like a photo editor's. */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    contrast: { value: 1.06 },
    saturation: { value: 1.04 },
    warm: { value: 0.03 },
    vignette: { value: 0.2 },
    tint: { value: new THREE.Vector3(1, 1, 1) },
    lift: { value: 0.03 },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform float contrast; uniform float saturation; uniform float warm; uniform float vignette; uniform vec3 tint; uniform float lift;
varying vec2 vUv;
void main() {
  vec4 t = texture2D(tDiffuse, vUv);
  vec3 c = t.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, saturation);
  c = (c - 0.5) * contrast + 0.5;
  // Open the deepest shadows a little, so nothing in the shade is a black hole
  c += lift * pow(1.0 - clamp(l, 0.0, 1.0), 3.0);
  c *= tint;
  // Split tone: warm the highlights, cool the shadows
  c += vec3(warm, warm * 0.35, -warm) * smoothstep(0.45, 1.0, l);
  c += vec3(-warm, 0.0, warm * 1.2) * (1.0 - smoothstep(0.0, 0.4, l)) * 0.6;
  vec2 q = vUv - 0.5;
  c *= 1.0 - vignette * smoothstep(0.25, 0.8, dot(q, q) * 2.2);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), t.a);
}`,
};

export function PostFX({ quality, interior }: { quality: 'medium' | 'high'; interior: boolean }) {
  const { gl, scene, camera, size } = useThree();
  const dpr = useThree((s) => s.viewport.dpr);
  const fx = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: quality === 'high' ? 4 : 2 });
    const composer = new EffectComposer(gl, target);
    composer.addPass(new RenderPass(scene, camera));
    // High quality: ambient occlusion darkens corners, the feet of walls, the undersides of
    // canopies and the gaps between things, the way soft sky light really falls
    let ao: GTAOPass | null = null;
    if (quality === 'high') {
      ao = new GTAOPass(scene, camera, 512, 512);
      ao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.4, thickness: 2, scale: 1, samples: 12 });
      ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 8 });
      ao.blendIntensity = 0.7;
      // Floating labels, glows and anything marked `userData.flat` are see-through cards, not solid things: left in, they cast dark shading on themselves
      const pass = ao as unknown as { _overrideVisibility: () => void; _visibilityCache: THREE.Object3D[] };
      const hide = pass._overrideVisibility.bind(pass);
      pass._overrideVisibility = () => {
        hide();
        scene.traverse((o) => {
          if (((o as THREE.Sprite).isSprite || o.userData.flat) && o.visible) {
            o.visible = false;
            pass._visibilityCache.push(o);
          }
        });
      };
      composer.addPass(ao);
    }
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.55, 0.95);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    const grade = new ShaderPass(GradeShader);
    composer.addPass(grade);
    return { composer, bloom, grade, target, ao };
  }, [gl, scene, camera, quality]);
  useEffect(() => {
    fx.composer.setPixelRatio(gl.getPixelRatio());
    fx.composer.setSize(size.width, size.height);
    // AO at half resolution keeps it affordable
    fx.ao?.setSize(Math.round(size.width / 2), Math.round(size.height / 2));
  }, [fx, gl, size, dpr]);
  useEffect(() => () => {
    fx.composer.dispose();
    fx.target.dispose();
  }, [fx]);
  useFrame(() => {
    const night = interior ? 0.25 : Math.max(0, Math.min(1, (0.85 - rt.dayLight) / 0.6));
    fx.bloom.strength = 0.14 + night * 0.32;
    fx.bloom.threshold = 0.92 - night * 0.2;
    fx.bloom.radius = 0.45 + night * 0.15;
    // Indoors and at night the warm/cool split is gentler so lamps don't turn orange
    const u = fx.grade.uniforms;
    const mood = moodOf(rt.sceneKey);
    u.warm.value = (interior ? 0.015 : mood.warm) * (1 - night * 0.6);
    u.contrast.value = interior ? 1.06 : mood.contrast;
    u.saturation.value = interior ? 1.04 : mood.saturation;
    u.lift.value = interior ? 0 : 0.045 * (1 - night * 0.7);
    if (interior) (u.tint.value as THREE.Vector3).set(1, 1, 1);
    else (u.tint.value as THREE.Vector3).set(...mood.tint);
    fx.composer.render();
  }, 1);
  return null;
}
