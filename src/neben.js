// Unterseiten (Impressum, 404): dieselben Knöpfe und Links, auf der 404 ein eigener Berg.
import gsap from 'gsap';
import { fuellung, linkLinien } from './ui.js';
import { rng } from './ridge.js';

const $ = (s) => document.querySelector(s);
const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fein = matchMedia('(hover: hover) and (pointer: fine)').matches;

if (fein && !ruhig) {
  document.querySelectorAll('.knopf').forEach((k) => {
    const zug = +(k.dataset.magnet || 0);
    fuellung(k, { maxZug: zug, textZug: zug ? 0.18 : 0, deckend: !k.classList.contains('knopf--leise') });
  });
}
linkLinien();

const canvas = $('.world');
if (canvas) {
  const sterne = $('.sky__stars');
  if (sterne) {
    const r = rng(7);
    let c = '';
    for (let i = 0; i < 90; i++) {
      const x = (r() * 420).toFixed(1), y = (r() * 300).toFixed(1);
      const s = r() < 0.08 ? 1.3 : r() < 0.4 ? 0.8 : 0.5;
      c += `<circle cx='${x}' cy='${y}' r='${s}' fill='%23f4edf2' fill-opacity='${(0.35 + r() * 0.65).toFixed(2)}'/>`;
    }
    sterne.style.backgroundImage = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='420' height='300'>${c}</svg>")`;
  }
  document.documentElement.style.setProperty('--night', '0.62');

  import('./terrain.js').then(({ createTerrain, canWebGL }) => {
    let berg = null;
    if (canWebGL() && !navigator.connection?.saveData) {
      try { berg = createTerrain(canvas, { seed: 1 + Math.floor(Math.random() * 900) }); } catch { berg = null; }
    }
    if (!berg) canvas.hidden = true;
    else {
      berg.state.nightTarget = 0.62;
      berg.start();
      berg.intro();
      document.addEventListener('visibilitychange', () => (document.hidden ? berg.stop() : berg.start()));
      addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        berg.state.lightTarget.set(gsap.utils.clamp(0, 1, e.clientX / innerWidth), gsap.utils.clamp(0, 1, 1 - e.clientY / innerHeight));
        berg.state.pointer.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight * 2 - 1));
      }, { passive: true });
    }
  }).catch(() => { canvas.hidden = true; }); // ohne Gebirge bleibt der Abendhimmel
}
