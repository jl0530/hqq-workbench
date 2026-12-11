import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import css from './Pets.module.css';

/*
 * 手账风里的五只小动物：金渐层胖毛、狸花猫、三花猫、奶牛猫，和小体马尔济斯「一一」。
 * 每次进入页面随机坐到屏幕边上的不同位置；平时一动不动，
 * 点一下信息卡片（或导航、小格子）、在日记里打字时，各自用自己的小动作动一下。点它们本身也会动。
 */

const INK = '#5A4A4E';
const PINK = '#F4B6C2';
const PINK_INK = '#E58FA3';
const ln = { stroke: INK, strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** 毛茸茸的椭圆：一圈向外鼓的小圆弧 */
function fluff(cx: number, cy: number, rx: number, ry: number, n: number) {
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as const;
  });
  const [x0, y0] = pts[0]!;
  let d = `M${x0.toFixed(1)} ${y0.toFixed(1)}`;
  pts.forEach((_, i) => {
    const [x1, y1] = pts[(i + 1) % n]!;
    const [xa, ya] = pts[i]!;
    const r = Math.hypot(x1 - xa, y1 - ya) * 0.62;
    d += ` A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  });
  return d + 'Z';
}

/** 尾巴：先画一条粗的描边，再画一条细的填色，看起来就是有轮廓的一根尾巴 */
function Tail({ d, color, className }: { d: string; color: string; className?: string }) {
  return (
    <g className={className} fill="none" strokeLinecap="round">
      <path d={d} stroke={INK} strokeWidth={8.6} />
      <path d={d} stroke={color} strokeWidth={5} />
    </g>
  );
}

const CAT_HEAD = 'M19 25 L21 8 L30 16 Q36 14.5 42 16 L51 8 L53 25 Q56 42 36 43 Q16 42 19 25Z';
const TAIL_D = 'M50 58 C66 58 68 42 61 34';

/** 猫的五官（眼睛单独一组，方便眨眼） */
function CatFace({ eyes, nose = PINK_INK }: { eyes?: ReactNode; nose?: string }) {
  return (
    <>
      <g className={css.eyes}>
        {eyes ?? (
          <>
            <circle cx="29.5" cy="28" r="2.3" fill={INK} />
            <circle cx="42.5" cy="28" r="2.3" fill={INK} />
            <circle cx="30.3" cy="27.1" r=".8" fill="#fff" />
            <circle cx="43.3" cy="27.1" r=".8" fill="#fff" />
          </>
        )}
      </g>
      <ellipse cx="25" cy="33.5" rx="3" ry="1.8" fill={PINK} opacity=".75" />
      <ellipse cx="47" cy="33.5" rx="3" ry="1.8" fill={PINK} opacity=".75" />
      <path d="M34.3 31.6 h3.4 l-1.7 1.8z" fill={nose} />
      <path d="M36 33.4 q-1.6 2.6 -3.8 1.2 M36 33.4 q1.6 2.6 3.8 1.2 M13 30 l8 1.2 M13 34.5 l8 -.4 M59 30 l-8 1.2 M59 34.5 l-8 -.4" fill="none" {...ln} strokeWidth={1.2} />
    </>
  );
}

const Paws = ({ fill, right = true }: { fill: string; right?: boolean }) => (
  <g fill={fill} {...ln}>
    <ellipse cx="29" cy="61.5" rx="5" ry="3.2" />
    {right && <ellipse cx="43" cy="61.5" rx="5" ry="3.2" />}
  </g>
);

/** 金渐层·胖毛：圆滚滚、毛蓬蓬，动作是胖墩墩地弹一下 */
function Golden() {
  const fur = '#F2D29B';
  return (
    <svg viewBox="0 0 72 66">
      <g className={css.jiggle}>
        <Tail className={css.flick} d="M52 57 C68 57 69 44 62 37" color={fur} />
        <path d={fluff(36, 48, 22, 15.5, 16)} fill={fur} {...ln} />
        <path d={fluff(36, 51, 11, 9.5, 9)} fill="#FFF3DC" stroke="none" />
        <Paws fill="#FFF3DC" />
        <g className={css.head}>
          <path d="M17 26 L20 10 L29 17 Q36 15.5 43 17 L52 10 L55 26 Q59 43 36 44 Q13 43 17 26Z" fill={fur} {...ln} />
          <path d="M17.5 33 l-4 1.6 l3.6 1.6 M54.5 33 l4 1.6 l-3.6 1.6" fill={fur} {...ln} strokeWidth={1.4} />
          <ellipse cx="36" cy="36" rx="9" ry="6" fill="#FFF3DC" />
          <path d="M23 14 L24 19 M49 14 L48 19" stroke={PINK_INK} strokeWidth={1.8} strokeLinecap="round" />
          <path d="M31 19.5 l1 3 M36 18.5 v3.2 M41 19.5 l-1 3" stroke="#C98F45" strokeWidth={1.5} strokeLinecap="round" />
          <CatFace
            eyes={
              <>
                <circle cx="29" cy="28.5" r="3" fill="#4F8F5B" stroke={INK} strokeWidth={1.2} />
                <circle cx="43" cy="28.5" r="3" fill="#4F8F5B" stroke={INK} strokeWidth={1.2} />
                <circle cx="29" cy="28.7" r="1.5" fill={INK} />
                <circle cx="43" cy="28.7" r="1.5" fill={INK} />
                <circle cx="30" cy="27.4" r=".9" fill="#fff" />
                <circle cx="44" cy="27.4" r=".9" fill="#fff" />
              </>
            }
          />
        </g>
      </g>
    </svg>
  );
}

/** 中华狸花猫：棕灰虎斑、额头一个「M」，动作是甩尾巴、左右看一眼 */
function Tabby() {
  const fur = '#CDB08A';
  const st = '#8A6A4A';
  return (
    <svg viewBox="0 0 72 66">
      <g className={css.swish}>
        <Tail d={TAIL_D} color={fur} />
        <path d="M57 56.5 l2.5 3.5 M62.5 51 l3.6 1.6 M64.5 43.5 l-3.8 .6" stroke={st} strokeWidth={1.8} strokeLinecap="round" />
      </g>
      <ellipse cx="36" cy="49" rx="17" ry="14" fill={fur} {...ln} />
      <path d="M22 44 q4 2 3 6 M50 44 q-4 2 -3 6 M26 54 q3 1 3 5 M46 54 q-3 1 -3 5" fill="none" stroke={st} strokeWidth={1.7} strokeLinecap="round" />
      <ellipse cx="36" cy="52" rx="6.5" ry="8" fill="#EADBC2" />
      <Paws fill={fur} />
      <g className={css.look}>
        <path d={CAT_HEAD} fill={fur} {...ln} />
        <path d="M23 13 L24 19 M49 13 L48 19" stroke={PINK_INK} strokeWidth={1.8} strokeLinecap="round" />
        <path d="M30.5 22.5 l1.8 -4.5 l3.7 3.2 l3.7 -3.2 l1.8 4.5 M20.5 28 l4.5 .8 M51.5 28 l-4.5 .8 M20.5 32 l3.6 .4 M51.5 32 l-3.6 .4" fill="none" stroke={st} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        <CatFace
          eyes={
            <>
              <ellipse cx="29.5" cy="28" rx="2.8" ry="2.5" fill="#C3C964" stroke={INK} strokeWidth={1.2} />
              <ellipse cx="42.5" cy="28" rx="2.8" ry="2.5" fill="#C3C964" stroke={INK} strokeWidth={1.2} />
              <ellipse cx="29.5" cy="28" rx=".8" ry="2" fill={INK} />
              <ellipse cx="42.5" cy="28" rx=".8" ry="2" fill={INK} />
            </>
          }
        />
      </g>
    </svg>
  );
}

/** 三花猫：白底，橘色和黑色的花斑，动作是像招财猫一样招招手 */
function Calico() {
  const white = '#FFFDF8';
  const orange = '#F0A15A';
  const black = '#4A3B3F';
  return (
    <svg viewBox="0 0 72 66">
      <defs>
        <clipPath id="pet-calico-head"><path d={CAT_HEAD} /></clipPath>
        <clipPath id="pet-calico-body"><ellipse cx="36" cy="49" rx="17" ry="14" /></clipPath>
      </defs>
      <Tail d={TAIL_D} color={orange} />
      <ellipse cx="36" cy="49" rx="17" ry="14" fill={white} />
      <g clipPath="url(#pet-calico-body)">
        <ellipse cx="49" cy="45" rx="9" ry="7" fill={orange} />
        <ellipse cx="22" cy="56" rx="7" ry="5.5" fill={black} />
      </g>
      <ellipse cx="36" cy="49" rx="17" ry="14" fill="none" {...ln} />
      <Paws fill={white} right={false} />
      <path d={CAT_HEAD} fill={white} />
      <g clipPath="url(#pet-calico-head)">
        <circle cx="23" cy="15" r="11" fill={orange} />
        <circle cx="51" cy="14" r="9" fill={black} />
      </g>
      <path d={CAT_HEAD} fill="none" {...ln} />
      <path d="M23 13 L24 19" stroke={PINK_INK} strokeWidth={1.8} strokeLinecap="round" />
      <CatFace />
      <g className={css.beckon}>
        <ellipse cx="44" cy="57" rx="5" ry="6.5" fill={white} {...ln} />
        <path d="M41.5 61 v2 M44 61.5 v2 M46.5 61 v2" stroke={INK} strokeWidth={1} strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** 黑白花奶牛猫：白底大黑斑，粉鼻头，动作是歪头眨眨眼 */
function Cow() {
  const white = '#FFFDF8';
  const black = '#3F3437';
  return (
    <svg viewBox="0 0 72 66">
      <defs>
        <clipPath id="pet-cow-head"><path d={CAT_HEAD} /></clipPath>
        <clipPath id="pet-cow-body"><ellipse cx="36" cy="49" rx="17" ry="14" /></clipPath>
      </defs>
      <g className={css.flick}><Tail d={TAIL_D} color={black} /></g>
      <ellipse cx="36" cy="49" rx="17" ry="14" fill={white} />
      <g clipPath="url(#pet-cow-body)" fill={black}>
        <ellipse cx="25" cy="44" rx="8" ry="5.5" />
        <ellipse cx="49" cy="55" rx="6" ry="4.5" />
        <circle cx="39" cy="40" r="2.6" />
      </g>
      <ellipse cx="36" cy="49" rx="17" ry="14" fill="none" {...ln} />
      <Paws fill={white} />
      <g className={css.tilt}>
        <path d={CAT_HEAD} fill={white} />
        <g clipPath="url(#pet-cow-head)" fill={black}>
          <path d="M14 4 H33 C34 12 33 20 27.5 22 C24 32 18 34 14 32Z" />
          <path d="M58 4 H40 C40 10 43 14 48 15 C52 20 55 22 58 21Z" />
        </g>
        <path d={CAT_HEAD} fill="none" {...ln} />
        <CatFace
          nose="#F49AAE"
          eyes={
            <>
              <circle cx="29.5" cy="28" r="2.4" fill="#fff" stroke="#fff" strokeWidth={1} />
              <circle cx="29.5" cy="28" r="2.3" fill={INK} />
              <circle cx="42.5" cy="28" r="2.3" fill={INK} />
              <circle cx="30.3" cy="27.1" r=".8" fill="#fff" />
              <circle cx="43.3" cy="27.1" r=".8" fill="#fff" />
            </>
          }
        />
      </g>
    </svg>
  );
}

/** 一一：小体马尔济斯，白白一团、头顶扎个小揪揪，动作是蹦两下、摇尾巴、冒个小爱心 */
function Yiyi() {
  const white = '#FFFFFF';
  return (
    <svg viewBox="0 0 72 66">
      <g className={css.hop}>
        <g className={css.wag}>
          <path d={fluff(55, 44, 7, 6, 8)} fill={white} {...ln} />
        </g>
        <path d={fluff(36, 50, 15.5, 12.5, 14)} fill={white} {...ln} />
        <Paws fill={white} />
        {/* 长长的耳朵毛 */}
        <path d={fluff(21.5, 32, 5.8, 11, 9)} fill={white} {...ln} />
        <path d={fluff(50.5, 32, 5.8, 11, 9)} fill={white} {...ln} />
        <path d={fluff(36, 27, 14.5, 13.5, 14)} fill={white} {...ln} />
        {/* 头顶的小揪揪和蝴蝶结 */}
        <path d="M33 13 q3 -7 6 0" fill={white} {...ln} />
        <g fill="#F4A3B5" {...ln} strokeWidth={1.4}>
          <path d="M36 12.5 L29.5 8.5 L30 16.5Z M36 12.5 L42.5 8.5 L42 16.5Z" />
          <circle cx="36" cy="12.5" r="2" />
        </g>
        {/* 项圈和小名牌 */}
        <path d="M24.5 39.5 Q36 45 47.5 39.5" fill="none" stroke="#E4574D" strokeWidth={3} strokeLinecap="round" />
        <circle cx="36" cy="44.5" r="2.6" fill="#F6C453" {...ln} strokeWidth={1.2} />
        <g className={css.eyes}>
          <circle cx="30" cy="27" r="2.7" fill={INK} />
          <circle cx="42" cy="27" r="2.7" fill={INK} />
          <circle cx="31" cy="26" r=".95" fill="#fff" />
          <circle cx="43" cy="26" r=".95" fill="#fff" />
        </g>
        <ellipse cx="26" cy="32.5" rx="2.8" ry="1.7" fill={PINK} opacity=".8" />
        <ellipse cx="46" cy="32.5" rx="2.8" ry="1.7" fill={PINK} opacity=".8" />
        <ellipse cx="36" cy="31.5" rx="2.4" ry="1.8" fill={INK} />
        <path d="M36 33.3 q-1.8 2.6 -3.8 1 M36 33.3 q1.8 2.6 3.8 1" fill="none" {...ln} strokeWidth={1.2} />
        <path d="M34.6 35 q1.4 3.6 2.8 0Z" fill="#F49AAE" {...ln} strokeWidth={1} />
      </g>
      <path className={css.heart} d="M60 16 C55 12.5 54.5 9 56.3 7.4 C57.7 6.2 59.4 6.9 60 8.6 C60.6 6.9 62.3 6.2 63.7 7.4 C65.5 9 65 12.5 60 16Z" fill="#E4574D" stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
    </svg>
  );
}

const PETS: { key: string; name: string; Art: typeof Golden }[] = [
  { key: 'golden', name: '金渐层·胖毛', Art: Golden },
  { key: 'tabby', name: '狸花猫', Art: Tabby },
  { key: 'calico', name: '三花猫', Art: Calico },
  { key: 'cow', name: '奶牛猫', Art: Cow },
  { key: 'yiyi', name: '一一（小体马尔济斯）', Art: Yiyi },
];

/** 能坐的位置：屏幕底边（避开右下角的旗旗）、右边缘和侧栏边上探出头 */
type Slot = { style: CSSProperties; turn: 0 | 90 | -90 };
const SLOTS: Slot[] = [
  { style: { left: 'calc(200px + (100vw - 200px) * .04)', bottom: 0 }, turn: 0 },
  { style: { left: 'calc(200px + (100vw - 200px) * .24)', bottom: 0 }, turn: 0 },
  { style: { left: 'calc(200px + (100vw - 200px) * .44)', bottom: 0 }, turn: 0 },
  { style: { left: 'calc(200px + (100vw - 200px) * .64)', bottom: 0 }, turn: 0 },
  { style: { right: 0, top: '28%' }, turn: -90 },
  { style: { right: 0, top: '56%' }, turn: -90 },
  { style: { left: 200, top: '42%' }, turn: 90 },
];

function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j]!, r[i]!];
  }
  return r;
}

function place() {
  return shuffle(SLOTS).slice(0, PETS.length).map((s) => ({ ...s, tilt: Math.round((Math.random() * 2 - 1) * 5) }));
}

/** 点到这些「信息栏」时小动物们会动一下 */
const TRIGGER = '.card, [class*="_kpi_"], nav a, [class*="_tile_"], [class*="_cell_"]';

export function Pets() {
  const { pathname } = useLocation();
  const [spots, setSpots] = useState(place);
  const [acts, setActs] = useState<number[]>(() => PETS.map(() => 0));
  const [delays, setDelays] = useState<number[]>(() => PETS.map(() => 0));
  const lastType = useRef(0);

  // 换页面时重新随机找位置坐
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setSpots(place());
  }, [pathname]);

  const actAll = useCallback(() => {
    setDelays(PETS.map(() => Math.round(Math.random() * 260)));
    setActs((a) => a.map((n) => n + 1));
  }, []);
  const actOne = (i: number) => {
    setDelays((d) => d.map((x, j) => (j === i ? 0 : x)));
    setActs((a) => a.map((n, j) => (j === i ? n + 1 : n)));
  };

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (t?.closest?.(`.${css.pet}`)) return;
      if (t?.closest?.(TRIGGER)) actAll();
    };
    const onInput = (e: Event) => {
      const t = e.target as Element | null;
      const writing = location.pathname.startsWith('/diary') || t?.tagName === 'TEXTAREA';
      if (!writing) return;
      const now = Date.now();
      if (now - lastType.current < 1400) return; // 连续打字时不要一直动
      lastType.current = now;
      actAll();
    };
    document.addEventListener('click', onClick);
    document.addEventListener('input', onInput);
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('input', onInput); };
  }, [actAll]);

  return (
    <div className={css.layer} aria-hidden="true">
      {PETS.map(({ key, name, Art }, i) => {
        const s = spots[i]!;
        return (
          <div
            key={key}
            className={css.seat}
            data-turn={s.turn || undefined}
            style={{ ...s.style, '--tilt': `${s.tilt}deg`, '--turn': `${s.turn}deg` } as CSSProperties}
          >
            <span
              key={acts[i]}
              className={`${css.pet} ${css[key]}`}
              data-act={acts[i]! > 0 ? '' : undefined}
              style={{ '--d': `${delays[i]}ms` } as CSSProperties}
              title={name}
              onClick={() => actOne(i)}
            >
              <Art />
            </span>
          </div>
        );
      })}
    </div>
  );
}
