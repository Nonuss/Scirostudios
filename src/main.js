import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { createTerrain, canWebGL } from './terrain.js';
import { fuellung, linkLinien, zeiger, kopieren } from './ui.js';
import { ridgePath, ridgeHeights, rng } from './ridge.js';

gsap.registerPlugin(ScrollTrigger);
// Adressleiste am Handy ein- und ausblenden löst kein Neuberechnen aller Scroll-Effekte aus
ScrollTrigger.config({ ignoreMobileResize: true });

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fein = matchMedia('(hover: hover) and (pointer: fine)').matches;
const klein = matchMedia('(max-width: 767px)').matches;
const root = document.documentElement;

/* ---------- Sterne (einmal erzeugt, als Kachel) ---------- */
{
  const r = rng(7);
  let c = '';
  for (let i = 0; i < 90; i++) {
    const x = (r() * 420).toFixed(1), y = (r() * 300).toFixed(1);
    const s = r() < 0.08 ? 1.3 : r() < 0.4 ? 0.8 : 0.5;
    c += `<circle cx='${x}' cy='${y}' r='${s}' fill='%23f4edf2' fill-opacity='${(0.35 + r() * 0.65).toFixed(2)}'/>`;
  }
  $('.sky__stars').style.backgroundImage = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='420' height='300'>${c}</svg>")`;
}

/* ---------- Grate als Kanten und Silhouetten ---------- */
$$('[data-grat]').forEach((el) => {
  const unten = el.classList.contains('grat--unten');
  el.innerHTML = `<svg viewBox="0 0 1200 200" preserveAspectRatio="none"><path fill="var(--indigo)" d="${ridgePath(+el.dataset.grat, 1200, 200, 56, unten)}"/></svg>`;
});
const sil = $('[data-silhouette]');
if (sil) sil.setAttribute('d', ridgePath(53, 1200, 420, 64));

/* ---------- Sanftes Scrollen ---------- */
// Nur mit Maus: am Handy scrollt der Finger selbst weich, Lenis wäre dort nur Zusatzarbeit pro Bild
let lenis = null;
if (!ruhig && fein) {
  lenis = new Lenis({ lerp: 0.1 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
$$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const id = a.getAttribute('href');
  const ziel = id === '#top' ? document.body : $(id);
  if (!ziel) return;
  e.preventDefault();
  if (lenis) lenis.scrollTo(id === '#top' ? 0 : ziel, { duration: 1.4 });
  else {
    const behavior = ruhig ? 'auto' : 'smooth';
    if (id === '#top') window.scrollTo({ top: 0, behavior }); else ziel.scrollIntoView({ behavior });
  }
  if (id !== '#top') { ziel.setAttribute('tabindex', '-1'); ziel.focus({ preventScroll: true }); }
}));

/* ---------- Knöpfe, Links, Zeiger ---------- */
if (fein && !ruhig) {
  $$('.knopf').forEach((k) => {
    const zug = +(k.dataset.magnet || 0);
    fuellung(k, { maxZug: zug, textZug: zug ? 0.18 : 0, deckend: !k.classList.contains('knopf--leise') });
  });
  $$('.kanal').forEach((k) => fuellung(k));
}
linkLinien();
const cursor = fein ? zeiger($('.zeiger'), $$('[data-cursor]')) : null;

/* ---------- Das Gebirge ---------- */
const canvas = $('.world');
const saveData = navigator.connection?.saveData;
let berg = null;
const seedAusUrl = (() => {
  const n = parseInt(new URLSearchParams(location.search).get('berg') || '', 10);
  return n >= 1 && n <= 900 ? n : undefined;
})();
const seedAnzeige = $('[data-seed]');
const zeigeSeed = (n) => {
  seedAnzeige.textContent = String(n).padStart(3, '0');
  try {
    const u = new URL(location.href); u.searchParams.set('berg', n);
    history.replaceState(null, '', u);
  } catch { /* egal */ }
};

if (canWebGL() && !saveData) {
  try {
    berg = createTerrain(canvas, { seed: seedAusUrl });
  } catch (err) { berg = null; }
}
if (!berg) {
  canvas.hidden = true;
  $('.world-still').hidden = false;
  $('.hero__seed').hidden = true;
  $('[data-neuer-berg]').hidden = true;
  $$('[data-cursor]').forEach((f) => f.removeAttribute('data-cursor'));
} else {
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); berg.stop(); canvas.hidden = true; $('.world-still').hidden = false; });
  zeigeSeed(berg.state.seed);

  // Sichtbar nur in Hero und Finale, sonst schläft das Canvas
  const sichtbar = new Set();
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => (e.isIntersecting ? sichtbar.add(e.target) : sichtbar.delete(e.target)));
    if (sichtbar.size && !document.hidden) berg.start(); else berg.stop();
  });
  io.observe($('.hero')); io.observe($('.finale'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) berg.stop(); else if (sichtbar.size) berg.start();
  });

  // Der Zeiger ist die Sonne hinter dir: links, rechts, hoch, tief
  const licht = (x, y) => berg.state.lightTarget.set(gsap.utils.clamp(0, 1, x), gsap.utils.clamp(0, 1, y));
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !sichtbar.size) return;
    licht(e.clientX / innerWidth, 1 - e.clientY / innerHeight);
    berg.state.pointer.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight * 2 - 1));
  }, { passive: true });

  // Auf Touch wandert das Licht von selbst, bis jemand wischt
  if (!fein) {
    let selbst = true;
    $$('.hero__stage, .finale__stage').forEach((f) => f.addEventListener('pointermove', (e) => {
      selbst = false; licht(e.clientX / innerWidth, 1 - e.clientY / innerHeight);
    }, { passive: true }));
    if (!ruhig) gsap.ticker.add((t) => { if (selbst && sichtbar.size) licht(0.5 + Math.sin(t * 0.25) * 0.32, 0.35 + Math.sin(t * 0.17) * 0.2); });
  }

  // Klick baut einen neuen Berg, die Welle startet dort, wo geklickt wurde
  let laeuft = false;
  const neu = (nx, ny) => {
    const n = berg.regenerate({ nx, ny, onDone: () => { laeuft = false; cursor?.reset(); } });
    laeuft = true;
    cursor?.setLabel('Wird gebaut');
    zeigeSeed(n);
  };
  $$('.hero__stage, .finale__stage').forEach((f) => f.addEventListener('click', (e) => {
    neu(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight * 2 - 1));
  }));
  $('[data-neuer-berg]').addEventListener('click', () => neu(0, 0.1));

  berg.start();
}

/* ---------- Einstieg: der Berg wächst aus der Ebene, die Schrift steigt mit ---------- */
{
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  if (ruhig) {
    berg?.intro();
  } else {
    gsap.set('.hero__sciro .zeile__in', { yPercent: 108 });
    gsap.set(['.hero__studios', '.hero__foot', '.hero__seed', '.nav'], { autoAlpha: 0 });
    gsap.set('.hero__foot', { y: 24 });
    tl.add(() => berg?.intro(), 0.05)
      .to('.hero__sciro .zeile__in', { yPercent: 0, duration: 1.5 }, 0.35)
      .to('.hero__studios', { autoAlpha: 1, duration: 1.2 }, 0.9)
      .to('.nav', { autoAlpha: 1, duration: 1 }, 1.0)
      .to('.hero__foot', { autoAlpha: 1, y: 0, duration: 1.2 }, 1.1)
      .to('.hero__seed', { autoAlpha: 1, duration: 1 }, 1.4);
  }
}

/* ---------- Abend wird Nacht: Scroll ist die Zeit ---------- */
// --night nur am Himmel setzen: am Wurzelelement würde jeder Scroll-Schritt die ganze Seite neu berechnen
const himmel = $('.sky');
let nachtWert = '';
const setNight = (v) => {
  const t = v.toFixed(3);
  if (t !== nachtWert) { nachtWert = t; himmel.style.setProperty('--night', t); }
  if (berg) berg.state.nightTarget = v;
};
ScrollTrigger.create({
  trigger: '.hero', start: 'top top', end: 'bottom top',
  onUpdate: (s) => { setNight(s.progress * 0.4); if (berg) berg.state.liftTarget = s.progress; },
});
ScrollTrigger.create({
  trigger: '.finale', start: 'top bottom', end: 'bottom bottom',
  onEnter: () => { if (berg) { berg.state.liftTarget = 0; berg.state.lift = 0; berg.state.night = 0.85; } },
  onUpdate: (s) => setNight(0.6 + s.progress * 0.4),
  onLeaveBack: () => setNight(0.4),
});
if (!ruhig) {
  gsap.to('.hero__word', { yPercent: 30, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  gsap.fromTo('.finale__word', { yPercent: -18 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: '.finale', start: 'top bottom', end: 'bottom bottom', scrub: true } });
}

/* ---------- Navigation bekommt Grund, sobald der Hero vorbei ist ---------- */
ScrollTrigger.create({
  start: () => innerHeight * 0.6, end: 'max',
  onToggle: (s) => $('.nav').classList.toggle('ist-fest', s.isActive),
});

/* ---------- Manifest: Licht wandert über die Wörter ---------- */
{
  const p = $('[data-licht]');
  const worte = p.textContent.trim().split(/\s+/);
  p.innerHTML = worte.map((w) => `<span class="wort">${w}</span>`).join(' ');
  const spans = $$('.wort', p);
  if (!ruhig) {
    ScrollTrigger.create({
      trigger: p, start: 'top 82%', end: 'bottom 38%', scrub: true,
      onUpdate: (s) => {
        const n = s.progress * (spans.length + 1.5);
        spans.forEach((sp, i) => {
          sp.classList.toggle('ist-hell', i < n - 1.5);
          sp.classList.toggle('ist-glut', i < n && i >= n - 1.5);
        });
      },
    });
  }
}

/* ---------- Gipfelsturm: der Grat wächst, bis er das Bild ist ---------- */
{
  const bild = $('[data-maske]');
  const pause = $('[data-video-schalter]');
  const n = klein ? 18 : 30;
  const hs = ridgeHeights(31, n);
  const start = hs.map((h) => 100 - (8 + h * 30));
  const mitte = hs.map((h) => 100 - (34 + h * 52));
  const setze = (p) => {
    // p: 0 kleiner Grat am unteren Rand, 0.5 großer Grat, 1 ganzes Bild
    const e = p < 0.5 ? p / 0.5 : (p - 0.5) / 0.5;
    const pts = hs.map((_, i) => {
      const x = (i / n) * 100;
      const y = p < 0.5 ? start[i] + (mitte[i] - start[i]) * e : mitte[i] * (1 - e * e * (3 - 2 * e)) - e * 2;
      return `${x.toFixed(2)}% ${y.toFixed(2)}%`;
    });
    bild.style.clipPath = `polygon(0% 100%, ${pts.join(', ')}, 100% 100%)`;
    // Der Pause-Knopf gehört zum Bild: erst da, wenn das Bild den Platz füllt
    pause.classList.toggle('ist-weg', p < 0.85);
  };
  const text = ['.buehne__titel .zeile__in', '.buehne__lead', '.buehne__text .knopf'];

  if (ruhig) {
    bild.style.clipPath = 'none';
  } else {
    let p1 = 0, p2 = 0;
    const update = () => setze(Math.min(1, p1 * 0.5 + p2 * 0.5));
    setze(0);
    const mm = gsap.matchMedia();
    mm.add({ gross: '(min-width: 768px)', kleinB: '(max-width: 767px)' }, (ctx) => {
      const { gross } = ctx.conditions;
      ScrollTrigger.create({ trigger: '.buehne', start: 'top bottom', end: 'top top', scrub: true, onUpdate: (s) => { p1 = s.progress; update(); } });
      if (gross) {
        gsap.set('.buehne__titel .zeile__in', { yPercent: 108 });
        gsap.set(['.buehne__lead', '.buehne__text .knopf'], { autoAlpha: 0, y: 20 });
        const tl = gsap.timeline({
          scrollTrigger: { trigger: '.buehne', start: 'top top', end: '+=110%', pin: true, scrub: true, onUpdate: (s) => { p2 = Math.min(1, s.progress / 0.7); update(); } },
        });
        tl.to({}, { duration: 0.55 })
          .to('.buehne__titel .zeile__in', { yPercent: 0, duration: 0.25, ease: 'power3.out' })
          .to(['.buehne__lead', '.buehne__text .knopf'], { autoAlpha: 1, y: 0, duration: 0.18, stagger: 0.05 }, '<0.08');
      } else {
        p2 = 1;
        ScrollTrigger.create({ trigger: '.buehne', start: 'top bottom', end: 'top top', scrub: true, onUpdate: (s) => { p1 = s.progress; p2 = s.progress; update(); } });
        gsap.from(text, { yPercent: 40, autoAlpha: 0, duration: 1, stagger: 0.08, ease: 'expo.out', scrollTrigger: { trigger: '.buehne__text', start: 'top 85%' } });
      }
      return () => { gsap.set(text, { clearProps: 'all' }); };
    });
  }

  // Video läuft nur, wenn es zu sehen ist. Ruhige Fassung startet angehalten.
  const v = $('.buehne__video');
  const schalter = $('[data-video-schalter]');
  let angehalten = ruhig;
  const stand = () => {
    schalter.setAttribute('aria-pressed', String(angehalten));
    $('.vh', schalter).textContent = angehalten ? 'Video abspielen' : 'Video anhalten';
  };
  stand();
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !angehalten) v.play().catch(() => {}); else v.pause();
  }, { threshold: 0.15 }).observe($('.buehne'));
  schalter.addEventListener('click', () => {
    angehalten = !angehalten; stand();
    if (angehalten) v.pause(); else v.play().catch(() => {});
  });
}

/* ---------- Vier Welten: Vorschau folgt der Maus, auf dem Handy im Bild ---------- */
{
  const welten = $$('.welt');
  if (fein && !ruhig) {
    const box = $('.vorschau');
    const vid = $('video', box);
    const xTo = gsap.quickTo(box, 'x', { duration: 0.45, ease: 'power3.out' });
    const yTo = gsap.quickTo(box, 'y', { duration: 0.45, ease: 'power3.out' });
    let an = false;
    welten.forEach((w) => {
      w.addEventListener('pointerenter', (e) => {
        w.classList.add('ist-an');
        const clip = w.dataset.clip;
        if (!clip) return;
        if (vid.getAttribute('src') !== clip) { vid.src = clip; vid.poster = w.dataset.poster; }
        vid.play().catch(() => {});
        if (!an) gsap.set(box, { x: e.clientX, y: e.clientY });
        an = true;
        gsap.to(box, { autoAlpha: 1, scale: 1, duration: 0.45, ease: 'expo.out', overwrite: 'auto' });
      });
      w.addEventListener('pointermove', (e) => { xTo(e.clientX + 40); yTo(e.clientY - 10); });
      w.addEventListener('pointerleave', () => {
        w.classList.remove('ist-an');
        an = false;
        gsap.to(box, { autoAlpha: 0, scale: 0.92, duration: 0.3, ease: 'power2.out', overwrite: 'auto', onComplete: () => vid.pause() });
      });
    });
  } else {
    welten.forEach((w) => {
      if (!w.dataset.clip) return;
      const v = Object.assign(document.createElement('video'), { className: 'welt__clip', muted: true, loop: true, playsInline: true, preload: 'none', poster: w.dataset.poster });
      v.setAttribute('aria-hidden', 'true');
      v.src = w.dataset.clip;
      w.prepend(v);
      if (!ruhig) new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: 0.5 }).observe(v);
    });
  }
}

/* ---------- E-Mail kopieren ---------- */
$$('[data-kopieren]').forEach((b) => b.addEventListener('click', async () => {
  const status = $('.post__status');
  const ok = await kopieren(b.dataset.kopieren);
  status.textContent = ok ? 'Kopiert' : 'Kopieren ging nicht, bitte markieren';
  clearTimeout(b._t); b._t = setTimeout(() => { status.textContent = ''; }, 2400);
}));

/* ---------- Kleiner Gruß für Neugierige ---------- */
console.log('%cSciro Studios', 'font: 700 16px sans-serif; color: #e1bbc9', '\nDieser Berg hat die Nummer ' + (berg?.state.seed ?? '?') + '. Häng ?berg=Nummer an die Adresse, dann sieht jeder denselben.');

document.fonts?.ready.then(() => ScrollTrigger.refresh());
addEventListener('load', () => ScrollTrigger.refresh());
