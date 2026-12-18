import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { buildTower } from '../../shared/buildTower.mjs';
import {
  buildCityDistrict,
  createSkyDome,
  type InspectInfo,
  type LampsMode,
} from './cityEnvironment';
import {
  evaluateLateralForceAt,
  makePlainPrismShape,
  type PhysicsConfig,
  type ShapeConfig,
  type StaticWindResults,
  type VortexAndSwayResults,
} from '../physics/windPhysics';

interface TowerSceneProps {
  shape: ShapeConfig;
  physics: PhysicsConfig;
  staticResults: StaticWindResults;
  prismResults: StaticWindResults;
  vortexResults: VortexAndSwayResults;
  prismVortexResults: VortexAndSwayResults;
  nightMode: boolean;
  compareMode: boolean;
  showVortices: boolean;
  showForceArrows: boolean;
  cutaway: boolean;
  lampsMode: LampsMode;
  onInspect: (info: InspectInfo | null) => void;
  cameraResetSignal: number;
}

const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return true;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
})();

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

function createForceArrow(color: number): THREE.ArrowHelper {
  return new THREE.ArrowHelper(
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 0.1, 0),
    0.08,
    color,
    0.018,
    0.011,
  );
}

/**
 * Maps slice height fraction [0..1] to a crisp scientific color gradient
 * (deep teal -> sky blue -> warm amber -> coral) for alternating vortex spheres.
 */
function sliceColor(yFrac: number, target: THREE.Color): THREE.Color {
  if (yFrac < 0.35) {
    target.setHex(0x0d9488).lerp(new THREE.Color(0x0284c7), yFrac / 0.35);
  } else if (yFrac < 0.7) {
    target.setHex(0x0284c7).lerp(new THREE.Color(0xf59e0b), (yFrac - 0.35) / 0.35);
  } else {
    target.setHex(0xf59e0b).lerp(new THREE.Color(0xe11d48), (yFrac - 0.7) / 0.3);
  }
  return target;
}

export function TowerScene(props: TowerSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef<TowerSceneProps>(props);
  propsRef.current = props;

  // Refs to trigger targeted scene rebuilds without tearing down the WebGLRenderer
  const rebuildTowerRef = useRef<(() => void) | null>(null);
  const applyLightingRef = useRef<((isNight: boolean) => void) | null>(null);
  const setLampsModeRef = useRef<((mode: LampsMode) => void) | null>(null);
  const resetCamRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xdde8f2, 0.9, 2.7);
    scene.background = new THREE.Color(0xdde8f2);

    // Studio environment reflections (PMREM RoomEnvironment) on every device
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.01, 10);
    camera.position.set(0.32, 0.21, 0.44);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.072, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.14;
    controls.maxDistance = 1.4;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    // Lighting rig: warm directional key light + cool HemisphereLight fill + subtle rim
    const hemiLight = new THREE.HemisphereLight(0xcbe4ff, 0x4b5563, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
    keyLight.position.set(0.55, 0.85, 0.45);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -0.35;
    keyLight.shadow.camera.right = 0.35;
    keyLight.shadow.camera.top = 0.35;
    keyLight.shadow.camera.bottom = -0.35;
    keyLight.shadow.camera.near = 0.1;
    keyLight.shadow.camera.far = 2.0;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9ac6f0, 0.75);
    rimLight.position.set(-0.5, 0.4, -0.45);
    scene.add(rimLight);

    // Optional night-mode bloom (only on real GPUs to keep software WebGL fast)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.2, 0.42, 0.86);
      bloomPass.enabled = propsRef.current.nightMode;
      composer.addPass(bloomPass);
    }

    // Sky dome + twinkling stars + living waterfront city
    const sky = createSkyDome(propsRef.current.nightMode);
    scene.add(sky.mesh, sky.stars);

    const city = buildCityDistrict(
      propsRef.current.shape.height,
      propsRef.current.nightMode,
      propsRef.current.lampsMode,
    );
    scene.add(city.group);

    // Wind tunnel rig group rotates with windDirDeg around Y
    const windRig = new THREE.Group();
    scene.add(windRig);

    // Primary hero tower pivot (supports sliding & tipping & sway animations)
    const primaryRoot = new THREE.Group();
    const primaryTipPivot = new THREE.Group();
    primaryRoot.add(primaryTipPivot);
    scene.add(primaryRoot);

    // Comparison prism tower pivot (visible only in compare mode)
    const prismRoot = new THREE.Group();
    const prismTipPivot = new THREE.Group();
    prismRoot.add(prismTipPivot);
    scene.add(prismRoot);

    // Force arrows (red drag at center of pressure, green weight downward)
    const primaryDragArrow = createForceArrow(0xef4444);
    const primaryWeightArrow = createForceArrow(0x22c55e);
    primaryWeightArrow.setDirection(new THREE.Vector3(0, -1, 0));
    scene.add(primaryDragArrow, primaryWeightArrow);

    const prismDragArrow = createForceArrow(0xef4444);
    const prismWeightArrow = createForceArrow(0x22c55e);
    prismWeightArrow.setDirection(new THREE.Vector3(0, -1, 0));
    scene.add(prismDragArrow, prismWeightArrow);

    // Subtle ground contact shadow disc beneath each tower
    const shadowDiscGeo = new THREE.CircleGeometry(0.068, 32);
    shadowDiscGeo.rotateX(-Math.PI / 2);
    const shadowDiscMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const primaryShadowDisc = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
    primaryShadowDisc.position.y = 0.001;
    scene.add(primaryShadowDisc);

    const prismShadowDisc = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
    prismShadowDisc.position.y = 0.001;
    scene.add(prismShadowDisc);

    // Wind streamline particles flowing around the tower silhouette
    const PARTICLE_COUNT = 280;
    const pPositions = new Float32Array(PARTICLE_COUNT * 3);
    const pMeta = new Float32Array(PARTICLE_COUNT * 4); // x0, y0, z0, speedMul
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const px = -0.22 + Math.random() * 0.56;
      const py = 0.015 + Math.random() * 0.225;
      const pz = (Math.random() - 0.5) * 0.22;
      pPositions[i * 3] = px;
      pPositions[i * 3 + 1] = py;
      pPositions[i * 3 + 2] = pz;
      pMeta[i * 4] = px;
      pMeta[i * 4 + 1] = py;
      pMeta[i * 4 + 2] = pz;
      pMeta[i * 4 + 3] = 0.75 + Math.random() * 0.5;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: propsRef.current.nightMode ? 0x7dd3fc : 0x0ea5e9,
      size: propsRef.current.nightMode ? 0.003 : 0.0038,
      transparent: true,
      opacity: propsRef.current.nightMode ? 0.36 : 0.65,
      depthWrite: false,
    });
    const windParticles = new THREE.Points(pGeo, pMat);
    windRig.add(windParticles);

    // Alternating vortex street markers (InstancedMesh: 20 height slices x 6 wake stages)
    const VORTEX_SLICES = 20;
    const VORTEX_STAGES = 6;
    const VORTEX_TOTAL = VORTEX_SLICES * VORTEX_STAGES;
    const vGeo = new THREE.SphereGeometry(0.0033, 8, 8);
    const vMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.08,
      transparent: true,
      opacity: 0.78,
    });
    const primaryVortices = new THREE.InstancedMesh(vGeo, vMat, VORTEX_TOTAL);
    primaryVortices.frustumCulled = false;
    const prismVortices = new THREE.InstancedMesh(vGeo, vMat, VORTEX_TOTAL);
    prismVortices.frustumCulled = false;

    for (let s = 0; s < VORTEX_SLICES; s++) {
      sliceColor((s + 0.5) / VORTEX_SLICES, _color);
      for (let k = 0; k < VORTEX_STAGES; k++) {
        primaryVortices.setColorAt(s * VORTEX_STAGES + k, _color);
        prismVortices.setColorAt(s * VORTEX_STAGES + k, _color);
      }
    }
    primaryVortices.instanceColor!.needsUpdate = true;
    prismVortices.instanceColor!.needsUpdate = true;
    scene.add(primaryVortices, prismVortices);

    let activePrimaryTower: ReturnType<typeof buildTower> | null = null;
    let activePrismTower: ReturnType<typeof buildTower> | null = null;

    const rebuildTowers = () => {
      const p = propsRef.current;
      if (activePrimaryTower) {
        primaryTipPivot.remove(activePrimaryTower.group);
        activePrimaryTower.dispose();
      }
      if (activePrismTower) {
        prismTipPivot.remove(activePrismTower.group);
        activePrismTower.dispose();
      }

      activePrimaryTower = buildTower(THREE, {
        ...p.shape,
        nightMode: p.nightMode,
        cutaway: p.cutaway,
        radialSegments: 96,
        heightSegments: 45,
      });
      primaryTipPivot.add(activePrimaryTower.group);

      const prismShape = makePlainPrismShape(p.shape);
      activePrismTower = buildTower(THREE, {
        ...prismShape,
        nightMode: p.nightMode,
        cutaway: false,
        radialSegments: 96,
        heightSegments: 45,
      });
      prismTipPivot.add(activePrismTower.group);
    };

    const applyLighting = (isNight: boolean) => {
      const fogColor = isNight ? 0x0c1526 : 0xdde8f2;
      (scene.fog as THREE.Fog).color.setHex(fogColor);
      (scene.background as THREE.Color).setHex(fogColor);
      renderer.toneMappingExposure = isNight ? 0.92 : 1.0;
      scene.environmentIntensity = isNight ? 0.38 : 0.72;
      hemiLight.color.setHex(isNight ? 0x3b6590 : 0xa6d8ff);
      hemiLight.groundColor.setHex(isNight ? 0x0b1220 : 0x3b4d63);
      hemiLight.intensity = isNight ? 0.48 : 0.85;
      keyLight.color.setHex(isNight ? 0x99b8dc : 0xfff3dc);
      keyLight.intensity = isNight ? 0.56 : 1.95;
      rimLight.color.setHex(isNight ? 0x5ca4e0 : 0x7fd4ff);
      rimLight.intensity = isNight ? 0.42 : 0.85;
      pMat.color.setHex(isNight ? 0x7dd3fc : 0x0369a1);
      pMat.size = isNight ? 0.003 : 0.0038;
      pMat.opacity = isNight ? 0.36 : 0.65;
      if (bloomPass) bloomPass.enabled = isNight;
      sky.updateMode(isNight);
      city.updateMode(isNight);
    };

    rebuildTowers();
    applyLighting(propsRef.current.nightMode);

    rebuildTowerRef.current = rebuildTowers;
    applyLightingRef.current = applyLighting;
    setLampsModeRef.current = (mode: LampsMode) => city.setLampsMode(mode);
    resetCamRef.current = () => {
      const isCompare = propsRef.current.compareMode;
      camera.position.set(isCompare ? 0.39 : 0.32, isCompare ? 0.24 : 0.21, isCompare ? 0.54 : 0.44);
      controls.target.set(0, 0.072, 0);
      controls.update();
    };

    // Animation state (smooth damped failure tilt & slide)
    let simTime = 0;
    let lastMs = performance.now();
    let frameId = 0;
    let disposed = false;

    let primaryTilt = 0;
    let primarySlide = 0;
    let prismTilt = 0;
    let prismSlide = 0;

    // Context loss safety
    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    // Click-to-inspect raycasting (ignore drags used for OrbitControls)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) >= 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects([primaryTipPivot, city.group], true);
      let found: InspectInfo | null = null;
      for (const hit of hits) {
        if (!hit.object.visible) continue;
        let cur: THREE.Object3D | null = hit.object;
        while (cur) {
          if (cur.userData && cur.userData.inspect) {
            found = cur.userData.inspect as InspectInfo;
            break;
          }
          cur = cur.parent;
        }
        if (found) break;
      }
      propsRef.current.onInspect(found);
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
      if (bloomPass) bloomPass.resolution.set(w, h);
    };
    window.addEventListener('resize', onResize);

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 85);
        }
      };
      frameId = window.setTimeout(poll, 8);
    };

    const updateTowerTransform = (
      root: THREE.Group,
      tipPivot: THREE.Group,
      shadowDisc: THREE.Mesh,
      dragArrow: THREE.ArrowHelper,
      weightArrow: THREE.ArrowHelper,
      res: StaticWindResults,
      vortex: VortexAndSwayResults,
      offsetZ: number,
      tiltAngle: number,
      slideDist: number,
      windDirRad: number,
      windSpeed: number,
      showArrows: boolean,
      visible: boolean,
    ) => {
      root.visible = visible;
      shadowDisc.visible = visible;
      dragArrow.visible = visible && showArrows;
      weightArrow.visible = visible && showArrows;
      if (!visible) return;

      const dirX = Math.cos(windDirRad);
      const dirZ = -Math.sin(windDirRad);
      const perpX = Math.sin(windDirRad);
      const perpZ = Math.cos(windDirRad);

      // Position side-by-side perpendicular to default X wind axis
      const baseX = perpX * offsetZ;
      const baseZ = perpZ * offsetZ;

      root.position.set(baseX + dirX * slideDist, 0, baseZ + dirZ * slideDist);
      shadowDisc.position.set(baseX + dirX * slideDist, 0.001, baseZ + dirZ * slideDist);

      // Apply cross-wind sway at 4x magnification (capped visually so it looks realistic)
      const fLat = evaluateLateralForceAt(vortex.slices20, windSpeed, simTime);
      const maxF = Math.max(1e-4, vortex.peakLateralForceN);
      const swayMagM = Math.min(0.018, (vortex.visualSwayMm / 1000));
      const swayTiltRad = Math.atan2((fLat / maxF) * swayMagM, 0.215);

      // Tipping rotates around leeward base axis perpendicular to wind
      tipPivot.rotation.set(0, 0, 0);
      tipPivot.rotateOnWorldAxis(_vec3.set(perpX, 0, perpZ), -tiltAngle);
      tipPivot.rotateOnWorldAxis(_vec3.set(dirX, 0, dirZ), swayTiltRad);

      // Update force arrows (positioned cleanly outside the opaque inner core so both arrows are unmistakable)
      if (showArrows) {
        const dragLen = Math.min(0.11, 0.045 + res.dragForceN * 0.18);
        dragArrow.position.set(
          root.position.x - dirX * (dragLen + 0.032),
          res.centerOfPressure,
          root.position.z - dirZ * (dragLen + 0.032),
        );
        dragArrow.setDirection(_vec3.set(dirX, 0, dirZ));
        dragArrow.setLength(dragLen, Math.min(0.022, dragLen * 0.32), 0.013);

        const weightLen = Math.min(0.085, 0.038 + res.weightN * 0.024);
        weightArrow.position.set(
          root.position.x + perpX * 0.038,
          0.115,
          root.position.z + perpZ * 0.038,
        );
        weightArrow.setDirection(_vec3.set(0, -1, 0));
        weightArrow.setLength(weightLen, Math.min(0.02, weightLen * 0.35), 0.012);
      }
    };

    const updateVortexStreet = (
      inst: THREE.InstancedMesh,
      vortex: VortexAndSwayResults,
      offsetZ: number,
      windDirRad: number,
      windSpeed: number,
      visible: boolean,
    ) => {
      inst.visible = visible;
      if (!visible) return;

      const dirX = Math.cos(windDirRad);
      const dirZ = -Math.sin(windDirRad);
      const perpX = Math.sin(windDirRad);
      const perpZ = Math.cos(windDirRad);
      const baseX = perpX * offsetZ;
      const baseZ = perpZ * offsetZ;
      const speedNorm = Math.max(0.2, windSpeed / 8);

      for (let s = 0; s < VORTEX_SLICES; s++) {
        const slice = vortex.slices20[s];
        const y = slice.yMeters;
        const f = Math.max(0.4, Math.min(6.0, slice.sheddingFreqHz * 0.14));

        for (let k = 0; k < VORTEX_STAGES; k++) {
          const idx = s * VORTEX_STAGES + k;
          const wakeT = ((simTime * speedNorm * 0.7 + k / VORTEX_STAGES) % 1);
          const dist = 0.028 + wakeT * 0.16;
          // Alternating vortex lateral shedding street driven by slice frequency & twist phase
          const phase = 2 * Math.PI * f * simTime - wakeT * 5.2 + slice.phaseOffsetRad;
          const sideSign = k % 2 === 0 ? 1 : -1;
          const lat = Math.sin(phase) * (0.014 + wakeT * 0.022) + sideSign * wakeT * 0.008;
          const sc = (1 - wakeT * 0.65) * Math.min(1.2, 0.55 + windSpeed / 12);

          _vec3.set(
            baseX + dirX * dist + perpX * lat,
            y + Math.sin(phase * 0.5) * 0.002,
            baseZ + dirZ * dist + perpZ * lat,
          );
          _quat.identity();
          _scale.setScalar(sc);
          _mat4.compose(_vec3, _quat, _scale);
          inst.setMatrixAt(idx, _mat4);
        }
      }
      inst.instanceMatrix.needsUpdate = true;
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastMs) / 1000);
      lastMs = now;
      simTime += dt;

      const p = propsRef.current;
      const windDirRad = (p.physics.windDirDeg * Math.PI) / 180;
      const windSpeed = p.physics.windSpeed;

      // Orient wind streamline rig along wind direction
      windRig.rotation.y = windDirRad;

      // Move wind streamline particles around silhouette
      const posAttr = pGeo.getAttribute('position') as THREE.BufferAttribute;
      const vMove = Math.max(0.03, windSpeed * 0.042);
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        let px = posAttr.getX(i) + dt * vMove * pMeta[i * 4 + 3];
        let pz = pMeta[i * 4 + 2];
        const py = pMeta[i * 4 + 1];
        if (px > 0.30) px = -0.22;

        // Smooth potential-flow deflection around the tower(s)
        const distR = Math.hypot(px, pz);
        if (distR < 0.075 && py < p.shape.height * 1.03) {
          const push = (0.075 - distR) * 0.65;
          pz += (pz >= 0 ? 1 : -1) * push;
        }
        posAttr.setXYZ(i, px, py, pz);
      }
      posAttr.needsUpdate = true;

      // Animate failure states (damped tilt / slide)
      const targetPrimaryTilt = p.staticResults.status === 'TIPPING' ? 0.38 : 0;
      const targetPrimarySlide = p.staticResults.status === 'SLIDING' ? 0.065 : 0;
      const targetPrismTilt = p.compareMode && p.prismResults.status === 'TIPPING' ? 0.38 : 0;
      const targetPrismSlide = p.compareMode && p.prismResults.status === 'SLIDING' ? 0.065 : 0;

      primaryTilt = THREE.MathUtils.damp(primaryTilt, targetPrimaryTilt, 4.0, dt);
      primarySlide = THREE.MathUtils.damp(primarySlide, targetPrimarySlide, 3.5, dt);
      prismTilt = THREE.MathUtils.damp(prismTilt, targetPrismTilt, 4.0, dt);
      prismSlide = THREE.MathUtils.damp(prismSlide, targetPrismSlide, 3.5, dt);

      const primaryOffsetZ = p.compareMode ? -0.078 : 0;
      const prismOffsetZ = 0.078;

      updateTowerTransform(
        primaryRoot,
        primaryTipPivot,
        primaryShadowDisc,
        primaryDragArrow,
        primaryWeightArrow,
        p.staticResults,
        p.vortexResults,
        primaryOffsetZ,
        primaryTilt,
        primarySlide,
        windDirRad,
        windSpeed,
        p.showForceArrows,
        true,
      );

      updateTowerTransform(
        prismRoot,
        prismTipPivot,
        prismShadowDisc,
        prismDragArrow,
        prismWeightArrow,
        p.prismResults,
        p.prismVortexResults,
        prismOffsetZ,
        prismTilt,
        prismSlide,
        windDirRad,
        windSpeed,
        p.showForceArrows,
        p.compareMode,
      );

      const showV = p.showVortices && windSpeed > 0.2;
      updateVortexStreet(primaryVortices, p.vortexResults, primaryOffsetZ, windDirRad, windSpeed, showV);
      updateVortexStreet(prismVortices, p.prismVortexResults, prismOffsetZ, windDirRad, windSpeed, showV && p.compareMode);

      // Living city, twinkling stars, elevators (strictly 2), lobby people, beacon & BMU
      sky.updateStars(simTime);
      city.updateLivingCity(simTime, dt);

      const animateTowerDetails = (tower: ReturnType<typeof buildTower> | null) => {
        if (!tower) return;
        tower.elevatorCars.forEach((car) => {
          const u = 0.5 - 0.5 * Math.cos(simTime * 0.28 + car.phase);
          if (car.pathPoints && car.pathPoints.length > 1) {
            const fIdx = u * (car.pathPoints.length - 1);
            const i0 = Math.floor(fIdx);
            const i1 = Math.min(car.pathPoints.length - 1, i0 + 1);
            const frac = fIdx - i0;
            const p0 = car.pathPoints[i0];
            const p1 = car.pathPoints[i1];
            car.mesh.position.set(
              p0.x + (p1.x - p0.x) * frac,
              p0.y + (p1.y - p0.y) * frac,
              p0.z + (p1.z - p0.z) * frac,
            );
          } else {
            car.mesh.position.y = car.yMin + u * (car.yMax - car.yMin);
          }
        });
        tower.lobbyPeople.forEach((person) => {
          const ud = person.userData as { baseZ?: number; phase?: number; dir?: number };
          const ph = ud.phase ?? 0;
          const u = 0.5 + 0.5 * Math.sin(simTime * 0.72 + ph);
          person.position.x = 0.0065 + u * 0.0155;
          person.position.z = (ud.baseZ ?? 0) + Math.sin(simTime * 1.1 + ph) * 0.0008;
        });
        if (tower.beaconMat) {
          const pulse = Math.sin(simTime * 3.4);
          const bright = pulse > 0.55;
          tower.beaconMat.emissiveIntensity = p.nightMode
            ? (bright ? 2.6 : 0.25)
            : (bright ? 1.45 : 0.35);
        }
        if (tower.bmuArm) {
          tower.bmuArm.rotation.y = Math.sin(simTime * 0.16) * 0.85;
        }
      };
      animateTowerDetails(activePrimaryTower);
      if (p.compareMode) animateTowerDetails(activePrismTower);

      if (controls.enableDamping) controls.update();

      if (composer && !isSoftwareGl) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      if (activePrimaryTower) activePrimaryTower.dispose();
      if (activePrismTower) activePrismTower.dispose();
      sky.dispose();
      city.dispose();
      shadowDiscGeo.dispose();
      shadowDiscMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      vGeo.dispose();
      vMat.dispose();
      envTex.dispose();
      if (composer) composer.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild tower geometry cleanly when shape or night mode changes
  useEffect(() => {
    rebuildTowerRef.current?.();
  }, [
    props.shape.twistDeg,
    props.shape.taperPct,
    props.shape.rounding,
    props.shape.groove,
    props.shape.keepVolume,
    props.shape.height,
    props.shape.baseWidth,
    props.nightMode,
    props.cutaway,
  ]);

  // Update lighting/atmosphere cleanly on day/night toggle
  useEffect(() => {
    applyLightingRef.current?.(props.nightMode);
  }, [props.nightMode]);

  // Sync streetlamp brightness mode without rebuilding scene
  useEffect(() => {
    setLampsModeRef.current?.(props.lampsMode);
  }, [props.lampsMode]);

  // Handle explicit camera reset / compare zoom adjustment
  useEffect(() => {
    if (props.cameraResetSignal > 0) {
      resetCamRef.current?.();
    }
  }, [props.cameraResetSignal, props.compareMode]);

  return (
    <div
      ref={containerRef}
      data-testid="wind-tunnel-canvas"
      className="w-full h-full relative outline-none"
      aria-label="Interactive 3D Shanghai Tower wind tunnel viewport"
    />
  );
}
