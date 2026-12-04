import { useEffect, useRef } from 'react';

/* Scroll-Intro: ein Flug durch einen Gang aus Automaten bis in die Glasfront des letzten Geräts.
   Bewegt über CSS-3D (perspective + translateZ) abhängig vom Scrollfortschritt. */

/* Automaten aus dem Sortiment von dein-snackautomat.de (SandenVendo und Necta), freigestellt in public/media/flug. */
const PHOTO = {
  'sanden-g-snack': 'SandenVendo G-Snack',
  'sanden-g-snack-outdoor': 'SandenVendo G-Snack Outdoor',
  'sanden-g-drink': 'SandenVendo G-Drink',
  'sanden-g-frozen': 'SandenVendo G-Frozen',
  'necta-gusto-8': 'Necta Gusto 8',
  'necta-gusto-10': 'Necta Gusto 10',
  'necta-gusto-drum': 'Necta Gusto Drum',
  'necta-barista-500': 'Necta Barista 500',
  'necta-barista-1000': 'Necta Barista 1000',
} as const;
type Kind = keyof typeof PHOTO;
const SIZE: Record<Kind, [number, number]> = {
  'sanden-g-snack': [492, 720], 'sanden-g-snack-outdoor': [454, 720], 'sanden-g-drink': [516, 720], 'sanden-g-frozen': [494, 720],
  'necta-gusto-8': [350, 720], 'necta-gusto-10': [560, 706], 'necta-gusto-drum': [331, 720], 'necta-barista-500': [246, 720], 'necta-barista-1000': [258, 720],
};
const Machine = ({ kind }: { kind: Kind }) =>
  <img src={`/media/flug/${kind}.webp`} width={SIZE[kind][0]} height={SIZE[kind][1]} alt="" decoding="async" draggable={false}/>;

/* Gang: Automaten wechseln die Seite, Tiefe in px (Kamera bei 0). */
const AISLE: { kind: Kind; side: -1 | 1; z: number; desktopOnly?: boolean }[] = [
  { kind: 'sanden-g-snack-outdoor', side: -1, z: -700 },
  { kind: 'necta-barista-500', side: 1, z: -1150 },
  { kind: 'sanden-g-drink', side: -1, z: -1650, desktopOnly: true },
  { kind: 'necta-gusto-8', side: 1, z: -2100 },
  { kind: 'necta-gusto-drum', side: -1, z: -2600 },
  { kind: 'sanden-g-frozen', side: 1, z: -3050, desktopOnly: true },
  { kind: 'necta-barista-1000', side: -1, z: -3550 },
  { kind: 'sanden-g-drink', side: 1, z: -4000 },
  { kind: 'necta-gusto-10', side: -1, z: -4500, desktopOnly: true },
  { kind: 'sanden-g-snack-outdoor', side: 1, z: -4950 },
];
const FINAL_Z = -6000;
const TRAVEL = 6450;
const FINAL_END = 660;

export default function FlyIntro() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = root.current;
    if (!section || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const q = <T extends HTMLElement>(sel: string) => section.querySelector<T>(sel)!;
    const items = [...section.querySelectorAll<HTMLElement>('[data-z]')].map(el => ({
      el, z: Number(el.dataset.z), side: Number(el.dataset.side || 0), final: el.dataset.final === '1',
    }));
    const t1 = q('.fly-title-1'), t2 = q('.fly-title-2'), floor = q('.fly-floor'), ceil = q('.fly-ceiling'), veil = q('.fly-veil'), hint = q('.fly-hint');
    let raf = 0;

    const render = () => {
      raf = 0;
      const box = section.getBoundingClientRect();
      if (box.bottom < 0 || box.top > innerHeight) return;
      const p = Math.min(1, Math.max(0, -box.top / Math.max(1, box.height - innerHeight)));
      const narrow = innerWidth < 760;
      const lane = narrow ? 30 : 29;
      // Letzter Automat: erst mitfliegen, dann beschleunigt bis in die Glasfront hinein.
      const t = Math.max(0, (p - .7) / .3), zFinalStart = FINAL_Z + .7 * TRAVEL;
      for (const o of items) {
        const z = o.final && t > 0 ? zFinalStart + (FINAL_END - zFinalStart) * Math.pow(t, 1.5) : o.z + p * TRAVEL;
        const fadeIn = Math.min(1, Math.max(0, (z + 5600) / 900));
        const fadeOut = o.final ? 1 : Math.min(1, Math.max(0, (420 - z) / 260));
        o.el.style.opacity = String(Math.min(fadeIn, fadeOut));
        o.el.style.transform = o.final
          ? `translate(-44%,-50%) translate3d(0,0,${z}px)`
          : `translate(-50%,-50%) translate3d(${o.side * lane}vw,0,${z}px) rotateY(${-o.side * 38}deg)`;
        o.el.style.visibility = !o.final && z > 560 ? 'hidden' : 'visible';
      }
      const shift = p * TRAVEL;
      floor.style.backgroundPosition = `0 ${shift % 160}px`;
      ceil.style.backgroundPosition = `0 ${-(shift % 480)}px`;
      t1.style.opacity = String(Math.max(0, 1 - p * 4));
      t1.style.transform = `scale(${1 + p * 3})`;
      const a = Math.min(1, Math.max(0, (p - .36) / .12)), b = Math.min(1, Math.max(0, (p - .62) / .12));
      t2.style.opacity = String(a * (1 - b));
      t2.style.transform = `scale(${.85 + a * .15 + b * 1.4})`;
      veil.style.opacity = String(Math.min(1, Math.max(0, (p - .9) / .1)) * .55);
      hint.style.opacity = String(Math.max(0, 1 - p * 8));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(render); };
    render();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    return () => { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); cancelAnimationFrame(raf); };
  }, []);

  return <section className="fly" ref={root} aria-label="Intro: Flug durch den Automatengang">
    <div className="fly-stage">
      <div className="fly-ceiling" aria-hidden="true"/>
      <div className="fly-floor" aria-hidden="true"/>
      <div className="fly-world" aria-hidden="true">
        <div className="fly-machine fly-final" data-z={FINAL_Z} data-final="1"><Machine kind="sanden-g-snack"/></div>
        {AISLE.map((m, i) => <div key={i} className={'fly-machine' + (m.desktopOnly ? ' fly-desktop' : '')} data-z={m.z} data-side={m.side}><Machine kind={m.kind}/></div>)}
      </div>
      <div className="fly-title fly-title-1">
        <p className="fly-kicker">HANSE VEND · Hamburg &amp; Schleswig-Holstein</p>
        <p className="fly-headline">Willkommen im<br/><em>Pausenraum.</em></p>
        <p className="fly-sub">Scrollen Sie hinein</p>
      </div>
      <div className="fly-title fly-title-2">
        <p className="fly-headline">Snacks. Getränke.<br/>Kaffee. <em>Essen.</em></p>
        <p className="fly-sub">Wir füllen auf. Sie machen Pause.</p>
      </div>
      <div className="fly-veil" aria-hidden="true"/>
      <a className="fly-skip" href="#start">Intro überspringen</a>
      <div className="fly-hint" aria-hidden="true"><i/>Scrollen</div>
    </div>
  </section>;
}
