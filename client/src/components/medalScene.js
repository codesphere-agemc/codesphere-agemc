// The First Commit 2027 medal in 3D, hanging from its ribbon. Drag it to spin it.
// Loaded with import() by Medal3D.jsx, so three.js is only fetched when needed.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FACE, medalMaps } from '../lib/medal';

const COLORS = { 1: 0xffbe45, 2: 0xd3dae5, 3: 0xd98a56 };

function ribbonTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 8;
  const ctx = canvas.getContext('2d');
  [['#f4511e', 0, 128], ['#ffffff', 20, 13], ['#ffffff', 95, 13]].forEach(([color, x, w]) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, 0, w, 8);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ place: 1 | 2 | 3, line?: string, still: boolean, phone: boolean, onReady?: () => void }} options
 *   `line`: the words under the number on the back.
 */
export function createMedal(canvas, { place, line, still, phone, onReady }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps the metal and ribbon colours true
  const scene = new THREE.Scene();
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const surroundings = pmrem.fromScene(room, 0.03);
  scene.environment = surroundings.texture;
  scene.environmentIntensity = 1.4;
  room.dispose();
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xffffff, 1.3);
  key.position.set(-2.5, 4, 5);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
  const textures = [];
  const metal = (extra) => new THREE.MeshStandardMaterial({ color: COLORS[place], metalness: 1, roughness: 0.3, ...extra });

  // The medal: a raised, rounded rim around two struck faces.
  const medal = new THREE.Group();
  const [half, field] = [0.085, 0.05];
  const profile = [[FACE - 0.02, -field], [FACE, -field], [FACE + 0.012, -half + 0.008], [FACE + 0.03, -half], [0.975, -half], [0.993, -half + 0.012], [1, -half + 0.034],
    [1, half - 0.034], [0.993, half - 0.012], [0.975, half], [FACE + 0.03, half], [FACE + 0.012, half - 0.008], [FACE, field], [FACE - 0.02, field]];
  const rim = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 128), metal({ roughness: 0.22, side: THREE.DoubleSide }));
  rim.rotation.x = Math.PI / 2;
  medal.add(rim);

  const size = phone ? 768 : 1024;
  [false, true].forEach((back) => {
    const maps = medalMaps(size, { back, place, line });
    const [normalMap, polish] = [maps.normal, maps.polish].map((c) => {
      const texture = new THREE.CanvasTexture(c);
      texture.anisotropy = 8;
      // The picture covers the whole medal; the face is its middle part.
      texture.repeat.setScalar(FACE);
      texture.offset.setScalar((1 - FACE) / 2);
      textures.push(texture);
      return texture;
    });
    const face = new THREE.Mesh(new THREE.CircleGeometry(FACE, 96), metal({ roughness: 1, normalMap, roughnessMap: polish, aoMap: polish }));
    face.position.z = back ? -field : field;
    if (back) face.rotation.y = Math.PI;
    medal.add(face);
  });
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.03, 12, 32), metal());
  eye.position.y = 1.055;
  medal.add(eye);
  scene.add(medal);

  // The ring and the ribbon stay still while the medal turns below them.
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.028, 12, 48), metal());
  ring.position.y = 1.27;
  ring.rotation.y = 0.5;
  scene.add(ring);
  const stripes = ribbonTexture();
  textures.push(stripes);
  [-1, 1].forEach((way) => {
    const length = 2.6;
    const strip = new THREE.PlaneGeometry(0.46, length, 1, 12);
    strip.translate(0, length / 2 - 0.05, 0);
    const mesh = new THREE.Mesh(strip, new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.85, side: THREE.DoubleSide, color: way > 0 ? 0x8a8a92 : 0xc4c4c4 }));
    mesh.position.set(0, 1.54, way > 0 ? -0.05 : 0.02);
    mesh.rotation.z = way * -0.36;
    scene.add(mesh);
  });

  // The clasp that holds the ribbon's ends.
  const clasp = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.5, 8, 20), metal());
  clasp.position.set(0, 1.475, 0);
  clasp.rotation.z = Math.PI / 2;
  scene.add(clasp);

  // ---------- turning ----------

  let angle = still ? 0 : -Math.PI * 2;
  let speed = 0;
  let rest = 0; // where it settles: a multiple of half a turn
  let drag = null; // { x, at }
  let time = 0;
  const lean = 0.3; // never quite flat to the viewer, so the metal shows

  const render = () => {
    medal.rotation.y = angle + (still ? -lean : Math.sin(time * 0.8 - 1.2) * lean);
    renderer.render(scene, camera);
  };
  const settle = (from) => { rest = Math.round(from / Math.PI) * Math.PI; };
  const onDown = (e) => {
    if (e.button) return;
    drag = { x: e.clientX, at: e.timeStamp };
    speed = 0;
    canvas.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e) => {
    if (!drag) return;
    const turn = ((e.clientX - drag.x) / canvas.clientWidth) * Math.PI * 1.6;
    const seconds = Math.max(0.008, (e.timeStamp - drag.at) / 1000);
    angle += turn;
    speed = speed * 0.4 + (turn / seconds) * 0.6;
    drag = { x: e.clientX, at: e.timeStamp };
    if (still) render();
  };
  const onUp = () => {
    if (!drag) return;
    drag = null;
    speed = Math.max(-16, Math.min(16, speed));
    settle(angle + speed * 0.35);
    if (still) { angle = rest; render(); }
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);

  // ---------- drawing, only while it is on screen ----------

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(0, 0.42, 6.9 / Math.min(1, (w / h) * 1.22));
    camera.lookAt(0, 0.42, 0);
    camera.updateProjectionMatrix();
    render();
  };
  const sizeWatch = new ResizeObserver(resize);
  sizeWatch.observe(canvas);

  let frame = 0;
  let last = 0;
  const loop = (now) => {
    frame = requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += dt;
    if (!drag) {
      speed += (-9 * (angle - rest) - 3.6 * speed) * dt;
      angle += speed * dt;
    }
    render();
  };
  const watch = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (!entry.isIntersecting) return;
    if (still) render();
    else { last = performance.now(); frame = requestAnimationFrame(loop); }
  });
  resize();
  let disposed = false;
  const begin = () => {
    if (disposed) return;
    watch.observe(canvas);
    onReady?.();
  };
  renderer.compileAsync(scene, camera).then(begin, begin);

  return {
    turn() {
      rest += Math.PI;
      if (still) { angle = rest; render(); }
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      watch.disconnect();
      sizeWatch.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      scene.traverse((object) => { object.geometry?.dispose(); object.material?.dispose(); });
      textures.forEach((texture) => texture.dispose());
      surroundings.dispose();
      renderer.dispose();
    },
  };
}
