// Gebirge im Alpenglühen: ein Canvas, Höhen aus Rauschen im Vertex-Shader.
// Der Zeiger führt das Licht, ein Klick schickt eine Welle los, hinter der ein neuer Berg wächst.
import {
  WebGLRenderer, Scene, PerspectiveCamera, PlaneGeometry, ShaderMaterial, Mesh, BufferAttribute,
  Vector2, Vector3, Color, Raycaster, Plane, LinearSRGBColorSpace,
} from 'three';
import { raster, koernung } from './hoehen.js';

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec2 mod289(vec2 x){return x-floor(x*(1.0/289.0))*289.0;}
vec3 permute(vec3 x){return mod289(((x*34.0)+1.0)*x);}
float snoise(vec2 v){
  const vec4 C=vec4(0.211324865405187,0.366025403784439,-0.577350269189626,0.024390243902439);
  vec2 i=floor(v+dot(v,C.yy)); vec2 x0=v-i+dot(i,C.xx);
  vec2 i1=(x0.x>x0.y)?vec2(1.0,0.0):vec2(0.0,1.0);
  vec4 x12=x0.xyxy+C.xxzz; x12.xy-=i1; i=mod289(i);
  vec3 p=permute(permute(i.y+vec3(0.0,i1.y,1.0))+i.x+vec3(0.0,i1.x,1.0));
  vec3 m=max(0.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.0);
  m=m*m; m=m*m;
  vec3 x=2.0*fract(p*C.www)-1.0; vec3 h=abs(x)-0.5; vec3 ox=floor(x+0.5); vec3 a0=x-ox;
  m*=1.79284291400159-0.85373472095314*(a0*a0+h*h);
  vec3 g; g.x=a0.x*x0.x+h.x*x0.y; g.yz=a0.yz*x12.xz+h.yz*x12.yw;
  return 130.0*dot(m,g);
}
`;

const vertex = /* glsl */ `
attribute float aHA, aHB, aGrain;
attribute vec3 aNA, aNB;
uniform float uAFlat, uRadius, uWidth, uMorphing;
uniform vec2 uOrigin;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vRing;
varying float vTrail;
varying float vH;
varying float vGrain;

void main(){
  vec3 p=(modelMatrix*vec4(position,1.0)).xyz;
  float d=distance(p.xz,uOrigin);
  // Hinter der Welle steht der neue Berg (B), davor der alte (A) oder die Ebene
  float k=uMorphing>0.5? smoothstep(uRadius,uRadius-uWidth,d) : 1.0;
  float ha=uAFlat>0.5? -1.0 : aHA;
  vec3 na=uAFlat>0.5? vec3(0.0,1.0,0.0) : aNA;
  float h=mix(ha,aHB,k);
  vNormal=normalize(mix(na,aNB,k));
  p.y=h;
  vWorld=p;
  vH=h;
  vGrain=aGrain;
  vRing=uMorphing>0.5? exp(-abs(d-uRadius)/2.2) : 0.0;
  vTrail=uMorphing>0.5? smoothstep(uRadius-uWidth*3.0,uRadius,d)*step(d,uRadius) : 0.0;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0);
}
`;

const fragment = /* glsl */ `
${NOISE}
uniform vec3 uSunDir, uSunCol, uFog, uShadow, uLift, uRock, uSnow, uRingCol;
uniform float uNight, uFogDensity;
uniform vec3 uCam;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vRing;
varying float vTrail;
varying float vH;
varying float vGrain;

void main(){
  vec3 n=normalize(vNormal);
  float slope=1.0-n.y;
  float grain=vGrain;
  #ifdef FEIN
  grain+=snoise(vWorld.xz*0.9)*0.25;
  #endif
  // Schnee bleibt auf flachen, hohen Stellen liegen
  float snowLine=18.0+grain*5.0;
  float snow=smoothstep(snowLine,snowLine+6.0,vH)*smoothstep(0.62,0.38,slope+grain*0.06);
  vec3 albedo=mix(uRock*(0.85+grain*0.25),uSnow,snow);
  float diff=max(dot(n,uSunDir),0.0);
  // weiche Kante zwischen Licht und Schatten, wie Abendlicht am Grat
  float wrap=smoothstep(-0.12,0.35,dot(n,uSunDir));
  vec3 amb=mix(uShadow*0.8,uLift*0.9,n.y*0.5+0.5);
  // Alpenglühen: nur was hoch genug ist, fängt noch Sonne
  float reach=smoothstep(3.0,26.0,vH+grain*2.0);
  vec3 col=albedo*(amb+uSunCol*(diff*1.15+wrap*0.28)*reach);
  // Dunst im Tal, kühl und dunkel
  float mist=smoothstep(5.0,-1.0,vH)*0.5;
  col=mix(col,uShadow*1.25,mist);
  // Welle: der Code zieht Höhenlinien, dann wird Fels daraus
  float lines=1.0-smoothstep(0.0,0.09,abs(fract(vH*0.5)-0.5)-0.38);
  col+=uRingCol*vRing*1.25;
  col=mix(col,uRingCol*0.85,lines*vTrail*0.75);
  float dist=distance(vWorld,uCam);
  float f=1.0-exp(-pow(dist*uFogDensity,1.35));
  // Gipfel ragen aus dem Dunst
  f*=mix(1.0,0.42,smoothstep(8.0,46.0,vH));
  col=mix(col,uFog,clamp(f,0.0,1.0));
  gl_FragColor=vec4(col,1.0);
}
`;

const hex = (h) => new Color(h);
// Palette (Rohwerte, sRGB wie im CSS)
const P = {
  indigo: hex('#1b1f3b'), violet: hex('#454ade'), magenta: hex('#b14aed'),
  orchid: hex('#c874d9'), petal: hex('#e1bbc9'), night: hex('#0d0e20'),
};
const mixC = (a, b, t) => a.clone().lerp(b, t);

export function canWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

export function createTerrain(canvas, opts = {}) {
  const small = matchMedia('(max-width: 767px)').matches;
  // Touch-Geräte und schmale Fenster bekommen die leichte Fassung: weniger Pixel, gröberes Raster
  const leicht = small || matchMedia('(hover: none), (pointer: coarse)').matches;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: leicht ? 'default' : 'high-performance' });
  renderer.outputColorSpace = LinearSRGBColorSpace; // Werte kommen schon als sRGB aus dem Shader
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, leicht ? 1.5 : 2));

  const scene = new Scene();
  const camera = new PerspectiveCamera(small ? 62 : 46, 1, 0.5, 600);
  const camBase = new Vector3(0, small ? 8 : 6.5, 34);
  const look = new Vector3(0, small ? 15 : 14, -60);

  const seg = leicht ? [170, 150] : [300, 260];
  const oktaven = leicht ? 5 : 6;
  const geo = new PlaneGeometry(300, 240, seg[0], seg[1]);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -78);
  const pos = geo.attributes.position.array;
  const anzahl = (seg[0] + 1) * (seg[1] + 1);
  const attr = (n) => new BufferAttribute(new Float32Array(anzahl * n), n);
  const hA = attr(1), hB = attr(1), nA = attr(3), nB = attr(3), grain = attr(1);
  geo.setAttribute('aHA', hA); geo.setAttribute('aHB', hB);
  geo.setAttribute('aNA', nA); geo.setAttribute('aNB', nB);
  geo.setAttribute('aGrain', grain);
  koernung(pos, anzahl, grain.array);
  hB.array.fill(-1);
  for (let i = 0; i < anzahl; i++) nB.array[i * 3 + 1] = 1;

  // Berge rechnet ein Hintergrund-Thread, damit Seite und Bild flüssig bleiben.
  // Ohne Worker (sehr alte Browser) wird direkt gerechnet.
  let ofen = null, auftragNr = 0;
  const offen = new Map();
  const direkt = (seed) => {
    const h = new Float32Array(anzahl), n = new Float32Array(anzahl * 3);
    raster(pos, anzahl, seed, oktaven, h, n);
    return { h, n };
  };
  try {
    ofen = new Worker(new URL('./backofen.js', import.meta.url), { type: 'module' });
    ofen.postMessage({ pos: new Float32Array(pos) });
    ofen.onmessage = ({ data }) => { const a = offen.get(data.auftrag); offen.delete(data.auftrag); a?.ok(data); };
    ofen.onerror = () => {
      ofen = null;
      offen.forEach((a) => a.ok(direkt(a.seed)));
      offen.clear();
    };
  } catch { ofen = null; }
  const rechne = (seed) => new Promise((ok) => {
    if (!ofen) { ok(direkt(seed)); return; }
    const nr = ++auftragNr;
    offen.set(nr, { ok, seed });
    ofen.postMessage({ auftrag: nr, seed, oktaven, anzahl });
  });
  // Neuer Berg wird B; A übernimmt vorher, was gerade zu sehen ist
  const setzeB = ({ h, n }, behalten) => {
    if (behalten) { hA.array.set(hB.array); nA.array.set(nB.array); hA.needsUpdate = true; nA.needsUpdate = true; }
    hB.array.set(h); nB.array.set(n);
    hB.needsUpdate = true; nB.needsUpdate = true;
  };

  const startSeed = opts.seed ?? (1 + Math.floor(Math.random() * 900));
  const bereit = rechne(startSeed).then((d) => setzeB(d, false));
  const u = {
    uAFlat: { value: 1 },
    uRadius: { value: 0 }, uWidth: { value: 22 }, uMorphing: { value: 0 },
    uOrigin: { value: new Vector2(0, -90) },
    uSunDir: { value: new Vector3() }, uSunCol: { value: new Color() }, uFog: { value: new Color() },
    uShadow: { value: new Color() }, uLift: { value: new Color() }, uRock: { value: new Color() },
    uSnow: { value: new Color() }, uRingCol: { value: P.petal.clone() },
    uNight: { value: 0 }, uFogDensity: { value: 0.0046 }, uCam: { value: new Vector3() },
  };
  const mesh = new Mesh(geo, new ShaderMaterial({ uniforms: u, vertexShader: vertex, fragmentShader: fragment, defines: leicht ? {} : { FEIN: 1 } }));
  mesh.frustumCulled = false;
  scene.add(mesh);

  // Zustand, den die Seite von außen setzt
  const state = {
    seed: startSeed,
    light: new Vector2(0.62, 0.42), lightTarget: new Vector2(0.62, 0.42),
    night: 0, nightTarget: 0, lift: 0, liftTarget: 0,
    pointer: new Vector2(0, 0), pointerSmooth: new Vector2(0, 0),
    running: false, morph: null, onSky: opts.onSky,
  };

  // Feste Farben einmal anlegen: pro Bild entsteht kein neuer Speicher, also auch keine Aufräumpausen
  const F = {
    glowHell: new Color('#ffd6df'), glowTief: mixC(P.petal, P.orchid, 0.45),
    schatten: mixC(P.indigo, P.violet, 0.34), lift: mixC(P.violet, P.indigo, 0.35),
    fels: new Color('#8f8597'), schnee: new Color('#f7f0f5'),
    nebelAbend: mixC(P.petal, P.orchid, 0.12), nebelNacht: mixC(P.indigo, P.violet, 0.15),
  };
  u.uRock.value.copy(F.fels);
  let letzteNacht = -1, letztesLicht = -1;
  function setPalette(night) {
    // Abend (0) bis Nacht (1). Licht kommt von hinter der Kamera, wie beim echten Alpenglühen:
    // beleuchtete Flanken warm rosa, Schattenseiten kühl violett.
    const lowSun = 1 - state.light.y; // tiefer Zeiger = tiefere Sonne = rosiger
    if (Math.abs(night - letzteNacht) < 1e-4 && Math.abs(lowSun - letztesLicht) < 1e-4) return;
    letzteNacht = night; letztesLicht = lowSun;
    u.uSunCol.value.copy(F.glowHell).lerp(F.glowTief, lowSun * 0.85).multiplyScalar((1.25 - lowSun * 0.15) * (1 - night * 0.94));
    u.uShadow.value.copy(F.schatten).lerp(P.night, night * 0.75);
    u.uLift.value.copy(F.lift).lerp(P.indigo, night * 0.9);
    u.uSnow.value.copy(F.schnee).multiplyScalar(1 - night * 0.5);
    u.uFog.value.copy(F.nebelAbend).lerp(F.nebelNacht, night);
    u.uFogDensity.value = 0.0046 - night * 0.0012;
  }

  function setSun() {
    const az = (state.light.x - 0.5) * 2.1; // links bis rechts hinter dir
    const el = 0.06 + state.light.y * 0.42;
    u.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  const ray = new Raycaster();
  const ground = new Plane(new Vector3(0, 1, 0), -8);
  function pickOrigin(nx, ny) {
    ray.setFromCamera(new Vector2(nx, ny), camera);
    const hit = new Vector3();
    if (!ray.ray.intersectPlane(ground, hit)) return new Vector2(0, -90);
    return new Vector2(Math.max(-140, Math.min(140, hit.x)), Math.max(-190, Math.min(30, hit.z)));
  }

  // Neuer Berg: Welle vom Punkt aus, hinter ihr wächst die neue Landschaft
  let wunsch = 0;
  function regenerate({ nx = 0, ny = 0.1, flat = false, duration = 2.4, onDone } = {}) {
    const next = flat ? state.seed : 1 + Math.floor(Math.random() * 900);
    state.seed = next;
    const nr = ++wunsch;
    const los = (daten) => {
      if (nr !== wunsch) return; // ein neuerer Wunsch war schneller
      if (daten) setzeB(daten, true);
      if (reduce && !flat) { u.uAFlat.value = 0; u.uMorphing.value = 0; onDone?.(next); return; }
      u.uAFlat.value = flat ? 1 : 0;
      u.uOrigin.value.copy(pickOrigin(nx, ny));
      u.uRadius.value = 0;
      u.uMorphing.value = 1;
      state.morph = { t0: performance.now(), duration: duration * 1000, onDone, next };
    };
    if (flat) bereit.then(() => los(null)); else rechne(next).then(los);
    return next;
  }

  let last = performance.now();
  function frame(now) {
    if (!state.running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const k = 1 - Math.exp(-dt * 3.2);
    state.light.lerp(state.lightTarget, reduce ? 1 : k);
    state.night += (state.nightTarget - state.night) * (reduce ? 1 : 1 - Math.exp(-dt * 4));
    state.lift += (state.liftTarget - state.lift) * (reduce ? 1 : 1 - Math.exp(-dt * 6));
    state.pointerSmooth.lerp(state.pointer, reduce ? 0 : 1 - Math.exp(-dt * 2.4));

    if (state.morph) {
      const m = state.morph;
      const t = Math.min(1, (now - m.t0) / m.duration);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      u.uRadius.value = e * 300;
      if (t >= 1) {
        u.uAFlat.value = 0; u.uMorphing.value = 0;
        state.morph = null; m.onDone?.(m.next);
      }
    }

    setSun();
    setPalette(state.night);
    const time = now / 1000;
    const drift = reduce ? 0 : 1;
    camera.position.set(
      camBase.x + state.pointerSmooth.x * 2.2 * drift + Math.sin(time * 0.11) * 0.8 * drift,
      camBase.y + state.lift * 16 + state.pointerSmooth.y * 0.9 * drift + Math.sin(time * 0.17) * 0.25 * drift,
      camBase.z - state.lift * 28,
    );
    camera.lookAt(look.x + state.pointerSmooth.x * 1.5 * drift, look.y + state.lift * 4, look.z);
    u.uCam.value.copy(camera.position);
    u.uNight.value = state.night;
    state.onSky?.(state);
    renderer.render(scene, camera);
  }

  return {
    state, u, regenerate,
    start() { if (state.running) return; state.running = true; last = performance.now(); requestAnimationFrame(frame); },
    stop() { state.running = false; },
    renderOnce() { const r = state.running; state.running = true; frame(performance.now()); state.running = r; },
    intro(onDone) { regenerate({ nx: 0, ny: 0.25, flat: true, duration: reduce ? 0.01 : 2.2, onDone }); },
    dispose() { state.running = false; ofen?.terminate(); ro.disconnect(); geo.dispose(); renderer.dispose(); },
  };
}
