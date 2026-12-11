import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { PET_INFO, usePetNames, type PetKey } from '../lib/petNames';
import css from './Pets.module.css';

/*
 * 手账风里的五只小动物：金渐层「金宝」、狸花猫、三花猫、奶牛猫，和小体马尔济斯「一一」。
 * 它们站在页面卡片的上边框上。打开程序时、之后每 10 分钟，各自换到一条随机的边框线上沿着线走 5 秒，走完就停下不动；
 * 换页面时直接坐到新页面的框上。可以拖着走，松手吸附到最近的边框上；点一下会说一句打气的话。点一下信息卡片（或导航、小格子）、在日记里打字时，各自用自己的小动作动一下。点它们本身也会动。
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

/** 金渐层（金宝）：圆滚滚、毛蓬蓬，动作是胖墩墩地弹一下 */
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

/** 每只小动物有自己的口头禅：点一下说一句打气的话（{name} 换成它现在的名字）。名字在设置页里改（lib/petNames）。 */
export const PETS: { key: PetKey; Art: typeof Golden; says: string[] }[] = [
  {
    key: 'golden', Art: Golden,
    says: ['慢慢来，比较快～', '吃饱了才有力气追梦！', '今天的努力，是明天的底气。', '累了就歇会儿，歇好了再出发。', '{name}圆滚滚，也能滚得很远哦！'],
  },
  {
    key: 'tabby', Art: Tabby,
    says: ['认准的事，就扑上去！', '每一步都算数。', '困难是纸老虎，扑它！', '自律给你自由。', '不怕慢，就怕停。'],
  },
  {
    key: 'calico', Art: Calico,
    says: ['好运正在路上，喵～', '你笑起来，福气就来了。', '相信自己，你本来就很棒！', '今天也是被幸运偏爱的一天！', '种下的种子，都会开花的。'],
  },
  {
    key: 'cow', Art: Cow,
    says: ['想到就去做，别犹豫！', '不完美也没关系，完成就好。', '换个角度看，问题也会变可爱。', '比昨天进步一点点就够啦。', '有趣的人，从不轻易放弃！'],
  },
  {
    key: 'yiyi', Art: Yiyi,
    says: ['汪！你是最棒的！', '{name}陪着你，一起加油！', '每天都要开开心心的汪～', '坚持下去，光就在前面！', '抱抱～你已经很努力啦。'],
  },
];

/*
 * 站在哪儿：页面上的卡片和 KPI 小格子的上边框（像站在手账的格子线上）。
 * 位置记成「哪个框 + 离框左边多远」，页面滚动、窗口变大小时跟着框走。
 */
const PERCH = '.card, [data-slot="kpi"]';
const W = 54; // 小动物在页面上的宽度（px），高度按 72:66 算
const H = Math.round((W * 66) / 72);
const WALK_MS = 5000;
const EVERY_MS = 10 * 60 * 1000;

/** fx：站在离框左边多远；to：正在往哪走（null 表示站着不动） */
type Pet = { el: Element | null; fx: number; dir: 1 | -1; to: number | null; shown: boolean };
type Plan = { el: Element; a: number; b: number };

function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j]!, r[i]!];
  }
  return r;
}

const rnd = (lo: number, hi: number) => lo + Math.random() * Math.max(0, hi - lo);

/** 给每只小动物挑一条边框线，以及在线上从哪走到哪。优先挑当前屏幕里看得见的框，一条线上有几只就把线分成几段，互不挤。 */
function plan(n: number): (Plan | null)[] {
  const main = document.querySelector('main');
  if (!main) return Array(n).fill(null);
  const all = [...main.querySelectorAll(PERCH)].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width >= W + 40 && r.height > 0;
  });
  const inView = all.filter((el) => {
    const r = el.getBoundingClientRect();
    return r.top > H + 10 && r.top < innerHeight - 20;
  });
  const pool = shuffle(inView.length ? inView : all);
  if (!pool.length) return Array(n).fill(null);
  const lines = pool.slice(0, n);
  const share = lines.map((_, i) => Math.floor(n / lines.length) + (i < n % lines.length ? 1 : 0));
  const used = lines.map(() => 0);
  return shuffle(Array.from({ length: n }, (_, i) => i)).map((i) => {
    const li = i % lines.length;
    const el = lines[li]!;
    const k = used[li]!;
    used[li] = k + 1;
    const lo0 = 8;
    const span = el.getBoundingClientRect().width - W - 16;
    const seg = span / share[li]!;
    const lo = lo0 + seg * k;
    const hi = lo + seg;
    // 起点在这段的一头附近，终点在另一头附近，保证真的走了一段
    const a = rnd(lo, lo + seg * 0.3);
    const b = rnd(hi - seg * 0.3, hi);
    return Math.random() < 0.5 ? { el, a, b } : { el, a: b, b: a };
  });
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 点到这些「信息栏」时小动物们会动一下 */
const TRIGGER = '.card, [data-slot="kpi"], nav a, [data-slot="tile"], [data-slot="cal-cell"]';

/** 松手时找最近的边框线：小动物脚底到各条上边框的距离最小的那条 */
type Snap = { el: Element; fx: number; left: number; top: number; width: number };
function nearestPerch(x: number, y: number): Snap | null {
  const main = document.querySelector('main');
  if (!main) return null;
  const fx0 = x + W / 2; // 脚底中点（页面坐标）
  const fy0 = y + H;
  let best: Snap | null = null;
  let bestD = Infinity;
  for (const el of main.querySelectorAll(PERCH)) {
    const r = el.getBoundingClientRect();
    if (r.width < W + 16 || r.height <= 0) continue;
    const left = r.left + scrollX;
    const top = r.top + scrollY;
    const lo = left + 8 + W / 2;
    const hi = left + r.width - 8 - W / 2;
    const cx = Math.min(hi, Math.max(lo, fx0));
    const d = Math.hypot(cx - fx0, top - fy0);
    if (d < bestD) {
      bestD = d;
      best = { el, fx: cx - W / 2 - left, left, top, width: r.width };
    }
  }
  return best;
}

type Drag = { i: number; ox: number; oy: number; x: number; y: number; sx: number; sy: number; moved: boolean; snap: Snap | null };
type Say = { text: string; side: 'left' | 'center' | 'right'; n: number };

export function Pets() {
  const { pathname } = useLocation();
  const names = usePetNames();
  const [pets, setPets] = useState<Pet[]>(() => PETS.map(() => ({ el: null, fx: 0, dir: 1, to: null, shown: false })));
  const [acts, setActs] = useState<number[]>(() => PETS.map(() => 0));
  const [delays, setDelays] = useState<number[]>(() => PETS.map(() => 0));
  const [says, setSays] = useState<(Say | null)[]>(() => PETS.map(() => null));
  const [drag, setDrag] = useState<Drag | null>(null);
  const [snapping, setSnapping] = useState<number | null>(null);
  const [, setTick] = useState(0);
  const lastType = useRef(0);
  const timers = useRef<{ i: number; t: number }[]>([]);
  const sayTimers = useRef<number[]>([]);

  const patch = (i: number, p: Partial<Pet>) => setPets((ps) => ps.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const later = (i: number, ms: number, f: () => void) => { timers.current.push({ i, t: window.setTimeout(f, ms) }); };
  /** 清掉散步的计时器（不给 i 就全部清掉） */
  const clearTimers = (i?: number) => {
    timers.current = timers.current.filter((x) => {
      if (i !== undefined && x.i !== i) return true;
      window.clearTimeout(x.t);
      return false;
    });
  };

  /** 直接坐到新位置（换页面、框没了的时候） */
  const settle = useCallback(() => {
    clearTimers();
    const ps = plan(PETS.length);
    setPets(ps.map((p) => (p ? { el: p.el, fx: p.b, dir: p.b >= p.a ? 1 : -1, to: null, shown: true } : { el: null, fx: 0, dir: 1, to: null, shown: false })));
  }, []);

  /** 散步：先在原地淡出，出现在新的边框线上，沿着线走 5 秒，然后停下来不动 */
  const stroll = useCallback(() => {
    if (reduced()) { settle(); return; }
    clearTimers();
    plan(PETS.length).forEach((p, i) => {
      const d = Math.round(Math.random() * 1500);
      later(i, d, () => setPets((ps) => ps.map((x, j) => (j === i ? { ...x, fx: x.to ?? x.fx, to: null, shown: false } : x))));
      if (!p) return;
      const dir = p.b >= p.a ? 1 : -1;
      // 出现在起点，随即开始走；走完（动画结束）时由 onAnimationEnd 把位置定在终点
      later(i, d + 300, () => patch(i, { el: p.el, fx: p.a, dir, to: p.b, shown: true }));
    });
  }, [settle]);

  // 打开程序时走一圈，之后每 10 分钟走一次（页面在后台时跳过）
  useEffect(() => {
    const start = window.setTimeout(stroll, 700);
    const every = window.setInterval(() => { if (!document.hidden) stroll(); }, EVERY_MS);
    return () => { window.clearTimeout(start); window.clearInterval(every); clearTimers(); sayTimers.current.forEach((t) => window.clearTimeout(t)); };
  }, [stroll]);

  // 换页面：直接坐到新页面的框上
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = window.setTimeout(settle, 300);
    return () => window.clearTimeout(t);
  }, [pathname, settle]);

  // 页面布局变化（窗口大小、内容增减）时跟着框重新算位置；站着的框没了就换个地方
  useEffect(() => {
    let raf = 0;
    const bump = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setTick((t) => t + 1)); };
    const ro = new ResizeObserver(bump);
    ro.observe(document.body);
    const main = document.querySelector('main');
    const mo = new MutationObserver(bump);
    if (main) mo.observe(main, { childList: true, subtree: true });
    window.addEventListener('resize', bump);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect(); window.removeEventListener('resize', bump); };
  }, []);
  const lost = pets.some((p) => p.el && !p.el.isConnected);
  useEffect(() => { if (lost) settle(); }, [lost, settle]);

  const actAll = useCallback(() => {
    setDelays(PETS.map(() => Math.round(Math.random() * 260)));
    setActs((a) => a.map((n) => n + 1));
  }, []);
  const actOne = (i: number) => {
    setDelays((d) => d.map((x, j) => (j === i ? 0 : x)));
    setActs((a) => a.map((n, j) => (j === i ? n + 1 : n)));
  };

  /** 点一下：做自己的小动作，并冒出一句打气的话（不和上一句重复） */
  const speak = (i: number, x: number) => {
    actOne(i);
    const side = x < 110 ? 'left' : x + W + 110 > document.documentElement.clientWidth ? 'right' : 'center';
    setSays((s) => s.map((v, j) => {
      if (j !== i) return v;
      const name = names[PETS[i]!.key];
      const all = PETS[i]!.says.map((t) => t.replace('{name}', name));
      const rest = all.filter((t) => t !== v?.text);
      return { text: rest[Math.floor(Math.random() * rest.length)]!, side, n: (v?.n ?? 0) + 1 };
    }));
    window.clearTimeout(sayTimers.current[i]);
    sayTimers.current[i] = window.setTimeout(() => setSays((s) => s.map((v, j) => (j === i ? null : v))), 3600);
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

  /** 现在画在页面上的位置（页面坐标） */
  const posOf = (p: Pet) => {
    if (!p.el?.isConnected) return { x: 0, y: 0 };
    const r = p.el.getBoundingClientRect();
    return { x: r.left + scrollX + p.fx, y: r.top + scrollY - H + 3 };
  };

  // ---------- 拖动：按住拖走，松手吸附到最近的边框上；几乎没动就当作点了一下 ----------
  const onDown = (i: number, e: RPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const p = pets[i]!;
    // 量走路那一层：正在走的时候它比座位多平移了一段
    const box = (e.currentTarget.querySelector(`.${css.walker}`) ?? e.currentTarget).getBoundingClientRect();
    const x = box.left + scrollX;
    const y = box.top + scrollY;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ i, ox: e.pageX - x, oy: e.pageY - y, x, y, sx: e.pageX, sy: e.pageY, moved: false, snap: null });
    if (p.to !== null) { clearTimers(i); patch(i, { fx: x - (posOf(p).x - p.fx), to: null }); }
  };
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const moved = drag.moved || Math.hypot(e.pageX - drag.sx, e.pageY - drag.sy) > 5;
    const x = e.pageX - drag.ox;
    const y = e.pageY - drag.oy;
    setDrag({ ...drag, x, y, moved, snap: moved ? nearestPerch(x, y) : null });
    if (moved && e.movementX) patch(drag.i, { dir: e.movementX > 0 ? 1 : -1 });
  };
  const onUp = () => {
    if (!drag) return;
    const { i, moved, x, y } = drag;
    setDrag(null);
    if (!moved) { speak(i, x); return; }
    const s = nearestPerch(x, y);
    if (s) {
      // 先从松手的地方弹到线上
      setSnapping(i);
      patch(i, { el: s.el, fx: s.fx, to: null, shown: true });
      window.setTimeout(() => setSnapping((v) => (v === i ? null : v)), 320);
    }
  };

  const guide = drag?.moved && drag.snap ? drag.snap : null;

  return (
    <div className={css.layer}>
      {guide && (
        <div className={css.guide} style={{ transform: `translate(${guide.left + 6}px, ${guide.top - 2}px)`, width: guide.width - 12 }} />
      )}
      {PETS.map(({ key, Art }, i) => {
        const p = pets[i]!;
        const held = drag?.i === i && drag.moved;
        const { x, y } = held ? { x: drag.x, y: drag.y } : posOf(p);
        const say = says[i];
        return (
          <div
            key={key}
            className={css.seat}
            data-walking={p.to !== null && !held ? '' : undefined}
            data-shown={(p.shown && p.el) || held ? '' : undefined}
            data-held={held ? '' : undefined}
            data-snap={snapping === i ? '' : undefined}
            style={{ width: W, height: H, transform: `translate(${x}px, ${y}px)`, '--face': p.dir === 1 ? -1 : 1 } as CSSProperties}
            onPointerDown={(e) => onDown(i, e)}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={() => setDrag(null)}
          >
            {say && (
              <div key={say.n} className={css.bubble} data-side={say.side} role="status">
                <b>{names[key]}：</b>{say.text}
              </div>
            )}
            {/* 走路是这一层的 CSS 动画（从起点平移到终点），卡片位置变了也不会打断 */}
            <span
              className={css.walker}
              style={{ '--dx': `${(p.to ?? p.fx) - p.fx}px`, '--walk': `${WALK_MS}ms` } as CSSProperties}
              onAnimationEnd={(e) => { if (e.target === e.currentTarget) setPets((ps) => ps.map((q, j) => (j === i && q.to !== null ? { ...q, fx: q.to, to: null } : q))); }}
            >
              <span
                key={acts[i]}
                className={`${css.pet} ${css[key]}`}
                data-act={acts[i]! > 0 ? '' : undefined}
                style={{ '--d': `${delays[i]}ms` } as CSSProperties}
                title={`${names[key]}（${PET_INFO.find((p) => p.key === key)?.breed}）：点一点，或拖到别的框上`}
              >
                <Art />
              </span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
