/**
 * Realistic 3D Earth (Three.js) for the global corridor view.
 * Adapted from two MIT projects: ZGdadong/Three.js-3D-Earth (day/night shader with a soft terminator,
 * normal-mapped relief, Fresnel atmosphere, star sphere, flight lines with flowing comets and endpoint ripples)
 * and lowjieseng1810/openatlas-globe (plain lit "atlas" globe with ocean specular).
 * Earth textures: Solar System Scope, CC BY 4.0.
 * No clouds. The globe turns slowly until the first click anywhere, then stays where the user leaves it.
 */
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import dayUrl from "./assets/earth-day.jpg?url";
import nightUrl from "./assets/earth-night.jpg?url";
import normalUrl from "./assets/earth-normal.jpg?url";
import specUrl from "./assets/earth-spec.jpg?url";
import starsUrl from "./assets/stars.jpg?url";
import { domLinks, gateways, hubs, routes, type DMode, type LngLat } from "../data/model";
import { SAMPLE_FLOWS, sampleCoords } from "../data/samples";
import { useApp } from "../state";
import { buildDomestic, buildGlobal } from "./features";
import booleanIntersects from "@turf/boolean-intersects";
import booleanPointInPolygon from "@turf/boolean-point-in-polygon";
import type { Feature, Polygon } from "geojson";
import { provinces, provinceById } from "../data/iran";
import { cssColor } from "./style";
import { sunPosition } from "./daynight";

const R = 2;
const ringsOf2 = (g: Polygon | import("geojson").MultiPolygon) => (g.type === "Polygon" ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]));
const DEG = Math.PI / 180;
const ll2v = (lon: number, lat: number, r = R) => {
  const phi = (90 - lat) * DEG, th = (lon + 180) * DEG;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
};
const v2ll = (v: THREE.Vector3): LngLat => {
  const n = v.clone().normalize();
  const lat = 90 - Math.acos(n.y) / DEG;
  let lon = Math.atan2(n.z, -n.x) / DEG - 180;
  if (lon < -180) lon += 360;
  return [lon, lat];
};

const EARTH_VERT = /* glsl */ `
  attribute vec4 tangent;
  varying vec2 vUv; varying vec3 vNormal; varying mat3 vTbn; varying vec3 vView;
  void main() {
    vUv = uv;
    vec3 n = normalize(mat3(modelMatrix) * normal);
    vec3 t = normalize(mat3(modelMatrix) * tangent.xyz);
    vTbn = mat3(t, normalize(cross(n, t)), n);
    vNormal = n;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vView = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
// Day/night blend with a smooth terminator, warm dusk band and city lights, after ZGdadong/Three.js-3D-Earth.
const EARTH_FRAG = /* glsl */ `
  uniform sampler2D dayTex; uniform sampler2D nightTex; uniform sampler2D normalTex; uniform sampler2D specTex;
  uniform vec3 sunDir; uniform float dayBoost; uniform float nightBoost; uniform float ambient; uniform float focus;
  varying vec2 vUv; varying vec3 vNormal; varying mat3 vTbn; varying vec3 vView;
  void main() {
    vec3 mn = texture2D(normalTex, vUv).rgb * 2.0 - 1.0; mn.xy *= 1.6;
    vec3 n = normalize(vTbn * normalize(mn));
    float d = dot(n, normalize(sunDir));
    float day = smoothstep(-0.11, 0.11, d);
    vec3 dayC = texture2D(dayTex, vUv).rgb * dayBoost * (0.55 + 0.45 * clamp(d * 1.4 + 0.3, 0.0, 1.0));
    vec3 nightC = texture2D(nightTex, vUv).rgb * nightBoost;
    vec3 c = mix(nightC + dayC * ambient, dayC, day);
    float warm = (1.0 - smoothstep(0.0, 0.32, max(d, 0.0))) * day;
    c = mix(c, c * vec3(1.0, 0.66, 0.4), warm * 0.55);
    float spec = texture2D(specTex, vUv).r;
    vec3 h = normalize(normalize(sunDir) + vView);
    c += vec3(0.55, 0.7, 0.9) * pow(max(dot(vNormal, h), 0.0), 40.0) * spec * day * 0.5;
    float rim = pow(1.0 - max(dot(vNormal, vView), 0.0), 3.0);
    c += vec3(0.25, 0.5, 1.0) * rim * 0.35;
    c = mix(c, c * vec3(0.55, 0.65, 0.85), focus * 0.55);
    gl_FragColor = vec4(c, 1.0);
  }`;
const ATMO_VERT = /* glsl */ `varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const ATMO_FRAG = /* glsl */ `uniform vec3 glow; uniform float k; varying vec3 vN; void main(){ float i = pow(0.72 - dot(vN, vec3(0.0,0.0,1.0)), 2.6); gl_FragColor = vec4(glow, 1.0) * i * k; }`;
const TRACK_FRAG = /* glsl */ `uniform vec3 uColor; uniform float uOpacity; void main(){ gl_FragColor = vec4(uColor, uOpacity); }`;
const PLAIN_VERT = /* glsl */ `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
// Flowing comet: only points just behind the moving head are drawn, thickest at the head (flight-line technique).
const FLY_VERT = /* glsl */ `
  attribute float aIndex; attribute vec3 aColor;
  uniform float uTime; uniform float uLength; uniform float uSize; uniform float uTotal; uniform float uPx;
  varying float vA; varying vec3 vC;
  void main() {
    vec4 vp = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * vp;
    float d = uTime - aIndex; if (d < 0.0) d += uTotal;
    vA = d < uLength ? 1.0 - d / uLength : 0.0;
    vC = aColor;
    gl_PointSize = vA > 0.0 ? clamp(vA * vA * uSize * uPx * (6.0 / -vp.z), 1.2, 9.0 * uPx) : 0.0;
  }`;
const FLY_FRAG = /* glsl */ `
  uniform float uOpacity; varying float vA; varying vec3 vC;
  void main() { if (vA <= 0.0) discard; float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r) * uOpacity * (0.35 + 0.65 * vA);
    gl_FragColor = vec4(mix(vC, vec3(1.0), vA * vA * 0.55), a); }`;
// Endpoint ripple: an upright ring wall that widens and fades (Wall shader, after ZGdadong).
const WAVE_VERT = /* glsl */ `varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const WAVE_FRAG = /* glsl */ `uniform vec3 uColor; uniform float uFade; uniform float uMaxY; varying float vY; void main(){ float h = clamp(vY / uMaxY, 0.0, 1.0); gl_FragColor = vec4(uColor, (1.0 - h) * uFade); }`;
const RING_FRAG = /* glsl */ `uniform vec3 uColor; uniform float uFade; varying vec2 vUv; void main(){ gl_FragColor = vec4(uColor, uFade); }`;

interface Flow { id: string; sample: boolean; dom?: boolean; legs: { dm: DMode; pts: THREE.Vector3[] }[]; total: THREE.Vector3[]; colors: THREE.Color[]; kt: number; title: string; fault: boolean; ends: [LngLat, LngLat]; endNames: [string, string] }

/** Points along the sphere between two coordinates, lifted into a soft arc so legs read as 3D. */
function liftLeg(coords: LngLat[], bowScale: number): THREE.Vector3[] {
  const units: THREE.Vector3[] = [];
  for (let i = 0; i < coords.length; i++) {
    const a = ll2v(coords[i][0], coords[i][1], 1);
    if (i === 0) { units.push(a); continue; }
    const b = units[units.length - 1];
    const ang = a.angleTo(b), steps = Math.max(1, Math.ceil(ang / (1.2 * DEG)));
    for (let s = 1; s <= steps; s++) units.push(b.clone().lerp(a, s / steps).normalize());
  }
  let len = 0;
  const cum = [0];
  for (let i = 1; i < units.length; i++) { len += units[i].angleTo(units[i - 1]); cum.push(len); }
  const bow = Math.min(0.05, len * bowScale);
  return units.map((u, i) => u.multiplyScalar(R * (1.004 + bow * Math.sin(Math.PI * (len ? cum[i] / len : 0)))));
}

export function EarthStage() {
  const host = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const api = useRef<{ setData: () => void; fly: (lng: number, lat: number, dist: number) => void } | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number; text: string } | null>(null);
  const theme = useApp((s) => s.theme), projection = useApp((s) => s.projection);
  const res = useApp((s) => s.res), selection = useApp((s) => s.selection), modeFilter = useApp((s) => s.modeFilter);
  const layers = useApp((s) => s.layers), focusC = useApp((s) => s.focusC), animate = useApp((s) => s.animate);
  const atlas = projection === "atlas";

  useEffect(() => {
    const el = host.current!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);
    renderer.domElement.setAttribute("aria-label", "کره‌ی زمین سه‌بعدی");
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, el.clientWidth / el.clientHeight, 0.05, 1000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.07; controls.enablePan = false;
    controls.minDistance = 2.35; controls.maxDistance = 16; controls.rotateSpeed = 0.4; controls.zoomSpeed = 0.35; controls.minDistance = 2.18;
    controls.autoRotate = !reduce; controls.autoRotateSpeed = 0.35;

    const loader = new THREE.TextureLoader();
    const tex = (u: string, srgb = true) => { const t = loader.load(u, () => { needs = true; }); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };
    let needs = true;
    const dayT = tex(dayUrl), nightT = tex(nightUrl), normalT = tex(normalUrl, false), specT = tex(specUrl, false);

    // Stars (dark theme only)
    const starsMat = new THREE.MeshBasicMaterial({ map: tex(starsUrl), side: THREE.BackSide, transparent: true, opacity: 0.22, depthWrite: false });
    const stars = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 48), starsMat);
    scene.add(stars);

    const geo = new THREE.SphereGeometry(R, 160, 160);
    geo.computeTangents();
    const sun = () => { const s = sunPosition(); return ll2v(s.lon, s.lat, 1); };
    const realMat = new THREE.ShaderMaterial({ uniforms: {
      dayTex: { value: dayT }, nightTex: { value: nightT }, normalTex: { value: normalT }, specTex: { value: specT },
      sunDir: { value: sun() }, dayBoost: { value: 1.35 }, nightBoost: { value: 2.4 }, ambient: { value: 0.06 }, focus: { value: 0 },
    }, vertexShader: EARTH_VERT, fragmentShader: EARTH_FRAG });
    // Atlas: evenly lit day map with a gentle ocean sheen, after openatlas-globe.
    const atlasMat = new THREE.MeshPhongMaterial({ map: dayT, normalMap: normalT, normalScale: new THREE.Vector2(0.9, 0.9), specularMap: specT, specular: new THREE.Color(0x335577), shininess: 18 });
    const earth = new THREE.Mesh<THREE.SphereGeometry, THREE.Material>(geo, realMat);
    scene.add(earth);
    const amb = new THREE.AmbientLight(0xffffff, 1.55);
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    scene.add(amb, key);
    const atmoMat = new THREE.ShaderMaterial({ uniforms: { glow: { value: new THREE.Color(0.28, 0.58, 1.0) }, k: { value: 0.75 } }, vertexShader: ATMO_VERT, fragmentShader: ATMO_FRAG, blending: THREE.AdditiveBlending, side: THREE.BackSide, transparent: true, depthWrite: false });
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.13, 96, 96), atmoMat);
    scene.add(atmo);

    const flowsG = new THREE.Group(); scene.add(flowsG);
    const areaG = new THREE.Group(); scene.add(areaG);
    const drawG = new THREE.Group(); scene.add(drawG);
    // Province borders: drawn once, shown when the camera comes close to Iran or on the domestic page.
    const bordersG = new THREE.Group(); scene.add(bordersG);
    const borderMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
    const ringPts = (ring: number[][], r = R * 1.0012) => {
      const out: THREE.Vector3[] = [];
      for (let i = 0; i < ring.length; i++) {
        const a = ll2v(ring[i][0], ring[i][1], 1);
        if (i) { const b = out[out.length - 1].clone().normalize(), st = Math.max(1, Math.ceil(a.angleTo(b) / (0.25 * DEG))); for (let k = 1; k < st; k++) out.push(b.clone().lerp(a, k / st).normalize().multiplyScalar(r)); }
        out.push(a.multiplyScalar(r));
      }
      return out;
    };
    const ringsOf = (g: Polygon | import("geojson").MultiPolygon) => (g.type === "Polygon" ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]));
    for (const f of provinces.features) for (const ring of ringsOf(f.geometry)) {
      const pts = ringPts(ring as number[][]);
      const seg: THREE.Vector3[] = [];
      for (let i = 1; i < pts.length; i++) seg.push(pts[i - 1], pts[i]);
      bordersG.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seg), borderMat));
    }
    let drawPts: LngLat[] = [];
    const hitG = new THREE.Group(); scene.add(hitG);
    const ripG = new THREE.Group(); scene.add(ripG);
    let comets: { mat: THREE.ShaderMaterial; total: number; t: number; speed: number; ends: THREE.Vector3; fire: () => void }[] = [];
    let ripples: { g: THREE.Group; wall: THREE.Mesh; ring: THREE.Mesh; wm: THREE.ShaderMaterial; rm: THREE.ShaderMaterial; p: number; loop: boolean; delay: number }[] = [];
    let labels: { el: HTMLDivElement; v: THREE.Vector3 }[] = [];
    let callout: { el: HTMLDivElement; v: THREE.Vector3 } | null = null;
    let flows: Flow[] = [];
    let vehicle: { f: Flow; t: number; el?: HTMLDivElement } | null = null;

    const disposeGroup = (g: THREE.Group) => { g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mt = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mt) ? mt : mt ? [mt] : []).forEach((x) => x.dispose()); }); g.clear(); };

    const makeRipple = (v: THREE.Vector3, color: THREE.Color, loop: boolean, delay = 0) => {
      const g = new THREE.Group();
      g.position.copy(v.clone().normalize().multiplyScalar(R * 1.001));
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize());
      const H = 0.07;
      const wm = new THREE.ShaderMaterial({ uniforms: { uColor: { value: color }, uFade: { value: 1 }, uMaxY: { value: H } }, vertexShader: WAVE_VERT, fragmentShader: WAVE_FRAG, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, H, 64, 1, true).translate(0, H / 2, 0), wm);
      const rm = new THREE.ShaderMaterial({ uniforms: { uColor: { value: color }, uFade: { value: 1 } }, vertexShader: `varying vec2 vUv; ${PLAIN_VERT.replace("void main(){", "void main(){ vUv = uv;")}`, fragmentShader: RING_FRAG, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64).rotateX(-Math.PI / 2), rm);
      g.add(wall, ring);
      ripG.add(g);
      const r = { g, wall, ring, wm, rm, p: loop ? -delay : 1, loop, delay };
      ripples.push(r);
      return r;
    };

    // Line widths follow the camera height so routes stay crisp when zoomed in.
    let zoomK = 1, zoomBucket = 0;
    const zk = () => Math.max(0.1, Math.min(1.3, (camera.position.length() - R) / 4.2));
    const setData = () => {
      zoomK = zk(); zoomBucket = Math.round(Math.log2(zoomK) * 3);
      const st = useApp.getState();
      const sel = st.selection;
      const dom = st.page === "domestic" || sel?.kind === "province" || sel?.kind === "hub";
      const pick = sel?.kind === "route" || sel?.kind === "sample" || sel?.kind === "domlink" ? sel.id : null;
      // A province or warehouse in focus: only the domestic links that feed it.
      const focusHub = sel?.kind === "province" ? provinceById[sel.id]?.hub : sel?.kind === "hub" ? sel.id : null;
      disposeGroup(areaG);
      if (sel?.kind === "province") {
        const pf = provinces.features.find((x) => x.properties.id === sel.id);
        if (pf) for (const ring of ringsOf(pf.geometry)) areaG.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ringPts(ring as number[][], R * 1.002)), 300, 0.0022 * Math.max(0.3, zk()), 4, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(cssColor("--brand")) })));
      }
      const area = st.area;
      if (area) {
        const pts = ringPts(area.geometry.coordinates[0] as number[][], R * 1.002);
        areaG.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: new THREE.Color(cssColor("--brand")), dashSize: 0.01, gapSize: 0.006 })));
        (areaG.children[areaG.children.length - 1] as THREE.Line).computeLineDistances();
      }
      const inArea = area && !(st.page === "domestic") ? new Set(routes.filter((r) => booleanIntersects({ type: "Feature", geometry: { type: "LineString", coordinates: r.coords }, properties: {} }, area)).map((r) => r.id)) : null;
      disposeGroup(flowsG); disposeGroup(hitG); disposeGroup(ripG);
      comets = []; ripples = []; flows = [];
      labels.forEach((l) => l.el.remove()); labels = [];
      callout?.el.remove(); callout = null; const keepT = vehicle?.t ?? 0; vehicle = null;
      // Domestic distribution keeps the same globe and camera; only the data changes.
      const b = dom ? buildDomestic(st.res, null, st.modeFilter) : buildGlobal(st.res, null, st.modeFilter, null, st.focusC, st.layers.samples);
      const pal: Record<string, THREE.Color> = Object.fromEntries((["sea", "rail", "road", "reefer", "transit", "air"] as DMode[]).map((m) => [m, new THREE.Color(cssColor(`--${m}`).replace(/rgba?\(([^)]+)\)/, (_, x) => `rgb(${x.split(",").slice(0, 3).join(",")})`))]));
      const byRoute = new Map<string, typeof b.lines.features>();
      const startOf = new Map<string, LngLat>();
      for (const f of b.lines.features) {
        const p = f.properties!;
        if (p.leg === 0 && p.used) startOf.set(p.rid, f.geometry.coordinates[0] as LngLat);
        if (!st.layers.routes && !p.sample) continue;
        if (pick ? p.rid !== pick : !p.used && !p.sample) continue;
        if (inArea && !inArea.has(p.rid)) continue;
        if (focusHub && domLinks.find((x) => x.id === p.rid)?.hub !== focusHub) continue;
        const arr = byRoute.get(p.rid) ?? []; arr.push(f); byRoute.set(p.rid, arr);
      }
      for (const [rid, fs] of byRoute) {
        fs.sort((a, c) => a.properties!.leg - c.properties!.leg);
        const p0 = fs[0].properties!;
        const legs = fs.map((f) => ({ dm: f.properties!.dm as DMode, pts: liftLeg(f.geometry.coordinates as LngLat[], 0.05) }));
        const total: THREE.Vector3[] = [], colors: THREE.Color[] = [];
        legs.forEach((l, i) => l.pts.forEach((v, k) => { if (i && !k) return; total.push(v); colors.push(pal[l.dm] ?? pal.sea); }));
        const first = fs[0].geometry.coordinates[0] as LngLat, lastF = fs[fs.length - 1].geometry.coordinates, last = lastF[lastF.length - 1] as LngLat;
        const r = routes.find((x) => x.id === rid), s = SAMPLE_FLOWS.find((x) => x.id === rid), dl = dom ? domLinks.find((x) => x.id === rid) : undefined;
        flows.push({ id: rid, sample: !!p0.sample, dom: !!dl, legs, total, colors, kt: Number(p0.kt), fault: fs.some((f) => f.properties!.fault), title: dl ? `${gateways[dl.gateway].fa} ← ${hubs[dl.hub].fa}` : s?.title ?? (r ? `${r.loadingFa} ← ${gateways[r.gateway].fa}` : rid), ends: [first, last], endNames: [fs[0].properties!.from, fs[fs.length - 1].properties!.to] });
      }
      const ends = new Map<string, { v: THREE.Vector3; c: THREE.Color; name: string }>();
      for (const f of flows) {
        const selected = pick === f.id;
        const w = Math.max(0.16, zoomK) * (dom ? 0.6 : 1) * (selected ? 0.0105 : f.sample ? 0.0042 : Math.min(0.009, 0.004 + Math.sqrt(Math.max(0, f.kt)) * 0.0007));
        for (const l of f.legs) {
          const curve = new THREE.CatmullRomCurve3(l.pts);
          const seg = Math.min(400, l.pts.length * 3);
          const col = pal[l.dm] ?? pal.sea;
          const core = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, w, 8, false), new THREE.ShaderMaterial({ uniforms: { uColor: { value: f.fault ? new THREE.Color("#ff3b3b") : col }, uOpacity: { value: selected ? 0.95 : f.sample ? 0.4 : 0.8 } }, vertexShader: PLAIN_VERT, fragmentShader: TRACK_FRAG, transparent: true, depthWrite: false }));
          const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, w * 3.2, 8, false), new THREE.ShaderMaterial({ uniforms: { uColor: { value: f.fault ? new THREE.Color("#ff4d4d") : col }, uOpacity: { value: selected ? 0.28 : f.fault ? 0.3 : 0.12 } }, vertexShader: PLAIN_VERT, fragmentShader: TRACK_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
          flowsG.add(glow, core);
          const hit = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(120, seg), 0.03, 5, false), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
          hit.userData = { rid: f.id, sample: f.sample, dom: f.dom, title: f.title };
          hitG.add(hit);
        }
        // Comet along the whole route, legs in order.
        const n = f.total.length;
        const pos = new Float32Array(n * 3), idx = new Float32Array(n), colA = new Float32Array(n * 3);
        f.total.forEach((v, i) => { pos.set([v.x, v.y, v.z], i * 3); idx[i] = i; colA.set([f.colors[i].r, f.colors[i].g, f.colors[i].b], i * 3); });
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aIndex", new THREE.BufferAttribute(idx, 1)); g.setAttribute("aColor", new THREE.BufferAttribute(colA, 3));
        const len = Math.max(12, Math.min(n * 0.22, 60));
        const mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: Math.random() * n }, uLength: { value: len }, uSize: { value: (selected ? 4.5 : 3) * Math.max(0.45, Math.min(1, zoomK)) }, uTotal: { value: n }, uOpacity: { value: 1 }, uPx: { value: renderer.getPixelRatio() } }, vertexShader: FLY_VERT, fragmentShader: FLY_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
        const pts = new THREE.Points(g, mat); pts.renderOrder = 5; flowsG.add(pts);
        const endV = f.total[n - 1], endC = f.colors[n - 1];
        const c = { mat, total: n, t: mat.uniforms.uTime.value as number, speed: (n / Math.max(6, Math.min(16, n / 18))) * (selected ? 0.8 : 1), ends: endV, fire: () => undefined as void };
        void endC;
        comets.push(c);
        ends.set(`o:${f.ends[0]}`, { v: ll2v(f.ends[0][0], f.ends[0][1]), c: f.colors[0], name: f.endNames[0] });
        ends.set(`d:${f.ends[1]}`, { v: ll2v(f.ends[1][0], f.ends[1][1]), c: endC, name: f.endNames[1] });
      }
      // Origins and destinations: constant ripples when a flow is picked, small labels otherwise only for Iran's gateways.
      const layer = labelsRef.current!;
      const addLabel = (v: THREE.Vector3, text: string, cls: string) => { const e = document.createElement("div"); e.className = `gz-elabel ${cls}`; e.textContent = text; layer.appendChild(e); labels.push({ el: e, v: v.clone().normalize().multiplyScalar(R * 1.01) }); };
      if (pick) {
        const f = flows[0];
        if (f) {
          addLabel(ll2v(f.ends[0][0], f.ends[0][1]), `مبدأ · ${f.endNames[0]}`, "end");
          addLabel(ll2v(f.ends[1][0], f.ends[1][1]), `مقصد · ${f.endNames[1]}`, "end");
          f.legs.slice(1).forEach((l) => addLabel(l.pts[0], "", "hop"));
          // Relations: thin arcs fan out from the picked flow's entry point to the start of every flow that shares
          // its entry point or origin country, each with a dot and its own travelling pulse (airline-routes style).
          const r = !dom ? routes.find((x) => x.id === f.id) : undefined;
          if (r) {
            const hub = ll2v(f.ends[1][0], f.ends[1][1], 1);
            const rel = routes.filter((x) => x.id !== r.id && startOf.has(x.id) && (x.gateway === r.gateway || x.country === r.country)).slice(0, 24);
            const fanCol = new THREE.Color(st.theme === "dark" ? "#9fc4ff" : "#4b3fb5");
            const org = ll2v(f.ends[0][0], f.ends[0][1], 1), seen = new Set<string>();
            rel.forEach((x, k) => {
              // Same entry point: arc from that entry to the other flow's origin. Same origin country: arc from here to its entry point.
              const sameGw = x.gateway === r.gateway;
              const o: LngLat = sameGw ? startOf.get(x.id)! : gateways[x.gateway].ll;
              const key = `${o[0].toFixed(1)},${o[1].toFixed(1)}`;
              if (seen.has(key)) return; seen.add(key);
              const from = sameGw ? hub : org;
              if (ll2v(o[0], o[1], 1).angleTo(from) < 0.01) return;
              const a0 = ll2v(o[0], o[1], 1), hubV = from;
              const n = 64, ang = a0.angleTo(hubV), pts: THREE.Vector3[] = [];
              for (let i = 0; i <= n; i++) { const t = i / n; pts.push(a0.clone().lerp(hubV, t).normalize().multiplyScalar(R * (1.003 + Math.sin(Math.PI * t) * Math.min(0.35, ang * 0.32)))); }
              const curve = new THREE.CatmullRomCurve3(pts);
              const line = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, zoomK * 0.0016, 4, false), new THREE.ShaderMaterial({ uniforms: { uColor: { value: fanCol }, uOpacity: { value: 0.55 } }, vertexShader: PLAIN_VERT, fragmentShader: TRACK_FRAG, transparent: true, depthWrite: false }));
              flowsG.add(line);
              const dot = new THREE.Mesh(new THREE.SphereGeometry(zoomK * 0.008, 12, 12), new THREE.MeshBasicMaterial({ color: fanCol }));
              dot.position.copy(pts[0]); flowsG.add(dot);
              const hit = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.025, 5, false), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
              hit.userData = { rid: x.id, sample: false, title: `مرتبط · ${x.loadingFa} ← ${gateways[x.gateway].fa}` };
              hitG.add(hit);
              const fp = new Float32Array((n + 1) * 3), fi = new Float32Array(n + 1), fc = new Float32Array((n + 1) * 3);
              pts.forEach((v, i) => { fp.set([v.x, v.y, v.z], i * 3); fi[i] = i; fc.set([fanCol.r, fanCol.g, fanCol.b], i * 3); });
              const g = new THREE.BufferGeometry();
              g.setAttribute("position", new THREE.BufferAttribute(fp, 3)); g.setAttribute("aIndex", new THREE.BufferAttribute(fi, 1)); g.setAttribute("aColor", new THREE.BufferAttribute(fc, 3));
              const mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: (k * 7) % n }, uLength: { value: 14 }, uSize: { value: 2.2 * Math.max(0.45, Math.min(1, zoomK)) }, uTotal: { value: n + 1 }, uOpacity: { value: 0.9 }, uPx: { value: renderer.getPixelRatio() } }, vertexShader: FLY_VERT, fragmentShader: FLY_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
              flowsG.add(new THREE.Points(g, mat));
              comets.push({ mat, total: n + 1, t: mat.uniforms.uTime.value as number, speed: 12, ends: hub, fire: () => undefined });
            });
          }
          if (st.follow) vehicle = { f, t: keepT };
        }
      } else {
        if (sel?.kind === "province") { const pp = provinceById[sel.id]; if (pp) addLabel(ll2v(pp.c[0], pp.c[1]), `استان ${pp.fa}`, "end"); }
        const gws = new Set<string>();
        for (const f of flows) if (!f.sample) { const l = dom ? domLinks.find((x) => x.id === f.id) : undefined; const r = dom ? undefined : routes.find((x) => x.id === f.id); if (l) gws.add(l.gateway); else if (r) gws.add(r.gateway); }
        for (const gw of gws) { const g = gateways[gw]; addLabel(ll2v(g.ll[0], g.ll[1]), g.fa, "gw"); }
        if (dom) for (const f of flows) { const l = domLinks.find((x) => x.id === f.id); if (l && !gws.has(`h:${l.hub}`)) { gws.add(`h:${l.hub}`); addLabel(ll2v(hubs[l.hub].ll[0], hubs[l.hub].ll[1]), hubs[l.hub].fa, "gw"); } }
      }
      needs = true;
    };

    // ── Camera flights ──
    let flight: { from: THREE.Vector3; to: THREE.Vector3; d0: number; d1: number; t0: number; dur: number } | null = null;
    const fly = (lng: number, lat: number, dist: number, dur = 1800) => {
      const to = ll2v(lng, lat, 1).normalize();
      flight = { from: camera.position.clone().normalize(), to, d0: camera.position.length(), d1: dist, t0: performance.now(), dur: reduce ? 1 : dur };
    };
    // Arrive from deep space, then settle over the corridors.
    camera.position.copy(ll2v(10, 18, 1).normalize().multiplyScalar(14));
    fly(52, 30, 6.2, 3600);
    (window as unknown as { __gzEarth?: unknown }).__gzEarth = { fly, renderer };
    api.current = { setData, fly };

    // ── Picking: a click stops the turning for good; a click on a flow picks it ──
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let down: { x: number; y: number } | null = null;
    const pickAt = (cx: number, cy: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hits = ray.intersectObjects(hitG.children, false);
      const eh = ray.intersectObject(earth, false)[0];
      const h = hits.find((x) => !eh || x.distance <= eh.distance + 0.02);
      return { h, eh };
    };
    // ── Area drawing on the globe itself: the view never switches ──
    let drawScreen: [number, number] | null = null;
    const redrawDraft = (cursor?: LngLat) => {
      disposeGroup(drawG);
      const pts = cursor ? [...drawPts, cursor] : drawPts;
      if (!pts.length) return;
      const col = new THREE.Color(cssColor("--brand"));
      if (pts.length > 1) drawG.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ringPts(pts as unknown as number[][], R * 1.003)), new THREE.LineBasicMaterial({ color: col })));
      for (const p of drawPts) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.007, 10, 10), new THREE.MeshBasicMaterial({ color: col })); m.position.copy(ll2v(p[0], p[1], R * 1.003)); drawG.add(m); }
      needs = true;
    };
    const finishArea = (ring: LngLat[]) => {
      const closed = [...ring, ring[0]];
      drawPts = []; drawScreen = null; redrawDraft();
      useApp.getState().set({ area: { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [closed] } } as Feature<Polygon>, drawing: null, selection: null });
    };
    const addDrawPoint = (ll: LngLat, x: number, y: number) => {
      const mode = useApp.getState().drawing;
      if (mode === "polygon") {
        if (drawPts.length >= 3 && drawScreen && Math.hypot(x - drawScreen[0], y - drawScreen[1]) < 14) { finishArea(drawPts); return; }
        if (!drawPts.length) drawScreen = [x, y];
        drawPts.push(ll); redrawDraft(); return;
      }
      if (!drawPts.length) { drawPts.push(ll); redrawDraft(); return; }
      const a = drawPts[0];
      if (mode === "rectangle") finishArea([a, [ll[0], a[1]], ll, [a[0], ll[1]]]);
      else { const r = Math.hypot(ll[0] - a[0], ll[1] - a[1]); finishArea(Array.from({ length: 48 }, (_, i) => [a[0] + (r * Math.cos((i / 48) * Math.PI * 2)) / Math.cos(a[1] * DEG), a[1] + r * Math.sin((i / 48) * Math.PI * 2)] as LngLat)); }
    };
    const unsubDraw = useApp.subscribe((s2, prev) => { if (s2.drawing !== prev.drawing) { drawPts = []; drawScreen = null; redrawDraft(); controls.enableRotate = true; } });
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; controls.autoRotate = false; flight = null; };
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) { down = null; return; }
      down = null;
      const st = useApp.getState();
      if (st.panel && window.innerWidth >= 768) st.set({ panel: null });
      const { h, eh } = pickAt(e.clientX, e.clientY);
      if (st.drawing) { if (eh) addDrawPoint(v2ll(eh.point), e.clientX, e.clientY); return; }
      if (!h && eh) {
        const ll = v2ll(eh.point);
        const pf = ll[0] > 43 && ll[0] < 64 && ll[1] > 24 && ll[1] < 40.5 ? provinces.features.find((x) => booleanPointInPolygon(ll, x)) : undefined;
        if (pf) { st.select({ kind: "province", id: pf.properties.id }); return; }
      }
      if (h) { const u = h.object.userData as { rid: string; sample: boolean; dom?: boolean }; st.select(u.dom ? { kind: "domlink", id: u.rid } : u.sample ? { kind: "sample", id: u.rid } : { kind: "route", id: u.rid }); }
      else if (st.selection) st.select(null);
    };
    let lastMove = 0;
    const onMove = (e: PointerEvent) => {
      if (down || performance.now() - lastMove < 50) return;
      lastMove = performance.now();
      if (useApp.getState().drawing) { const { eh } = pickAt(e.clientX, e.clientY); renderer.domElement.style.cursor = "crosshair"; if (eh && drawPts.length) redrawDraft(v2ll(eh.point)); return; }
      const { h } = pickAt(e.clientX, e.clientY);
      renderer.domElement.style.cursor = h ? "pointer" : "grab";
      const rect = el.getBoundingClientRect();
      setHover(h ? { x: e.clientX - rect.left, y: e.clientY - rect.top, text: (h.object.userData as { title: string }).title } : null);
    };
    const onLeave = () => setHover(null);
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerleave", onLeave);
    controls.addEventListener("change", () => { needs = true; });

    const onResize = () => { renderer.setSize(el.clientWidth, el.clientHeight); camera.aspect = el.clientWidth / el.clientHeight; camera.updateProjectionMatrix(); needs = true; };
    const ro = new ResizeObserver(onResize); ro.observe(el);

    // ── Look: theme, real vs atlas ──
    const applyLook = () => {
      const st = useApp.getState();
      const dark = st.theme === "dark";
      const isAtlas = st.projection === "atlas";
      const focus = st.selection?.kind === "route" || st.selection?.kind === "sample" || st.selection?.kind === "domlink";
      earth.material = isAtlas ? atlasMat : realMat;
      amb.visible = key.visible = isAtlas;
      key.position.copy(camera.position).normalize().multiplyScalar(10).add(new THREE.Vector3(2, 3, 0));
      realMat.uniforms.ambient.value = dark ? 0.06 : 0.16;
      realMat.uniforms.nightBoost.value = dark ? 2.4 : 1.6;
      // A pick dims the globe so the route reads; light theme stays light so the panels stay readable.
      realMat.uniforms.focus.value = focus ? (dark ? 1 : 0.45) : 0;
      atlasMat.color.set(focus ? (dark ? 0x9fb0c8 : 0xd6dde8) : 0xffffff);
      stars.visible = dark;
      atmoMat.uniforms.k.value = dark ? 0.8 : 0.55;
      el.dataset.look = dark ? "space" : "light";
      borderMat.color.set(dark ? 0xdfe8ff : 0x2a2350); borderMat.opacity = dark ? 0.45 : 0.5;
      needs = true;
    };
    api.current = { setData: () => { setData(); applyLook(); }, fly };
    setData(); applyLook();

    // ── Frame loop ──
    const tmp = new THREE.Vector3();
    let raf = 0, last = performance.now(), sunAt = 0, lastRebuild = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (flight) {
        const k = Math.min(1, (now - flight.t0) / flight.dur), e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
        const dir = new THREE.Vector3().copy(flight.from).lerp(flight.to, e).normalize();
        if (dir.lengthSq() < 1e-6) dir.copy(flight.to);
        const lift = Math.sin(Math.PI * e) * Math.min(2.2, flight.from.angleTo(flight.to) * 1.6);
        camera.position.copy(dir.multiplyScalar(flight.d0 + (flight.d1 - flight.d0) * e + lift));
        camera.lookAt(0, 0, 0);
        if (k >= 1) flight = null;
        needs = true;
      }
      controls.update();
      if (!flight && Math.round(Math.log2(zk()) * 3) !== zoomBucket && now - lastRebuild > 250) { lastRebuild = now; setData(); }
      if (now - sunAt > 60000) { sunAt = now; realMat.uniforms.sunDir.value = sun(); }
      const st = useApp.getState();
      const moving = st.animate && !reduce;
      if (moving) {
        for (const c of comets) { c.t += dt * c.speed; if (c.t >= c.total) { c.t -= c.total; c.fire(); } c.mat.uniforms.uTime.value = c.t; }
        for (let i = ripples.length - 1; i >= 0; i--) {
          const r = ripples[i];
          r.p += dt * 0.75;
          if (r.p >= 1) { if (r.loop) r.p -= 1; else { ripG.remove(r.g); r.wall.geometry.dispose(); r.ring.geometry.dispose(); r.wm.dispose(); r.rm.dispose(); ripples.splice(i, 1); continue; } }
          const p = Math.max(0, r.p), s = 0.008 + p * 0.07;
          r.g.visible = r.p >= 0;
          r.wall.scale.set(s, 1, s); r.ring.scale.set(s, 1, s);
          r.wm.uniforms.uFade.value = (1 - p) * 0.9; r.rm.uniforms.uFade.value = (1 - p) * 0.8;
        }
        needs = true;
      }
      // Follow the shipment: a marker rides the route leg by leg and the camera keeps it in view.
      if (vehicle && !reduce) {
        const f = vehicle.f, n = f.total.length;
        vehicle.t = Math.min(n - 1, vehicle.t + dt * Math.max(18, n / 6));
        const i = Math.floor(vehicle.t), v = f.total[i].clone().lerp(f.total[Math.min(n - 1, i + 1)], vehicle.t - i);
        if (!vehicle.el) {
          const e = document.createElement("div"); e.className = "gz-elabel veh"; labelsRef.current!.appendChild(e); vehicle.el = e;
          labels.push({ el: e, v });
        }
        const lab = labels.find((l) => l.el === vehicle!.el)!; lab.v = v;
        let acc = 0, leg = 0; for (let k = 0; k < f.legs.length; k++) { acc += f.legs[k].pts.length - (k ? 1 : 0); if (i < acc) { leg = k; break; } leg = k; }
        vehicle.el.dataset.mode = f.legs[leg].dm;
        vehicle.el.style.setProperty("--c", `#${f.colors[i].getHexString()}`);
        if (st.followHop !== leg) st.set({ followHop: leg });
        if (!controls.autoRotate && !flight && !down) { const d = camera.position.length(); camera.position.lerp(v.clone().normalize().multiplyScalar(Math.min(d, 3.6)), 0.04); camera.lookAt(0, 0, 0); }
        if (vehicle.t >= n - 1) { vehicle.t = 0; if (st.followHop !== f.legs.length) st.set({ followHop: f.legs.length }); }
        needs = true;
      }
      if (!needs && !controls.autoRotate) return;
      needs = false;
      stars.rotation.y += dt * 0.004;
      bordersG.visible = camera.position.length() < 4.4 || st.page === "domestic";
      renderer.render(scene, camera);
      // HTML labels follow the globe; hidden on the far side.
      const w = el.clientWidth, h = el.clientHeight, camDir = camera.position.clone().normalize();
      const place = (e: HTMLElement, v: THREE.Vector3) => {
        const facing = v.clone().normalize().dot(camDir) > 0.18;
        tmp.copy(v).project(camera);
        e.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * w}px, ${(-tmp.y * 0.5 + 0.5) * h}px)`;
        e.style.opacity = facing ? "1" : "0";
      };
      const taken: [number, number][] = [];
      for (const l of labels) {
        place(l.el, l.v);
        if (!l.el.classList.contains("gw")) continue;
        const x = (tmp.x * 0.5 + 0.5) * w, y = (-tmp.y * 0.5 + 0.5) * h;
        // Labels that would collide with one already shown wait until the user zooms in.
        if (taken.some(([a, b]) => Math.abs(a - x) < 78 && Math.abs(b - y) < 22)) l.el.style.opacity = "0";
        else if (l.el.style.opacity === "1") taken.push([x, y]);
      }
      if (callout) { place(callout.el, callout.v); const x = (tmp.x * 0.5 + 0.5) * w; callout.el.classList.toggle("flip", x > w * 0.55); }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); unsubDraw();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerleave", onLeave);
      disposeGroup(flowsG); disposeGroup(hitG); disposeGroup(ripG);
      labels.forEach((l) => l.el.remove()); callout?.el.remove();
      [dayT, nightT, normalT, specT].forEach((t) => t.dispose());
      renderer.dispose(); renderer.domElement.remove();
      api.current = null;
      delete (window as unknown as { __gzEarth?: unknown }).__gzEarth;
    };
  }, []);

  // Rebuild flows on data, selection and filters; fly to a picked flow.
  const page = useApp((s) => s.page), follow = useApp((s) => s.follow);
  const area = useApp((s) => s.area);
  useEffect(() => { api.current?.setData(); }, [res, selection, modeFilter, layers, focusC, theme, projection, animate, page, follow, area]);
  // Domestic distribution: same globe, camera eases over Iran; the global corridor returns to the wider view.
  const firstPage = useRef(true);
  useEffect(() => { if (firstPage.current) { firstPage.current = false; return; } if (page === "domestic") api.current?.fly(54, 32.5, 3.3); else api.current?.fly(52, 30, 6.2); }, [page]);
  useEffect(() => {
    if (!api.current || !selection) return;
    let coords: LngLat[] = [];
    if (selection.kind === "route") coords = routes.find((x) => x.id === selection.id)?.coords ?? [];
    if (selection.kind === "sample") coords = SAMPLE_FLOWS.find((x) => x.id === selection.id)?.legs.flatMap((l) => sampleCoords(l)) ?? [];
    if (selection.kind === "gateway") coords = [gateways[selection.id].ll];
    if (selection.kind === "domlink") coords = domLinks.find((x) => x.id === selection.id)?.legs.flatMap((l) => l.coords) ?? [];
    if (selection.kind === "hub") coords = [hubs[selection.id].ll];
    if (selection.kind === "province") { const pf = provinces.features.find((x) => x.properties.id === selection.id); if (pf) coords = ringsOf2(pf.geometry).flat() as LngLat[]; }
    if (!coords.length) return;
    const c = new THREE.Vector3();
    coords.forEach(([x, y]) => c.add(ll2v(x, y, 1)));
    const spread = Math.max(...coords.map(([x, y]) => ll2v(x, y, 1).angleTo(c.clone().normalize())));
    const [lng, lat] = v2ll(c);
    // Aim a little south of the route so it sits in the upper half, clear of the bottom sheet.
    const sp = spread / DEG;
    api.current.fly(lng, lat, Math.min(9, Math.max(2.4, 2.25 + spread * 5)));
  }, [selection]);

  return (
    <div ref={host} className="gz-earth absolute inset-0" data-atlas={atlas ? "1" : "0"}>
      <div ref={labelsRef} className="gz-elabels" aria-hidden />
      {hover && <div className="gz-etip" style={{ transform: `translate(${hover.x + 14}px, ${hover.y + 12}px)` }}>{hover.text}<span>برای دیدن مسیر کلیک کنید</span></div>}
      <div className="gz-eattr">Earth textures © Solar System Scope (CC BY 4.0)</div>
    </div>
  );
}
