import * as THREE from 'three';

export interface InspectInfo {
  title: string;
  detail: string;
}

export type LampsMode = 'off' | 'low' | 'bright';

/**
 * Generates procedural window facade textures for surrounding city buildings
 * (strictly no logos, text, signs, or advertising screens).
 */
export function createCityBuildingTexture(nightMode: boolean, seedVal = 101): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const W = 128;
  const H = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = W;
  colorCanvas.height = H;
  const ctx = colorCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = W;
  emCanvas.height = H;
  const ectx = emCanvas.getContext('2d')!;

  ctx.fillStyle = nightMode ? '#0f2238' : '#3d6385';
  ctx.fillRect(0, 0, W, H);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, W, H);

  let seed = seedVal;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const cols = 8;
  const rows = 20;
  const cw = W / cols;
  const rh = H / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw + 2;
      const y = r * rh + 2;
      const w = cw - 4;
      const h = rh - 4;

      if (nightMode) {
        ctx.fillStyle = '#14304d';
        ctx.fillRect(x, y, w, h);
        if (rand() < 0.24) {
          const tint = rand();
          ectx.fillStyle = tint > 0.6 ? '#f5cd8c' : tint > 0.28 ? '#ffe2b8' : '#9cccf2';
          ectx.globalAlpha = 0.30 + rand() * 0.42;
          ectx.fillRect(x, y, w, h);
          ectx.globalAlpha = 1;
        }
      } else {
        const shade = Math.round(68 + rand() * 44);
        ctx.fillStyle = `rgb(${Math.round(shade * 0.62)}, ${Math.round(shade * 1.08)}, ${Math.min(220, Math.round(shade * 1.48))})`;
        ctx.fillRect(x, y, w, h);
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  return { map, emissiveMap };
}

/**
 * Generates a subtle architectural plaza ground texture with concentric
 * turntable rings, road avenue, and curved drop-off loop.
 */
export function createPlazaTexture(nightMode: boolean): THREE.CanvasTexture {
  const S = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = nightMode ? '#111822' : '#cbd5df';
  ctx.fillRect(0, 0, S, S);

  // Subtle architectural grid pavers
  ctx.strokeStyle = nightMode ? 'rgba(148, 163, 184, 0.06)' : 'rgba(71, 85, 105, 0.14)';
  ctx.lineWidth = 1;
  const step = 32;
  for (let i = 0; i <= S; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(S, i);
    ctx.stroke();
  }

  const cx = S / 2;
  const cy = S / 2;

  // Front avenue road (horizontal strip)
  ctx.fillStyle = nightMode ? '#0d1219' : '#475569';
  ctx.fillRect(0, cy + 92, S, 42);
  ctx.strokeStyle = nightMode ? 'rgba(203, 213, 225, 0.25)' : 'rgba(241, 245, 249, 0.6)';
  ctx.setLineDash([12, 12]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, cy + 113);
  ctx.lineTo(S, cy + 113);
  ctx.stroke();
  ctx.setLineDash([]);

  // Plaza drop-off roundabout loop around tower center
  ctx.strokeStyle = nightMode ? '#141b24' : '#64748b';
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.arc(cx, cy, 80, 0, Math.PI * 2);
  ctx.stroke();

  // Concentric wind-tunnel turntable rings
  [120, 220, 320, 440].forEach((r, idx) => {
    ctx.strokeStyle = nightMode
      ? `rgba(148, 184, 214, ${0.14 - idx * 0.025})`
      : `rgba(30, 58, 86, ${0.22 - idx * 0.04})`;
    ctx.lineWidth = idx === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Degree tick marks around main turntable ring
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 90 === 0;
    const r0 = isMajor ? 202 : 210;
    const r1 = 220;
    ctx.strokeStyle = nightMode ? 'rgba(186, 214, 240, 0.26)' : 'rgba(15, 23, 42, 0.38)';
    ctx.lineWidth = isMajor ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0);
    ctx.lineTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Generates a soft radial ground light pool texture for streetlamps.
 */
function createLightPoolTexture(): THREE.CanvasTexture {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(255, 224, 150, 0.95)');
  grad.addColorStop(0.45, 'rgba(255, 205, 120, 0.42)');
  grad.addColorStop(1, 'rgba(255, 205, 120, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a soft circular dot texture for stars and calm night particles.
 */
function createSoftDotTexture(): THREE.CanvasTexture {
  const S = 64;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a smooth axial fade texture for car headlight beam cones.
 */
function createBeamGradientTexture(): THREE.CanvasTexture {
  const W = 16;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  // UV v=1 is apex (top of ConeGeometry), v=0 is open far end
  grad.addColorStop(0, 'rgba(255, 236, 179, 0.72)');
  grad.addColorStop(0.45, 'rgba(255, 230, 160, 0.25)');
  grad.addColorStop(1, 'rgba(255, 224, 140, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a smooth sky-gradient dome shader mesh plus subtle twinkling midnight stars.
 */
export function createSkyDome(nightMode: boolean): {
  mesh: THREE.Mesh;
  stars: THREE.Points;
  updateMode: (isNight: boolean) => void;
  updateStars: (timeSec: number) => void;
  dispose: () => void;
} {
  const geo = new THREE.SphereGeometry(2.8, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(nightMode ? 0x050912 : 0x5f96c9) },
      midColor: { value: new THREE.Color(nightMode ? 0x0c1526 : 0xa6c8e4) },
      horizonColor: { value: new THREE.Color(nightMode ? 0x121d30 : 0xdde8f2) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.25, max(h, 0.0)));
        col = mix(col, topColor, smoothstep(0.22, 0.85, max(h, 0.0)));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sky_dome';

  // Subtle twinkling star field (visible only in night mode)
  const starCount = 260;
  const starPos = new Float32Array(starCount * 3);
  const starPhase = new Float32Array(starCount);
  for (let i = 0; i < starCount; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(0.15 + 0.85 * v); // upper hemisphere
    const r = 2.4;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    starPhase[i] = Math.random() * Math.PI * 2;
  }
  const starDotTex = createSoftDotTexture();
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xdbeafe,
    map: starDotTex,
    size: 0.022,
    transparent: true,
    opacity: nightMode ? 0.62 : 0.0,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.visible = nightMode;

  return {
    mesh,
    stars,
    updateMode: (isNight: boolean) => {
      mat.uniforms.topColor.value.setHex(isNight ? 0x050912 : 0x5f96c9);
      mat.uniforms.midColor.value.setHex(isNight ? 0x0c1526 : 0xa6c8e4);
      mat.uniforms.horizonColor.value.setHex(isNight ? 0x121d30 : 0xdde8f2);
      stars.visible = isNight;
      starMat.opacity = isNight ? 0.62 : 0.0;
    },
    updateStars: (timeSec: number) => {
      if (!stars.visible) return;
      starMat.opacity = 0.46 + 0.16 * Math.sin(timeSec * 1.4);
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
      starGeo.dispose();
      starMat.dispose();
      starDotTex.dispose();
    },
  };
}

/**
 * Builds the living waterfront city: shorter surrounding skyline with blinking beacons,
 * river & drifting ferry, animated cars with headlights/cones/taillights,
 * pedestrians, streetlamps with warm ground light pools, traffic signals, and park benches.
 */
export function buildCityDistrict(H: number, nightMode: boolean, initialLamps: LampsMode = 'low'): {
  group: THREE.Group;
  updateMode: (isNight: boolean) => void;
  setLampsMode: (mode: LampsMode) => void;
  updateLivingCity: (timeSec: number, dt: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'city_district';
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  let isNightState = nightMode;
  let lampsMode: LampsMode = initialLamps;

  // Ground plaza plane
  const groundGeo = new THREE.CircleGeometry(1.6, 64);
  groundGeo.rotateX(-Math.PI / 2);
  geos.push(groundGeo);
  const plazaTex = createPlazaTexture(nightMode);
  texs.push(plazaTex);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: plazaTex,
    roughness: 0.88,
    metalness: 0.04,
  });
  mats.push(groundMat);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = -0.001;
  ground.receiveShadow = true;
  group.add(ground);

  // Waterfront river strip behind the tower (z = -0.44 to -1.18)
  const riverGeo = new THREE.PlaneGeometry(3.0, 0.72);
  riverGeo.rotateX(-Math.PI / 2);
  geos.push(riverGeo);
  const riverMat = new THREE.MeshStandardMaterial({
    color: nightMode ? 0x0b1f33 : 0x3b78a3,
    roughness: 0.18,
    metalness: 0.65,
  });
  mats.push(riverMat);
  const river = new THREE.Mesh(riverGeo, riverMat);
  river.position.set(0, 0.0002, -0.82);
  river.userData.inspect = {
    title: 'Waterfront River',
    detail: 'Huangpu-inspired riverfront channel flanking the north promenade with ferry traffic.',
  };
  group.add(river);

  // River promenade retaining wall
  const wallGeo = new THREE.BoxGeometry(2.6, 0.012, 0.018);
  const wallMat = new THREE.MeshStandardMaterial({ color: nightMode ? 0x334155 : 0x94a3b8, roughness: 0.75 });
  geos.push(wallGeo);
  mats.push(wallMat);
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.set(0, 0.006, -0.455);
  group.add(wall);

  // Park benches along the river promenade & plaza edge
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.78 });
  const benchLegMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.4 });
  const benchSeatGeo = new THREE.BoxGeometry(0.022, 0.0025, 0.007);
  const benchLegGeo = new THREE.BoxGeometry(0.002, 0.0045, 0.0065);
  geos.push(benchSeatGeo, benchLegGeo);
  mats.push(benchMat, benchLegMat);
  [-0.28, -0.14, 0.04, 0.18, 0.32].forEach((bx) => {
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(benchSeatGeo, benchMat);
    seat.position.y = 0.005;
    const l1 = new THREE.Mesh(benchLegGeo, benchLegMat);
    l1.position.set(-0.008, 0.0022, 0);
    const l2 = l1.clone();
    l2.position.x = 0.008;
    bench.add(seat, l1, l2);
    bench.position.set(bx, 0, -0.425);
    seat.userData.inspect = { title: 'Promenade Bench', detail: 'Timber waterfront bench overlooking the river ferry lane.' };
    group.add(bench);
  });

  // Animated river ferry with illuminated cabin & red/green/white navigation lights
  const ferry = new THREE.Group();
  ferry.name = 'river_ferry';
  const hullGeo = new THREE.BoxGeometry(0.095, 0.011, 0.028);
  const cabinGeo = new THREE.BoxGeometry(0.056, 0.011, 0.020);
  const navGeo = new THREE.SphereGeometry(0.0025, 8, 8);
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.25 });
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: new THREE.Color(0xffdfa0),
    emissiveIntensity: nightMode ? 0.9 : 0.12,
    roughness: 0.35,
  });
  const portMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: new THREE.Color(0xef4444), emissiveIntensity: 1.5 });
  const stbdMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: new THREE.Color(0x22c55e), emissiveIntensity: 1.5 });
  const mastMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color(0xffffff), emissiveIntensity: 1.4 });
  geos.push(hullGeo, cabinGeo, navGeo);
  mats.push(hullMat, cabinMat, portMat, stbdMat, mastMat);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = 0.0055;
  const cabin = new THREE.Mesh(cabinGeo, cabinMat);
  cabin.position.set(-0.004, 0.0155, 0);
  const portLight = new THREE.Mesh(navGeo, portMat);
  portLight.position.set(0.025, 0.016, -0.014);
  const stbdLight = new THREE.Mesh(navGeo, stbdMat);
  stbdLight.position.set(0.025, 0.016, 0.014);
  const mastLight = new THREE.Mesh(navGeo, mastMat);
  mastLight.position.set(0.015, 0.024, 0);
  const ferryInspect: InspectInfo = {
    title: 'River Ferry',
    detail: 'Passenger ferry cruising along the waterfront with port (red), starboard (green), and masthead navigation lights.',
  };
  hull.userData.inspect = ferryInspect;
  cabin.userData.inspect = ferryInspect;
  ferry.add(hull, cabin, portLight, stbdLight, mastLight);
  ferry.position.set(-0.4, 0.001, -0.64);
  group.add(ferry);

  // Shorter surrounding city towers (strictly lower than hero tower H) + blinking red rooftop beacons
  const texSets = [
    createCityBuildingTexture(nightMode, 111),
    createCityBuildingTexture(nightMode, 237),
    createCityBuildingTexture(nightMode, 389),
  ];
  texSets.forEach((t) => texs.push(t.map, t.emissiveMap));

  const buildingMats = texSets.map((t) => {
    const m = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: t.map,
      emissive: nightMode ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
      emissiveMap: nightMode ? t.emissiveMap : null,
      emissiveIntensity: nightMode ? 0.58 : 0,
      roughness: 0.5,
      metalness: 0.25,
    });
    mats.push(m);
    return m;
  });

  const cityBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: new THREE.Color(0xef4444),
    emissiveIntensity: 1.6,
    roughness: 0.25,
  });
  mats.push(cityBeaconMat);
  const cityBeaconGeo = new THREE.SphereGeometry(0.0038, 8, 8);
  geos.push(cityBeaconGeo);
  const cityBeacons: Array<{ mesh: THREE.Mesh; phase: number }> = [];

  const buildingSpecs = [
    { x: -0.58, z: -0.15, w: 0.09, d: 0.08, h: 0.54 },
    { x: -0.44, z: -0.32, w: 0.08, d: 0.08, h: 0.66 },
    { x: -0.68, z: 0.12, w: 0.10, d: 0.09, h: 0.44 },
    { x: -0.52, z: 0.48, w: 0.10, d: 0.09, h: 0.52 },
    { x: -0.26, z: 0.56, w: 0.08, d: 0.08, h: 0.36 },
    { x: 0.24, z: 0.58, w: 0.09, d: 0.08, h: 0.40 },
    { x: 0.46, z: 0.44, w: 0.10, d: 0.09, h: 0.58 },
    { x: 0.56, z: 0.08, w: 0.09, d: 0.08, h: 0.68 },
    { x: 0.52, z: -0.28, w: 0.10, d: 0.08, h: 0.48 },
    { x: 0.72, z: -0.06, w: 0.11, d: 0.09, h: 0.42 },
    // Far skyline across the river
    { x: -0.62, z: -1.04, w: 0.12, d: 0.10, h: 0.58 },
    { x: -0.28, z: -1.08, w: 0.11, d: 0.10, h: 0.70 },
    { x: 0.12, z: -1.02, w: 0.13, d: 0.10, h: 0.50 },
    { x: 0.48, z: -1.06, w: 0.12, d: 0.11, h: 0.64 },
  ];

  buildingSpecs.forEach((b, idx) => {
    const bh = b.h * H;
    const geo = new THREE.BoxGeometry(b.w, bh, b.d);
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, buildingMats[idx % buildingMats.length]);
    mesh.position.set(b.x, bh * 0.5, b.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.inspect = {
      title: `District Tower ${idx + 1}`,
      detail: `Surrounding waterfront high-rise (${(bh * 100).toFixed(1)} cm model height) lower than the Shanghai Tower.`,
    };
    group.add(mesh);

    const capGeo = new THREE.BoxGeometry(b.w * 0.88, 0.008 * H, b.d * 0.88);
    geos.push(capGeo);
    const cap = new THREE.Mesh(capGeo, buildingMats[(idx + 1) % buildingMats.length]);
    cap.position.set(b.x, bh + 0.004 * H, b.z);
    group.add(cap);

    // Blinking red rooftop aviation beacon on taller neighbors
    if (b.h >= 0.48) {
      const bm = new THREE.Mesh(cityBeaconGeo, cityBeaconMat);
      bm.position.set(b.x, bh + 0.011 * H, b.z);
      group.add(bm);
      cityBeacons.push({ mesh: bm, phase: idx * 1.15 });
    }
  });

  // Streetlamps with warm glowing bulbs and ground light pools
  const lampPoolTex = createLightPoolTexture();
  texs.push(lampPoolTex);
  const poleGeo = new THREE.CylinderGeometry(0.0014, 0.0018, 0.042, 6);
  const bulbGeo = new THREE.SphereGeometry(0.0032, 8, 8);
  const poolGeo = new THREE.PlaneGeometry(0.088, 0.088);
  poolGeo.rotateX(-Math.PI / 2);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.35 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffefc2,
    emissive: new THREE.Color(0xffcf70),
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  const poolMat = new THREE.MeshBasicMaterial({
    map: lampPoolTex,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  geos.push(poleGeo, bulbGeo, poolGeo);
  mats.push(poleMat, bulbMat, poolMat);

  const lampCoords: Array<[number, number]> = [
    [-0.36, -0.41], [-0.18, -0.41], [0.02, -0.41], [0.22, -0.41], [0.40, -0.41],
    [-0.32, 0.24], [-0.12, 0.24], [0.12, 0.24], [0.32, 0.24],
    [-0.16, 0.0], [0.16, 0.0],
  ];
  lampCoords.forEach(([lx, lz], i) => {
    const lamp = new THREE.Group();
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 0.021;
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.y = 0.042;
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.position.y = 0.0015;
    const info: InspectInfo = {
      title: `Streetlamp #${i + 1}`,
      detail: 'Warm LED plaza lamp casting low-glare downward illumination pools on the ground.',
    };
    pole.userData.inspect = info;
    bulb.userData.inspect = info;
    lamp.add(pole, bulb, pool);
    lamp.position.set(lx, 0, lz);
    group.add(lamp);
  });

  // Cycling traffic signals at the front avenue intersection
  const sigPoleGeo = new THREE.CylinderGeometry(0.0016, 0.0018, 0.036, 6);
  const sigBoxGeo = new THREE.BoxGeometry(0.0055, 0.015, 0.0055);
  const sigDotGeo = new THREE.SphereGeometry(0.0018, 6, 6);
  geos.push(sigPoleGeo, sigBoxGeo, sigDotGeo);
  const trafficSignals: Array<{
    red: THREE.MeshStandardMaterial;
    amber: THREE.MeshStandardMaterial;
    green: THREE.MeshStandardMaterial;
    phase: number;
  }> = [];

  [[-0.22, 0.29], [0.22, 0.29]].forEach(([sx, sz], i) => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(sigPoleGeo, poleMat);
    pole.position.y = 0.018;
    const box = new THREE.Mesh(sigBoxGeo, poleMat);
    box.position.y = 0.036;
    const rM = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: new THREE.Color(0xef4444), emissiveIntensity: 0 });
    const aM = new THREE.MeshStandardMaterial({ color: 0x451a03, emissive: new THREE.Color(0xf59e0b), emissiveIntensity: 0 });
    const gM = new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: new THREE.Color(0x22c55e), emissiveIntensity: 1.5 });
    mats.push(rM, aM, gM);
    const rd = new THREE.Mesh(sigDotGeo, rM); rd.position.set(0, 0.041, 0.003);
    const am = new THREE.Mesh(sigDotGeo, aM); am.position.set(0, 0.036, 0.003);
    const gr = new THREE.Mesh(sigDotGeo, gM); gr.position.set(0, 0.031, 0.003);
    box.userData.inspect = { title: 'Traffic Signal', detail: 'Cycling green / amber / red signal controlling avenue traffic.' };
    g.add(pole, box, rd, am, gr);
    g.position.set(sx, 0, sz);
    group.add(g);
    trafficSignals.push({ red: rM, amber: aM, green: gM, phase: i * Math.PI });
  });

  // Animated cars with headlights, translucent beam cones, and red taillights
  const carBodyGeo = new THREE.BoxGeometry(0.030, 0.009, 0.015);
  const carCabGeo = new THREE.BoxGeometry(0.016, 0.007, 0.013);
  const headLampGeo = new THREE.BoxGeometry(0.002, 0.0025, 0.004);
  const beamTex = createBeamGradientTexture();
  texs.push(beamTex);
  const coneGeo = new THREE.ConeGeometry(0.0115, 0.048, 12, 1, true);
  coneGeo.rotateZ(Math.PI / 2);
  coneGeo.translate(0.025, 0, 0);
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: new THREE.Color(0xffe9a8), emissiveIntensity: 1.8 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: new THREE.Color(0xef4444), emissiveIntensity: 1.6 });
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffebb3,
    map: beamTex,
    transparent: true,
    opacity: nightMode ? 0.34 : 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  geos.push(carBodyGeo, carCabGeo, headLampGeo, coneGeo);
  mats.push(headMat, tailMat, beamMat);

  interface CarSpec {
    group: THREE.Group;
    mode: 'avenue' | 'loop';
    speed: number;
    dir: number;
    offset: number;
    laneZ: number;
  }
  const cars: CarSpec[] = [];
  const carColors = [0xdc2626, 0x0284c7, 0xf8fafc, 0x334155, 0xd97706, 0x0f766e];

  const makeCar = (colorHex: number, label: string): THREE.Group => {
    const cg = new THREE.Group();
    const bm = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.32, metalness: 0.45 });
    const cm = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.14, metalness: 0.6 });
    mats.push(bm, cm);
    const body = new THREE.Mesh(carBodyGeo, bm);
    body.position.y = 0.005;
    const cab = new THREE.Mesh(carCabGeo, cm);
    cab.position.set(-0.002, 0.0115, 0);
    const hL = new THREE.Mesh(headLampGeo, headMat); hL.position.set(0.015, 0.0055, 0.005);
    const hR = new THREE.Mesh(headLampGeo, headMat); hR.position.set(0.015, 0.0055, -0.005);
    const tL = new THREE.Mesh(headLampGeo, tailMat); tL.position.set(-0.015, 0.0055, 0.005);
    const tR = new THREE.Mesh(headLampGeo, tailMat); tR.position.set(-0.015, 0.0055, -0.005);
    const beam = new THREE.Mesh(coneGeo, beamMat); beam.position.set(0.015, 0.0055, 0);
    const info: InspectInfo = { title: label, detail: 'Animated city vehicle with glowing headlights, beam cone, and red taillights.' };
    body.userData.inspect = info;
    cab.userData.inspect = info;
    cg.add(body, cab, hL, hR, tL, tR, beam);
    group.add(cg);
    return cg;
  };

  // Avenue cars cruising left & right
  [
    { dir: 1, laneZ: 0.382, offset: 0.0, speed: 0.16, col: carColors[0] },
    { dir: 1, laneZ: 0.382, offset: 0.55, speed: 0.16, col: carColors[1] },
    { dir: -1, laneZ: 0.342, offset: 0.25, speed: 0.14, col: carColors[2] },
    { dir: -1, laneZ: 0.342, offset: 0.85, speed: 0.14, col: carColors[3] },
  ].forEach((s, i) => {
    cars.push({ group: makeCar(s.col, `Avenue Car #${i + 1}`), mode: 'avenue', speed: s.speed, dir: s.dir, offset: s.offset, laneZ: s.laneZ });
  });

  // Cars looping the plaza drop-off circle
  [
    { offset: 0, speed: 0.42, col: carColors[4] },
    { offset: Math.PI, speed: 0.42, col: carColors[5] },
  ].forEach((s, i) => {
    cars.push({ group: makeCar(s.col, `Drop-off Loop Car #${i + 1}`), mode: 'loop', speed: s.speed, dir: 1, offset: s.offset, laneZ: 0.245 });
  });

  // Pedestrians walking along plaza, sidewalks, and river promenade
  const pedBodyGeo = new THREE.CylinderGeometry(0.0014, 0.0018, 0.009, 6);
  const pedHeadGeo = new THREE.SphereGeometry(0.0016, 6, 6);
  geos.push(pedBodyGeo, pedHeadGeo);
  const peds: Array<{ group: THREE.Group; path: 'promenade' | 'sidewalk' | 'plaza'; speed: number; phase: number; z: number }> = [];
  const pedColors = [0x3b82f6, 0xe11d48, 0xf59e0b, 0x10b981, 0xe2e8f0, 0x8b5cf6];
  for (let i = 0; i < 12; i++) {
    const pg = new THREE.Group();
    const pm = new THREE.MeshStandardMaterial({ color: pedColors[i % pedColors.length], roughness: 0.78 });
    mats.push(pm);
    const torso = new THREE.Mesh(pedBodyGeo, pm);
    torso.position.y = 0.0045;
    const head = new THREE.Mesh(pedHeadGeo, pm);
    head.position.y = 0.0108;
    const info: InspectInfo = {
      title: `Pedestrian #${i + 1}`,
      detail: i < 4 ? 'Walking along the riverfront promenade.' : i < 8 ? 'Strolling along the avenue sidewalk.' : 'Crossing the tower plaza.',
    };
    torso.userData.inspect = info;
    pg.add(torso, head);
    group.add(pg);
    peds.push({
      group: pg,
      path: i < 4 ? 'promenade' : i < 8 ? 'sidewalk' : 'plaza',
      speed: 0.025 + (i % 3) * 0.008,
      phase: i * 1.4,
      z: i < 4 ? -0.405 : i < 8 ? 0.285 : 0.145,
    });
  }

  const syncLamps = () => {
    const mult = lampsMode === 'off' ? 0 : lampsMode === 'low' ? 0.55 : 1.0;
    const nightBoost = isNightState ? 1.0 : 0.18;
    bulbMat.emissiveIntensity = (isNightState ? 1.55 : 0.3) * mult;
    poolMat.opacity = 0.58 * mult * nightBoost;
    beamMat.opacity = isNightState ? 0.36 : 0.0;
  };
  syncLamps();

  const updateMode = (isNight: boolean) => {
    isNightState = isNight;
    const newPlaza = createPlazaTexture(isNight);
    groundMat.map?.dispose();
    groundMat.map = newPlaza;
    groundMat.needsUpdate = true;

    riverMat.color.setHex(isNight ? 0x0b1f33 : 0x3b78a3);
    wallMat.color.setHex(isNight ? 0x334155 : 0x94a3b8);
    cabinMat.emissiveIntensity = isNight ? 0.9 : 0.12;

    buildingMats.forEach((m, idx) => {
      const fresh = createCityBuildingTexture(isNight, [111, 237, 389][idx]);
      m.map?.dispose();
      m.emissiveMap?.dispose();
      m.map = fresh.map;
      m.emissiveMap = isNight ? fresh.emissiveMap : null;
      m.emissive.setHex(isNight ? 0xffffff : 0x000000);
      m.emissiveIntensity = isNight ? 0.58 : 0;
      m.needsUpdate = true;
    });
    syncLamps();
  };

  const setLampsMode = (mode: LampsMode) => {
    lampsMode = mode;
    syncLamps();
  };

  const updateLivingCity = (timeSec: number, dt: number) => {
    // River ferry drifting smoothly back and forth along the channel
    const ferrySpan = 1.65;
    const fx = ((timeSec * 0.065) % ferrySpan) - ferrySpan * 0.5;
    ferry.position.x = fx;
    ferry.position.y = 0.001 + Math.sin(timeSec * 2.1) * 0.0008;

    // Blinking red beacons on neighbouring towers
    cityBeacons.forEach((b) => {
      const blink = Math.sin(timeSec * 2.6 + b.phase) > 0.35;
      b.mesh.visible = isNightState ? blink : true;
    });

    // Cycling traffic signals (green 4s -> amber 1.5s -> red 4s)
    trafficSignals.forEach((sig) => {
      const cycle = ((timeSec + sig.phase) % 9.5);
      sig.green.emissiveIntensity = cycle < 4.0 ? 1.8 : 0.0;
      sig.amber.emissiveIntensity = cycle >= 4.0 && cycle < 5.5 ? 1.8 : 0.0;
      sig.red.emissiveIntensity = cycle >= 5.5 ? 1.8 : 0.0;
    });

    // Animated cars
    cars.forEach((car) => {
      if (car.mode === 'avenue') {
        const span = 1.4;
        const raw = ((car.offset + timeSec * car.speed) % span) - span * 0.5;
        car.group.position.set(car.dir > 0 ? raw : -raw, 0, car.laneZ);
        car.group.rotation.y = car.dir > 0 ? 0 : Math.PI;
      } else {
        const ang = car.offset + timeSec * car.speed;
        const r = 0.245;
        car.group.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
        car.group.rotation.y = -ang - Math.PI * 0.5;
      }
    });

    // Walking pedestrians
    peds.forEach((p) => {
      const t = timeSec * p.speed + p.phase;
      if (p.path === 'plaza') {
        p.group.position.set(Math.cos(t) * 0.145, Math.abs(Math.sin(t * 14)) * 0.001, Math.sin(t) * 0.145);
      } else {
        const x = Math.sin(t * 0.6) * 0.42;
        p.group.position.set(x, Math.abs(Math.sin(t * 16)) * 0.001, p.z);
      }
    });
    void dt;
  };

  return {
    group,
    updateMode,
    setLampsMode,
    updateLivingCity,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
