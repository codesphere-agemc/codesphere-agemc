// Christmas decorations for the Winter hero scene (winterScene.js), shown in
// the festive season: a snowy hill with low-poly Christmas trees wrapped in
// twinkling lights, a snowman, gifts and a Christmas cake, plus small gifts
// orbiting the ice sphere. Built from three.js primitives with cheap Lambert
// lighting; everything here is original, simple geometry.
import * as THREE from 'three';

const C = {
  snow: 0xe8f4fb,
  pine: 0x1f6f52,
  pineDark: 0x175a43,
  trunk: 0x6b4a2f,
  red: 0xd94848,
  gold: 0xf2c14e,
  mint: 0x2be6c8,
  violet: 0x7c8cf8,
  white: 0xffffff,
  coal: 0x1b2430,
  carrot: 0xf08a24,
  choc: 0x6b3e2a,
};

const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

// Fairy lights: points with a colour and a phase each; the shader twinkles
// them over time.
function createLights(positions, colors, texture) {
  const count = positions.length / 3;
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i += 1) phase[i] = Math.random() * Math.PI * 2;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uMap: { value: texture }, uSize: { value: 26 }, uScale: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float aPhase;
      uniform float uTime, uSize, uScale;
      varying vec3 vColor;
      varying float vGlow;
      void main() {
        vColor = color;
        vGlow = 0.55 + 0.45 * sin(uTime * 2.2 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uScale * (0.75 + 0.35 * vGlow) * (10.0 / -mv.z);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vGlow;
      void main() {
        float a = texture2D(uMap, gl_PointCoord).a;
        gl_FragColor = vec4(vColor * vGlow, a * vGlow);
      }
    `,
  });
  return new THREE.Points(geometry, material);
}

// One Christmas tree: trunk, three pine tiers with snow on top, a gold star,
// and a spiral of fairy lights. Returns the tree and its lights.
function createTree(texture, { lights = true } = {}) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.4, 8), lambert(C.trunk));
  trunk.position.y = 0.2;
  tree.add(trunk);

  const tiers = [
    { r: 1.0, h: 1.15, y: 0.9 },
    { r: 0.78, h: 1.0, y: 1.45 },
    { r: 0.55, h: 0.85, y: 1.98 },
  ];
  tiers.forEach((t, i) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 9), lambert(i % 2 ? C.pineDark : C.pine, { flatShading: true }));
    cone.position.y = t.y;
    tree.add(cone);
    // A little snow resting on each tier.
    const cap = new THREE.Mesh(new THREE.ConeGeometry(t.r * 0.42, t.h * 0.36, 9), lambert(C.snow, { emissive: 0x24476b, emissiveIntensity: 0.35 }));
    cap.position.y = t.y + t.h * 0.33;
    tree.add(cap);
  });

  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: C.gold }));
  star.position.y = 2.5;
  star.scale.set(1, 1.3, 0.5);
  tree.add(star);
  const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: C.gold, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
  starGlow.position.y = 2.5;
  starGlow.scale.setScalar(0.9);
  tree.add(starGlow);

  let lightPoints = null;
  if (lights) {
    const pos = [];
    const col = [];
    const palette = [C.red, C.gold, C.mint, C.violet].map((hex) => new THREE.Color(hex));
    const n = 34;
    for (let i = 0; i < n; i += 1) {
      const t = i / n; // 0 at the bottom, 1 at the top
      const y = 0.45 + t * 1.85;
      const r = 0.95 * (1 - t) + 0.12;
      const a = t * Math.PI * 7;
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      const c = palette[i % palette.length];
      col.push(c.r, c.g, c.b);
    }
    lightPoints = createLights(pos, col, texture);
    tree.add(lightPoints);
  }
  return { tree, lightPoints, star };
}

function createSnowman() {
  const g = new THREE.Group();
  const snow = lambert(C.snow, { emissive: 0x24476b, emissiveIntensity: 0.3 });
  const balls = [[0.55, 0.5], [0.4, 1.25], [0.29, 1.82]];
  balls.forEach(([r, y]) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), snow);
    b.position.y = y;
    g.add(b);
  });
  const coal = lambert(C.coal);
  [[-0.1, 1.9, 0.25], [0.1, 1.9, 0.25], [0, 1.32, 0.39], [0, 1.15, 0.4], [0, 0.6, 0.54]].forEach(([x, y, z]) => {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), coal);
    d.position.set(x, y, z);
    g.add(d);
  });
  const carrot = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 8), lambert(C.carrot));
  carrot.rotation.x = Math.PI / 2;
  carrot.position.set(0, 1.82, 0.4);
  g.add(carrot);

  const hat = lambert(C.coal);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 20), hat);
  brim.position.y = 2.07;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.34, 20), hat);
  top.position.y = 2.26;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.06, 20), lambert(C.red));
  band.position.y = 2.13;
  g.add(brim, top, band);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.07, 8, 20), lambert(C.red));
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.56;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, 0.05), lambert(C.red));
  tail.position.set(0.18, 1.38, 0.28);
  tail.rotation.z = 0.25;
  g.add(scarf, tail);

  const twig = lambert(C.trunk);
  [[-1, 0.7], [1, -0.5]].forEach(([side, tilt]) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.75, 6), twig);
    arm.position.set(side * 0.62, 1.35, 0);
    arm.rotation.z = side * (Math.PI / 2.6) + tilt * 0.3;
    g.add(arm);
  });
  return g;
}

// A wrapped gift: box, two ribbons and a bow.
function createGift(size, color, ribbon) {
  const g = new THREE.Group();
  const [w, h, d] = size;
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color));
  box.position.y = h / 2;
  const rib = lambert(ribbon);
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, h * 1.02, d * 0.18), rib);
  r1.position.y = h / 2;
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.18, h * 1.02, d * 1.02), rib);
  r2.position.y = h / 2;
  g.add(box, r1, r2);
  [-1, 1].forEach((side) => {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.16, Math.min(w, d) * 0.05, 6, 12), rib);
    loop.position.set(side * Math.min(w, d) * 0.14, h + Math.min(w, d) * 0.1, 0);
    loop.rotation.y = Math.PI / 2;
    loop.rotation.x = side * 0.5;
    g.add(loop);
  });
  return g;
}

// Christmas cake: chocolate sponge, white icing with drips, holly and a candle.
function createCake(texture) {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.04, 24), lambert(0xdfe9f2));
  plate.position.y = 0.02;
  const sponge = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.36, 24), lambert(C.choc));
  sponge.position.y = 0.22;
  const icing = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.08, 24), lambert(C.white, { emissive: 0x24476b, emissiveIntensity: 0.25 }));
  icing.position.y = 0.42;
  g.add(plate, sponge, icing);
  const drip = lambert(C.white, { emissive: 0x24476b, emissiveIntensity: 0.25 });
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    const len = 0.08 + (i % 3) * 0.05;
    const d = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, len, 3, 6), drip);
    d.position.set(Math.cos(a) * 0.46, 0.38 - len / 2, Math.sin(a) * 0.46);
    g.add(d);
  }
  const leaf = lambert(C.pine);
  [-1, 1].forEach((side) => {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), leaf);
    l.scale.set(1.4, 0.25, 0.6);
    l.position.set(side * 0.1, 0.47, 0.12);
    l.rotation.y = side * 0.6;
    g.add(l);
  });
  const berry = lambert(C.red);
  [[-0.02, 0.5, 0.16], [0.05, 0.5, 0.18], [0.01, 0.52, 0.1]].forEach(([x, y, z]) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), berry);
    b.position.set(x, y, z);
    g.add(b);
  });
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), lambert(C.red));
  candle.position.set(-0.15, 0.57, -0.1);
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: 0xffc46b, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  flame.position.set(-0.15, 0.72, -0.1);
  flame.scale.set(0.18, 0.26, 1);
  g.add(candle, flame);
  return { cake: g, flame };
}

/**
 * The snowy hill with trees, snowman, gifts and cake. Its origin is the top
 * of the hill (y = 0); it is about 12 units wide and 2.7 units tall.
 */
export function createVillage(texture) {
  const group = new THREE.Group();

  const hill = new THREE.Mesh(
    new THREE.SphereGeometry(6.4, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    lambert(C.snow, { emissive: 0x24476b, emissiveIntensity: 0.45 })
  );
  hill.scale.set(1, 0.16, 0.42);
  hill.position.y = -1.02;
  group.add(hill);

  const trees = [];
  [
    { x: 3.3, z: -0.3, s: 1.0 },
    { x: 4.75, z: -0.6, s: 0.68 },
    { x: -4.4, z: -0.4, s: 0.85 },
    { x: -5.45, z: -0.8, s: 0.58 },
  ].forEach(({ x, z, s }) => {
    const t = createTree(texture);
    t.tree.position.set(x, 0, z);
    t.tree.scale.setScalar(s);
    group.add(t.tree);
    trees.push(t);
  });

  const snowman = createSnowman();
  snowman.position.set(-2.6, 0, 0.3);
  snowman.rotation.y = 0.35;
  snowman.scale.setScalar(0.9);
  group.add(snowman);

  [
    { p: [2.2, 0.45], size: [0.55, 0.45, 0.5], color: C.red, ribbon: C.gold, ry: 0.3 },
    { p: [2.75, 0.65], size: [0.4, 0.32, 0.4], color: C.violet, ribbon: C.white, ry: -0.4 },
    { p: [4.05, 0.5], size: [0.5, 0.55, 0.45], color: C.mint, ribbon: C.red, ry: 0.5 },
    { p: [3.75, 0.95], size: [0.32, 0.28, 0.32], color: C.gold, ribbon: C.red, ry: 0.1 },
  ].forEach(({ p, size, color, ribbon, ry }) => {
    const gift = createGift(size, color, ribbon);
    gift.position.set(p[0], 0, p[1]);
    gift.rotation.y = ry;
    group.add(gift);
  });

  const { cake, flame } = createCake(texture);
  cake.position.set(-1.25, 0, 0.55);
  cake.scale.setScalar(0.85);
  group.add(cake);

  return {
    group,
    update(t) {
      trees.forEach(({ lightPoints, star }, i) => {
        if (lightPoints) lightPoints.material.uniforms.uTime.value = t + i;
        star.rotation.y = t * 0.8;
      });
      snowman.rotation.y = 0.35 + Math.sin(t * 0.6) * 0.06;
      flame.scale.set(0.18, 0.24 + Math.sin(t * 9) * 0.03, 1);
    },
    setPointScale(scale) {
      trees.forEach(({ lightPoints }) => { if (lightPoints) lightPoints.material.uniforms.uScale.value = scale; });
    },
  };
}

// Little gifts riding the ice sphere's ring.
export function createGiftOrbit() {
  const group = new THREE.Group();
  const colors = [[C.red, C.gold], [C.mint, C.white], [C.violet, C.gold], [C.gold, C.red], [C.white, C.red]];
  const gifts = colors.map(([color, ribbon], i) => {
    const gift = createGift([0.17, 0.16, 0.17], color, ribbon);
    const a = (i / colors.length) * Math.PI * 2;
    gift.position.set(Math.cos(a) * 1.9, 0, Math.sin(a) * 1.9);
    group.add(gift);
    return gift;
  });
  group.rotation.x = Math.PI / 2.4 - Math.PI / 2; // match the ring's tilt
  return {
    group,
    update(t) {
      group.rotation.y = t * 0.25;
      gifts.forEach((g, i) => { g.rotation.y = t * 0.9 + i; g.rotation.x = t * 0.5 + i; });
    },
  };
}

// Lights for the Lambert materials above (the rest of the scene is unlit shaders).
export function createFestiveLights() {
  const group = new THREE.Group();
  group.add(new THREE.HemisphereLight(0xcfe9ff, 0x0f2238, 1.6));
  const key = new THREE.DirectionalLight(0xfff1dc, 1.4);
  key.position.set(-4, 6, 6);
  group.add(key);
  const rim = new THREE.DirectionalLight(0x2be6c8, 0.6);
  rim.position.set(5, 2, -4);
  group.add(rim);
  return group;
}
