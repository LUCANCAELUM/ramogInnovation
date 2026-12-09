import * as THREE from './three/build/three.module.js';
import { OrbitControls } from './three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from './three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from './three/examples/jsm/lights/RectAreaLightUniformsLib.js';

// Pre-allocated math helpers for zero-GC render loop
const _vec3 = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _mat4 = new THREE.Matrix4();
const _euler = new THREE.Euler();

const FINISH_PALETTES = {
  titanium: {
    chassis: 0x334155,
    accentMetal: 0x94a3b8,
    trim: 0x06b6d4,
    coil: 0xd97706,
    roughness: 0.28,
    metalness: 0.88
  },
  cobalt: {
    chassis: 0x1e3a8a,
    accentMetal: 0x60a5fa,
    trim: 0x22d3ee,
    coil: 0xf59e0b,
    roughness: 0.22,
    metalness: 0.82
  },
  pearl: {
    chassis: 0xe2e8f0,
    accentMetal: 0x64748b,
    trim: 0x0284c7,
    coil: 0xb45309,
    roughness: 0.34,
    metalness: 0.35
  }
};

const CAMERA_PRESETS = {
  isometric: { pos: [4.1, 3.0, 4.4], target: [0, 0.9, 0] },
  top: { pos: [0.01, 5.8, 1.3], target: [0, 0.7, 0] },
  cross: { pos: [5.0, 1.4, 0.2], target: [0, 1.05, 0] }
};

function detectSoftwareWebGL() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createBrushedMetalTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = 110 + Math.floor(Math.sin(y * 0.7) * 14 + (Math.random() - 0.5) * 28);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createDialMarkingsTexture(maxAniso) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);

  const cx = 256;
  const cy = 256;

  // Concentric calibration rings
  ctx.strokeStyle = 'rgba(6, 182, 212, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 188, 0, Math.PI * 2);
  ctx.stroke();

  // Radial degree ticks
  for (let i = 0; i < 72; i++) {
    const angle = (i / 72) * Math.PI * 2;
    const isMajor = i % 6 === 0;
    const r0 = isMajor ? 202 : 212;
    const r1 = 222;
    ctx.strokeStyle = isMajor ? 'rgba(34, 211, 238, 0.9)' : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = isMajor ? 2.5 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
    ctx.lineTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(226, 232, 240, 0.8)';
  ctx.font = '600 14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('RAMOGI // OPTICAL STAGE 488nm', cx, 46);
  ctx.fillText('CAL 0.002um', cx, 476);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createSensorDisplayTexture(maxAniso) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#07111f';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle grid
  ctx.strokeStyle = 'rgba(6, 182, 212, 0.16)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Diagnostic absorbance waveform
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 20; x <= 492; x += 4) {
    const t = (x - 20) / 472;
    const peak1 = Math.exp(-Math.pow((t - 0.34) / 0.06, 2)) * 95;
    const peak2 = Math.exp(-Math.pow((t - 0.68) / 0.08, 2)) * 68;
    const ripple = Math.sin(t * 26) * 4;
    const y = 185 - peak1 - peak2 + ripple;
    if (x === 20) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 18px monospace';
  ctx.fillText('ASSAY SPECTRUM  488nm / 532nm', 24, 38);
  ctx.fillStyle = '#22d3ee';
  ctx.font = '700 22px monospace';
  ctx.fillText('99.4% CONCORDANCE', 24, 230);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(2, 6, 18, 0.85)');
  grad.addColorStop(0.55, 'rgba(2, 6, 18, 0.38)');
  grad.addColorStop(1, 'rgba(2, 6, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOctagonShape(radius) {
  const shape = new THREE.Shape();
  const sides = 8;
  for (let i = 0; i < sides; i++) {
    const angle = (i / sides) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function tagInspectable(object, label, spec, clickables) {
  object.userData.partLabel = label;
  object.userData.partSpec = spec;
  object.layers.enable(1);
  clickables.push(object);
}

export function initBiomedicalScene({
  container,
  fallbackEl,
  onPartInspect,
  onWebGLStatus
}) {
  if (!container) return null;

  const isSoftwareGl = detectSoftwareWebGL();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance'
    });
  } catch {
    if (fallbackEl) fallbackEl.hidden = false;
    onWebGLStatus?.(false);
    return null;
  }

  const width = container.clientWidth || 800;
  const height = container.clientHeight || 560;

  renderer.setSize(width, height);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060911);
  scene.fog = new THREE.FogExp2(0x060911, 0.036);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
  camera.position.set(...CAMERA_PRESETS.isometric.pos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...CAMERA_PRESETS.isometric.target);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 2.6;
  controls.maxDistance = 9.5;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minPolarAngle = 0.18;

  // Lighting rig: warm key, cool hemisphere fill, cyan rim, optional studio softbox
  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
  keyLight.position.set(4.5, 7.2, 4.0);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const hemiLight = new THREE.HemisphereLight(0x67e8f9, 0x0f172a, 0.9);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(0x06b6d4, 1.5);
  rimLight.position.set(-4.5, 3.8, -4.5);
  scene.add(rimLight);

  if (!isSoftwareGl) {
    RectAreaLightUniformsLib.init();
    const softbox = new THREE.RectAreaLight(0xe0f2fe, 3.2, 4.0, 1.6);
    softbox.position.set(0, 5.2, 3.2);
    softbox.lookAt(0, 0.8, 0);
    scene.add(softbox);
  }

  // Procedural Textures & Shared Materials
  const brushedMap = createBrushedMetalTexture();
  const dialMap = createDialMarkingsTexture(maxAniso);
  const screenMap = createSensorDisplayTexture(maxAniso);
  const contactShadowMap = createContactShadowTexture();

  const initialFinish = FINISH_PALETTES.titanium;

  const chassisMat = new THREE.MeshPhysicalMaterial({
    color: initialFinish.chassis,
    metalness: initialFinish.metalness,
    roughness: initialFinish.roughness,
    roughnessMap: brushedMap,
    anisotropy: 0.75,
    anisotropyRotation: 0.35,
    clearcoat: 0.25,
    clearcoatRoughness: 0.22
  });

  const accentMetalMat = new THREE.MeshPhysicalMaterial({
    color: initialFinish.accentMetal,
    metalness: 0.92,
    roughness: 0.18,
    anisotropy: 0.85
  });

  const darkPolymerMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.15,
    roughness: 0.58
  });

  const trimGlowMat = new THREE.MeshStandardMaterial({
    color: initialFinish.trim,
    emissive: initialFinish.trim,
    emissiveIntensity: 0.85,
    metalness: 0.2,
    roughness: 0.25
  });

  const coilMat = new THREE.MeshStandardMaterial({
    color: initialFinish.coil,
    metalness: 0.95,
    roughness: 0.15
  });

  const sapphireGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    metalness: 0.0,
    roughness: 0.06,
    transmission: isSoftwareGl ? 0 : 0.92,
    transparent: true,
    opacity: isSoftwareGl ? 0.34 : 1.0,
    ior: 1.77,
    thickness: 1.1,
    attenuationColor: new THREE.Color(0x0891b2),
    attenuationDistance: 2.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    depthWrite: false
  });

  const dialMat = new THREE.MeshStandardMaterial({
    map: dialMap,
    transparent: true,
    roughness: 0.35,
    metalness: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });

  const screenMat = new THREE.MeshStandardMaterial({
    map: screenMap,
    emissiveMap: screenMap,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.65,
    roughness: 0.15,
    metalness: 0.1
  });

  // Grounding Stage & Calibration Pedestal
  const stageGroup = new THREE.Group();
  scene.add(stageGroup);

  const floorGeo = new THREE.CircleGeometry(18, 64);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x070b14,
    roughness: 0.82,
    metalness: 0.18
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  stageGroup.add(floor);

  const gridHelper = new THREE.GridHelper(18, 36, 0x164e63, 0x0f172a);
  gridHelper.position.y = 0.02;
  gridHelper.material.transparent = true;
  gridHelper.material.opacity = 0.45;
  stageGroup.add(gridHelper);

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 4.6),
    new THREE.MeshBasicMaterial({
      map: contactShadowMap,
      transparent: true,
      opacity: 0.65,
      depthWrite: false
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  stageGroup.add(shadowPlane);

  const dialPlate = new THREE.Mesh(new THREE.RingGeometry(1.3, 2.35, 64), dialMat);
  dialPlate.rotation.x = -Math.PI / 2;
  dialPlate.position.y = 0.04;
  stageGroup.add(dialPlate);

  const clickables = [];
  const disposableGeos = [floorGeo];

  // =========================================================================
  // ASSEMBLY 1: Diagnostic Core (Biomedical Innovation Kit) — 10-part Group
  // =========================================================================
  const diagnosticGroup = new THREE.Group();
  scene.add(diagnosticGroup);

  // Layer 0: Base Chassis
  const baseLayer = new THREE.Group();
  const baseShape = createOctagonShape(1.55);
  const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 4
  });
  baseGeo.rotateX(-Math.PI / 2);
  disposableGeos.push(baseGeo);
  const baseMesh = new THREE.Mesh(baseGeo, chassisMat);
  baseMesh.position.y = 0.06;
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  tagInspectable(
    baseMesh,
    'Anodized Octagonal Chassis',
    'CNC-milled structural housing · Thermal stability ±0.05 °C',
    clickables
  );
  baseLayer.add(baseMesh);

  // Radial heatsink fins (InstancedMesh)
  const finGeo = new THREE.BoxGeometry(0.06, 0.22, 0.36);
  disposableGeos.push(finGeo);
  const finCount = 16;
  const finInst = new THREE.InstancedMesh(finGeo, accentMetalMat, finCount);
  const finDummy = new THREE.Object3D();
  for (let i = 0; i < finCount; i++) {
    const a = (i / finCount) * Math.PI * 2;
    finDummy.position.set(Math.cos(a) * 1.48, 0.24, Math.sin(a) * 1.48);
    finDummy.rotation.set(0, -a + Math.PI / 2, 0);
    finDummy.updateMatrix();
    finInst.setMatrixAt(i, finDummy.matrix);
  }
  finInst.instanceMatrix.needsUpdate = true;
  finInst.computeBoundingSphere();
  baseLayer.add(finInst);
  diagnosticGroup.add(baseLayer);

  // Layer 1: Microfluidic Manifold + Gold Excitation Coil
  const manifoldLayer = new THREE.Group();
  const manifoldGeo = new THREE.CylinderGeometry(1.18, 1.24, 0.2, 48);
  disposableGeos.push(manifoldGeo);
  const manifoldMesh = new THREE.Mesh(manifoldGeo, darkPolymerMat);
  manifoldMesh.position.y = 0.56;
  manifoldMesh.castShadow = true;
  manifoldMesh.receiveShadow = true;
  tagInspectable(
    manifoldMesh,
    'Microfluidic Reagent Manifold',
    '8-channel laminar flow cartridge · 12 µL sample volume',
    clickables
  );
  manifoldLayer.add(manifoldMesh);

  // Helical gold sensor coil
  const coilPts = [];
  for (let i = 0; i <= 96; i++) {
    const t = i / 96;
    const angle = t * Math.PI * 6;
    const r = 0.62 + t * 0.22;
    coilPts.push(new THREE.Vector3(Math.cos(angle) * r, 0.68 + t * 0.08, Math.sin(angle) * r));
  }
  const coilCurve = new THREE.CatmullRomCurve3(coilPts);
  const coilGeo = new THREE.TubeGeometry(coilCurve, 96, 0.024, 10, false);
  disposableGeos.push(coilGeo);
  const coilMesh = new THREE.Mesh(coilGeo, coilMat);
  tagInspectable(
    coilMesh,
    'Impedance Excitation Coil',
    'Gold-plated micro-inductor · 13.56 MHz telemetry coupling',
    clickables
  );
  manifoldLayer.add(coilMesh);
  diagnosticGroup.add(manifoldLayer);

  // Layer 2: Sample Reaction Wells & Rotor Ring
  const wellsLayer = new THREE.Group();
  const bezelGeo = new THREE.TorusGeometry(0.95, 0.045, 16, 64);
  bezelGeo.rotateX(Math.PI / 2);
  disposableGeos.push(bezelGeo);
  const bezelMesh = new THREE.Mesh(bezelGeo, trimGlowMat);
  bezelMesh.position.y = 0.74;
  wellsLayer.add(bezelMesh);

  const wellGeo = new THREE.CylinderGeometry(0.11, 0.09, 0.26, 20);
  disposableGeos.push(wellGeo);
  const wellInst = new THREE.InstancedMesh(wellGeo, trimGlowMat, 8);
  const wellDummy = new THREE.Object3D();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    wellDummy.position.set(Math.cos(a) * 0.68, 0.8, Math.sin(a) * 0.68);
    wellDummy.updateMatrix();
    wellInst.setMatrixAt(i, wellDummy.matrix);
  }
  wellInst.instanceMatrix.needsUpdate = true;
  wellInst.computeBoundingSphere();
  tagInspectable(
    wellInst,
    'Parallel Assay Sample Wells',
    '8x optical cuvettes · Dual-wavelength absorbance readout',
    clickables
  );
  wellsLayer.add(wellInst);
  diagnosticGroup.add(wellsLayer);

  // Layer 3: Optical Spectrometer Core & Sapphire Dome
  const opticsLayer = new THREE.Group();
  const lensPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.36, 0.0),
    new THREE.Vector2(0.42, 0.14),
    new THREE.Vector2(0.28, 0.28),
    new THREE.Vector2(0.0, 0.34)
  ];
  const lensGeo = new THREE.LatheGeometry(lensPts, 48);
  disposableGeos.push(lensGeo);
  const lensMesh = new THREE.Mesh(lensGeo, accentMetalMat);
  lensMesh.position.y = 0.88;
  lensMesh.castShadow = true;
  tagInspectable(
    lensMesh,
    'Collimated Spectrometer Hub',
    '488nm / 532nm fluorescence excitation & capture',
    clickables
  );
  opticsLayer.add(lensMesh);

  const domePts = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const angle = t * (Math.PI / 2);
    domePts.push(new THREE.Vector2(Math.cos(angle) * 1.06, Math.sin(angle) * 0.72));
  }
  const domeGeo = new THREE.LatheGeometry(domePts, 48);
  disposableGeos.push(domeGeo);
  const domeMesh = new THREE.Mesh(domeGeo, sapphireGlassMat);
  domeMesh.position.y = 0.86;
  domeMesh.renderOrder = 6;
  tagInspectable(
    domeMesh,
    'Optical Sapphire Containment Dome',
    'Synthetic Al2O3 · IOR 1.77 / Sterile hermetically sealed chamber',
    clickables
  );
  opticsLayer.add(domeMesh);

  const crownGeo = new THREE.TorusGeometry(1.06, 0.04, 16, 64);
  crownGeo.rotateX(Math.PI / 2);
  disposableGeos.push(crownGeo);
  const crownMesh = new THREE.Mesh(crownGeo, accentMetalMat);
  crownMesh.position.y = 0.86;
  opticsLayer.add(crownMesh);
  diagnosticGroup.add(opticsLayer);

  // =========================================================================
  // ASSEMBLY 2: Molecular Helix (Genomics & Biomarker Visualization)
  // =========================================================================
  const helixGroup = new THREE.Group();
  helixGroup.visible = false;
  scene.add(helixGroup);

  const cradlePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(1.25, 0),
    new THREE.Vector2(1.15, 0.18),
    new THREE.Vector2(0.75, 0.24),
    new THREE.Vector2(0, 0.24)
  ];
  const cradleGeo = new THREE.LatheGeometry(cradlePts, 48);
  disposableGeos.push(cradleGeo);
  const cradleMesh = new THREE.Mesh(cradleGeo, chassisMat);
  cradleMesh.position.y = 0.04;
  cradleMesh.receiveShadow = true;
  cradleMesh.castShadow = true;
  tagInspectable(
    cradleMesh,
    'Magnetic Cryo-Containment Pedestal',
    'Precision optical isolation mount for molecular imaging',
    clickables
  );
  helixGroup.add(cradleMesh);

  const strandPtsA = [];
  const strandPtsB = [];
  const helixSteps = 80;
  const helixHeight = 2.65;
  const helixRadius = 0.62;
  for (let i = 0; i <= helixSteps; i++) {
    const t = i / helixSteps;
    const angle = t * Math.PI * 4.5;
    const y = 0.36 + t * helixHeight;
    strandPtsA.push(new THREE.Vector3(Math.cos(angle) * helixRadius, y, Math.sin(angle) * helixRadius));
    strandPtsB.push(new THREE.Vector3(Math.cos(angle + Math.PI) * helixRadius, y, Math.sin(angle + Math.PI) * helixRadius));
  }
  const backboneMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    metalness: 0.45,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08
  });
  const strandGeoA = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strandPtsA), 96, 0.055, 14, false);
  const strandGeoB = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strandPtsB), 96, 0.055, 14, false);
  disposableGeos.push(strandGeoA, strandGeoB);
  const strandMeshA = new THREE.Mesh(strandGeoA, backboneMat);
  const strandMeshB = new THREE.Mesh(strandGeoB, accentMetalMat);
  strandMeshA.castShadow = true;
  strandMeshB.castShadow = true;
  tagInspectable(
    strandMeshA,
    'Phosphate-Deoxyribose Backbone',
    'Target nucleic acid amplification sequence · Point-of-care PCR',
    clickables
  );
  helixGroup.add(strandMeshA, strandMeshB);

  const rungCount = 22;
  const rungGeo = new THREE.CylinderGeometry(0.025, 0.025, helixRadius * 2, 12);
  rungGeo.rotateZ(Math.PI / 2);
  disposableGeos.push(rungGeo);
  const rungMat = new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.5 });
  const rungInst = new THREE.InstancedMesh(rungGeo, rungMat, rungCount);
  const rungColors = [0x06b6d4, 0x3b82f6, 0xf59e0b, 0x10b981];
  const rungDummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  for (let i = 0; i < rungCount; i++) {
    const t = (i + 0.5) / rungCount;
    const angle = t * Math.PI * 4.5;
    const y = 0.36 + t * helixHeight;
    rungDummy.position.set(0, y, 0);
    rungDummy.rotation.set(0, -angle, 0);
    rungDummy.updateMatrix();
    rungInst.setMatrixAt(i, rungDummy.matrix);
    tmpColor.setHex(rungColors[i % rungColors.length]);
    rungInst.setColorAt(i, tmpColor);
  }
  rungInst.instanceMatrix.needsUpdate = true;
  if (rungInst.instanceColor) rungInst.instanceColor.needsUpdate = true;
  rungInst.computeBoundingSphere();
  tagInspectable(
    rungInst,
    'Base-Pair Hydrogen Bridges',
    '22-locus diagnostic hybridization assay markers',
    clickables
  );
  helixGroup.add(rungInst);

  // =========================================================================
  // ASSEMBLY 3: Bio-Sensor Array (Diagnostic Tool Prototype)
  // =========================================================================
  const sensorGroup = new THREE.Group();
  sensorGroup.visible = false;
  scene.add(sensorGroup);

  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-1.35, -0.75);
  bodyShape.lineTo(1.35, -0.75);
  bodyShape.lineTo(1.45, 0.45);
  bodyShape.lineTo(1.05, 0.82);
  bodyShape.lineTo(-1.05, 0.82);
  bodyShape.lineTo(-1.45, 0.45);
  bodyShape.closePath();

  const sensorBodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 4
  });
  sensorBodyGeo.rotateX(-Math.PI / 2);
  disposableGeos.push(sensorBodyGeo);
  const sensorBody = new THREE.Mesh(sensorBodyGeo, chassisMat);
  sensorBody.position.y = 0.1;
  sensorBody.castShadow = true;
  sensorBody.receiveShadow = true;
  tagInspectable(
    sensorBody,
    'Rapid Diagnostic Tool Chassis',
    'Ruggedized field analyzer · IP65 sealed enclosure',
    clickables
  );
  sensorGroup.add(sensorBody);

  // Top Optical Screen Bezel
  const screenGeo = new THREE.PlaneGeometry(1.75, 0.88);
  disposableGeos.push(screenGeo);
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.rotation.x = -Math.PI / 2 + 0.14;
  screenMesh.position.set(0, 0.63, -0.14);
  tagInspectable(
    screenMesh,
    'Spectrographic Readout Display',
    'Real-time absorbance curve · 99.4% clinical concordance',
    clickables
  );
  sensorGroup.add(screenMesh);

  // Sliding Microfluidic Test Cartridge (animates with explodeAmount!)
  const cartridgeGroup = new THREE.Group();
  const cartGeo = new THREE.BoxGeometry(1.1, 0.1, 0.92);
  disposableGeos.push(cartGeo);
  const cartMesh = new THREE.Mesh(cartGeo, darkPolymerMat);
  cartMesh.position.set(0, 0.34, 0.58);
  cartMesh.castShadow = true;
  tagInspectable(
    cartMesh,
    'Swappable Assay Test Cartridge',
    'Single-step capillary intake · Results in < 8 minutes',
    clickables
  );
  cartridgeGroup.add(cartMesh);

  const pinGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.12, 12);
  disposableGeos.push(pinGeo);
  const pinInst = new THREE.InstancedMesh(pinGeo, coilMat, 8);
  const pinDummy = new THREE.Object3D();
  for (let i = 0; i < 8; i++) {
    pinDummy.position.set(-0.35 + i * 0.1, 0.4, 0.28);
    pinDummy.updateMatrix();
    pinInst.setMatrixAt(i, pinDummy.matrix);
  }
  pinInst.instanceMatrix.needsUpdate = true;
  pinInst.computeBoundingSphere();
  cartridgeGroup.add(pinInst);
  sensorGroup.add(cartridgeGroup);

  // Protective glass cover over display
  const visorGeo = new THREE.BoxGeometry(1.86, 0.03, 0.96);
  disposableGeos.push(visorGeo);
  const visorMesh = new THREE.Mesh(visorGeo, sapphireGlassMat);
  visorMesh.rotation.x = 0.14;
  visorMesh.position.set(0, 0.67, -0.14);
  visorMesh.renderOrder = 5;
  sensorGroup.add(visorMesh);

  // =========================================================================
  // Orbital Telemetry Micro-Particles (InstancedMesh)
  // =========================================================================
  const particleCount = 68;
  const particleGeo = new THREE.OctahedronGeometry(0.022, 0);
  disposableGeos.push(particleGeo);
  const particleMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.65
  });
  const particles = new THREE.InstancedMesh(particleGeo, particleMat, particleCount);
  particles.frustumCulled = false;
  const particleSeeds = Array.from({ length: particleCount }, (_, i) => ({
    radius: 1.75 + (i % 7) * 0.24,
    speed: 0.12 + (i % 5) * 0.04,
    phase: (i / particleCount) * Math.PI * 2,
    yBase: 0.35 + ((i * 19) % 24) * 0.1
  }));
  scene.add(particles);

  // =========================================================================
  // State, Damping, Raycasting & Render Loop
  // =========================================================================
  let activeMode = 'diagnostic'; // 'diagnostic' | 'helix' | 'sensor'
  let explodeTarget = 0;
  let explodeCurrent = 0;
  let cameraTransition = null;
  let hoveredMesh = null;
  let lastRaycastTime = 0;
  let frameId = 0;
  let disposed = false;

  const raycaster = new THREE.Raycaster();
  raycaster.layers.set(1);
  const pointer = new THREE.Vector2();

  controls.addEventListener('start', () => {
    cameraTransition = null;
  });

  function updatePointer(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function handlePointerMove(event) {
    const now = performance.now();
    if (now - lastRaycastTime < 50) return;
    lastRaycastTime = now;

    updatePointer(event);
    raycaster.setFromCamera(pointer, camera);

    const activeGroup =
      activeMode === 'diagnostic'
        ? diagnosticGroup
        : activeMode === 'helix'
          ? helixGroup
          : sensorGroup;

    const hits = raycaster.intersectObjects(activeGroup.children, true);
    if (hits.length > 0) {
      let obj = hits[0].object;
      while (obj && !obj.userData.partLabel && obj.parent) {
        obj = obj.parent;
      }
      if (obj?.userData?.partLabel) {
        hoveredMesh = obj;
        renderer.domElement.style.cursor = 'pointer';
        onPartInspect?.({
          label: obj.userData.partLabel,
          spec: obj.userData.partSpec
        });
        return;
      }
    }
    if (hoveredMesh) {
      hoveredMesh = null;
      renderer.domElement.style.cursor = 'grab';
    }
  }

  function handlePointerClick(event) {
    updatePointer(event);
    raycaster.setFromCamera(pointer, camera);
    const activeGroup =
      activeMode === 'diagnostic'
        ? diagnosticGroup
        : activeMode === 'helix'
          ? helixGroup
          : sensorGroup;
    const hits = raycaster.intersectObjects(activeGroup.children, true);
    if (hits.length > 0) {
      let obj = hits[0].object;
      while (obj && !obj.userData.partLabel && obj.parent) {
        obj = obj.parent;
      }
      if (obj?.userData?.partLabel) {
        onPartInspect?.({
          label: obj.userData.partLabel,
          spec: obj.userData.partSpec,
          pinned: true
        });
      }
    }
  }

  renderer.domElement.style.cursor = 'grab';
  renderer.domElement.addEventListener('pointermove', handlePointerMove);
  renderer.domElement.addEventListener('click', handlePointerClick);

  function handleContextLost(e) {
    e.preventDefault();
    cancelAnimationFrame(frameId);
    clearTimeout(frameId);
    if (fallbackEl) fallbackEl.hidden = false;
    onWebGLStatus?.(false);
  }

  function handleContextRestored() {
    if (fallbackEl) fallbackEl.hidden = true;
    onWebGLStatus?.(true);
    scheduleNext();
  }

  renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

  function afterDraw(cb) {
    const gl = renderer.getContext();
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  const clock = new THREE.Clock();
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }
  onWebGLStatus?.(true);

  function tick() {
    if (disposed) return;
    const delta = Math.min(clock.getDelta(), 0.1);
    const elapsed = clock.getElapsedTime();

    // Smooth exponential damping for exploded-view separation
    explodeCurrent = THREE.MathUtils.damp(explodeCurrent, explodeTarget, 6.5, delta);

    manifoldLayer.position.y = explodeCurrent * 0.42;
    wellsLayer.position.y = explodeCurrent * 0.88;
    opticsLayer.position.y = explodeCurrent * 1.42;
    cartridgeGroup.position.z = explodeCurrent * 0.92;
    visorMesh.position.y = 0.67 + explodeCurrent * 0.55;

    // Gentle orbital motion unless reduced motion is requested
    const rotRate = prefersReducedMotion ? 0 : delta * 0.22;
    diagnosticGroup.rotation.y += rotRate;
    helixGroup.rotation.y += rotRate * 1.35;
    sensorGroup.rotation.y += rotRate;

    // Update orbital micro-particles (zero GC)
    for (let i = 0; i < particleCount; i++) {
      const seed = particleSeeds[i];
      const angle = seed.phase + (prefersReducedMotion ? 0 : elapsed * seed.speed);
      _vec3.set(
        Math.cos(angle) * seed.radius,
        seed.yBase + Math.sin(elapsed * 0.9 + seed.phase) * 0.08,
        Math.sin(angle) * seed.radius
      );
      _euler.set(elapsed * 0.5 + i, elapsed * 0.3, 0);
      _quat.setFromEuler(_euler);
      _mat4.compose(_vec3, _quat, _scale);
      particles.setMatrixAt(i, _mat4);
    }
    particles.instanceMatrix.needsUpdate = true;

    // Smooth camera preset interpolation
    if (cameraTransition) {
      _targetPos.set(...cameraTransition.pos);
      _targetLook.set(...cameraTransition.target);
      const dampLambda = 5.5;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, dampLambda, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, dampLambda, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, dampLambda, delta);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, dampLambda, delta);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, dampLambda, delta);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, dampLambda, delta);

      if (camera.position.distanceTo(_targetPos) < 0.025) {
        cameraTransition = null;
      }
    }

    controls.update();
    renderer.render(scene, camera);
    scheduleNext();
  }

  function scheduleNext() {
    if (disposed) return;
    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);
  }

  function handleResize() {
    if (!container || disposed) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w <= 0 || h <= 0) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  window.addEventListener('resize', handleResize);
  const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
  resizeObserver?.observe(container);
  tick();

  return {
    setMode(mode) {
      activeMode = mode;
      diagnosticGroup.visible = mode === 'diagnostic';
      helixGroup.visible = mode === 'helix';
      sensorGroup.visible = mode === 'sensor';
    },
    setExplode(value) {
      explodeTarget = THREE.MathUtils.clamp(Number(value) || 0, 0, 1);
    },
    setFinish(finishKey) {
      const palette = FINISH_PALETTES[finishKey] || FINISH_PALETTES.titanium;
      chassisMat.color.setHex(palette.chassis);
      chassisMat.roughness = palette.roughness;
      chassisMat.metalness = palette.metalness;
      accentMetalMat.color.setHex(palette.accentMetal);
      trimGlowMat.color.setHex(palette.trim);
      trimGlowMat.emissive.setHex(palette.trim);
      coilMat.color.setHex(palette.coil);
    },
    setCameraPreset(presetKey) {
      const preset = CAMERA_PRESETS[presetKey];
      if (preset) cameraTransition = preset;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('click', handlePointerClick);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      disposableGeos.forEach((g) => g.dispose());
      [
        chassisMat,
        accentMetalMat,
        darkPolymerMat,
        trimGlowMat,
        coilMat,
        sapphireGlassMat,
        dialMat,
        screenMat,
        floorMat,
        backboneMat,
        rungMat,
        particleMat
      ].forEach((m) => m.dispose());
      [brushedMap, dialMap, screenMap, contactShadowMap].forEach((t) => t.dispose());
      renderer.dispose();
    }
  };
}
