import { useEffect, useRef, type JSX, type ReactNode } from 'react';

/* Scroll-Intro: ein Flug durch einen Gang aus Automaten bis in die Glasfront des letzten Geräts.
   Gezeichnet als SVG, bewegt über CSS-3D (perspective + translateZ) abhängig vom Scrollfortschritt. */

type Kind = 'snack' | 'drink' | 'coffee' | 'meal';
const PRODUCT = ['#ecad49', '#e5673f', '#9ae1c5', '#f3e3b8', '#c44b4b', '#5aa7d6', '#f6d36b', '#7fc59b'];
const pick = (i: number) => PRODUCT[(i * 7 + 3) % PRODUCT.length];

function Cabinet({ body, label, children }: { body: string; label: string; children: ReactNode }) {
  return <svg viewBox="0 0 200 400" aria-hidden="true">
    <rect x="4" y="4" width="192" height="392" rx="10" fill={body}/>
    <rect x="4" y="4" width="192" height="392" rx="10" fill="url(#hvSheen)"/>
    <rect x="14" y="14" width="172" height="34" rx="5" fill="#0b2422"/>
    <rect x="14" y="14" width="172" height="34" rx="5" fill="url(#hvGlow)" opacity=".9"/>
    <text x="100" y="38" textAnchor="middle" fontFamily="Barlow Condensed, Arial Narrow, sans-serif" fontWeight="700" fontSize="18" letterSpacing="3" fill="#f9f8f2">{label}</text>
    {children}
    <rect x="28" y="352" width="104" height="30" rx="4" fill="#0b2422"/>
    <rect x="34" y="358" width="92" height="6" rx="2" fill="#24524c"/>
    <rect x="10" y="390" width="180" height="6" rx="2" fill="#000" opacity=".25"/>
  </svg>;
}

function Keypad({ x = 150, y = 70 }: { x?: number; y?: number }) {
  return <g>
    <rect x={x} y={y} width="36" height="270" rx="4" fill="#0e2f2c"/>
    <rect x={x + 5} y={y + 8} width="26" height="18" rx="2" fill="#9ae1c5" opacity=".85"/>
    {Array.from({ length: 12 }, (_, i) => <rect key={i} x={x + 6 + (i % 3) * 9} y={y + 36 + Math.floor(i / 3) * 11} width="6" height="7" rx="1.5" fill="#cfe2da"/>)}
    <rect x={x + 6} y={y + 92} width="24" height="16" rx="3" fill="#e8eee9"/>
    <rect x={x + 10} y={y + 96} width="16" height="3" rx="1" fill="#147464"/>
    <rect x={x + 10} y={y + 101} width="10" height="3" rx="1" fill="#147464"/>
    <circle cx={x + 18} cy={y + 128} r="6" fill="#ecad49"/>
    <rect x={x + 8} y={y + 228} width="20" height="30" rx="3" fill="#081b19"/>
  </g>;
}

function Glass({ w = 128, children }: { w?: number; children: ReactNode }) {
  return <g>
    <rect x="14" y="58" width={w + 8} height="286" rx="5" fill="#0a1f1d"/>
    <rect x="18" y="62" width={w} height="278" rx="3" fill="#123a36"/>
    {children}
    <rect x="18" y="62" width={w} height="278" rx="3" fill="url(#hvGlass)"/>
    <path d={`M${24 + w * .55} 66 L${24 + w * .8} 66 L${30 + w * .3} 336 L${18 + w * .08} 336 Z`} fill="#fff" opacity=".07"/>
  </g>;
}

const Machines: Record<Kind, () => JSX.Element> = {
  snack: () => <Cabinet body="#1c4e48" label="SNACKS">
    <Glass>
      {Array.from({ length: 5 }, (_, r) => <g key={r}>
        <rect x="18" y={118 + r * 52} width="128" height="3" fill="#6b8d86"/>
        {Array.from({ length: 4 }, (_, c) => <g key={c}>
          <rect x={24 + c * 31} y={84 + r * 52} width="24" height="34" rx="3" fill={pick(r * 4 + c)}/>
          <rect x={27 + c * 31} y={90 + r * 52} width="18" height="5" rx="1" fill="#fff" opacity=".55"/>
        </g>)}
      </g>)}
    </Glass>
    <Keypad/>
  </Cabinet>,
  drink: () => <Cabinet body="#147464" label="KALTGETRÄNKE">
    <Glass>
      {Array.from({ length: 4 }, (_, r) => <g key={r}>
        <rect x="18" y={128 + r * 66} width="128" height="3" fill="#7fb3a7"/>
        {Array.from({ length: 6 }, (_, c) => <g key={c}>
          <rect x={25 + c * 20} y={80 + r * 66} width="10" height="8" rx="2" fill="#e9f2ee"/>
          <rect x={22 + c * 20} y={87 + r * 66} width="16" height="41" rx="5" fill={pick(r * 6 + c + 2)} opacity=".92"/>
          <rect x={25 + c * 20} y={100 + r * 66} width="10" height="12" rx="1" fill="#fff" opacity=".7"/>
        </g>)}
      </g>)}
    </Glass>
    <Keypad/>
  </Cabinet>,
  coffee: () => <Cabinet body="#2a2622" label="KAFFEE">
    <rect x="18" y="62" width="164" height="120" rx="5" fill="#3a332c"/>
    <rect x="30" y="74" width="140" height="56" rx="4" fill="#0b2422"/>
    <text x="100" y="99" textAnchor="middle" fontFamily="DM Sans, sans-serif" fontWeight="700" fontSize="14" fill="#9ae1c5">Ihre Auswahl</text>
    <text x="100" y="118" textAnchor="middle" fontFamily="DM Sans, sans-serif" fontSize="11" fill="#cfe2da">Milchkaffee · groß</text>
    {Array.from({ length: 8 }, (_, i) => <rect key={i} x={30 + (i % 4) * 36} y={140 + Math.floor(i / 4) * 18} width="30" height="12" rx="3" fill={i === 5 ? '#ecad49' : '#e8dfd2'}/>)}
    <rect x="44" y="196" width="112" height="140" rx="8" fill="#141110"/>
    <rect x="86" y="206" width="28" height="12" rx="3" fill="#6f655b"/>
    <path d="M97 218v26M103 218v26" stroke="#7a4a2b" strokeWidth="3" opacity=".8"/>
    <path d="M78 262h44l-5 46H83z" fill="#f9f8f2"/>
    <path d="M122 272q14 2 10 16t-14 10" stroke="#f9f8f2" strokeWidth="5" fill="none"/>
    <path d="M81 272h38" stroke="#7a4a2b" strokeWidth="6"/>
    <rect x="58" y="314" width="84" height="8" rx="2" fill="#4a423a"/>
  </Cabinet>,
  meal: () => <Cabinet body="#e9eee8" label="FRISCHE GERICHTE">
    <Glass>
      {Array.from({ length: 4 }, (_, r) => <g key={r}>
        <rect x="18" y={128 + r * 66} width="128" height="3" fill="#7fb3a7"/>
        {Array.from({ length: 2 }, (_, c) => <g key={c}>
          <rect x={24 + c * 62} y={88 + r * 66} width="54" height="38" rx="5" fill="#f9f8f2"/>
          <ellipse cx={40 + c * 62} cy={108 + r * 66} rx="11" ry="9" fill={pick(r * 2 + c)}/>
          <rect x={55 + c * 62} y={100 + r * 66} width="17" height="16" rx="4" fill={pick(r * 2 + c + 3)}/>
          <rect x={24 + c * 62} y={88 + r * 66} width="54" height="7" rx="3" fill="#147464"/>
        </g>)}
      </g>)}
    </Glass>
    <Keypad/>
  </Cabinet>,
};

/* Gang: Automaten wechseln die Seite, Tiefe in px (Kamera bei 0). */
const AISLE: { kind: Kind; side: -1 | 1; z: number; desktopOnly?: boolean }[] = [
  { kind: 'snack', side: -1, z: -700 },
  { kind: 'drink', side: 1, z: -1150 },
  { kind: 'coffee', side: -1, z: -1650, desktopOnly: true },
  { kind: 'meal', side: 1, z: -2100 },
  { kind: 'drink', side: -1, z: -2600 },
  { kind: 'snack', side: 1, z: -3050, desktopOnly: true },
  { kind: 'meal', side: -1, z: -3550 },
  { kind: 'coffee', side: 1, z: -4000 },
  { kind: 'snack', side: -1, z: -4500, desktopOnly: true },
  { kind: 'drink', side: 1, z: -4950 },
];
const FINAL_Z = -6000;
const TRAVEL = 6450;
const FINAL_END = 700;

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
      const lane = narrow ? 30 : 27;
      // Letzter Automat: erst mitfliegen, dann beschleunigt bis in die Glasfront hinein.
      const t = Math.max(0, (p - .7) / .3), zFinalStart = FINAL_Z + .7 * TRAVEL;
      for (const o of items) {
        const z = o.final && t > 0 ? zFinalStart + (FINAL_END - zFinalStart) * Math.pow(t, 1.5) : o.z + p * TRAVEL;
        const fadeIn = Math.min(1, Math.max(0, (z + 5600) / 900));
        const fadeOut = o.final ? 1 : Math.min(1, Math.max(0, (420 - z) / 260));
        o.el.style.opacity = String(Math.min(fadeIn, fadeOut));
        o.el.style.transform = o.final
          ? `translate(-41%,-50%) translate3d(0,0,${z}px)`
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

  const Final = Machines.snack;
  return <section className="fly" ref={root} aria-label="Intro: Flug durch den Automatengang">
    <div className="fly-stage">
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs>
        <linearGradient id="hvSheen" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity=".16"/><stop offset=".25" stopColor="#fff" stopOpacity="0"/><stop offset=".85" stopColor="#000" stopOpacity="0"/><stop offset="1" stopColor="#000" stopOpacity=".28"/></linearGradient>
        <linearGradient id="hvGlow" x1="0" x2="1"><stop offset="0" stopColor="#147464"/><stop offset=".5" stopColor="#2fa58d"/><stop offset="1" stopColor="#147464"/></linearGradient>
        <linearGradient id="hvGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#bfeee0" stopOpacity=".22"/><stop offset=".5" stopColor="#bfeee0" stopOpacity=".03"/><stop offset="1" stopColor="#bfeee0" stopOpacity=".14"/></linearGradient>
      </defs></svg>
      <div className="fly-ceiling" aria-hidden="true"/>
      <div className="fly-floor" aria-hidden="true"/>
      <div className="fly-world" aria-hidden="true">
        <div className="fly-machine fly-final" data-z={FINAL_Z} data-final="1"><Final/></div>
        {AISLE.map((m, i) => { const M = Machines[m.kind]; return <div key={i} className={'fly-machine' + (m.desktopOnly ? ' fly-desktop' : '')} data-z={m.z} data-side={m.side}><M/></div>; })}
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
