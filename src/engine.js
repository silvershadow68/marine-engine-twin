/* Maxwell · Aletheia — digital twin didattico motore diesel navale 2T lento, 3 cilindri in linea, testa a croce */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const clamp = THREE.MathUtils.clamp;
  const deg2rad = (d) => d * Math.PI / 180;
  const mod360 = (a) => ((a % 360) + 360) % 360;
  const lerp = THREE.MathUtils.lerp;

  /* --------------------------------------------------------------------------
     Dimensioni principali (metri, scala 1:1). Tutto è generato proceduralmente.
     -------------------------------------------------------------------------- */
  const D = {
    bore: 0.90,
    stroke: 1.60,
    r: 0.80,
    conRodL: 2.10,
    pistonRodL: 2.25,
    pistonH: 0.62,
    axisY: 1.30,
    cylX: [-2.40, 0.00, 2.40],
    phaseDeg: [0, 120, 240],
    crossTDC: 1.30 + 0.80 + 2.10,
    crossBDC: 1.30 - 0.80 + 2.10,
    linerBottom: 4.75,
    portBottom: 5.55,
    portTop: 5.85,
    linerTop: 7.17,
    headBottom: 7.17,
    clearanceFrac: 0.055
  };
  D.crossBDC = 2.60;
  D.pistonTopTDC = D.crossTDC + D.pistonRodL + D.pistonH;
  D.pistonTopBDC = D.crossBDC + D.pistonRodL + D.pistonH;

  const PHASE = {
    combustion: { name: 'combustione', color: 0xff7a2e, css: '#ff7a2e', opacity: 0.52 },
    expansion: { name: 'espansione', color: 0xff5a3c, css: '#ff5a3c', opacity: 0.36 },
    exhaust: { name: 'scarico', color: 0x8893a0, css: '#8893a0', opacity: 0.26 },
    scavenging: { name: 'lavaggio', color: 0x38d6ff, css: '#38d6ff', opacity: 0.30 },
    compression: { name: 'compressione', color: 0x4fb2ff, css: '#4fb2ff', opacity: 0.26 }
  };

  /* --------------------------------------------------------------------------
     Renderer, scena, studio lighting
     -------------------------------------------------------------------------- */
  const stage = $('stage');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true;
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05090c);
  scene.fog = new THREE.FogExp2(0x05090c, 0.0068);

  const camera = new THREE.PerspectiveCamera(37, window.innerWidth / window.innerHeight, 0.08, 120);

  const cam = {
    target: new THREE.Vector3(1.35, 4.05, 0),
    theta: 0.58,
    phi: 1.04,
    radius: 18.0
  };
  function updateCamera() {
    const sp = Math.sin(cam.phi), cp = Math.cos(cam.phi);
    camera.position.set(
      cam.target.x + cam.radius * sp * Math.sin(cam.theta),
      cam.target.y + cam.radius * cp,
      cam.target.z + cam.radius * sp * Math.cos(cam.theta)
    );
    camera.lookAt(cam.target);
  }
  updateCamera();

  /* Environment: studio softbox minimale generato su canvas, PMREM per riflessi metallici. */
  function makeStudioEnvironment() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 512;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#05090d');
    bg.addColorStop(0.45, '#0c161d');
    bg.addColorStop(1, '#030507');
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 512);
    const lights = [
      [180, 150, 280, 190, 'rgba(255,246,228,.95)'],
      [720, 165, 250, 170, 'rgba(125,211,252,.72)'],
      [520, 360, 190, 90, 'rgba(231,165,104,.55)'],
      [90, 330, 100, 120, 'rgba(125,211,252,.34)'],
      [940, 330, 110, 125, 'rgba(255,246,228,.38)']
    ];
    for (const [x, y, w, h, col] of lights) {
      const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * 0.72);
      gr.addColorStop(0, col);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x - w, y - h, w * 2, h * 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const rt = pmrem.fromEquirectangular(tex);
    scene.environment = rt.texture;
    tex.dispose();
    pmrem.dispose();
  }
  makeStudioEnvironment();

  const hemi = new THREE.HemisphereLight(0xb6d8ff, 0x10171c, 1.55);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff3df, 3.35);
  key.position.set(8.5, 15, 11);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -8; key.shadow.camera.right = 8;
  key.shadow.camera.top = 12; key.shadow.camera.bottom = -2;
  key.shadow.camera.near = 1; key.shadow.camera.far = 38;
  key.shadow.bias = -0.00025;
  key.shadow.normalBias = 0.025;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x8bc4ff, 1.9);
  fill.position.set(-11, 7, -9);
  scene.add(fill);
  const rim = new THREE.PointLight(0xff9f62, 95, 34, 2);
  rim.position.set(-6.5, 8.5, -7.5);
  scene.add(rim);
  const frontSoft = new THREE.PointLight(0x9bdcff, 52, 32, 2);
  frontSoft.position.set(7, 7, 10);
  scene.add(frontSoft);
  const lowFill = new THREE.PointLight(0x7ec5ef, 52, 24, 2);
  lowFill.position.set(1.5, 1.8, 7.5);
  scene.add(lowFill);

  /* Pavimento tecnico: piastra circolare, anelli concentrici e tacche radiali. */
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x060c10, metalness: 0.28, roughness: 0.72, envMapIntensity: 0.42 });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(22, 96), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.18;
  ground.receiveShadow = true;
  scene.add(ground);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x1b3744, transparent: true, opacity: 0.40, side: THREE.DoubleSide });
  for (const rr of [4.6, 7.2, 10.2, 13.8]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(rr - 0.025, rr + 0.025, 96), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.172;
    scene.add(ring);
  }
  const tickMat = new THREE.MeshBasicMaterial({ color: 0x2c5667, transparent: true, opacity: 0.45 });
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.008, 0.42), tickMat);
    tick.position.set(Math.sin(a) * 10.2, -0.168, Math.cos(a) * 10.2);
    tick.rotation.y = a;
    scene.add(tick);
  }

  /* --------------------------------------------------------------------------
     Materiali: acciaio lavorato, ghisa verniciata, bronzo, rame, vetro.
     -------------------------------------------------------------------------- */
  const M = {
    basePaint: new THREE.MeshStandardMaterial({ color: 0x26545f, metalness: 0.38, roughness: 0.44, side: THREE.DoubleSide, envMapIntensity: 1.2 }),
    framePaint: new THREE.MeshStandardMaterial({ color: 0x2d626e, metalness: 0.34, roughness: 0.46, side: THREE.DoubleSide, envMapIntensity: 1.15 }),
    headCast: new THREE.MeshStandardMaterial({ color: 0x316a75, metalness: 0.34, roughness: 0.40, side: THREE.DoubleSide, envMapIntensity: 1.2 }),
    linerOuter: new THREE.MeshStandardMaterial({ color: 0x3b7681, metalness: 0.38, roughness: 0.34, side: THREE.DoubleSide, envMapIntensity: 1.25 }),
    linerInner: new THREE.MeshStandardMaterial({ color: 0x2b4650, metalness: 0.50, roughness: 0.34, side: THREE.DoubleSide }),
    castGrey: new THREE.MeshStandardMaterial({ color: 0x37454d, metalness: 0.52, roughness: 0.44, side: THREE.DoubleSide }),
    steel: new THREE.MeshStandardMaterial({ color: 0xb4c9d6, metalness: 0.96, roughness: 0.24, envMapIntensity: 1.35 }),
    steelBright: new THREE.MeshStandardMaterial({ color: 0xe0edf5, metalness: 1.0, roughness: 0.14, envMapIntensity: 1.45 }),
    steelDark: new THREE.MeshStandardMaterial({ color: 0x667782, metalness: 0.9, roughness: 0.28, envMapIntensity: 1.25 }),
    guideSteel: new THREE.MeshStandardMaterial({ color: 0x879dab, metalness: 0.9, roughness: 0.24, envMapIntensity: 1.15 }),
    bronze: new THREE.MeshStandardMaterial({ color: 0xb27f43, metalness: 0.88, roughness: 0.29, envMapIntensity: 1.2 }),
    bronzeBright: new THREE.MeshStandardMaterial({ color: 0xd6a257, metalness: 0.92, roughness: 0.22, envMapIntensity: 1.3 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xc06b3f, metalness: 0.92, roughness: 0.26, envMapIntensity: 1.2 }),
    pipeDark: new THREE.MeshStandardMaterial({ color: 0x314048, metalness: 0.8, roughness: 0.40, side: THREE.DoubleSide }),
    turboCast: new THREE.MeshStandardMaterial({ color: 0x4a565e, metalness: 0.82, roughness: 0.34, side: THREE.DoubleSide }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x0c1115, metalness: 0.1, roughness: 0.92 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x8ddcff, metalness: 0.0, roughness: 0.08, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.4 }),
    valve: new THREE.MeshStandardMaterial({ color: 0x8c9da7, metalness: 0.95, roughness: 0.20, envMapIntensity: 1.3 })
  };
  const HOUSING = [M.basePaint, M.framePaint, M.headCast, M.linerOuter, M.linerInner, M.castGrey, M.pipeDark, M.turboCast];
  for (const m of HOUSING) m.userData.housing = true;
  const ALL_MATS = Object.values(M).filter((m) => m && m.isMaterial);

  /* --------------------------------------------------------------------------
     Helper geometrici
     -------------------------------------------------------------------------- */
  function mkBox(parent, w, h, d, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, name = '') {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true; mesh.receiveShadow = true;
    if (name) mesh.userData.component = name;
    parent.add(mesh);
    return mesh;
  }
  function mkCyl(parent, rt, rb, h, material, x = 0, y = 0, z = 0, rz = 0, rx = 0, ry = 0, seg = 24, open = false, ts = 0, tl = Math.PI * 2, name = '') {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, ts, tl), material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true; mesh.receiveShadow = true;
    if (name) mesh.userData.component = name;
    parent.add(mesh);
    return mesh;
  }
  function mkTorus(parent, radius, tube, material, x = 0, y = 0, z = 0, axis = 'x', radial = 12, tubular = 36, name = '') {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, radial, tubular), material);
    mesh.position.set(x, y, z);
    if (axis === 'x') mesh.rotation.y = Math.PI / 2;
    else if (axis === 'y') mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = true; mesh.receiveShadow = true;
    if (name) mesh.userData.component = name;
    parent.add(mesh);
    return mesh;
  }
  function mkBolt(parent, x, y, z, axis = 'y', size = 1, name = 'Bullone') {
    const rz = axis === 'x' ? Math.PI / 2 : 0;
    const rx = axis === 'z' ? Math.PI / 2 : 0;
    mkCyl(parent, 0.050 * size, 0.050 * size, 0.085 * size, M.bronzeBright, x, y, z, rz, rx, 0, 6, false, 0, Math.PI * 2, name);
    mkCyl(parent, 0.072 * size, 0.072 * size, 0.018 * size, M.bronze, x, y, z, rz, rx, 0, 16, false, 0, Math.PI * 2, 'Rondella');
  }
  function boltRingX(parent, x, y, z, radius, count, axisOffset = 0, size = 0.9) {
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI * 2 / count;
      mkBolt(parent, x + axisOffset, y + Math.cos(a) * radius, z + Math.sin(a) * radius, 'x', size);
    }
  }
  function boltRingY(parent, x, y, z, radius, count, size = 0.9) {
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI * 2 / count;
      mkBolt(parent, x + Math.sin(a) * radius, y, z + Math.cos(a) * radius, 'y', size);
    }
  }
  function tube(parent, pts, radius, material, name = '', radialSeg = 9, tubularSeg = 34) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, tubularSeg, radius, radialSeg, false), material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    if (name) mesh.userData.component = name;
    parent.add(mesh);
    return mesh;
  }
  function edges(mesh, color = 0x07151d, opacity = 0.32) {
    const line = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 28), new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
    line.position.copy(mesh.position); line.rotation.copy(mesh.rotation);
    mesh.parent.add(line);
    return line;
  }
  function counterweightGeometry(R, rMin, angleCenter, halfAngle, depth) {
    const shape = new THREE.Shape();
    const n = 18;
    const a0 = angleCenter - halfAngle, a1 = angleCenter + halfAngle;
    for (let i = 0; i <= n; i++) {
      const a = a0 + (a1 - a0) * i / n;
      const x = Math.sin(a) * R, y = Math.cos(a) * R;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    for (let i = n; i >= 0; i--) {
      const a = a0 + (a1 - a0) * i / n;
      shape.lineTo(Math.sin(a) * rMin, Math.cos(a) * rMin);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 10 });
    geo.translate(0, 0, -depth / 2);
    return geo;
  }

  /* --------------------------------------------------------------------------
     Basamento, struttura portante, cuscinetti di banco
     -------------------------------------------------------------------------- */
  const baseGroup = new THREE.Group();
  scene.add(baseGroup);

  const bed = mkBox(baseGroup, 10.4, 0.32, 3.35, M.basePaint, 0, -0.01, 0, 0, 0, 0, 'Basamento');
  edges(bed, 0x08151c, 0.34);
  mkBox(baseGroup, 10.4, 0.18, 0.28, M.basePaint, 0, -0.04, 1.52, 0, 0, 0, 'Basamento');
  mkBox(baseGroup, 10.4, 0.18, 0.28, M.basePaint, 0, -0.04, -1.52, 0, 0, 0, 'Basamento');
  mkBox(baseGroup, 9.8, 0.18, 0.30, M.castGrey, 0, -0.05, 0.72, 0, 0, 0, 'Basamento');
  mkBox(baseGroup, 9.8, 0.18, 0.30, M.castGrey, 0, -0.05, -0.72, 0, 0, 0, 'Basamento');

  // nervature trasversali del basamento
  for (let x = -4.8; x <= 4.81; x += 0.80) {
    mkBox(baseGroup, 0.12, 0.20, 3.05, M.basePaint, x, 0.01, 0, 0, 0, 0, 'Basamento');
  }
  // pannelli di ispezione laterali, con bulloni in bronzo
  for (const x of [-3.6, -1.2, 1.2, 3.6]) {
    const p = mkBox(baseGroup, 1.85, 0.22, 0.055, M.framePaint, x, 0.00, 1.695, 0, 0, 0, 'Basamento');
    edges(p, 0x07141b, 0.35);
    mkBolt(baseGroup, x - 0.72, 0.05, 1.735, 'z', 0.72);
    mkBolt(baseGroup, x + 0.72, 0.05, 1.735, 'z', 0.72);
  }
  // piedini di ancoraggio
  const footX = [-4.35, -2.9, -1.45, 0, 1.45, 2.9, 4.35];
  for (const x of footX) {
    for (const s of [-1, 1]) {
      mkBox(baseGroup, 0.62, 0.18, 0.50, M.basePaint, x, 0.03, s * 1.58, 0, 0, 0, 'Basamento');
      mkBolt(baseGroup, x - 0.17, 0.16, s * 1.58, 'y', 1.15);
      mkBolt(baseGroup, x + 0.17, 0.16, s * 1.58, 'y', 1.15);
    }
  }

  const mainX = [-3.75, -1.15, 1.15, 3.75];
  for (const x of mainX) {
    // piedritto portante del cuscinetto
    const ped = mkBox(baseGroup, 0.62, 0.96, 1.00, M.castGrey, x, 0.63, 0, 0, 0, 0, 'Struttura portante');
    edges(ped, 0x07141b, 0.30);
    mkBox(baseGroup, 0.78, 0.14, 1.18, M.framePaint, x, 0.22, 0, 0, 0, 0, 'Struttura portante');
    mkBox(baseGroup, 0.56, 0.14, 0.70, M.framePaint, x, 1.11, 0, 0, 0, 0, 'Struttura portante');
    // cuscinetto bronzo e cappello
    mkTorus(baseGroup, 0.315, 0.062, M.bronze, x, D.axisY, 0, 'x', 14, 40, 'Cuscinetto di banco');
    mkBox(baseGroup, 0.48, 0.17, 0.74, M.castGrey, x, 1.49, 0, 0, 0, 0, 'Cuscinetto di banco');
    mkBox(baseGroup, 0.40, 0.08, 0.86, M.framePaint, x, 1.61, 0, 0, 0, 0, 'Struttura portante');
    mkBolt(baseGroup, x, 1.72, 0.29, 'y', 1.15);
    mkBolt(baseGroup, x, 1.72, -0.29, 'y', 1.15);
    mkBolt(baseGroup, x - 0.27, 0.28, 0.42, 'y', 0.9);
    mkBolt(baseGroup, x + 0.27, 0.28, 0.42, 'y', 0.9);
    mkBolt(baseGroup, x - 0.27, 0.28, -0.42, 'y', 0.9);
    mkBolt(baseGroup, x + 0.27, 0.28, -0.42, 'y', 0.9);
  }

  /* --------------------------------------------------------------------------
     Albero motore: tre manovelle a 120°, contrappesi, perni, volano
     -------------------------------------------------------------------------- */
  const crankGroup = new THREE.Group();
  crankGroup.position.y = D.axisY;
  scene.add(crankGroup);

  // perni di banco e tratti terminali
  for (const x of mainX) {
    mkCyl(crankGroup, 0.24, 0.24, 0.60, M.steelBright, x, 0, 0, Math.PI / 2, 0, 0, 32, false, 0, Math.PI * 2, 'Albero motore');
    mkTorus(crankGroup, 0.245, 0.022, M.steelDark, x + 0.31, 0, 0, 'x', 10, 30, 'Albero motore');
    mkTorus(crankGroup, 0.245, 0.022, M.steelDark, x - 0.31, 0, 0, 'x', 10, 30, 'Albero motore');
  }
  // albero terminale lato volano e lato turbo
  mkCyl(crankGroup, 0.23, 0.23, 0.85, M.steelBright, -3.40, 0, 0, Math.PI / 2, 0, 0, 28, false, 0, Math.PI * 2, 'Albero motore');
  mkCyl(crankGroup, 0.22, 0.22, 0.88, M.steelBright, -4.06, 0, 0, Math.PI / 2, 0, 0, 28, false, 0, Math.PI * 2, 'Albero motore');
  mkCyl(crankGroup, 0.19, 0.19, 0.85, M.steelBright, 4.20, 0, 0, Math.PI / 2, 0, 0, 28, false, 0, Math.PI * 2, 'Albero motore');

  const throws = [];
  for (let i = 0; i < 3; i++) {
    const tg = new THREE.Group();
    tg.position.x = D.cylX[i];
    tg.rotation.x = deg2rad(D.phaseDeg[i]);
    crankGroup.add(tg);
    throws.push(tg);

    // perno di biella
    mkCyl(tg, 0.16, 0.16, 0.54, M.steelBright, 0, D.r, 0, Math.PI / 2, 0, 0, 28, false, 0, Math.PI * 2, 'Perno di biella');
    mkTorus(tg, 0.163, 0.016, M.steelDark, 0.25, D.r, 0, 'x', 8, 26, 'Perno di biella');
    mkTorus(tg, 0.163, 0.016, M.steelDark, -0.25, D.r, 0, 'x', 8, 26, 'Perno di biella');
    // due bracci di manovella
    for (const sx of [-1, 1]) {
      const web = mkBox(tg, 0.17, D.r + 0.17, 0.42, M.steelDark, sx * 0.31, D.r / 2, 0, 0, 0, 0, 'Manovella');
      edges(web, 0x07141b, 0.30);
      mkBox(tg, 0.10, D.r * 0.62, 0.20, M.steel, sx * 0.40, D.r * 0.50, 0, 0, 0, 0, 'Manovella');
    }
    // contrappesi opposti al perno (angolo π nel sistema locale del throw)
    for (const sx of [-1, 1]) {
      const geo = counterweightGeometry(0.84, 0.28, Math.PI, deg2rad(62), 0.16);
      const cw = new THREE.Mesh(geo, M.castGrey);
      cw.position.set(sx * 0.40, 0, 0);
      cw.rotation.y = -Math.PI / 2;
      cw.castShadow = true; cw.receiveShadow = true;
      cw.userData.component = 'Contrappeso';
      tg.add(cw);
      // foro di alleggerimento stilizzato sul contrappeso
      mkCyl(tg, 0.10, 0.10, 0.025, M.steelDark, sx * 0.47, -D.r * 0.58, 0, 0, 0, 0, 20, false, 0, Math.PI * 2, 'Contrappeso');
    }
    // fascia di bronzo sul perno (bronzina)
    mkTorus(tg, 0.175, 0.014, M.bronze, 0, D.r, 0, 'x', 12, 32, 'Perno di biella');
  }

  // volano
  const flywheel = new THREE.Group();
  flywheel.position.set(-4.58, 0, 0);
  crankGroup.add(flywheel);
  mkCyl(flywheel, 1.03, 1.03, 0.27, M.steelDark, 0, 0, 0, Math.PI / 2, 0, 0, 64, false, 0, Math.PI * 2, 'Volano');
  mkTorus(flywheel, 0.92, 0.11, M.steel, 0, 0, 0, 'x', 16, 64, 'Volano');
  mkCyl(flywheel, 0.31, 0.31, 0.50, M.bronze, 0, 0, 0, Math.PI / 2, 0, 0, 40, false, 0, Math.PI * 2, 'Volano');
  mkCyl(flywheel, 0.22, 0.22, 0.62, M.steelBright, 0, 0, 0, Math.PI / 2, 0, 0, 40, false, 0, Math.PI * 2, 'Volano');
  for (let k = 0; k < 36; k++) {
    const a = k * Math.PI * 2 / 36;
    const tooth = mkBox(flywheel, 0.28, 0.10, 0.08, M.steelDark, 0, 0, 0, 0, 0, 0, 'Volano');
    tooth.position.set(0, Math.cos(a) * 1.10, Math.sin(a) * 1.10);
    tooth.rotation.x = a;
  }
  for (let k = 0; k < 6; k++) {
    const a = k * Math.PI / 3;
    mkBox(flywheel, 0.33, 0.10, 0.30, M.framePaint, 0, Math.cos(a) * 0.62, Math.sin(a) * 0.62, a, 0, 0, 'Volano');
  }
  boltRingX(flywheel, 0.16, 0, 0, 0.25, 6, 0, 0.8);

  /* --------------------------------------------------------------------------
     Struttura di ogni cilindro e parti mobili
     -------------------------------------------------------------------------- */
  const cylData = [];
  const pickables = [];
  const selectionBox = new THREE.BoxHelper(new THREE.Object3D(), 0x7dd3fc);
  selectionBox.visible = false;
  scene.add(selectionBox);

  const valveLiftMax = 0.12;

  function valveLiftAt(a) {
    const s = 100, f = 115, h = 230, e = 245;
    if (a < s || a > e) return 0;
    if (a < f) return (a - s) / (f - s);
    if (a > h) return (e - a) / (e - h);
    return 1;
  }
  function portOpenAt(pistonTop) {
    return clamp((D.portTop - pistonTop) / (D.portTop - D.portBottom), 0, 1);
  }
  function phaseAt(a, portOpen) {
    if (a < 21 || a > 348) return 'combustion';
    if (portOpen > 0.12) return 'scavenging';
    if (a < 100) return 'expansion';
    if (a < 245) return 'exhaust';
    return 'compression';
  }
  function pressureAt(a) {
    if (a > 348) return 50 + 70 * ((a - 348) / 12);
    if (a < 18) return 140 * Math.exp(-a / 28) + 12;
    if (a < 95) return 10 + 34 * Math.exp(-(a - 18) / 22);
    if (a < 145) return 10 + 18 * Math.exp(-(a - 95) / 20);
    if (a < 225) return 2.4 + 2.2 * (1 - (a - 145) / 80);
    return 2.4 + 56 * Math.pow((a - 225) / 123, 1.65);
  }
  function volumeAtAngle(a) {
    const rad = deg2rad(mod360(a));
    const zc = D.r * Math.sin(rad);
    const y = D.axisY + D.r * Math.cos(rad) + Math.sqrt(D.conRodL * D.conRodL - zc * zc);
    const s = clamp(D.crossTDC - y, 0, D.stroke);
    return D.clearanceFrac + (1 - D.clearanceFrac) * (s / D.stroke);
  }

  // curva p–V precalcolata per il diagramma qualitativo
  const PV_SAMPLES = [];
  for (let a = 0; a <= 360; a += 1.5) {
    const pTop = D.pistonTopTDC - (volumeAtAngle(a) - D.clearanceFrac) / (1 - D.clearanceFrac) * D.stroke;
    const po = portOpenAt(pTop);
    PV_SAMPLES.push({ a, v: volumeAtAngle(a), p: pressureAt(a), phase: phaseAt(a, po) });
  }

  for (let i = 0; i < 3; i++) {
    const cx = D.cylX[i];
    const root = new THREE.Group();
    root.position.set(cx, 0, 0);
    root.userData.cylIndex = i;
    scene.add(root);

    /* ---- struttura portante e guide ---- */
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = mkBox(root, 0.18, 4.46, 0.18, M.framePaint, sx * 1.00, 2.38, sz * 1.05, 0, 0, 0, 'Struttura portante');
      edges(leg, 0x06131a, 0.28);
      mkBox(root, 0.24, 0.20, 0.24, M.castGrey, sx * 1.00, 0.24, sz * 1.05, 0, 0, 0, 'Struttura portante');
      mkBolt(root, sx * 1.00, 0.19, sz * 1.05, 'y', 0.9);
    }
    mkBox(root, 2.25, 0.16, 0.18, M.framePaint, 0, 4.58, 1.05, 0, 0, 0, 'Struttura portante');
    mkBox(root, 2.25, 0.16, 0.18, M.framePaint, 0, 4.58, -1.05, 0, 0, 0, 'Struttura portante');
    mkBox(root, 0.18, 0.16, 2.12, M.framePaint, 1.00, 4.58, 0, 0, 0, 0, 'Struttura portante');
    mkBox(root, 0.18, 0.16, 2.12, M.framePaint, -1.00, 4.58, 0, 0, 0, 0, 'Struttura portante');
    mkBox(root, 1.90, 0.13, 0.14, M.framePaint, 0, 3.10, 1.05, 0, 0, 0, 'Struttura portante');
    mkBox(root, 1.90, 0.13, 0.14, M.framePaint, 0, 3.10, -1.05, 0, 0, 0, 'Struttura portante');
    mkBox(root, 0.14, 1.90, 0.14, M.castGrey, 0.82, 2.10, 1.05, 0, 0, 0, 'Struttura portante');
    mkBox(root, 0.14, 1.90, 0.14, M.castGrey, -0.82, 2.10, 1.05, 0, 0, 0, 'Struttura portante');

    // supporto del cilindro e castello del premistoppa
    mkTorus(root, 0.625, 0.115, M.castGrey, 0, 4.70, 0, 'y', 14, 48, 'Supporto cilindro');
    boltRingY(root, 0, 4.74, 0, 0.66, 8, 0.8);
    mkTorus(root, 0.14, 0.060, M.bronze, 0, 4.68, 0, 'y', 12, 32, 'Supporto cilindro');
    mkTorus(root, 0.21, 0.065, M.castGrey, 0, 4.62, 0, 'y', 12, 32, 'Supporto cilindro');
    boltRingY(root, 0, 4.62, 0, 0.28, 4, 0.55);

    // guide di scorrimento della testa a croce
    for (const sz of [-1, 1]) {
      const rail = mkBox(root, 0.94, 2.16, 0.085, M.guideSteel, 0, 3.31, sz * 0.43, 0, 0, 0, 'Guide');
      edges(rail, 0x07141b, 0.30);
      mkBox(root, 0.06, 1.40, 0.025, M.rubber, 0, 3.30, sz * 0.475, 0, 0, 0, 'Guide');
      mkBolt(root, -0.33, 4.20, sz * 0.49, 'z', 0.62);
      mkBolt(root, 0.33, 4.20, sz * 0.49, 'z', 0.62);
      mkBolt(root, -0.33, 2.48, sz * 0.49, 'z', 0.62);
      mkBolt(root, 0.33, 2.48, sz * 0.49, 'z', 0.62);
    }
    mkBox(root, 0.22, 2.05, 0.12, M.framePaint, 0.58, 3.40, 0.43, 0, 0, 0, 'Guide');
    mkBox(root, 0.22, 2.05, 0.12, M.framePaint, -0.58, 3.40, 0.43, 0, 0, 0, 'Guide');

    /* ---- camicia, luci di lavaggio, finestra di osservazione ---- */
    const linerGroup = new THREE.Group();
    root.add(linerGroup);

    // fascia inferiore
    mkCyl(linerGroup, 0.50, 0.50, D.portBottom - D.linerBottom, M.linerOuter, 0, (D.portBottom + D.linerBottom) / 2, 0, 0, 0, 0, 48, true, 0, Math.PI * 2, 'Camicia');
    mkCyl(linerGroup, 0.45, 0.45, D.portBottom - D.linerBottom, M.linerInner, 0, (D.portBottom + D.linerBottom) / 2, 0, 0, 0, 0, 48, true, 0, Math.PI * 2, 'Camicia');
    mkTorus(linerGroup, 0.50, 0.028, M.steelDark, 0, D.linerBottom, 0, 'y', 14, 48, 'Camicia');
    mkTorus(linerGroup, 0.50, 0.028, M.steelDark, 0, D.portBottom, 0, 'y', 14, 48, 'Camicia');

    // fascia delle luci: 16 segmenti di parete, finestre aperte fra i segmenti
    const ports = 16;
    const step = Math.PI * 2 / ports;
    const wall = step * 0.79;
    const gap = step - wall;
    for (let k = 0; k < ports; k++) {
      const ts = k * step + gap / 2;
      mkCyl(linerGroup, 0.50, 0.50, D.portTop - D.portBottom, M.linerOuter, 0, (D.portTop + D.portBottom) / 2, 0, 0, 0, 0, 5, true, ts, wall, 'Luci di lavaggio');
      mkCyl(linerGroup, 0.45, 0.45, D.portTop - D.portBottom, M.linerInner, 0, (D.portTop + D.portBottom) / 2, 0, 0, 0, 0, 5, true, ts, wall, 'Luci di lavaggio');
    }
    mkTorus(linerGroup, 0.50, 0.028, M.steelDark, 0, D.portTop, 0, 'y', 14, 48, 'Camicia');

    // fascia superiore con apertura frontale per la finestra di osservazione
    mkCyl(linerGroup, 0.50, 0.50, 0.05, M.linerOuter, 0, 5.875, 0, 0, 0, 0, 48, true, 0, Math.PI * 2, 'Camicia');
    mkCyl(linerGroup, 0.45, 0.45, 0.05, M.linerInner, 0, 5.875, 0, 0, 0, 0, 48, true, 0, Math.PI * 2, 'Camicia');
    const winBottom = 5.90, winTop = 7.12;
    const gapDeg = 48;
    const startDeg = gapDeg / 2; // parete da +24° a +336°, apertura centrata su +Z
    mkCyl(linerGroup, 0.50, 0.50, winTop - winBottom, M.linerOuter, 0, (winBottom + winTop) / 2, 0, 0, 0, 0, 32, true, deg2rad(startDeg), deg2rad(360 - gapDeg), 'Camicia');
    mkCyl(linerGroup, 0.45, 0.45, winTop - winBottom, M.linerInner, 0, (winBottom + winTop) / 2, 0, 0, 0, 0, 32, true, deg2rad(startDeg), deg2rad(360 - gapDeg), 'Camicia');
    mkCyl(linerGroup, 0.485, 0.485, winTop - winBottom, M.glass, 0, (winBottom + winTop) / 2, 0, 0, 0, 0, 12, true, deg2rad(360 - gapDeg / 2), deg2rad(gapDeg), 'Finestra di osservazione');
    mkTorus(linerGroup, 0.50, 0.032, M.steelDark, 0, winBottom, 0, 'y', 12, 48, 'Camicia');
    mkTorus(linerGroup, 0.50, 0.032, M.steelDark, 0, winTop, 0, 'y', 12, 48, 'Camicia');
    // telaio in bronzo della finestra
    for (const ang of [-gapDeg / 2, gapDeg / 2]) {
      const px = Math.sin(deg2rad(ang)) * 0.51;
      const pz = Math.cos(deg2rad(ang)) * 0.51;
      mkBox(linerGroup, 0.045, winTop - winBottom + 0.06, 0.13, M.bronze, px, (winBottom + winTop) / 2, pz, 0, -deg2rad(ang), 0, 'Telaio finestra');
      for (const yy of [6.08, 6.48, 6.88]) mkBolt(linerGroup, px * 1.05, yy, pz * 1.05, 'z', 0.55);
    }
    mkTorus(linerGroup, 0.50, 0.034, M.bronze, 0, winBottom, 0, 'y', 10, 48, 'Telaio finestra');
    mkTorus(linerGroup, 0.50, 0.034, M.bronze, 0, winTop, 0, 'y', 10, 48, 'Telaio finestra');

    // fascia superiore corta
    mkCyl(linerGroup, 0.50, 0.50, D.linerTop - winTop, M.linerOuter, 0, (D.linerTop + winTop) / 2, 0, 0, 0, 0, 48, true, 0, Math.PI * 2, 'Camicia');
    mkCyl(linerGroup, 0.45, 0.45, D.linerTop - winTop, M.linerInner, 0, (D.linerTop + winTop) / 2, 0, 0, 0, 0, 48, true, 0, Math.PI * 2, 'Camicia');
    mkTorus(linerGroup, 0.55, 0.04, M.bronze, 0, 5.86, 0, 'y', 10, 48, 'Camicia');

    /* ---- testata: valvola centrale di scarico, iniettori, condotti ---- */
    const headGroup = new THREE.Group();
    root.add(headGroup);
    mkCyl(headGroup, 0.65, 0.65, 0.10, M.headCast, 0, 7.22, 0, 0, 0, 0, 48, false, 0, Math.PI * 2, 'Testata');
    mkCyl(headGroup, 0.60, 0.60, 0.44, M.headCast, 0, 7.49, 0, 0, 0, 0, 48, false, 0, Math.PI * 2, 'Testata');
    mkCyl(headGroup, 0.46, 0.56, 0.16, M.headCast, 0, 7.80, 0, 0, 0, 0, 40, false, 0, Math.PI * 2, 'Testata');
    boltRingY(headGroup, 0, 7.28, 0, 0.565, 10, 0.95);
    // nervature radiali della testata
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2;
      mkBox(headGroup, 0.14, 0.16, 0.78, M.headCast, Math.sin(a) * 0.33, 7.78, Math.cos(a) * 0.33, 0, a, 0, 'Testata');
    }
    // boss della valvola
    mkCyl(headGroup, 0.18, 0.19, 0.32, M.headCast, 0, 7.92, 0, 0, 0, 0, 32, true, 0, Math.PI * 2, 'Testata');
    mkTorus(headGroup, 0.19, 0.035, M.bronze, 0, 8.08, 0, 'y', 10, 30, 'Testata');

    const valve = new THREE.Group();
    valve.position.set(0, 7.13, 0);
    headGroup.add(valve);
    mkCyl(valve, 0.285, 0.285, 0.055, M.valve, 0, 0, 0, 0, 0, 0, 40, false, 0, Math.PI * 2, 'Valvola di scarico');
    mkCyl(valve, 0.12, 0.16, 0.10, M.valve, 0, 0.075, 0, 0, 0, 0, 28, false, 0, Math.PI * 2, 'Valvola di scarico');
    mkCyl(valve, 0.055, 0.055, 0.72, M.steelBright, 0, 0.46, 0, 0, 0, 0, 24, false, 0, Math.PI * 2, 'Valvola di scarico');
    mkCyl(valve, 0.075, 0.075, 0.10, M.bronze, 0, -0.05, 0, 0, 0, 0, 20, false, 0, Math.PI * 2, 'Valvola di scarico');
    mkTorus(valve, 0.08, 0.025, M.bronze, 0, 0.84, 0, 'y', 8, 24, 'Valvola di scarico');

    // iniettori (uno frontale per cilindro, 3 per testata)
    for (let k = 0; k < 3; k++) {
      const a = deg2rad(k * 120);
      const r = 0.40;
      const ix = Math.sin(a) * r, iz = Math.cos(a) * r;
      mkCyl(headGroup, 0.065, 0.065, 0.62, M.bronze, ix, 7.48, iz, 0, 0, 0, 24, false, 0, Math.PI * 2, 'Iniettore');
      mkCyl(headGroup, 0.095, 0.095, 0.12, M.bronzeBright, ix, 7.75, iz, 0, 0, 0, 24, false, 0, Math.PI * 2, 'Iniettore');
      mkCyl(headGroup, 0.035, 0.045, 0.12, M.steelBright, ix, 7.21, iz, 0, 0, 0, 18, false, 0, Math.PI * 2, 'Iniettore');
      mkCyl(headGroup, 0.022, 0.022, 0.15, M.steelBright, ix * 1.04, 7.17, iz * 1.04, 0, 0, 0, 12, false, 0, Math.PI * 2, 'Iniettore');
    }
    mkTorus(headGroup, 0.42, 0.027, M.copper, 0, 7.84, 0, 'y', 8, 40, 'Raccordo carburante');

    // condotto di scarico dalla valvola centrale al collettore
    tube(headGroup, [[0, 7.94, 0], [0, 7.90, -0.26], [0, 7.55, -0.70], [0, 7.05, -1.02]], 0.115, M.pipeDark, 'Collettore di scarico', 9, 28);
    mkTorus(headGroup, 0.160, 0.040, M.bronze, 0, 7.53, -0.72, 'x', 10, 28, 'Collettore di scarico');

    // condotto di lavaggio verso il collettore laterale
    tube(root, [[0, 5.70, 0.50], [0, 5.71, 0.88], [0, 5.70, 1.30]], 0.105, M.pipeDark, 'Collettore di lavaggio', 9, 24);
    mkTorus(root, 0.145, 0.035, M.bronze, 0, 5.70, 0.89, 'z', 10, 28, 'Collettore di lavaggio');

    /* ---- gruppi mobili ---- */
    const conRod = new THREE.Group();
    root.add(conRod);
    // asta con anima a I stilizzata
    mkCyl(conRod, 0.095, 0.105, D.conRodL - 0.38, M.steel, 0, 0, 0, 0, 0, 0, 20, false, 0, Math.PI * 2, 'Biella');
    mkBox(conRod, 0.19, D.conRodL - 0.56, 0.055, M.steel, 0, 0, 0, 0, 0, 0, 'Biella');
    mkBox(conRod, 0.075, D.conRodL - 0.76, 0.17, M.steelDark, 0, 0, 0, 0, 0, 0, 'Biella');
    mkTorus(conRod, 0.248, 0.060, M.bronze, 0, -D.conRodL / 2, 0, 'x', 14, 40, 'Biella');
    mkTorus(conRod, 0.190, 0.040, M.bronze, 0, D.conRodL / 2, 0, 'x', 12, 34, 'Biella');
    mkCyl(conRod, 0.14, 0.14, 0.28, M.steelBright, 0, D.conRodL / 2, 0, Math.PI / 2, 0, 0, 22, false, 0, Math.PI * 2, 'Biella');
    mkCyl(conRod, 0.12, 0.12, 0.16, M.steelDark, 0, D.conRodL / 2, 0, Math.PI / 2, 0, 0, 22, false, 0, Math.PI * 2, 'Biella');

    const crossGroup = new THREE.Group();
    root.add(crossGroup);
    mkBox(crossGroup, 0.42, 0.54, 0.40, M.steelDark, 0, 0, 0, 0, 0, 0, 'Testa a croce');
    mkCyl(crossGroup, 0.145, 0.145, 0.58, M.steelBright, 0, 0, 0, Math.PI / 2, 0, 0, 26, false, 0, Math.PI * 2, 'Testa a croce');
    mkTorus(crossGroup, 0.19, 0.045, M.bronze, 0, 0, 0, 'x', 12, 34, 'Testa a croce');
    for (const sz of [-1, 1]) {
      mkBox(crossGroup, 0.54, 0.64, 0.10, M.bronze, 0, 0, sz * 0.25, 0, 0, 0, 'Pattino');
      mkBox(crossGroup, 0.44, 0.50, 0.018, M.bronzeBright, 0, 0, sz * 0.304, 0, 0, 0, 'Pattino');
    }
    mkBox(crossGroup, 0.20, 0.30, 0.44, M.steel, 0, 0.17, 0, 0, 0, 0, 'Testa a croce');
    mkBolt(crossGroup, 0, 0.28, 0.22, 'z', 0.55);
    mkBolt(crossGroup, 0, 0.28, -0.22, 'z', 0.55);

    const rodGroup = new THREE.Group();
    root.add(rodGroup);
    mkCyl(rodGroup, 0.075, 0.075, D.pistonRodL, M.steelBright, 0, 0, 0, 0, 0, 0, 24, false, 0, Math.PI * 2, 'Asta dello stantuffo');
    mkTorus(rodGroup, 0.110, 0.030, M.bronze, 0, -D.pistonRodL / 2 + 0.05, 0, 'y', 8, 24, 'Asta dello stantuffo');
    mkTorus(rodGroup, 0.110, 0.030, M.bronze, 0, D.pistonRodL / 2 - 0.05, 0, 'y', 8, 24, 'Asta dello stantuffo');

    const pistonGroup = new THREE.Group();
    root.add(pistonGroup);
    mkCyl(pistonGroup, 0.44, 0.44, D.pistonH, M.steelDark, 0, 0, 0, 0, 0, 0, 48, false, 0, Math.PI * 2, 'Pistone');
    mkCyl(pistonGroup, 0.445, 0.445, 0.065, M.steelBright, 0, D.pistonH / 2 - 0.045, 0, 0, 0, 0, 48, false, 0, Math.PI * 2, 'Pistone');
    mkCyl(pistonGroup, 0.245, 0.245, 0.035, M.castGrey, 0, D.pistonH / 2 - 0.015, 0, 0, 0, 0, 40, false, 0, Math.PI * 2, 'Pistone');
    mkTorus(pistonGroup, 0.430, 0.016, M.rubber, 0, D.pistonH / 2 - 0.12, 0, 'y', 8, 48, 'Pistone');
    mkTorus(pistonGroup, 0.430, 0.016, M.rubber, 0, D.pistonH / 2 - 0.19, 0, 'y', 8, 48, 'Pistone');
    mkTorus(pistonGroup, 0.430, 0.016, M.rubber, 0, D.pistonH / 2 - 0.26, 0, 'y', 8, 48, 'Pistone');
    mkBox(pistonGroup, 0.36, 0.20, 0.10, M.steel, 0, -D.pistonH / 2 + 0.18, 0, 0, 0, 0, 'Pistone');
    mkBolt(pistonGroup, 0, -D.pistonH / 2 + 0.15, 0.12, 'z', 0.55);

    // volume gassoso e particelle
    const gasMat = new THREE.MeshStandardMaterial({ color: PHASE.compression.color, emissive: PHASE.compression.color, emissiveIntensity: 0.9, transparent: true, opacity: PHASE.compression.opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, roughness: 1.0, metalness: 0.0 });
    ALL_MATS.push(gasMat);
    const gas = new THREE.Mesh(new THREE.CylinderGeometry(0.415, 0.415, 1, 32, 1, true), gasMat);
    gas.castShadow = false; gas.receiveShadow = false;
    root.add(gas);

    const pcount = 78;
    const pgeo = new THREE.BufferGeometry();
    const ppos = new Float32Array(pcount * 3);
    pgeo.setAttribute('position', new THREE.BufferAttribute(ppos, 3));
    const seeds = [];
    for (let k = 0; k < pcount; k++) seeds.push((k * 0.61803398875 + 0.13) % 1);
    const pmat = new THREE.PointsMaterial({ color: PHASE.compression.color, size: 0.055, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    const particles = new THREE.Points(pgeo, pmat);
    particles.frustumCulled = false;
    root.add(particles);

    cylData.push({
      cx, root, headGroup, linerGroup, conRod, crossGroup, rodGroup, pistonGroup, gas, gasMat, particles, seeds, valve, portOpen: 0, valveLift: 0, alpha: 0
    });
  }

  /* --------------------------------------------------------------------------
     Collettori, turbocompressore, tubazioni
     -------------------------------------------------------------------------- */
  const exhaustManifold = new THREE.Group();
  scene.add(exhaustManifold);
  mkCyl(exhaustManifold, 0.22, 0.22, 7.0, M.pipeDark, 0.45, 7.05, -1.02, Math.PI / 2, 0, 0, 40, false, 0, Math.PI * 2, 'Collettore di scarico');
  for (const x of [-2.9, -0.9, 0.9, 2.9]) {
    mkTorus(exhaustManifold, 0.275, 0.055, M.bronze, x, 7.05, -1.02, 'x', 12, 36, 'Collettore di scarico');
    boltRingX(exhaustManifold, x + 0.35, 7.05, -1.02, 0.31, 8, 0, 0.75);
  }
  mkTorus(exhaustManifold, 0.275, 0.055, M.bronze, 3.95, 7.05, -1.02, 'x', 12, 36, 'Collettore di scarico');
  mkTorus(exhaustManifold, 0.275, 0.055, M.bronze, -3.05, 7.05, -1.02, 'x', 12, 36, 'Collettore di scarico');
  // tubazioni di compensazione / supporti
  for (const x of [-2.4, 0, 2.4]) {
    mkBox(exhaustManifold, 0.20, 0.55, 0.12, M.framePaint, x, 6.68, -1.02, 0, 0, 0, 'Collettore di scarico');
    mkBolt(exhaustManifold, x, 6.95, -0.86, 'z', 0.8);
  }

  const scavManifold = new THREE.Group();
  scene.add(scavManifold);
  mkCyl(scavManifold, 0.18, 0.18, 7.1, M.pipeDark, 0.15, 5.70, 1.34, Math.PI / 2, 0, 0, 36, false, 0, Math.PI * 2, 'Collettore di lavaggio');
  for (const x of [-2.9, -0.9, 0.9, 2.9]) {
    mkTorus(scavManifold, 0.225, 0.045, M.bronze, x, 5.70, 1.34, 'x', 12, 34, 'Collettore di lavaggio');
    boltRingX(scavManifold, x + 0.33, 5.70, 1.34, 0.26, 7, 0, 0.72);
  }
  mkTorus(scavManifold, 0.225, 0.045, M.bronze, 3.58, 5.70, 1.34, 'x', 12, 34, 'Collettore di lavaggio');
  mkBox(scavManifold, 7.0, 0.10, 0.10, M.framePaint, 0.15, 5.15, 1.34, 0, 0, 0, 'Collettore di lavaggio');
  for (const x of [-2.4, 0, 2.4]) {
    mkBox(scavManifold, 0.15, 1.0, 0.12, M.framePaint, x, 5.30, 1.34, 0, 0, 0, 'Collettore di lavaggio');
    mkBolt(scavManifold, x - 0.22, 5.62, 1.34, 'z', 0.75);
    mkBolt(scavManifold, x + 0.22, 5.62, 1.34, 'z', 0.75);
  }

  // turbocompressore (scrolli, giranti, albero, condotti)
  const turbo = new THREE.Group();
  turbo.position.set(4.30, 6.72, -1.12);
  scene.add(turbo);
  mkTorus(turbo, 0.38, 0.15, M.turboCast, -0.27, 0, 0, 'x', 16, 48, 'Turbocompressore');
  mkTorus(turbo, 0.36, 0.15, M.steel, 0.27, 0, 0, 'x', 16, 48, 'Turbocompressore');
  mkCyl(turbo, 0.23, 0.23, 0.38, M.steelDark, -0.27, 0, 0, Math.PI / 2, 0, 0, 32, false, 0, Math.PI * 2, 'Turbocompressore');
  mkCyl(turbo, 0.23, 0.23, 0.38, M.steelDark, 0.27, 0, 0, Math.PI / 2, 0, 0, 32, false, 0, Math.PI * 2, 'Turbocompressore');
  mkCyl(turbo, 0.13, 0.13, 0.60, M.steelBright, 0, 0, 0, Math.PI / 2, 0, 0, 28, false, 0, Math.PI * 2, 'Turbocompressore');
  mkCyl(turbo, 0.065, 0.065, 0.95, M.steelBright, 0, 0, 0, Math.PI / 2, 0, 0, 20, false, 0, Math.PI * 2, 'Turbocompressore');
  boltRingX(turbo, -0.55, 0, 0, 0.35, 10, 0, 0.78);
  boltRingX(turbo, 0.55, 0, 0, 0.33, 9, 0, 0.78);
  // girante rotor
  const rotor = new THREE.Group();
  turbo.add(rotor);
  mkCyl(rotor, 0.22, 0.22, 0.12, M.steelDark, -0.27, 0, 0, Math.PI / 2, 0, 0, 40, false, 0, Math.PI * 2, 'Turbocompressore');
  mkCyl(rotor, 0.22, 0.22, 0.12, M.steelBright, 0.27, 0, 0, Math.PI / 2, 0, 0, 40, false, 0, Math.PI * 2, 'Turbocompressore');
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI * 2 / 12;
    mkBox(rotor, 0.10, 0.045, 0.25, M.steelBright, 0.27, 0, 0, a, 0, 0, 'Turbocompressore').position.set(0.27, Math.cos(a) * 0.18, Math.sin(a) * 0.18);
    mkBox(rotor, 0.10, 0.045, 0.23, M.steelDark, -0.27, 0, 0, a, 0, 0, 'Turbocompressore').position.set(-0.27, Math.cos(a) * 0.17, Math.sin(a) * 0.17);
  }
  // condotto di ingresso aria compressore
  tube(turbo, [[0.52, 0.26, 0], [0.78, 0.38, 0], [0.86, 0.62, 0.10]], 0.125, M.steelDark, 'Turbocompressore', 9, 22);
  mkTorus(turbo, 0.160, 0.035, M.bronze, 0.52, 0.26, 0, 'x', 10, 28, 'Turbocompressore');
  // condotto di scarico verso alta quota
  tube(turbo, [[-0.50, 0.32, 0], [-0.55, 0.62, 0.05], [-0.55, 1.05, 0.15]], 0.115, M.pipeDark, 'Turbocompressore', 9, 22);
  mkTorus(turbo, 0.150, 0.035, M.bronze, -0.55, 0.34, 0, 'x', 10, 28, 'Turbocompressore');
  // condotto di aria al collettore di lavaggio (coordinate locali al turbo)
  tube(turbo, [[0.85, 0.62, 0.10], [0.58, -0.42, 0.92], [-0.64, -1.00, 2.46]], 0.105, M.steelDark, 'Collettore di lavaggio', 8, 40);
  mkTorus(scene, 0.140, 0.035, M.bronze, 3.66, 5.72, 1.34, 'x', 10, 28, 'Collettore di lavaggio');

  // supporto e base del turbo
  mkBox(scene, 1.2, 0.20, 0.46, M.framePaint, 4.30, 6.30, -1.12, 0, 0, 0, 'Struttura portante');
  mkBox(scene, 0.54, 0.20, 0.50, M.framePaint, 4.30, 6.20, -1.12, 0, 0, 0, 'Struttura portante');
  mkBolt(scene, 4.02, 6.32, -1.12, 'y', 0.8);
  mkBolt(scene, 4.58, 6.32, -1.12, 'y', 0.8);
  mkBox(scene, 0.20, 0.70, 0.20, M.framePaint, 4.30, 6.62, -1.12, 0, 0, 0, 'Struttura portante');

  /* --------------------------------------------------------------------------
     Etichette per raccolta selezione
     -------------------------------------------------------------------------- */
  scene.traverse((o) => {
    if (o.isMesh && o.userData.component && !o.userData.noPick) pickables.push(o);
  });

  /* --------------------------------------------------------------------------
     Stato, telemetria, diagramma p–V
     -------------------------------------------------------------------------- */
  const state = {
    thetaDeg: 0,
    running: true,
    rpm: 12,
    slow: false,
    manual: false,
    mode: 'full',
    transparent: false,
    explodeGoal: 0,
    explodeT: 0,
    isolate: -1,
    graphCyl: 0,
    selectedName: null
  };
  let prevTime = performance.now();
  let elapsed = 0;

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  function applyClip(on) {
    for (const m of ALL_MATS) {
      m.clippingPlanes = on ? [clipPlane] : [];
      m.clipShadows = on;
      m.needsUpdate = true;
    }
  }
  function setTransparent(on) {
    state.transparent = on;
    for (const m of HOUSING) {
      m.transparent = on;
      m.opacity = on ? 0.19 : 1.0;
      m.depthWrite = !on;
      m.needsUpdate = true;
    }
  }
  function setIsolate(idx) {
    state.isolate = idx;
    for (let i = 0; i < 3; i++) {
      cylData[i].root.visible = idx < 0 || idx === i;
    }
    state.graphCyl = idx >= 0 ? idx : 0;
    selectionBox.visible = false;
    document.querySelectorAll('#isolateSeg .btn').forEach((b) => b.classList.toggle('active', Number(b.dataset.cyl) === idx));
    $('pvCyl').textContent = 'Cilindro ' + (state.graphCyl + 1);
  }
  function setMode(mode) {
    state.mode = mode;
    const clip = mode === 'section';
    const transparent = mode === 'transparent';
    const explode = mode === 'exploded';
    applyClip(clip);
    setTransparent(transparent);
    state.explodeGoal = explode ? 1 : 0;
    if (mode === 'section') {
      cam.target.set(0.90, 4.10, 0);
      cam.theta = 0.0; cam.phi = 1.36; cam.radius = 14.8;
    } else if (mode === 'exploded') {
      cam.target.set(1.10, 5.25, 0);
      cam.theta = 0.60; cam.phi = 1.02; cam.radius = 25.0;
    } else {
      cam.target.set(1.35, 4.05, 0);
      cam.theta = 0.58; cam.phi = 1.04; cam.radius = 18.0;
    }
    updateCamera();
    document.querySelectorAll('.view-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === mode));
  }

  function updateReadouts(alpha, yCross) {
    const posMM = clamp(D.crossTDC - yCross, 0, D.stroke) * 1000;
    const vSigned = -((D.r * Math.sin(deg2rad(alpha))) + (D.r * D.r * Math.sin(deg2rad(alpha)) * Math.cos(deg2rad(alpha))) / Math.sqrt(D.conRodL * D.conRodL - (D.r * Math.sin(deg2rad(alpha))) * (D.r * Math.sin(deg2rad(alpha))))) * (state.rpm * 2 * Math.PI / 60) * (state.slow ? 0.08 : 1);
    $('readAngle').textContent = state.thetaDeg.toFixed(1);
    $('readAlpha').textContent = alpha.toFixed(1);
    $('readPos').textContent = Math.round(posMM);
    $('readVel').textContent = Math.abs(vSigned).toFixed(2);
    $('angleVal').textContent = state.thetaDeg.toFixed(1);
    $('angleSlider').value = state.thetaDeg.toFixed(1);
    $('rpmVal').textContent = state.rpm;
  }

  function updateKinematics() {
    const thetaRad = deg2rad(state.thetaDeg);
    crankGroup.rotation.x = thetaRad;

    for (let i = 0; i < 3; i++) {
      const d = cylData[i];
      const alpha = mod360(state.thetaDeg + D.phaseDeg[i]);
      d.alpha = alpha;
      const rad = deg2rad(alpha);
      const zc = D.r * Math.sin(rad);
      const pinY = D.axisY + D.r * Math.cos(rad);
      const crossY = pinY + Math.sqrt(D.conRodL * D.conRodL - zc * zc);

      // biella: orientamento con lunghezza rigorosamente costante
      const a = new THREE.Vector3(0, pinY, zc);
      const b = new THREE.Vector3(0, crossY, 0);
      const dir = b.clone().sub(a).normalize();
      const xAxis = new THREE.Vector3(1, 0, 0);
      const zAxis = new THREE.Vector3().crossVectors(xAxis, dir).normalize();
      const basis = new THREE.Matrix4().makeBasis(xAxis, dir, zAxis);
      d.conRod.position.copy(a).add(b).multiplyScalar(0.5);
      d.conRod.quaternion.setFromRotationMatrix(basis);

      // testa a croce e asta dello stantuffo, allineate sull'asse verticale
      d.crossGroup.position.set(0, crossY, 0);
      const pistonPinY = crossY + D.pistonRodL;
      d.rodGroup.position.set(0, crossY + D.pistonRodL / 2, 0);
      d.rodGroup.rotation.set(0, 0, 0);
      d.pistonGroup.position.set(0, pistonPinY + D.pistonH / 2, 0);
      d.pistonGroup.rotation.set(0, 0, 0);

      const pistonTop = pistonPinY + D.pistonH;
      const valveLift = valveLiftAt(alpha);
      d.valveLift = valveLift;
      d.valve.position.y = 7.13 - valveLiftMax * valveLift;
      const portOpen = portOpenAt(pistonTop);
      d.portOpen = portOpen;
      const phaseKey = phaseAt(alpha, portOpen);
      d.phase = phaseKey;
      d.pistonTop = pistonTop;
      d.crossY = crossY;

      // volume gassoso fra il cielo del pistone e la testata
      const gasH = Math.max(0.025, D.headBottom - pistonTop);
      d.gas.scale.y = gasH;
      d.gas.position.set(0, pistonTop + gasH / 2, 0);
      d.gas.visible = state.mode !== 'exploded';
      const ph = PHASE[phaseKey];
      d.gasMat.color.setHex(ph.color);
      d.gasMat.emissive.setHex(ph.color);
      d.gasMat.opacity = ph.opacity * (phaseKey === 'combustion' ? (0.72 + 0.28 * Math.sin(elapsed * 8)) : 1.0);
      d.gasMat.emissiveIntensity = phaseKey === 'combustion' ? 1.7 : (phaseKey === 'compression' ? 0.55 : 0.8);

      // particelle: combustione, scarico, lavaggio, compressione
      const arr = d.particles.geometry.attributes.position.array;
      for (let k = 0; k < d.seeds.length; k++) {
        const s = d.seeds[k];
        const t = (elapsed * (phaseKey === 'combustion' ? 1.8 : 0.85) + s * 7.31) % 1;
        let y, rad, ang;
        if (phaseKey === 'combustion') {
          const gy = Math.max(0.05, gasH);
          y = Math.min(D.headBottom - 0.04, pistonTop + gy * (0.25 + 0.55 * (1 - t)));
          rad = 0.10 + 0.28 * s;
          ang = s * 11.0 + t * 5.2;
        } else if (phaseKey === 'exhaust') {
          y = pistonTop + gasH * (0.16 + 0.72 * t);
          rad = 0.38 * (0.55 + 0.45 * s);
          ang = s * 12.0 + t * 1.3;
        } else if (phaseKey === 'scavenging') {
          y = pistonTop + gasH * (0.04 + 0.88 * t);
          rad = 0.42 * (0.35 + 0.65 * s);
          ang = s * 12.0 + t * 2.7;
        } else {
          y = pistonTop + gasH * (0.16 + 0.62 * s);
          rad = 0.34 * (0.45 + 0.55 * s);
          ang = s * 12.0 + t * 0.55;
        }
        arr[k * 3] = Math.sin(ang) * rad;
        arr[k * 3 + 1] = y;
        arr[k * 3 + 2] = Math.cos(ang) * rad;
      }
      d.particles.geometry.attributes.position.needsUpdate = true;
      d.particles.material.color.setHex(ph.color);
      d.particles.material.opacity = ph.opacity * 0.88;
      d.particles.material.size = phaseKey === 'combustion' ? 0.070 : 0.048;
      d.particles.visible = state.mode !== 'exploded';
    }

    // telemetria del cilindro selezionato o del cilindro 1
    const gi = state.isolate >= 0 ? state.isolate : 0;
    const gd = cylData[gi];
    const gy = gd.crossY;
    const gAlpha = gd.alpha;
    updateReadouts(gAlpha, gy);
    $('readValve').textContent = 'scarico ' + Math.round(gd.valveLift * 100) + '%';
    $('readPorts').textContent = 'luci ' + Math.round(gd.portOpen * 100) + '%';
    const ph = PHASE[gd.phase];
    $('phaseName').textContent = ph.name;
    $('phaseDetail').textContent = 'p ≈ ' + pressureAt(gAlpha).toFixed(0) + ' bar · V/Vmax ' + volumeAtAngle(gAlpha).toFixed(2);
    $('pvCyl').textContent = 'Cilindro ' + (gi + 1);
  }

  /* --------------------------------------------------------------------------
     Controllo camera, selezione mouse, UI
     -------------------------------------------------------------------------- */
  let drag = null;
  const canvasEl = renderer.domElement;
  canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());
  canvasEl.addEventListener('pointerdown', (e) => {
    const pan = e.button === 2 || e.button === 1 || e.shiftKey;
    drag = { x: e.clientX, y: e.clientY, moved: 0, pan, id: e.pointerId };
    try { if (canvasEl.setPointerCapture) canvasEl.setPointerCapture(e.pointerId); } catch (_) { /* pointer sintetici o non attivi */ }
  });
  canvasEl.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.pan) {
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      const scale = cam.radius * 0.0018;
      cam.target.addScaledVector(right, -dx * scale);
      cam.target.addScaledVector(up, dy * scale);
      updateCamera();
    } else {
      cam.theta -= dx * 0.0052;
      cam.phi = clamp(cam.phi - dy * 0.0052, 0.14, 1.52);
      updateCamera();
    }
  });
  canvasEl.addEventListener('pointerup', (e) => {
    if (drag && drag.moved < 6) pickAt(e.clientX, e.clientY);
    drag = null;
  });
  canvasEl.addEventListener('wheel', (e) => {
    e.preventDefault();
    cam.radius = clamp(cam.radius * Math.exp(e.deltaY * 0.0010), 4.2, 34);
    updateCamera();
  }, { passive: false });

  const raycaster = new THREE.Raycaster();
  const NOTES = {
    'Basamento': 'Trave di fondazione in ghisa verniciata: scarica a terra le forze verticali e orizzontali del motore lento.',
    'Struttura portante': 'Colonne, traverse e piedritti che collegano basamento, cuscinetti di banco e supporti del cilindro.',
    'Cuscinetto di banco': 'Supporto in bronzo sul perno di banco; il cappello è serrato da bulloni per resistere al carico alterno.',
    'Albero motore': 'Albero orizzontale con tre perni di banco e tre manovelle; ruota con legge θ(t) continua.',
    'Manovella': 'Braccio che collega il perno di banco al perno di biella; tre manovelle sono sfasate di 120°.',
    'Contrappeso': 'Massa opposta al perno di biella che compensa l’inerzia rotativa e livella il carico sui cuscinetti.',
    'Perno di biella': 'Perne cilindrico del manovellismo; il centro descrive una circonferenza di raggio r = 0,80 m.',
    'Biella': 'Asta articolata di lunghezza L = 2,10 m; unisce perno di biella e testa a croce senza mai cambiare lunghezza.',
    'Testa a croce': 'Elemento intermedio che vincola l’asta dello stantuffo alla guida verticale, separando il gas dal manovellismo.',
    'Pattino': 'Superfici di bronzo della testa a croce che scorrono sulle guide, con gioco e lubrificazione controllati.',
    'Guide': 'Guide verticali fresate che garantiscono l’allineamento dell’asta e assorbono le reazioni laterali della biella.',
    'Asta dello stantuffo': 'Asta verticale che trasmette il moto alla testa a croce e al pistone; resta sempre sull’asse del cilindro.',
    'Pistone': 'Pistone cavo con fasce elastiche e cielo bombato; il volume sopra il cielo forma la camera di combustione.',
    'Camicia': 'Cilindro con fasce di parete e luci di lavaggio; la finestra frontale è un artificio didattico di osservazione.',
    'Luci di lavaggio': 'Serie di finestre circumferenziali aperte dal pistone attorno al BDC; immettono aria fresca dal collettore.',
    'Finestra di osservazione': 'Vetro tecnico didattico inserito nella camicia per vedere pistone, gas e particelle durante il ciclo.',
    'Telaio finestra': 'Cornice in bronzo con bulloni che sostiene la finestra di osservazione della camicia.',
    'Testata': 'Testata in ghisa con condotto centrale di scarico, boss della valvola e sedi degli iniettori.',
    'Valvola di scarico': 'Valvola centrale unidirezionale: apre intorno a 100° e chiude intorno a 245°, in sincronia con l’angolo dell’albero.',
    'Iniettore': 'Tre iniettori per cilindro attorno alla valvola centrale; iniettano nella camera vicino al TDC.',
    'Raccordo carburante': 'Anello di distribuzione del carburante che alimenta gli iniettori della testata.',
    'Collettore di scarico': 'Collettore lungo il motore che raccoglie i condotti centrali di scarico e dirige i gas alla turbina.',
    'Collettore di lavaggio': 'Plenum frontale che distribuisce l’aria compressa alle luci di lavaggio dei tre cilindri.',
    'Turbocompressore': 'Gruppo turbina-compressore coassiale: la turbina recupera energia dai gas di scarico e il compressore alimenta il lavaggio.',
    'Volano': 'Volano di grande diametro che stabilizza la rotazione e accumula energia cinetica tra i cicli.',
    'Rondella': 'Rondella di bronzo sotto il dado.',
    'Bullone': 'Bullone esagonale in bronzo/acciaio per il serraggio di flange e strutture.',
    'Supporto cilindro': 'Collare di supporto e premistoppa che centra la camicia e sigilla l’asta dello stantuffo.'
  };

  function pickAt(clientX, clientY) {
    const rect = canvasEl.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera);
    const hits = raycaster.intersectObjects(pickables, false);
    if (!hits.length) return;
    let obj = hits[0].object;
    // se un componente è dentro un gruppo nascosto, evita selezione fantasma
    let vis = true;
    let p = obj;
    while (p) { if (p.visible === false) vis = false; p = p.parent; }
    if (!vis) return;
    const name = obj.userData.component;
    state.selectedName = name;
    $('selName').textContent = name || 'Componente';
    $('selDesc').textContent = NOTES[name] || 'Componente del digital twin didattico.';
    selectionBox.setFromObject(obj);
    selectionBox.visible = true;
  }

  // pulsanti e slider
  $('rpmSlider').addEventListener('input', (e) => {
    state.rpm = Number(e.target.value);
    $('rpmVal').textContent = state.rpm;
  });
  $('angleSlider').addEventListener('input', (e) => {
    state.thetaDeg = Number(e.target.value);
    state.running = false;
    state.manual = true;
    $('playBtn').textContent = 'Avvia';
    updateKinematics();
  });
  $('playBtn').addEventListener('click', () => {
    state.running = !state.running;
    $('playBtn').textContent = state.running ? 'Pausa' : 'Avvia';
  });
  $('slowBtn').addEventListener('click', () => {
    state.slow = !state.slow;
    $('slowBtn').classList.toggle('active', state.slow);
    $('slowBtn').textContent = state.slow ? 'Slow motion ON' : 'Slow motion';
  });
  $('stepMinus').addEventListener('click', () => {
    state.thetaDeg = mod360(state.thetaDeg - 5);
    state.running = false; state.manual = true; $('playBtn').textContent = 'Avvia';
    updateKinematics();
  });
  $('stepPlus').addEventListener('click', () => {
    state.thetaDeg = mod360(state.thetaDeg + 5);
    state.running = false; state.manual = true; $('playBtn').textContent = 'Avvia';
    updateKinematics();
  });
  document.querySelectorAll('.view-btn').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.view)));
  document.querySelectorAll('#isolateSeg .btn').forEach((b) => b.addEventListener('click', () => setIsolate(Number(b.dataset.cyl))));
  document.querySelectorAll('.hud-tab').forEach((b) => b.addEventListener('click', () => setHudTab(b.dataset.hud)));
  $('dynRpm').addEventListener('input', (e) => {
    if (!DYN_DATA) return;
    dynState.rpm = Number(e.target.value);
    dynRecompute();
    drawDynChart();
  });
  $('dynFlywheel').addEventListener('change', (e) => {
    if (!DYN_DATA) return;
    dynState.flywheel = e.target.value;
    dynRecompute();
    drawDynChart();
  });
  $('dynStiff').addEventListener('change', (e) => {
    if (!DYN_DATA) return;
    dynState.stiff = Number(e.target.value);
    dynRecompute();
    drawDynChart();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); $('playBtn').click(); }
    else if (e.code === 'ArrowLeft') { $('stepMinus').click(); }
    else if (e.code === 'ArrowRight') { $('stepPlus').click(); }
    else if (e.key === 'h' || e.key === 'H') {
      document.body.classList.toggle('hide-ui');
      const hidden = document.body.classList.contains('hide-ui');
      for (const id of ['rightPanel', 'leftHud', 'hint']) $(id).style.opacity = hidden ? '0' : '';
      for (const el of document.querySelectorAll('.brand')) el.style.opacity = hidden ? '0' : '';
    }
  });

  /* --------------------------------------------------------------------------
     Diagramma p–V
     -------------------------------------------------------------------------- */
  const pvCanvas = $('pv');
  const pvCtx = pvCanvas.getContext('2d');
  function resizePV() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = pvCanvas.clientWidth || 300, h = pvCanvas.clientHeight || 166;
    pvCanvas.width = Math.round(w * dpr); pvCanvas.height = Math.round(h * dpr);
    pvCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizePV();
  function drawPV(gi) {
    const w = pvCanvas.clientWidth || 300, h = pvCanvas.clientHeight || 166;
    const L = 35, R = 12, T = 14, B = 26;
    const x0 = L, x1 = w - R, y0 = h - B, y1 = T;
    const X = (v) => x0 + (x1 - x0) * clamp(v, 0, 1);
    const Y = (p) => y0 - (y0 - y1) * clamp(p, 0, 150) / 150;
    pvCtx.clearRect(0, 0, w, h);
    // grid
    pvCtx.lineWidth = 0.6;
    pvCtx.strokeStyle = 'rgba(129,193,224,.14)';
    for (let k = 0; k <= 4; k++) {
      const gx = x0 + (x1 - x0) * k / 4;
      pvCtx.beginPath(); pvCtx.moveTo(gx, y1); pvCtx.lineTo(gx, y0); pvCtx.stroke();
    }
    for (let k = 0; k <= 3; k++) {
      const gy = y1 + (y0 - y1) * k / 3;
      pvCtx.beginPath(); pvCtx.moveTo(x0, gy); pvCtx.lineTo(x1, gy); pvCtx.stroke();
    }
    pvCtx.strokeStyle = 'rgba(129,193,224,.45)';
    pvCtx.lineWidth = 1;
    pvCtx.beginPath(); pvCtx.moveTo(x0, y1); pvCtx.lineTo(x0, y0); pvCtx.lineTo(x1, y0); pvCtx.stroke();
    pvCtx.fillStyle = 'rgba(150,177,194,.86)';
    pvCtx.font = '9px ui-monospace, monospace';
    pvCtx.fillText('V/Vmax', x1 - 42, y0 + 16);
    pvCtx.save(); pvCtx.translate(12, y1 + 34); pvCtx.rotate(-Math.PI / 2); pvCtx.fillText('p (bar, qual.)', 0, 0); pvCtx.restore();
    pvCtx.fillText('0', x0 - 3, y0 + 13);
    pvCtx.fillText('150', x0 - 19, y1 + 6);
    pvCtx.fillText('1.0', x1 - 10, y0 + 13);
    pvCtx.fillText('0.06', x0 - 10, y0 + 13);

    // ciclo p–V colorato per fase
    pvCtx.lineWidth = 1.7;
    pvCtx.lineJoin = 'round';
    for (let k = 1; k < PV_SAMPLES.length; k++) {
      const a = PV_SAMPLES[k - 1], b = PV_SAMPLES[k];
      pvCtx.strokeStyle = PHASE[a.phase].css;
      pvCtx.globalAlpha = 0.88;
      pvCtx.beginPath();
      pvCtx.moveTo(X(a.v), Y(a.p));
      pvCtx.lineTo(X(b.v), Y(b.p));
      pvCtx.stroke();
    }
    pvCtx.globalAlpha = 1;
    // marker corrente del cilindro selezionato
    const alpha = cylData[gi].alpha;
    const vnow = volumeAtAngle(alpha);
    const pnow = pressureAt(alpha);
    const mx = X(vnow), my = Y(pnow);
    pvCtx.strokeStyle = 'rgba(125,211,252,.26)';
    pvCtx.lineWidth = 0.7;
    pvCtx.beginPath(); pvCtx.moveTo(mx, y1); pvCtx.lineTo(mx, y0); pvCtx.stroke();
    pvCtx.beginPath(); pvCtx.moveTo(x0, my); pvCtx.lineTo(x1, my); pvCtx.stroke();
    pvCtx.beginPath();
    pvCtx.arc(mx, my, 5.5, 0, Math.PI * 2);
    pvCtx.fillStyle = 'rgba(125,211,252,.18)'; pvCtx.fill();
    pvCtx.beginPath();
    pvCtx.arc(mx, my, 2.3, 0, Math.PI * 2);
    pvCtx.fillStyle = '#e8f8ff'; pvCtx.fill();
    pvCtx.font = '9px ui-monospace, monospace';
    pvCtx.fillStyle = '#bfe8fa';
    pvCtx.fillText('● ' + Math.round(pnow) + ' bar', Math.min(mx + 7, x1 - 46), Math.max(my - 6, y1 + 10));
  }

  /* --------------------------------------------------------------------------
     Dinamica torsionale X72-1.2 — modello 6 cilindri, 7 nodi, solo motore
     Dati gas/masse reali WinGD/EnDyn; J, k, ζ sono stime dichiarate.
     -------------------------------------------------------------------------- */
  const DYN_DATA = window.X72_DYN || null;
  const dynCanvas = $('dynChart');
  const dynCtx = dynCanvas.getContext('2d');
  const dynState = {
    tab: 'cycle',
    rpm: 89,
    flywheel: 'medium',
    stiff: 1.0,
    chain: null,
    gasRe: new Float64Array(25),
    gasIm: new Float64Array(25),
    inertiaRe: new Float64Array(25),
    inertiaIm: new Float64Array(25),
    phases: new Float64Array(6),
    torqueWave: new Float64Array(360),
    speedWave: new Float64Array(720),
    meanMNm: 0,
    ripplePct: 0,
    rippleRmsPct: 0,
    maxSpringMNm: 0,
    maxSpringOrder: 0,
    maxNodeMrad: 0,
    mode1Hz: 0,
    critical24Rpm: 0,
    modeHz: []
  };

  function dynFindChain() {
    if (!DYN_DATA) return null;
    let best = null, bestErr = Infinity;
    for (const c of DYN_DATA.chains) {
      if (c.flywheel !== dynState.flywheel) continue;
      const err = Math.abs(c.stiffness_factor - dynState.stiff);
      if (err < bestErr) { bestErr = err; best = c; }
    }
    return best;
  }

  function dynInit() {
    if (!DYN_DATA) return;
    for (let nu = 0; nu <= 24; nu++) {
      const g = DYN_DATA.gas_nm[String(nu)] || [0, 0];
      const i = DYN_DATA.inertia_89_nm[String(nu)] || [0, 0];
      dynState.gasRe[nu] = g[0]; dynState.gasIm[nu] = g[1];
      dynState.inertiaRe[nu] = i[0]; dynState.inertiaIm[nu] = i[1];
    }
    for (let k = 0; k < 6; k++) dynState.phases[k] = deg2rad(DYN_DATA.phases_node_deg[k]);
    dynState.rpm = DYN_DATA.rpm_rated || 89;
    dynRecompute();
    $('dynRpm').value = String(dynState.rpm);
    setHudTab('cycle');
    resizeDynChart();
    drawDynChart();
  }

  function dynRecompute() {
    if (!DYN_DATA) return;
    dynState.chain = dynFindChain();
    const chain = dynState.chain;
    if (!chain) return;
    const data = DYN_DATA;
    const omega = dynState.rpm * 2 * Math.PI / 60;
    const scaleI = Math.pow(dynState.rpm / data.rpm_rated, 2);
    const zeta = data.damping_zeta;
    const phi = chain.Phi;             // 7 x 6, nodal rows, modal columns
    const wn2 = chain.wn2;             // 6 elastic modal eigenvalues
    const ks = chain.ks;               // 6 springs
    const jtot = chain.j_total;

    // total complex coefficient per order, including 6 cylinder phases
    const ctotRe = new Float64Array(25), ctotIm = new Float64Array(25);
    for (let nu = 0; nu <= 24; nu++) {
      const cRe = dynState.gasRe[nu] + (nu > 0 ? dynState.inertiaRe[nu] * scaleI : 0);
      const cIm = dynState.gasIm[nu] + (nu > 0 ? dynState.inertiaIm[nu] * scaleI : 0);
      let sr = 0, si = 0;
      for (let i = 0; i < 6; i++) {
        const a = nu * dynState.phases[i];
        sr += Math.cos(a); si += Math.sin(a);
      }
      ctotRe[nu] = cRe * sr - cIm * si;
      ctotIm[nu] = cRe * si + cIm * sr;
    }
    dynState.meanMNm = ctotRe[0] / 1e6;

    // torque waveform over 360 deg (one 2-stroke cycle)
    for (let k = 0; k < 360; k++) {
      const th = deg2rad(k);
      let sum = ctotRe[0] / 1e6; // mean/order 0
      for (let nu = 1; nu <= 24; nu++) {
        sum += (ctotRe[nu] * Math.cos(nu * th) - ctotIm[nu] * Math.sin(nu * th)) / 1e6;
      }
      dynState.torqueWave[k] = sum;
    }

    // speed ripple: rigid-body response to net torque harmonics
    const zero = new Float64Array(720);
    dynState.speedWave.set(zero);
    for (let nu = 1; nu <= 24; nu++) {
      const amp = Math.hypot(ctotRe[nu], ctotIm[nu]);
      if (amp < 1e-9) continue;
      const phaseT = Math.atan2(ctotIm[nu], ctotRe[nu]);
      const aSpeed = amp / (nu * omega * jtot);
      for (let k = 0; k < 720; k++) {
        const th = deg2rad(k * 0.5);
        dynState.speedWave[k] += aSpeed * Math.cos(nu * th + phaseT - Math.PI / 2);
      }
    }
    let smin = 1e9, smax = -1e9, ssq = 0;
    for (let k = 0; k < 720; k++) {
      const v = dynState.speedWave[k];
      smin = Math.min(smin, v); smax = Math.max(smax, v); ssq += v * v;
    }
    const pp = smax - smin;
    dynState.ripplePct = 100 * pp / omega;
    dynState.rippleRmsPct = 100 * Math.sqrt(ssq / 720) / omega;

    // torsional elastic response, order by order
    let peakMNm = 0, peakOrder = 0, peakNode = 0;
    for (let nu = 1; nu <= 24; nu++) {
      const cRe = dynState.gasRe[nu] + dynState.inertiaRe[nu] * scaleI;
      const cIm = dynState.gasIm[nu] + dynState.inertiaIm[nu] * scaleI;
      const FRe = new Float64Array(7), FIm = new Float64Array(7);
      for (let i = 0; i < 6; i++) {
        const a = nu * dynState.phases[i];
        const ca = Math.cos(a), sa = Math.sin(a);
        FRe[i] = cRe * ca - cIm * sa;
        FIm[i] = cRe * sa + cIm * ca;
      }
      // modal coordinates q_j = (Phi^T F)_j / (wn_j^2 - we^2 + i 2 zeta wn we)
      const we = nu * omega;
      const qRe = new Float64Array(6), qIm = new Float64Array(6);
      for (let j = 0; j < 6; j++) {
        let mfRe = 0, mfIm = 0;
        for (let i = 0; i < 7; i++) {
          const p = phi[i][j];
          mfRe += p * FRe[i]; mfIm += p * FIm[i];
        }
        const denRe = wn2[j] - we * we;
        const denIm = 2 * zeta * Math.sqrt(wn2[j]) * we;
        const d2 = denRe * denRe + denIm * denIm;
        qRe[j] = (mfRe * denRe + mfIm * denIm) / d2;
        qIm[j] = (mfIm * denRe - mfRe * denIm) / d2;
      }
      const thRe = new Float64Array(7), thIm = new Float64Array(7);
      for (let i = 0; i < 7; i++) {
        let tr = 0, ti = 0;
        for (let j = 0; j < 6; j++) {
          const p = phi[i][j];
          tr += p * qRe[j]; ti += p * qIm[j];
        }
        thRe[i] = tr; thIm[i] = ti;
        peakNode = Math.max(peakNode, Math.hypot(tr, ti));
      }
      for (let s = 0; s < 6; s++) {
        const sr = thRe[s] - thRe[s + 1], si = thIm[s] - thIm[s + 1];
        const torque = ks[s] * Math.hypot(sr, si) / 1e6;
        if (torque > peakMNm) { peakMNm = torque; peakOrder = nu; }
      }
    }
    dynState.maxSpringMNm = peakMNm;
    dynState.maxSpringOrder = peakOrder;
    dynState.maxNodeMrad = peakNode * 1e3;
    dynState.modeHz = chain.wn_hz.map((h) => h);
    dynState.mode1Hz = dynState.modeHz[0];
    dynState.critical24Rpm = dynState.mode1Hz * 60 / 24;

    $('dynRpmVal').textContent = String(Math.round(dynState.rpm));
    $('dynMean').textContent = dynState.meanMNm.toFixed(2);
    $('dynRipple').textContent = dynState.ripplePct.toFixed(2);
    $('dynPeak').textContent = dynState.maxSpringMNm.toFixed(2);
    $('dynPeakOrd').textContent = 'ord. ' + dynState.maxSpringOrder;
    $('dynMode1').textContent = dynState.mode1Hz.toFixed(1);
    $('dynCrit').textContent = 'ord.24 @' + dynState.critical24Rpm.toFixed(1);
    $('dynStatus').textContent = Math.round(dynState.rpm) + ' rpm · ' + dynState.flywheel + ' · k ' + dynState.stiff.toFixed(2) + '×';
  }

  function setHudTab(tab) {
    dynState.tab = tab;
    const cycle = $('hudCycle'), dyn = $('hudDyn');
    if (cycle) cycle.classList.toggle('hidden', tab !== 'cycle');
    if (dyn) dyn.classList.toggle('hidden', tab !== 'dyn');
    document.querySelectorAll('.hud-tab').forEach((b) => b.classList.toggle('active', b.dataset.hud === tab));
    if (tab === 'dyn') {
      resizeDynChart();
      drawDynChart();
    }
  }

  function resizeDynChart() {
    if (!dynCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = dynCanvas.clientWidth || 272, h = dynCanvas.clientHeight || 106;
    dynCanvas.width = Math.round(w * dpr);
    dynCanvas.height = Math.round(h * dpr);
    dynCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawDynChart() {
    if (!dynCanvas || !dynState.chain) return;
    const w = dynCanvas.clientWidth || 272, h = dynCanvas.clientHeight || 106;
    dynCtx.clearRect(0, 0, w, h);
    const L = 30, R = 8, T = 10, B = 18;
    const x0 = L, x1 = w - R, y0 = h - B, y1 = T;
    let vmax = 0;
    for (let k = 0; k < 360; k++) vmax = Math.max(vmax, dynState.torqueWave[k]);
    const ymax = Math.max(3.0, Math.ceil(vmax * 1.12));
    const X = (deg) => x0 + (x1 - x0) * deg / 360;
    const Y = (val) => y0 - (y0 - y1) * clamp(val, 0, ymax) / ymax;
    dynCtx.lineWidth = 0.6;
    dynCtx.strokeStyle = 'rgba(129,193,224,.14)';
    for (let k = 1; k <= 3; k++) {
      const gx = x0 + (x1 - x0) * k / 4;
      dynCtx.beginPath(); dynCtx.moveTo(gx, y1); dynCtx.lineTo(gx, y0); dynCtx.stroke();
    }
    for (let k = 1; k <= 3; k++) {
      const gy = y1 + (y0 - y1) * k / 4;
      dynCtx.beginPath(); dynCtx.moveTo(x0, gy); dynCtx.lineTo(x1, gy); dynCtx.stroke();
    }
    dynCtx.strokeStyle = 'rgba(129,193,224,.42)';
    dynCtx.lineWidth = 1;
    dynCtx.beginPath(); dynCtx.moveTo(x0, y1); dynCtx.lineTo(x0, y0); dynCtx.lineTo(x1, y0); dynCtx.stroke();
    dynCtx.fillStyle = 'rgba(150,177,194,.86)';
    dynCtx.font = '8px ui-monospace, monospace';
    dynCtx.fillText('MNm', x0 - 26, y1 + 4);
    dynCtx.fillText('0', x0 - 3, y0 + 12);
    dynCtx.fillText(String(ymax), x0 - 19, y1 + 6);
    dynCtx.fillText('0°', x0, y0 + 13);
    dynCtx.fillText('180°', x0 + (x1 - x0) * 0.5 - 10, y0 + 13);
    dynCtx.fillText('360°', x1 - 18, y0 + 13);
    // mean line
    dynCtx.save();
    dynCtx.setLineDash([4, 3]);
    dynCtx.strokeStyle = 'rgba(231,165,104,.72)';
    dynCtx.lineWidth = 1;
    dynCtx.beginPath(); dynCtx.moveTo(x0, Y(dynState.meanMNm)); dynCtx.lineTo(x1, Y(dynState.meanMNm)); dynCtx.stroke();
    dynCtx.restore();
    // waveform
    dynCtx.strokeStyle = '#7dd3fc';
    dynCtx.lineWidth = 1.5;
    dynCtx.lineJoin = 'round';
    dynCtx.beginPath();
    for (let k = 0; k < 360; k++) {
      const px = X(k), py = Y(dynState.torqueWave[k]);
      if (k === 0) dynCtx.moveTo(px, py); else dynCtx.lineTo(px, py);
    }
    dynCtx.stroke();
    // marker at current crank angle
    const th = mod360(state.thetaDeg);
    const idx = Math.round(th) % 360;
    const mx = X(th), my = Y(dynState.torqueWave[idx]);
    dynCtx.strokeStyle = 'rgba(125,211,252,.38)';
    dynCtx.lineWidth = 0.8;
    dynCtx.beginPath(); dynCtx.moveTo(mx, y1); dynCtx.lineTo(mx, y0); dynCtx.stroke();
    dynCtx.beginPath();
    dynCtx.arc(mx, my, 2.8, 0, Math.PI * 2);
    dynCtx.fillStyle = '#e8f8ff'; dynCtx.fill();
    // compact legend is in the HTML footer; keep chart uncluttered
  }

  /* --------------------------------------------------------------------------
     Esplosione, animazione, loop
     -------------------------------------------------------------------------- */
  function applyExplode(t) {
    baseGroup.position.y = 0;
    crankGroup.position.y = D.axisY + 0.36 * t;
    for (let i = 0; i < 3; i++) {
      const d = cylData[i];
      const ex = i === 0 ? -1.25 : (i === 2 ? 1.25 : 0);
      d.root.position.set(D.cylX[i] + ex * t, 0.72 * t, 0);
      d.headGroup.position.y = 2.55 * t;
      d.linerGroup.position.y = 1.22 * t;
    }
    const iso = state.isolate;
    if (iso >= 0) {
      for (let i = 0; i < 3; i++) cylData[i].root.visible = i === iso;
    }
  }

  function animate(now) {
    const dt = Math.min((now - prevTime) / 1000, 0.05);
    prevTime = now;
    elapsed += dt;
    if (state.running && state.rpm > 0) {
      const omega = state.rpm * 2 * Math.PI / 60;
      const visual = state.slow ? 0.08 : 1;
      state.thetaDeg = mod360(state.thetaDeg + omega * visual * dt * 180 / Math.PI);
    }
    state.explodeT = lerp(state.explodeT, state.explodeGoal, 1 - Math.exp(-dt * 7));
    applyExplode(state.explodeT);
    updateKinematics();
    // rotore turbo: proporzionale alla velocità, visivamente lento
    rotor.rotation.x = deg2rad(state.thetaDeg * 7.5);
    drawPV(state.isolate >= 0 ? state.isolate : 0);
    if (dynState.tab === 'dyn') drawDynChart();
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    resizePV();
    if (dynState.tab === 'dyn') { resizeDynChart(); drawDynChart(); }
  });

  /* --------------------------------------------------------------------------
     Validazione automatica: cinematica, allineamento, fasi, ingombri.
     Esposta per test in browser.
     -------------------------------------------------------------------------- */
  function validateKinematics() {
    const savedTheta = state.thetaDeg;
    const savedRunning = state.running;
    state.running = false;
    let maxRodErr = 0, maxVerticalErr = 0, minClearance = 1e9;
    let maxStrokeErr = 0;
    const baseTop = 0.15;
    const bigEndR = 0.248 + 0.060; // raggio esterno della bronzina di biella
    for (let deg = 0; deg <= 360; deg += 1) {
      state.thetaDeg = deg;
      updateKinematics();
      for (let i = 0; i < 3; i++) {
        const d = cylData[i];
        const rad = deg2rad(d.alpha);
        const zc = D.r * Math.sin(rad);
        const a = new THREE.Vector3(0, D.axisY + D.r * Math.cos(rad), zc);
        const b = new THREE.Vector3(0, d.crossY, 0);
        const len = a.distanceTo(b);
        maxRodErr = Math.max(maxRodErr, Math.abs(len - D.conRodL));
        maxVerticalErr = Math.max(maxVerticalErr, Math.abs(d.crossGroup.position.x), Math.abs(d.crossGroup.position.z), Math.abs(d.rodGroup.position.x), Math.abs(d.rodGroup.position.z), Math.abs(d.pistonGroup.position.x), Math.abs(d.pistonGroup.position.z));
        const pistonTop = d.pistonTop;
        minClearance = Math.min(minClearance,
          D.headBottom - pistonTop,
          0.45 - (0.430 + 0.016), // fascia elastica vs camicia interna
          D.axisY - D.r - bigEndR - baseTop,
          D.axisY - 0.84 - baseTop,
          D.axisY - 1.03 - baseTop,
          D.linerBottom - (D.crossTDC + 0.27), // testa a croce vs camicia
          7.13 - 0.0275 - D.pistonTopTDC, // valvola chiusa vs pistone al TDC
          (0.315 - 0.062) - 0.24, // bronzina di banco vs perno
          (0.190 - 0.040) - 0.145, // bronzina di biella vs perno testa a croce
          (0.140 - 0.060) - 0.075, // premistoppa vs asta
          (0.625 - 0.115) - 0.50, // collare vs camicia
          0.43 - 0.085 / 2 - (0.25 + 0.10 / 2) // pattini vs guide
        );
        maxStrokeErr = Math.max(maxStrokeErr, Math.abs((D.crossTDC - d.crossY) - clamp(D.crossTDC - d.crossY, 0, D.stroke)));
      }
    }
    state.thetaDeg = savedTheta;
    state.running = savedRunning;
    updateKinematics();
    return {
      rodLength: D.conRodL,
      maxRodError_m: maxRodErr,
      maxVerticalMisalignment_m: maxVerticalErr,
      maxStrokeError_m: maxStrokeErr,
      minRadialClearance_m: minClearance,
      phasesDeg: D.phaseDeg,
      cylinders: 3,
      samples: 361
    };
  }

  function validatePhases() {
    const saved = state.thetaDeg;
    state.running = false;
    const tdcs = [];
    for (let i = 0; i < 3; i++) {
      let best = 0, bestY = -1e9;
      for (let deg = 0; deg < 360; deg += 0.5) {
        state.thetaDeg = deg;
        updateKinematics();
        const y = cylData[i].crossY;
        if (y > bestY) { bestY = y; best = deg; }
      }
      tdcs.push(Number(best.toFixed(2)));
    }
    state.thetaDeg = saved;
    updateKinematics();
    return { crankTDCdeg: tdcs.map((v) => Number(v.toFixed(2))), phaseOffsets: D.phaseDeg };
  }

  /* API di test e debug */
  window.__engine = {
    state,
    D,
    scene,
    camera,
    renderer,
    setAngle(deg) { state.running = false; state.thetaDeg = mod360(deg); $('playBtn').textContent = 'Avvia'; updateKinematics(); },
    setMode,
    setIsolate,
    setHudTab,
    dynState,
    setDynamics(opts = {}) {
      if (opts.rpm !== undefined) { dynState.rpm = clamp(Number(opts.rpm), 63, 89); $('dynRpm').value = String(Math.round(dynState.rpm)); }
      if (opts.flywheel !== undefined) { dynState.flywheel = opts.flywheel; $('dynFlywheel').value = opts.flywheel; }
      const sf = opts.stiffness !== undefined ? opts.stiffness : opts.stiff;
      if (sf !== undefined) { dynState.stiff = Number(sf); $('dynStiff').value = String(dynState.stiff); }
      dynRecompute();
      drawDynChart();
      return this.getDynamicsSnapshot();
    },
    getDynamicsSnapshot() {
      return {
        engine: DYN_DATA ? DYN_DATA.engine : null,
        rpm: dynState.rpm,
        flywheel: dynState.flywheel,
        stiffness_factor: dynState.stiff,
        mean_torque_MNm: dynState.meanMNm,
        ripple_pp_pct: dynState.ripplePct,
        ripple_rms_pct: dynState.rippleRmsPct,
        max_spring_MNm: dynState.maxSpringMNm,
        max_spring_order: dynState.maxSpringOrder,
        max_node_mrad: dynState.maxNodeMrad,
        mode1_hz: dynState.mode1Hz,
        critical_order24_rpm: dynState.critical24Rpm,
        mode_hz: dynState.modeHz.slice(),
        torque_wave_MNm: Array.from(dynState.torqueWave),
        speed_wave_rad_s: Array.from(dynState.speedWave)
      };
    },
    validateKinematics,
    validatePhases,
    pressureAt,
    volumeAtAngle,
    snapExplode() {
      state.explodeT = state.explodeGoal;
      applyExplode(state.explodeT);
      updateKinematics();
      renderer.render(scene, camera);
    },
    renderNow() { updateKinematics(); drawPV(state.isolate >= 0 ? state.isolate : 0); if (dynState.tab === 'dyn') drawDynChart(); renderer.render(scene, camera); },
    getSnapshot() {
      return cylData.map((d) => ({
        alpha: d.alpha,
        crossY: d.crossY,
        pistonTop: d.pistonTop,
        portOpen: d.portOpen,
        valveLift: d.valveLift,
        phase: d.phase,
        gasHeight: Math.max(0.025, D.headBottom - d.pistonTop)
      }));
    }
  };

  // start: primo frame sincrono, poi ciclo di animazione
  dynInit();
  applyExplode(0);
  updateKinematics();
  drawPV(0);
  renderer.render(scene, camera);
  const ld = $('loading');
  if (ld) {
    ld.classList.add('hidden');
    ld.style.pointerEvents = 'none';
    setTimeout(() => { if (ld.parentNode) ld.parentNode.removeChild(ld); }, 700);
  }
  requestAnimationFrame((t) => {
    prevTime = t;
    animate(t);
  });
})();
