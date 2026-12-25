// three.js scenes for the Winter theme ("Aurora night + frost").
//   mode 'hero': the home hero: falling snow with depth, an aurora ribbon and
//                a 3D ice crystal snowflake that turns with the pointer, and
//                a few small crystals drifting far behind.
//   mode 'snow': a light, sparse snowfall layer for other pages.
// Loaded with import() so three.js is only fetched when Winter is on.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { glowTexture } from './exploreScene';
import { createFestiveLights, createGiftOrbit, createVillage } from './christmasScene';

const AURORA = { mint: 0x2be6c8, cyan: 0x1aa7c8, violet: 0x7c8cf8, snow: 0xeaf6ff };

// Snowflakes: positions are only seeds; the vertex shader moves them by time,
// so the CPU does no per-flake work each frame.
function createSnow({ count, area, size, opacity, texture, color = AURORA.snow, blending = THREE.AdditiveBlending, twoTone = false }) {
  const seeds = new Float32Array(count * 3);
  const extra = new Float32Array(count * 2); // [speed, phase]
  for (let i = 0; i < count; i += 1) {
    seeds[i * 3] = (Math.random() - 0.5) * area.x;
    seeds[i * 3 + 1] = (Math.random() - 0.5) * area.y;
    seeds[i * 3 + 2] = (Math.random() - 0.5) * area.z;
    extra[i * 2] = 0.35 + Math.random() * 0.65;
    extra[i * 2 + 1] = Math.random() * Math.PI * 2;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  geometry.setAttribute('aMotion', new THREE.BufferAttribute(extra, 2));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending,
    uniforms: {
      uTime: { value: 0 },
      uHeight: { value: area.y },
      uSize: { value: size },
      uPixelRatio: { value: 1 },
      uOpacity: { value: opacity },
      uWind: { value: 0 },
      uMap: { value: texture },
      uColor: { value: new THREE.Color(color) },
      uTwoTone: { value: twoTone ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aMotion;
      uniform float uTime, uHeight, uSize, uPixelRatio, uWind;
      varying float vFade;
      void main() {
        vec3 p = position;
        float speed = aMotion.x;
        p.y = mod(p.y - uTime * speed * 0.55 + uHeight * 0.5, uHeight) - uHeight * 0.5;
        p.x += sin(uTime * 0.6 * speed + aMotion.y) * 0.35 + uWind * (p.y + uHeight * 0.5) * 0.04;
        p.z += cos(uTime * 0.4 * speed + aMotion.y) * 0.2;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uPixelRatio * (0.6 + speed) * (10.0 / -mv.z);
        // Fade flakes near the top and bottom edges so they don't pop.
        float edge = abs(p.y) / (uHeight * 0.5);
        vFade = 1.0 - smoothstep(0.82, 1.0, edge);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform float uOpacity, uTwoTone;
      varying float vFade;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        // Two-tone flakes (pages): a white heart with a blue rim, so they
        // read on light and dark backgrounds alike.
        vec3 col = mix(uColor, mix(uColor, vec3(1.0), smoothstep(0.35, 0.85, tex.a)), uTwoTone);
        float a = tex.a * (1.0 + uTwoTone * 0.6);
        gl_FragColor = vec4(col, min(a, 1.0) * uOpacity * vFade);
      }
    `,
  });
  return new THREE.Points(geometry, material);
}

// Aurora ribbon: a wide plane whose shader paints drifting mint, cyan and
// violet curtains with soft vertical rays.
function createAurora() {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uMint: { value: new THREE.Color(AURORA.mint) },
      uCyan: { value: new THREE.Color(AURORA.cyan) },
      uViolet: { value: new THREE.Color(AURORA.violet) },
      uStrength: { value: 0.75 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(p.x * 0.35 + uTime * 0.25) * 0.8;
        p.y += sin(p.x * 0.6 + uTime * 0.18) * 0.35;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime, uStrength;
      uniform vec3 uMint, uCyan, uViolet;
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      float noise(float x) { float i = floor(x); float f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
      void main() {
        float x = vUv.x;
        // Curtain: a wavy band whose centre drifts along x.
        float centre = 0.5 + 0.18 * sin(x * 6.0 + uTime * 0.2) + 0.08 * sin(x * 13.0 - uTime * 0.35);
        float band = exp(-pow((vUv.y - centre) / 0.2, 2.0));
        // Vertical rays.
        float rays = 0.55 + 0.45 * noise(x * 60.0 + uTime * 0.6);
        // Colour: mint at the base, cyan in the middle, violet on top.
        float h = clamp((vUv.y - centre + 0.25) / 0.5, 0.0, 1.0);
        vec3 col = mix(uMint, uCyan, smoothstep(0.0, 0.55, h));
        col = mix(col, uViolet, smoothstep(0.5, 1.0, h));
        float sideFade = smoothstep(0.0, 0.18, x) * smoothstep(1.0, 0.82, x);
        float a = band * rays * sideFade * uStrength;
        gl_FragColor = vec4(col * a, a);
      }
    `,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(26, 7, 120, 1), material);
}

// Ice crystal: a six-armed 3D snowflake (the "CodeSphere core" in winter).
// All arms share one merged geometry, drawn with a faceted ice shader that
// catches moving glints, plus crisp frost edges and a soft glow.
function crystalGeometry() {
  const parts = [];
  const add = (geometry) => parts.push(geometry.toNonIndexed());
  const core = new THREE.CylinderGeometry(0.34, 0.34, 0.1, 6);
  core.rotateX(Math.PI / 2);
  add(core);
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3;
    const spine = new THREE.BoxGeometry(0.1, 1.35, 0.07);
    spine.translate(0, 0.25 + 0.675, 0);
    spine.rotateZ(a);
    add(spine);
    for (const [r, len] of [[0.72, 0.5], [1.12, 0.34]]) {
      for (const side of [-1, 1]) {
        const branch = new THREE.BoxGeometry(0.07, len, 0.05);
        branch.translate(0, len / 2, 0);
        branch.rotateZ((side * Math.PI) / 3);
        branch.translate(0, r, 0);
        branch.rotateZ(a);
        add(branch);
      }
    }
    const plate = new THREE.CylinderGeometry(0.1, 0.1, 0.06, 6);
    plate.rotateX(Math.PI / 2);
    plate.translate(0, 0.46, 0);
    plate.rotateZ(a);
    add(plate);
    const tip = new THREE.OctahedronGeometry(0.11);
    tip.scale(0.7, 1.4, 0.5);
    tip.translate(0, 1.62, 0);
    tip.rotateZ(a);
    add(tip);
  }
  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

function crystalMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uDeep: { value: new THREE.Color(0x2f9fc9) },
      uIce: { value: new THREE.Color(0xd6f7ff) },
      uRim: { value: new THREE.Color(0xbff7ee) },
      uTime: { value: 0 },
      uAlpha: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vPos;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        vPos = position;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uDeep, uIce, uRim;
      uniform float uTime, uAlpha;
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vPos;
      void main() {
        vec3 n = normalize(vNormal);
        float fres = pow(1.0 - abs(dot(n, vView)), 2.0);
        float facet = 0.45 + 0.55 * abs(dot(n, normalize(vec3(0.45, 0.7, 0.55))));
        vec3 col = mix(uDeep, uIce, facet);
        col = mix(col, uRim, fres * 0.8);
        // Glints that travel along the arms.
        float glint = pow(max(sin(vPos.x * 6.0 + uTime * 1.3) * sin(vPos.y * 6.0 - uTime * 0.9), 0.0), 14.0);
        col += vec3(glint);
        gl_FragColor = vec4(col, (0.8 + fres * 0.2) * uAlpha);
      }
    `,
  });
}

function createCrystal(geometry, texture, { sparkles = true } = {}) {
  const group = new THREE.Group();
  const spin = new THREE.Group();
  const body = new THREE.Mesh(geometry, crystalMaterial());
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry, 25),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, color: AURORA.cyan, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  glow.scale.setScalar(5.2);
  spin.add(body, edges);
  group.add(glow, spin);

  let glitter = null;
  if (sparkles) {
    const count = 36;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.1 + Math.random() * 1.2;
      pos.set([Math.cos(a) * r, Math.sin(a) * r, (Math.random() - 0.5) * 0.8], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    glitter = new THREE.Points(g, new THREE.PointsMaterial({
      map: texture, color: 0xeafcff, size: 0.22, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    group.add(glitter);
  }

  let alpha = 1;
  const setAlpha = (a) => {
    alpha = a;
    body.material.uniforms.uAlpha.value = a;
    edges.material.opacity = 0.45 * a;
    glow.material.opacity = 0.5 * a;
    if (glitter) glitter.material.opacity = 0.8 * a;
  };
  const update = (t, speed = 1) => {
    body.material.uniforms.uTime.value = t;
    spin.rotation.z = t * 0.06 * speed;
    spin.rotation.y = Math.sin(t * 0.35 * speed) * 0.55;
    if (glitter) {
      glitter.rotation.z = -t * 0.05;
      glitter.material.opacity = (0.55 + 0.35 * Math.sin(t * 2.1)) * alpha;
    }
  };
  return { group, setAlpha, update };
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ mode: 'hero' | 'snow', still: boolean, phone: boolean, festive?: boolean, paused?: boolean }} options
 */
export function createWinterScene(canvas, { mode, still, phone, festive = false, paused = false }) {
  const hero = mode === 'hero';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: hero && !phone, alpha: true, powerPreference: 'low-power' });
  // Page snow is soft dots over the whole screen: normal resolution is enough.
  // Phones draw the hero at normal resolution too: it is as tall as several
  // screens there, and sharper pixels cost more than they show.
  const pixelRatio = Math.min(window.devicePixelRatio || 1, hero && !phone ? 1.25 : 1);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x000000, 0);
  renderer.debug.checkShaderErrors = import.meta.env.DEV; // reading the logs stalls the page

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  const texture = glowTexture();
  const snowCount = hero ? (phone ? 900 : 2400) : (phone ? 130 : 300);
  const snow = createSnow({
    count: snowCount,
    area: new THREE.Vector3(hero ? 22 : 26, 14, hero ? 10 : 6),
    size: hero ? 3.4 : 5.4,
    opacity: hero ? 0.95 : 0.85,
    texture,
    // Light pages: additive white would vanish, so page snow is a soft
    // steel blue drawn normally.
    ...(hero ? {} : { color: 0x7fa9cc, blending: THREE.NormalBlending, twoTone: true }),
  });
  snow.material.uniforms.uPixelRatio.value = pixelRatio;
  scene.add(snow);

  let aurora = null;
  let ice = null;
  const minis = [];
  if (hero) {
    aurora = createAurora();
    aurora.position.set(0, 3.2, -6);
    aurora.rotation.x = -0.25;
    scene.add(aurora);

    const geometry = crystalGeometry();
    ice = createCrystal(geometry, texture);
    scene.add(ice.group);
    if (!phone) {
      for (let i = 0; i < 3; i += 1) {
        const mini = createCrystal(geometry, texture, { sparkles: false });
        mini.setAlpha(0.42);
        minis.push(mini);
        scene.add(mini.group);
      }
    }
  }

  // Christmas: the village along the bottom of the hero, gifts on the ring.
  let village = null;
  let orbit = null;
  if (hero && festive) {
    scene.add(createFestiveLights());
    village = createVillage(texture);
    scene.add(village.group);
    orbit = createGiftOrbit();
    ice.group.add(orbit.group);
  }

  // Layout, in screen pixels of the canvas. Wide screens: a large, dim moon
  // high on the right, glowing through the frosted side panels. Narrow
  // screens: a small orb in the empty top-right corner, clear of the text.
  const placeAt = (object, px, py, depth, w, h) => {
    const ndc = new THREE.Vector3((px / w) * 2 - 1, -(py / h) * 2 + 1, 0.5).unproject(camera);
    const dir = ndc.sub(camera.position).normalize();
    const dist = (depth - camera.position.z) / dir.z;
    object.position.copy(camera.position).add(dir.multiplyScalar(dist));
  };
  const unitsToPx = (depth, h) => h / (2 * (camera.position.z - depth) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  const layout = (w, h) => {
    if (!ice) return;
    camera.position.set(0, 0, 10);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const wide = w >= 992;
    // Wide: in the open sky above the headline, left of the side panels.
    // Narrow: a small crystal in the empty top-right corner.
    const depth = wide ? -2 : -1;
    const radiusPx = wide ? Math.min(92, w * 0.064) : 40;
    placeAt(ice.group, wide ? w * 0.44 : w - 58, wide ? 172 : 112, depth, w, h);
    ice.group.scale.setScalar(radiusPx / (1.9 * unitsToPx(depth, h)));
    ice.setAlpha(0.95);
    // Small crystals far back: left margin, top right, and beside the title.
    const spots = [[0.022, 0.64, 24], [0.977, 0.21, 30], [0.3, 0.16, 20]];
    minis.forEach((mini, i) => {
      const [fx, fy, r] = spots[i];
      mini.group.visible = wide;
      placeAt(mini.group, w * fx, h * fy, -6, w, h);
      mini.baseY = mini.group.position.y;
      mini.group.scale.setScalar(r / (1.62 * unitsToPx(-6, h)));
    });

    if (village) {
      // About 2.7 units tall and 12 wide; fit it to the bottom band the hero
      // keeps free for it (see .hx.is-festive in winter.css).
      const heightPx = Math.min(wide ? 165 : 120, (w * 0.96 * 2.7) / 12);
      const ppu = unitsToPx(0, h);
      placeAt(village.group, w / 2, h - (wide ? 28 : 22), 0, w, h);
      village.group.scale.setScalar(heightPx / (2.7 * ppu));
      village.setPointScale(heightPx / 165);
    }
  };

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    layout(w, h);
    if (still) render();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  // Pointer tilt (hero only). Listens on window: the canvas ignores pointer
  // events so it never blocks the hero links.
  const pointer = new THREE.Vector2();
  const target = new THREE.Vector2();
  const onMove = (event) => {
    target.set((event.clientX / window.innerWidth) * 2 - 1, -(event.clientY / window.innerHeight) * 2 + 1);
  };
  if (hero && !still) window.addEventListener('pointermove', onMove, { passive: true });

  const clock = new THREE.Clock();
  let elapsed = 0;
  let frame = 0;
  let running = false;
  let onScreen = true;
  let hidden = paused;
  let ready = false;

  function update(dt) {
    elapsed += dt;
    snow.material.uniforms.uTime.value = elapsed;
    if (hero) {
      pointer.lerp(target, 0.04);
      snow.material.uniforms.uWind.value = pointer.x * 0.6;
      aurora.material.uniforms.uTime.value = elapsed;
      ice.update(elapsed);
      ice.group.rotation.y = pointer.x * 0.45;
      ice.group.rotation.x = -pointer.y * 0.3;
      minis.forEach((mini, i) => {
        mini.update(elapsed + i * 7, 0.6 + i * 0.25);
        mini.group.position.y = (mini.baseY ?? 0) + Math.sin(elapsed * 0.5 + i * 2) * 0.12;
      });
      orbit?.update(elapsed);
      village?.update(elapsed);
      camera.position.set(pointer.x * 0.4, pointer.y * 0.25, 10);
      camera.lookAt(0, 0, 0);
    }
  }

  function render() {
    renderer.render(scene, camera);
  }

  // The page snow drifts slowly, so half the frames are enough; the time saved
  // goes to smooth scrolling. Phones also draw the hero at 30 frames a second:
  // their screens often refresh 90-120 times a second, and drawing the whole
  // scene that often left too little time for scrolling and taps.
  const minGap = hero && !phone ? 0 : 30;
  let lastDraw = 0;
  function loop(now = performance.now()) {
    frame = requestAnimationFrame(loop);
    if (now - lastDraw < minGap) return;
    lastDraw = now;
    update(Math.min(clock.getDelta(), 0.05));
    render();
  }

  const start = () => {
    if (running || still || hidden || !ready || !onScreen || document.hidden) return;
    running = true;
    clock.getDelta();
    loop();
  };
  const stop = () => {
    running = false;
    cancelAnimationFrame(frame);
  };

  const visibility = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) start(); else stop();
  });
  visibility.observe(canvas);
  const onTabChange = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', onTabChange);

  resize();
  if (still) {
    // Reduced motion: one settled frame with the snow mid-fall.
    update(12);
    render();
  }
  // Prepare the shaders in the background, so the first frame doesn't freeze the page.
  let disposed = false;
  const begin = () => {
    if (disposed) return;
    ready = true;
    start();
  };
  if (!still) renderer.compileAsync(scene, camera).then(begin, begin);

  return {
    setPaused(value) {
      hidden = value;
      if (hidden) stop(); else start();
    },
    dispose() {
      disposed = true;
      stop();
      visibility.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onTabChange);
      window.removeEventListener('pointermove', onMove);
      scene.traverse((object) => {
        object.geometry?.dispose();
        if (object.material) [].concat(object.material).forEach((m) => m.dispose());
      });
      texture.dispose();
      renderer.dispose();
    },
  };
}
