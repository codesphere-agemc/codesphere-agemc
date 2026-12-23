// three.js scenes for the Winter theme ("Aurora night + frost").
//   mode 'hero': the home hero: falling snow with depth, an aurora ribbon and
//                an ice sphere (the CodeSphere core) that tilts with the pointer.
//   mode 'snow': a light, sparse snowfall layer for other pages.
// Loaded with import() so three.js is only fetched when Winter is on.
import * as THREE from 'three';
import { glowTexture } from './exploreScene';
import { createFestiveLights, createGiftOrbit, createVillage } from './christmasScene';

const AURORA = { mint: 0x2be6c8, cyan: 0x1aa7c8, violet: 0x7c8cf8, snow: 0xeaf6ff };

// Snowflakes: positions are only seeds; the vertex shader moves them by time,
// so the CPU does no per-flake work each frame.
function createSnow({ count, area, size, opacity, texture, color = AURORA.snow, blending = THREE.AdditiveBlending }) {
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
      uniform float uOpacity;
      varying float vFade;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(uColor, tex.a * uOpacity * vFade);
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

// Ice sphere: dark glassy body with a mint fresnel rim, a faint frost
// wireframe and a soft glow behind it.
function createIceSphere(texture) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.15, 5),
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uRim: { value: new THREE.Color(AURORA.mint) },
        uCore: { value: new THREE.Color(0x0f2238) },
        uIce: { value: new THREE.Color(0x7fe7f5) },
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
        uniform vec3 uRim, uCore, uIce;
        uniform float uTime, uAlpha;
        varying vec3 vNormal;
        varying vec3 vView;
        varying vec3 vPos;
        void main() {
          float fres = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.4);
          // Faint frost veins drifting over the surface.
          float veins = 0.5 + 0.5 * sin(vPos.x * 9.0 + sin(vPos.y * 7.0 + uTime * 0.4) * 2.0);
          vec3 col = mix(uCore, uIce, 0.18 + veins * 0.12);
          col = mix(col, uRim, fres);
          gl_FragColor = vec4(col, (0.72 + fres * 0.28) * uAlpha);
        }
      `,
    })
  );
  const frost = new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(1.45, 1)),
    new THREE.LineBasicMaterial({ color: 0xbff7ee, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.9, 0.012, 8, 180),
    new THREE.MeshBasicMaterial({ color: AURORA.violet, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  ring.rotation.x = Math.PI / 2.4;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, color: AURORA.cyan, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  glow.scale.setScalar(6);
  group.add(glow, body, frost, ring);
  const setAlpha = (a) => {
    body.material.uniforms.uAlpha.value = a;
    frost.material.opacity = 0.28 * a;
    ring.material.opacity = 0.55 * a;
    glow.material.opacity = 0.55 * a;
  };
  return { group, body, frost, ring, setAlpha };
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ mode: 'hero' | 'snow', still: boolean, phone: boolean, festive?: boolean }} options
 */
export function createWinterScene(canvas, { mode, still, phone, festive = false }) {
  const hero = mode === 'hero';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: hero && !phone, alpha: true, powerPreference: 'low-power' });
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  const texture = glowTexture();
  const snowCount = hero ? (phone ? 900 : 2500) : (phone ? 120 : 250);
  const snow = createSnow({
    count: snowCount,
    area: new THREE.Vector3(hero ? 22 : 26, 14, hero ? 10 : 6),
    size: hero ? 2.2 : 3.2,
    opacity: hero ? 0.9 : 0.6,
    texture,
    // Light pages: additive white would vanish, so page snow is a soft
    // steel blue drawn normally.
    ...(hero ? {} : { color: 0x8fb8d6, blending: THREE.NormalBlending }),
  });
  snow.material.uniforms.uPixelRatio.value = pixelRatio;
  scene.add(snow);

  let aurora = null;
  let ice = null;
  if (hero) {
    aurora = createAurora();
    aurora.position.set(0, 3.2, -6);
    aurora.rotation.x = -0.25;
    scene.add(aurora);

    ice = createIceSphere(texture);
    scene.add(ice.group);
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
    const depth = wide ? -4 : -1;
    const ringPx = wide ? Math.min(230, w * 0.16) : 46;
    placeAt(ice.group, wide ? w * 0.8 : w - 62, wide ? 250 : 112, depth, w, h);
    ice.group.scale.setScalar(ringPx / (1.9 * unitsToPx(depth, h)));
    ice.setAlpha(wide ? 0.6 : 0.85);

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

  function update(dt) {
    elapsed += dt;
    snow.material.uniforms.uTime.value = elapsed;
    if (hero) {
      pointer.lerp(target, 0.04);
      snow.material.uniforms.uWind.value = pointer.x * 0.6;
      aurora.material.uniforms.uTime.value = elapsed;
      ice.body.material.uniforms.uTime.value = elapsed;
      ice.group.rotation.y = elapsed * 0.12 + pointer.x * 0.35;
      ice.group.rotation.x = -pointer.y * 0.25;
      ice.frost.rotation.y = -elapsed * 0.08;
      ice.ring.rotation.z = elapsed * 0.15;
      orbit?.update(elapsed);
      village?.update(elapsed);
      camera.position.set(pointer.x * 0.4, pointer.y * 0.25, 10);
      camera.lookAt(0, 0, 0);
    }
  }

  function render() {
    renderer.render(scene, camera);
  }

  function loop() {
    frame = requestAnimationFrame(loop);
    update(Math.min(clock.getDelta(), 0.05));
    render();
  }

  const start = () => {
    if (running || still || !onScreen || document.hidden) return;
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
  } else {
    start();
  }

  return {
    dispose() {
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
