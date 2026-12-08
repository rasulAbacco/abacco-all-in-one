import * as THREE from 'three';

/**
 * WebGL network globe (About / Why us): dotted sphere, glowing nodes and animated connection arcs.
 * Plain three.js, no textures or models. Returns a cleanup function that releases every GPU resource.
 */
export function mountGlobe(canvas, { dark }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 0, 6.2);

  const C = dark
    ? { dot: 0x8ea8ff, dotOpacity: 0.55, node: 0xffffff, arc: 0x8ea8ff, ring: 0xc9d3e6 }
    : { dot: 0x13307a, dotOpacity: 0.45, node: 0x2f5bea, arc: 0x2f5bea, ring: 0xa9b4c6 };

  const globe = new THREE.Group();
  scene.add(globe);
  const R = 1.7;
  const disposables = [];

  // Fibonacci-distributed dots
  const N = 1400;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i += 1) {
    const y = 1 - (i / (N - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const t = Math.PI * (3 - Math.sqrt(5)) * i;
    pos.set([Math.cos(t) * r * R, y * R, Math.sin(t) * r * R], i * 3);
  }
  const dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dotMat = new THREE.PointsMaterial({ color: C.dot, size: 0.022, transparent: true, opacity: C.dotOpacity, depthWrite: false });
  globe.add(new THREE.Points(dotGeo, dotMat));
  disposables.push(dotGeo, dotMat);

  // Equator ring (silver)
  const ringGeo = new THREE.RingGeometry(R * 1.18, R * 1.185, 128);
  const ringMat = new THREE.MeshBasicMaterial({ color: C.ring, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI / 2.25;
  scene.add(ring);
  disposables.push(ringGeo, ringMat);

  // Nodes and arcs (a core hub linked to locations: one platform, many businesses)
  const toVec = (lat, lon, r = R) => {
    const phi = (90 - lat) * (Math.PI / 180);
    const th = (lon + 180) * (Math.PI / 180);
    return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
  };
  const hub = toVec(12.97, 77.59); // Bangalore
  const spots = [[40.7, -74], [51.5, -0.1], [25.2, 55.3], [1.35, 103.8], [-33.9, 151.2], [37.8, -122.4], [19.07, 72.88], [48.86, 2.35], [35.68, 139.7], [-23.5, -46.6]];
  const nodeGeo = new THREE.SphereGeometry(0.035, 12, 12);
  const nodeMat = new THREE.MeshBasicMaterial({ color: C.node });
  disposables.push(nodeGeo, nodeMat);
  const hubMesh = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 16), nodeMat);
  disposables.push(hubMesh.geometry);
  hubMesh.position.copy(hub);
  globe.add(hubMesh);
  const arcs = [];
  spots.forEach(([lat, lon], i) => {
    const end = toVec(lat, lon);
    const n = new THREE.Mesh(nodeGeo, nodeMat); n.position.copy(end); globe.add(n);
    const mid = hub.clone().add(end).multiplyScalar(0.5).normalize().multiplyScalar(R * (1.25 + hub.distanceTo(end) * 0.12));
    const curve = new THREE.QuadraticBezierCurve3(hub, mid, end);
    const pts = curve.getPoints(64);
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.LineDashedMaterial({ color: C.arc, transparent: true, opacity: 0.85, dashSize: 0.08, gapSize: 0.06 });
    const line = new THREE.Line(g, m); line.computeLineDistances();
    g.setDrawRange(0, 0);
    globe.add(line);
    arcs.push({ g, total: pts.length, delay: i * 0.35 });
    disposables.push(g, m);
  });

  globe.rotation.set(0.35, -1.9, 0);
  let target = { x: 0, y: 0 };
  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    target = { x: ((e.clientY - r.top) / r.height - 0.5) * 0.3, y: ((e.clientX - r.left) / r.width - 0.5) * 0.6 };
  };
  window.addEventListener('pointermove', onMove, { passive: true });

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  let visible = true;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
  io.observe(canvas);

  const clock = new THREE.Clock();
  let raf = 0;
  let spin = 0;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    if (!visible || document.hidden) return;
    const t = clock.getElapsedTime();
    spin += 0.0016;
    globe.rotation.y = -1.9 + spin + target.y;
    globe.rotation.x = 0.35 + target.x;
    ring.rotation.z = t * 0.05;
    arcs.forEach((a) => {
      const p = Math.max(0, Math.min(1, ((t - a.delay) % 6) / 2.2));
      a.g.setDrawRange(0, Math.floor(a.total * p));
    });
    renderer.render(scene, camera);
  };
  tick();

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('pointermove', onMove);
    ro.disconnect();
    io.disconnect();
    disposables.forEach((d) => d.dispose());
    renderer.dispose();
  };
}
