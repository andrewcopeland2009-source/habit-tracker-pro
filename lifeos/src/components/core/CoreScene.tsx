"use client";
/**
 * Life Core — WebGL scene (React Three Fiber).
 * One point cloud holds every cluster particle; per-system uniforms (detail, focus, pulse) drive visibility and
 * emphasis on the GPU so playback and selection animate without rebuilding geometry. Pathways are shader lines
 * with travelling pulses. Particle detail encodes how much has been RECORDED for a system — never a judgement.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Html, PerformanceMonitor, AdaptiveDpr } from "@react-three/drei";
import * as THREE from "three";
import { SYSTEMS, systemAnchor, type SystemKey } from "@/lib/systems";

export type Quality = "low" | "medium" | "high" | "cinematic";
const N_SYS = SYSTEMS.length; // 12; index 12 = central core
const PER_CLUSTER: Record<Quality, number> = { low: 160, medium: 340, high: 650, cinematic: 1100 };
const CORE_PTS: Record<Quality, number> = { low: 400, medium: 900, high: 1600, cinematic: 2600 };

export interface SceneProps {
  detail: number[]; // 0..1 per system — share of structure revealed by recorded data
  hasData: boolean[];
  pulse: number[]; // 0..1 per system, decays
  selected: SystemKey | null;
  hovered: SystemKey | null;
  isolate: boolean;
  links: { a: number; b: number; kind: "structural" | "correlation" }[];
  goals: number[]; // active goals per system
  quality: Quality;
  reduceMotion: boolean;
  resetToken: number;
  showLabels: boolean;
  onSelect: (k: SystemKey | null) => void;
  onHover: (k: SystemKey | null) => void;
}

function rand(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const pointsVert = /* glsl */ `
  attribute float aSys; attribute float aThr; attribute float aSize; attribute vec3 aColor; attribute float aPhase; attribute float aNode;
  uniform float uTime; uniform float uDetail[13]; uniform float uFocus[13]; uniform float uPulse[13]; uniform float uHas[13];
  uniform float uPixelRatio; uniform float uMotion;
  varying vec3 vColor; varying float vAlpha;
  void main() {
    int s = int(aSys + 0.5);
    float detail = uDetail[s]; float focus = uFocus[s]; float pulse = uPulse[s]; float has = uHas[s];
    vec3 p = position;
    p += vec3(sin(uTime * .55 + aPhase), cos(uTime * .47 + aPhase * 1.3), sin(uTime * .39 + aPhase * .7)) * .05 * uMotion;
    // Pulse: brief outward breath of the cluster
    p += normalize(p + 0.0001) * pulse * .12 * sin(aPhase + uTime * 6.0);
    float visible = aNode > .5 ? 1. : smoothstep(aThr - .03, aThr, detail);
    vec3 neutral = vec3(.36, .38, .42);
    vColor = mix(neutral, aColor, has) + pulse * .55;
    vAlpha = visible * (.08 + .92 * focus) * (aNode > .5 ? .9 : .5) * (has > .5 ? 1. : .5) * (s == 12 ? .45 : 1.);
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_PointSize = aSize * uPixelRatio * (64. / -mv.z) * (1. + pulse * .9) * (1. + focus * .15);
    gl_Position = projectionMatrix * mv;
  }`;
const pointsFrag = /* glsl */ `
  varying vec3 vColor; varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - .5);
    float a = smoothstep(.5, .0, d);
    a = pow(a, 2.2);
    if (a * vAlpha < .01) discard;
    gl_FragColor = vec4(vColor, a * vAlpha);
  }`;

const lineVert = /* glsl */ `
  attribute float aU; varying float vU;
  void main() { vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const lineFrag = /* glsl */ `
  uniform float uTime; uniform vec3 uColorA; uniform vec3 uColorB; uniform float uAlpha; uniform float uSpeed; uniform float uOffset; uniform float uPulseOn;
  varying float vU;
  void main() {
    float t = fract(uTime * uSpeed + uOffset);
    float glow = smoothstep(.07, .0, abs(vU - t)) * uPulseOn;
    vec3 col = mix(uColorA, uColorB, vU);
    float a = uAlpha * (.32 + glow * 1.8);
    gl_FragColor = vec4(col + glow * .4, a);
  }`;

function useClusterGeometry(quality: Quality) {
  return useMemo(() => {
    const per = PER_CLUSTER[quality];
    const core = CORE_PTS[quality];
    const nodes = 5;
    const total = per * N_SYS + nodes * N_SYS + core;
    const pos = new Float32Array(total * 3), col = new Float32Array(total * 3);
    const sys = new Float32Array(total), thr = new Float32Array(total), size = new Float32Array(total), phase = new Float32Array(total), node = new Float32Array(total);
    const r = rand(7);
    let k = 0;
    const c = new THREE.Color();
    SYSTEMS.forEach((s, i) => {
      const [ax, ay, az] = systemAnchor(i);
      c.set(s.color);
      // Spiral galaxy-like cluster: denser core, arms, outer haze. Threshold ordered from centre outwards so detail grows from the inside.
      for (let j = 0; j < per; j++) {
        const t = j / per;
        const arm = j % 3;
        const ang = t * Math.PI * 6 + arm * ((Math.PI * 2) / 3) + r() * 0.6;
        const rad = 0.15 + Math.pow(t, 0.8) * 1.35 + r() * 0.12;
        const h = (r() - 0.5) * 0.5 * (1 - t * 0.5);
        pos[k * 3] = ax + Math.cos(ang) * rad;
        pos[k * 3 + 1] = ay + h + Math.sin(ang * 0.5) * 0.15;
        pos[k * 3 + 2] = az + Math.sin(ang) * rad;
        col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
        sys[k] = i; thr[k] = Math.min(0.98, t * 0.92 + r() * 0.08); size[k] = 0.8 + r() * 1.4; phase[k] = r() * 6.28; node[k] = 0;
        k++;
      }
      for (let j = 0; j < nodes; j++) {
        const ang = (j / nodes) * Math.PI * 2;
        const rad = j === 0 ? 0 : 0.55 + r() * 0.3;
        pos[k * 3] = ax + Math.cos(ang) * rad; pos[k * 3 + 1] = ay + (r() - 0.5) * 0.3; pos[k * 3 + 2] = az + Math.sin(ang) * rad;
        col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
        sys[k] = i; thr[k] = 0; size[k] = j === 0 ? 7 : 4; phase[k] = r() * 6.28; node[k] = 1;
        k++;
      }
    });
    // Central reactor shell
    c.set("#E8EAED");
    for (let j = 0; j < core; j++) {
      const u = r() * 2 - 1, th = r() * Math.PI * 2;
      const shell = j % 4 === 0 ? 0.6 : 1.5 + r() * 0.25;
      const sq = Math.sqrt(1 - u * u);
      pos[k * 3] = Math.cos(th) * sq * shell; pos[k * 3 + 1] = u * shell * 0.9; pos[k * 3 + 2] = Math.sin(th) * sq * shell;
      const accent = j % 9 === 0;
      col[k * 3] = accent ? 0.85 : c.r; col[k * 3 + 1] = accent ? 1 : c.g; col[k * 3 + 2] = accent ? 0.26 : c.b;
      sys[k] = 12; thr[k] = 0; size[k] = 0.8 + r() * 1.2; phase[k] = r() * 6.28; node[k] = 1;
      k++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
    g.setAttribute("aSys", new THREE.BufferAttribute(sys, 1));
    g.setAttribute("aThr", new THREE.BufferAttribute(thr, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    g.setAttribute("aNode", new THREE.BufferAttribute(node, 1));
    g.computeBoundingSphere();
    return g;
  }, [quality]);
}

function Particles(p: { detail: number[]; hasData: boolean[]; focus: number[]; pulse: number[]; quality: Quality; motion: number }) {
  const geom = useClusterGeometry(p.quality);
  const gl = useThree((s) => s.gl);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: pointsVert,
        fragmentShader: pointsFrag,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 }, uDetail: { value: new Array(13).fill(0) }, uFocus: { value: new Array(13).fill(1) },
          uPulse: { value: new Array(13).fill(0) }, uHas: { value: new Array(13).fill(0) }, uPixelRatio: { value: 1 }, uMotion: { value: 1 },
        },
      }),
    [],
  );
  const cur = useRef({ detail: new Array(13).fill(0), focus: new Array(13).fill(1) });
  useEffect(() => () => { geom.dispose(); }, [geom]);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame((state, dt) => {
    const u = mat.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uPixelRatio.value = gl.getPixelRatio();
    u.uMotion.value = p.motion;
    const k = 1 - Math.pow(0.0015, dt); // frame-rate independent easing
    for (let i = 0; i < 13; i++) {
      const td = i === 12 ? 1 : p.detail[i] ?? 0;
      const tf = i === 12 ? Math.max(0.35, Math.max(...p.focus)) : p.focus[i] ?? 1;
      cur.current.detail[i] += (td - cur.current.detail[i]) * k;
      cur.current.focus[i] += (tf - cur.current.focus[i]) * k;
      u.uDetail.value[i] = cur.current.detail[i];
      u.uFocus.value[i] = cur.current.focus[i];
      u.uPulse.value[i] = i === 12 ? Math.max(...p.pulse) * 0.6 : p.pulse[i] ?? 0;
      u.uHas.value[i] = i === 12 ? 1 : p.hasData[i] ? 1 : 0;
    }
  });
  return <points geometry={geom} material={mat} frustumCulled={false} />;
}

function Pathway({ a, b, colorA, colorB, alpha, offset, kind, motion }: { a: THREE.Vector3; b: THREE.Vector3; colorA: string; colorB: string; alpha: number; offset: number; kind: string; motion: number }) {
  const line = useMemo(() => {
    const mid = a.clone().add(b).multiplyScalar(0.5);
    mid.multiplyScalar(kind === "core" ? 0.6 : 0.35).add(new THREE.Vector3(0, kind === "correlation" ? 1.8 : 0.6, 0));
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const pts = curve.getPoints(80);
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    g.setAttribute("aU", new THREE.BufferAttribute(new Float32Array(pts.map((_, i) => i / (pts.length - 1))), 1));
    const m = new THREE.ShaderMaterial({
      vertexShader: lineVert, fragmentShader: lineFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uColorA: { value: new THREE.Color(colorA) }, uColorB: { value: new THREE.Color(colorB) }, uAlpha: { value: 0 }, uSpeed: { value: kind === "correlation" ? 0.22 : 0.12 }, uOffset: { value: offset }, uPulseOn: { value: 1 } },
    });
    return new THREE.Line(g, m);
  }, [a, b, colorA, colorB, kind, offset]);
  const cur = useRef(0);
  useEffect(() => () => { line.geometry.dispose(); (line.material as THREE.Material).dispose(); }, [line]);
  useFrame((s, dt) => {
    const m = line.material as THREE.ShaderMaterial;
    cur.current += (alpha - cur.current) * (1 - Math.pow(0.002, dt));
    m.uniforms.uAlpha.value = cur.current;
    m.uniforms.uTime.value = s.clock.elapsedTime * motion;
    m.uniforms.uPulseOn.value = motion > 0 ? 1 : 0;
  });
  return <primitive object={line} />;
}

function Rings({ motion }: { motion: number }) {
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!g.current) return;
    g.current.children.forEach((c, i) => { c.rotation.z += dt * 0.05 * (i % 2 ? -1 : 1) * motion; });
  });
  const rings = [
    { r: 2.4, tilt: [Math.PI / 2.2, 0, 0], o: 0.25 },
    { r: 3.1, tilt: [Math.PI / 1.8, 0.4, 0], o: 0.14 },
    { r: 8.2, tilt: [Math.PI / 2, 0, 0], o: 0.08 },
    { r: 9.4, tilt: [Math.PI / 2.05, 0.08, 0], o: 0.05 },
  ];
  return (
    <group ref={g}>
      {rings.map((r, i) => (
        <mesh key={i} rotation={r.tilt as [number, number, number]}>
          <torusGeometry args={[r.r, 0.004, 4, 220]} />
          <meshBasicMaterial color={i < 2 ? "#D9FF43" : "#9299A3"} transparent opacity={r.o} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function CoreFrame({ motion, pulse }: { motion: number; pulse: number }) {
  const m = useRef<THREE.LineSegments>(null);
  const geom = useMemo(() => new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.05, 1)), []);
  useEffect(() => () => geom.dispose(), [geom]);
  useFrame((_, dt) => {
    if (!m.current) return;
    m.current.rotation.y += dt * 0.12 * motion;
    m.current.rotation.x += dt * 0.04 * motion;
    const s = 1 + pulse * 0.08;
    m.current.scale.setScalar(s);
  });
  return (
    <lineSegments ref={m} geometry={geom}>
      <lineBasicMaterial color="#D9FF43" transparent opacity={0.35} />
    </lineSegments>
  );
}

function GoalMarker({ pos, color, i, motion }: { pos: THREE.Vector3; color: string; i: number; motion: number }) {
  const m = useRef<THREE.Mesh>(null);
  useFrame((s) => {
    if (!m.current) return;
    const t = s.clock.elapsedTime * 0.6 * motion + i * 2.1;
    m.current.position.set(pos.x + Math.cos(t) * 1.9, pos.y + 0.9 + Math.sin(t * 2) * 0.1, pos.z + Math.sin(t) * 1.9);
    m.current.rotation.y = t * 2;
  });
  return (
    <mesh ref={m}>
      <octahedronGeometry args={[0.12, 0]} />
      <meshBasicMaterial color={color} wireframe />
    </mesh>
  );
}

function CameraRig({ selected, resetToken, reduce }: { selected: number | null; resetToken: number; reduce: boolean }) {
  const { camera, controls } = useThree() as unknown as { camera: THREE.PerspectiveCamera; controls: any };
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  useEffect(() => {
    if (selected == null) {
      goal.current = { pos: new THREE.Vector3(0, 6.5, 15.5), target: new THREE.Vector3(0, 0, 0) };
    } else {
      const [x, y, z] = systemAnchor(selected);
      const a = new THREE.Vector3(x, y, z);
      const dir = a.clone().setY(0).normalize();
      goal.current = { pos: a.clone().add(dir.multiplyScalar(4.6)).add(new THREE.Vector3(0, 2.2, 0)), target: a };
    }
  }, [selected, resetToken]);
  useFrame((_, dt) => {
    if (!goal.current || !controls) return;
    const k = reduce ? 1 : 1 - Math.pow(0.02, dt);
    camera.position.lerp(goal.current.pos, k);
    controls.target.lerp(goal.current.target, k);
    controls.update();
    if (camera.position.distanceTo(goal.current.pos) < 0.02 && controls.target.distanceTo(goal.current.target) < 0.02) goal.current = null; // release to user
  });
  return null;
}

function Scene(p: SceneProps & { setQualityDown: () => void }) {
  const motion = p.reduceMotion ? 0 : 1;
  const selIdx = p.selected ? SYSTEMS.findIndex((s) => s.key === p.selected) : null;
  const hovIdx = p.hovered ? SYSTEMS.findIndex((s) => s.key === p.hovered) : null;
  const anchors = useMemo(() => SYSTEMS.map((_, i) => new THREE.Vector3(...systemAnchor(i))), []);
  const origin = useMemo(() => new THREE.Vector3(0, 0, 0), []);
  const related = useMemo(() => {
    const set = new Set<number>();
    if (selIdx == null) return set;
    set.add(selIdx);
    for (const l of p.links) { if (l.a === selIdx) set.add(l.b); if (l.b === selIdx) set.add(l.a); }
    return set;
  }, [selIdx, p.links]);
  const focus = SYSTEMS.map((_, i) => (selIdx == null ? (hovIdx == null || hovIdx === i ? 1 : 0.55) : i === selIdx ? 1 : related.has(i) ? (p.isolate ? 0.12 : 0.6) : p.isolate ? 0.03 : 0.2));

  return (
    <>
      <color attach="background" args={["#08090B"]} />
      <fog attach="fog" args={["#08090B", 18, 38]} />
      <Particles detail={p.detail} hasData={p.hasData} focus={focus} pulse={p.pulse} quality={p.quality} motion={motion} />
      <CoreFrame motion={motion} pulse={Math.max(0, ...p.pulse)} />
      <Rings motion={motion} />
      {anchors.map((a, i) => (
        <Pathway key={`core-${i}`} a={origin} b={a} colorA="#D9FF43" colorB={SYSTEMS[i].color} alpha={(selIdx == null ? 0.5 : i === selIdx ? 1 : 0.08) * (p.hasData[i] ? 1 : 0.4)} offset={i / 12} kind="core" motion={motion} />
      ))}
      {p.links.map((l, i) => {
        const on = selIdx == null ? 0.55 : l.a === selIdx || l.b === selIdx ? 1.4 : p.isolate ? 0 : 0.06;
        return <Pathway key={`l-${i}`} a={anchors[l.a]} b={anchors[l.b]} colorA={SYSTEMS[l.a].color} colorB={SYSTEMS[l.b].color} alpha={on * (l.kind === "correlation" ? 1.3 : 0.8)} offset={(i * 0.137) % 1} kind={l.kind} motion={motion} />;
      })}
      {SYSTEMS.map((s, i) =>
        Array.from({ length: Math.min(3, p.goals[i] ?? 0) }).map((_, j) => <GoalMarker key={`${s.key}-${j}`} pos={anchors[i]} color={s.color} i={j} motion={motion} />),
      )}
      {SYSTEMS.map((s, i) => (
        <group key={s.key} position={anchors[i]}>
          <mesh
            onPointerOver={(e) => { e.stopPropagation(); p.onHover(s.key); document.body.style.cursor = "pointer"; }}
            onPointerOut={() => { p.onHover(null); document.body.style.cursor = ""; }}
            onClick={(e) => { e.stopPropagation(); p.onSelect(p.selected === s.key ? null : s.key); }}
          >
            <sphereGeometry args={[1.35, 12, 12]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          {p.showLabels && (
            <Html position={[0, 1.55, 0]} center distanceFactor={14} style={{ pointerEvents: "none" }} zIndexRange={[20, 0]}>
              <div className="whitespace-nowrap font-mono text-[11px] tracking-[.16em] uppercase transition-opacity duration-300" style={{ color: s.color, opacity: focus[i] < 0.3 ? 0.15 : 0.9 }}>
                <span className="text-ink-3">{s.code}</span> {s.label}
              </div>
            </Html>
          )}
        </group>
      ))}
      <CameraRig selected={selIdx} resetToken={p.resetToken} reduce={p.reduceMotion} />
      <OrbitControls makeDefault enablePan enableDamping dampingFactor={0.08} minDistance={4} maxDistance={30} autoRotate={!p.reduceMotion && p.selected == null} autoRotateSpeed={0.35} />
      <PerformanceMonitor onDecline={p.setQualityDown} />
      <AdaptiveDpr pixelated={false} />
    </>
  );
}

export default function CoreScene(props: SceneProps) {
  const [q, setQ] = useState<Quality>(props.quality);
  const [visible, setVisible] = useState(true);
  useEffect(() => setQ(props.quality), [props.quality]);
  useEffect(() => {
    const f = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, []);
  const down = () => setQ((cur) => (cur === "cinematic" ? "high" : cur === "high" ? "medium" : "low"));
  const dpr: [number, number] = q === "low" ? [1, 1] : q === "medium" ? [1, 1.5] : [1, 2];
  return (
    <Canvas
      frameloop={visible ? "always" : "never"}
      dpr={dpr}
      camera={{ position: [0, 6.5, 15.5], fov: 45, near: 0.1, far: 100 }}
      gl={{ antialias: q !== "low", powerPreference: "high-performance", alpha: false }}
      onPointerMissed={() => props.onSelect(null)}
      aria-label="Interactive 3D Life Core visualization"
    >
      <Scene {...props} quality={q} setQualityDown={down} />
    </Canvas>
  );
}
