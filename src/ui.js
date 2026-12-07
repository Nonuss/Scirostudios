// Feinschliff: Knöpfe mit Füllung aus der Richtung der Maus, Magnet, Linklinien, Zeiger mit Funktion.
import gsap from 'gsap';

const KNOPF = { zug: 0.28, fuellen: 0.5, leeren: 0.42, reserve: 1.25 };

export function fuellung(el, { maxZug = 0, textZug = 0, deckend = false } = {}) {
  const grund = Object.assign(document.createElement('span'), { className: 'fuell-grund' });
  const kreis = Object.assign(document.createElement('span'), { className: 'fuell-kreis' });
  grund.setAttribute('aria-hidden', 'true');
  grund.append(kreis);
  el.prepend(grund);
  el.classList.add('hat-fuellung');

  const setzen = (e) => {
    const r = el.getBoundingClientRect();
    const x = gsap.utils.clamp(0, r.width, e.clientX - r.left);
    const y = gsap.utils.clamp(0, r.height, e.clientY - r.top);
    const d = 2 * KNOPF.reserve * Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
    gsap.set(kreis, { left: x, top: y, width: d, height: d, xPercent: -50, yPercent: -50 });
  };
  el.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    setzen(e);
    gsap.fromTo(kreis, { scale: 0 }, {
      scale: 1, duration: KNOPF.fuellen, ease: 'power2.out', overwrite: true,
      onUpdate() { if (deckend && gsap.getProperty(kreis, 'scale') >= 1 / KNOPF.reserve) grund.classList.add('ist-gedeckt'); },
    });
  });
  el.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return;
    grund.classList.remove('ist-gedeckt');
    setzen(e);
    gsap.to(kreis, { scale: 0, duration: KNOPF.leeren, ease: 'power3.inOut', overwrite: true });
  });

  if (maxZug > 0) {
    const text = el.querySelector('.knopf__text');
    const xTo = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3.out' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3.out' });
    const txTo = text ? gsap.quickTo(text, 'x', { duration: 0.5, ease: 'power3.out' }) : null;
    const tyTo = text ? gsap.quickTo(text, 'y', { duration: 0.5, ease: 'power3.out' }) : null;
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      // Mitte ohne die eigene Verschiebung, sonst jagt der Knopf sich selbst
      const cx = r.left + r.width / 2 - gsap.getProperty(el, 'x');
      const cy = r.top + r.height / 2 - gsap.getProperty(el, 'y');
      const dx = e.clientX - cx, dy = e.clientY - cy;
      const c = (v) => gsap.utils.clamp(-maxZug, maxZug, v * KNOPF.zug);
      xTo(c(dx)); yTo(c(dy));
      txTo?.(dx * textZug); tyTo?.(dy * textZug);
    });
    el.addEventListener('pointerleave', () => { xTo(0); yTo(0); txTo?.(0); tyTo?.(0); });
    el.addEventListener('pointerdown', () => gsap.to(el, { scale: 0.97, duration: 0.12, ease: 'power2.out' }));
    const los = () => gsap.to(el, { scale: 1, duration: 0.3, ease: 'power3.out' });
    el.addEventListener('pointerup', los);
    el.addEventListener('pointercancel', los);
  }
}

// Linie unter Links läuft aus der Richtung ein, aus der die Maus kommt
export function linkLinien(root = document) {
  root.querySelectorAll('.textlink').forEach((a) => {
    const seite = (e) => {
      const r = a.getBoundingClientRect();
      return e.clientX - r.left < r.width / 2 ? 'left' : 'right';
    };
    a.addEventListener('pointerenter', (e) => { a.style.setProperty('--ursprung', seite(e)); a.classList.add('ist-an'); });
    a.addEventListener('pointerleave', (e) => { a.style.setProperty('--ursprung', seite(e)); a.classList.remove('ist-an'); });
  });
}

// Eigener Zeiger nur über dem Gebirge: Punkt ohne Verzögerung, Beschriftung sagt, was ein Klick tut
export function zeiger(el, flaechen) {
  const label = el.querySelector('.zeiger__label');
  let aktiv = null;
  const zeigen = (f) => { aktiv = f; label.textContent = f.dataset.cursor; el.classList.add('ist-an'); };
  const weg = () => { aktiv = null; el.classList.remove('ist-an'); };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    el.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
  }, { passive: true });
  flaechen.forEach((f) => {
    f.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') zeigen(f); });
    f.addEventListener('pointerleave', weg);
  });
  return { setLabel(t) { if (aktiv) label.textContent = t; }, reset() { if (aktiv) label.textContent = aktiv.dataset.cursor; } };
}

export async function kopieren(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* weiter unten */ }
  try {
    const t = Object.assign(document.createElement('textarea'), { value: text });
    t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.append(t); t.select();
    const ok = document.execCommand('copy'); t.remove(); return ok;
  } catch { return false; }
}
