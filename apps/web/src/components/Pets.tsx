import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { PET_INFO, usePetNames, type PetKey } from '../lib/petNames';
import css from './Pets.module.css';

/*
 * 手账风里的五只小动物：金渐层「金宝」、狸花猫、三花猫、奶牛猫，和小体马尔济斯「一一」。
 * 它们停在页面里各种手绘黑线框的边上：上边正着站、下边倒挂、左右边侧着趴。打开程序时、之后大约每 10 分钟（随机 6–14 分钟），各自换到一条随机的黑线上沿着线走几秒（走多远、多快、歪不歪头、这一轮走不走都是随机的，见 RAND），走完就停下不动；
 * 换页面时直接坐到新页面的框上。可以拖着走，松手吸附到最近的黑线上（顺势转成对应的姿势）；点一下会说一句打气的话。点一下信息卡片（或导航、小格子）、在日记里打字时，各自用自己的小动作动一下。点它们本身也会动。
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
 * 站在哪儿：页面里所有手绘黑线框（卡片、KPI 小格子、日历、输入框、按钮……）的四条边。
 *   上边：正着站在线上；下边：倒挂在线下；左边 / 右边：侧着趴在竖线上。
 * 位置记成「哪个框 + 哪条边 + 沿着这条边离起点多远」，页面滚动、窗口变大小时跟着框走。
 */
const W = 54; // 小动物在页面上的宽度（px），高度按 72:66 算
const H = Math.round((W * 66) / 72);
const FOOT = 3; // 脚踩进线里多少，看起来是站在线上
const EVERY_MS = 10 * 60 * 1000;

/*
 * 随机变量：每次换位置时给每只小动物重新抽一组，让它们看起来各有各的脾气，而不是整齐划一地动。
 *   sideJitter  —— 这一轮各种边（正站 / 倒挂 / 侧趴）的偏好在基础比例上下浮动多少
 *   walkFrac    —— 在自己那段线上走多远（占这段的比例）
 *   walkMs      —— 走多久（越短走得越快）
 *   stayChance  —— 有多大概率这一轮懒得走，出现后就原地坐着
 *   tiltDeg     —— 停下来时身子歪多少度，正负都有（走路时摆正，走完再歪）
 *   appearMs    —— 几只小动物各自晚多久才出现
 *   everyJitter —— 下一轮散步的间隔在 10 分钟上下浮动多少
 */
const RAND = {
  sideJitter: [0.4, 1.6],
  walkFrac: [0.25, 1],
  walkMs: [3000, 8000],
  stayChance: 0.2,
  tiltDeg: [-7, 7],
  appearMs: [0, 4000],
  everyJitter: [0.6, 1.4],
} as const;
const pick = ([lo, hi]: readonly [number, number]) => lo + Math.random() * (hi - lo);

type Side = 'top' | 'bottom' | 'left' | 'right';
/** 每条边：小动物转多少度；沿边往「正方向」（向右 / 向下）走时，在它自己的坐标里是往前还是往后 */
const SIDE: Record<Side, { rot: number; sgn: 1 | -1 }> = {
  top: { rot: 0, sgn: 1 },
  bottom: { rot: 180, sgn: -1 },
  left: { rot: -90, sgn: -1 },
  right: { rot: 90, sgn: 1 },
};
const horiz = (s: Side) => s === 'top' || s === 'bottom';

/** 黑线的颜色（--ink-line #5A4A4E）及其深色近似 */
function isInk(color: string) {
  const m = color.match(/\d+(\.\d+)?/g);
  if (!m) return false;
  const [r, g, b, a = '1'] = m.map(Number) as unknown as [number, number, number, number?];
  return Number(a) > 0.5 && r < 120 && g < 105 && b < 110 && Math.abs(r - b) < 40;
}
function inkSides(cs: CSSStyleDeclaration): Side[] {
  const out: Side[] = [];
  const chk = (s: Side, w: string, st: string, col: string) => { if (parseFloat(w) >= 1.5 && st !== 'none' && st !== 'hidden' && isInk(col)) out.push(s); };
  chk('top', cs.borderTopWidth, cs.borderTopStyle, cs.borderTopColor);
  chk('bottom', cs.borderBottomWidth, cs.borderBottomStyle, cs.borderBottomColor);
  chk('left', cs.borderLeftWidth, cs.borderLeftStyle, cs.borderLeftColor);
  chk('right', cs.borderRightWidth, cs.borderRightStyle, cs.borderRightColor);
  return out;
}

/** 框被外面某个滚动区或裁切区挡住了（比如日记列表里滚出去的条目），就不站上去 */
function clipped(el: Element, r: DOMRect, main: Element) {
  for (let a = el.parentElement; a && a !== main; a = a.parentElement) {
    const cs = getComputedStyle(a);
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
    const ar = a.getBoundingClientRect();
    if (r.top < ar.top - 1 || r.bottom > ar.bottom + 1 || r.left < ar.left - 1 || r.right > ar.right + 1) return true;
  }
  return false;
}

type Edge = { el: Element; side: Side };
/** 找出页面里所有画着黑线的边（元素自己的边框，或手账风卡片用 ::after 画的边框） */
function inkEdges(): Edge[] {
  const main = document.querySelector('main');
  if (!main) return [];
  const out: Edge[] = [];
  for (const el of main.querySelectorAll('*')) {
    if (el.closest('[aria-hidden="true"], svg')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < W + 16 && r.height < W + 16) continue;
    let sides = inkSides(getComputedStyle(el));
    if (!sides.length) sides = inkSides(getComputedStyle(el, '::after'));
    if (!sides.length) sides = inkSides(getComputedStyle(el, '::before'));
    if (!sides.length || clipped(el, r, main)) continue;
    for (const side of sides) {
      const len = horiz(side) ? r.width : r.height;
      if (len >= W + 16) out.push({ el, side });
    }
  }
  return out;
}

/** 边的长度，以及沿边位置 t 处脚底中点的页面坐标 */
function edgeLen(e: Edge) { const r = e.el.getBoundingClientRect(); return horiz(e.side) ? r.width : r.height; }
function footAt(e: Edge, t: number) {
  const r = e.el.getBoundingClientRect();
  const x0 = r.left + scrollX, y0 = r.top + scrollY;
  switch (e.side) {
    case 'top': return { x: x0 + t, y: y0 + FOOT };
    case 'bottom': return { x: x0 + t, y: y0 + r.height - FOOT };
    case 'left': return { x: x0 + FOOT, y: y0 + t };
    case 'right': return { x: x0 + r.width - FOOT, y: y0 + t };
  }
}
const tLo = () => 8 + W / 2;
const tHi = (e: Edge) => edgeLen(e) - 8 - W / 2;

/** 这条边上的小动物会不会伸出窗口、或者伸进左侧导航 */
function roomy(e: Edge) {
  const r = e.el.getBoundingClientRect();
  const main = document.querySelector('main')!.getBoundingClientRect();
  switch (e.side) {
    case 'top': return r.top > H + 10 && r.top < innerHeight - 20;
    case 'bottom': return r.bottom > 20 && r.bottom + H < innerHeight - 10;
    case 'left': return r.left - H > main.left + 4 && r.top > 0 && r.bottom < innerHeight;
    case 'right': return r.right + H < Math.min(innerWidth, main.right) - 4 && r.top > 0 && r.bottom < innerHeight;
  }
}

/** 随机挑位置时，小动物身体不能盖住别的卡片或卡片里的内容（比如侧趴在两张并排卡片的缝里、倒挂在卡片里的进度条下）；自己拖过去放下不受限 */
const BOX = '.card, [data-slot="kpi"]';
function clearBeside(e: Edge) {
  const off = { top: [0, -H / 2], bottom: [0, H / 2], left: [-H / 2, 0], right: [H / 2, 0] }[e.side];
  const len = edgeLen(e);
  for (const t of [tLo(), len / 2, tHi(e)]) {
    const f = footAt(e, t);
    const px = f.x + off[0]! - scrollX, py = f.y + off[1]! - scrollY;
    for (const hit of document.elementsFromPoint(px, py)) {
      if (hit.closest(`.${css.layer}`)) continue;
      const box = hit.closest(BOX);
      // 盖住了别的卡片
      if (box && box !== e.el && !box.contains(e.el) && !e.el.contains(box)) return false;
      // 盖住了卡片里的文字、按钮等内容（只允许落在卡片的空白边距或卡片外面）
      if (box && hit !== box) return false;
      // 卡片外面：也不要挡住标题、日期、按钮等文字和控件
      if (!box && (hit.matches('a, button, input, label, select, textarea, h1, h2, h3, p') || [...hit.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))) return false;
      break;
    }
  }
  return true;
}

/** fx：沿边离起点多远（脚底中点）；dir：沿边往哪个方向（1 = 向右 / 向下）；to：正在往哪走（null 表示站着不动） */
type Pet = { el: Element | null; side: Side; fx: number; dir: 1 | -1; to: number | null; shown: boolean; walkMs: number; tilt: number };
type Plan = { el: Element; side: Side; a: number; b: number };

function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j]!, r[i]!];
  }
  return r;
}

const rnd = (lo: number, hi: number) => lo + Math.random() * Math.max(0, hi - lo);
/** 随机散步时各种边被挑中的比例：多数正着站，也常倒挂、侧趴 */
const WEIGHT: Record<Side, number> = { top: 5, bottom: 3, left: 2, right: 2 };

/** 给每只小动物挑一条边，以及在边上从哪走到哪。只挑当前屏幕里放得下的、够长的边；一条边上有几只就分成几段，互不挤。 */
function plan(n: number): (Plan | null)[] {
  const all = inkEdges().filter((e) => edgeLen(e) >= 120);
  const ok = all.filter((e) => roomy(e) && clearBeside(e));
  const src = ok.length ? ok : all.filter((e) => e.side === 'top');
  if (!src.length) return Array(n).fill(null);
  // 按权重抽，不重复同一条边；这一轮各种边的偏好随机浮动
  const w: Record<Side, number> = { top: 0, bottom: 0, left: 0, right: 0 };
  (Object.keys(WEIGHT) as Side[]).forEach((s) => { w[s] = WEIGHT[s] * pick(RAND.sideJitter); });
  const lines: Edge[] = [];
  const left = [...src];
  while (lines.length < n && left.length) {
    const tot = left.reduce((s, e) => s + w[e.side], 0);
    let x = Math.random() * tot;
    const k = left.findIndex((e) => (x -= w[e.side]) <= 0);
    lines.push(left.splice(k < 0 ? 0 : k, 1)[0]!);
  }
  const share = lines.map((_, i) => Math.floor(n / lines.length) + (i < n % lines.length ? 1 : 0));
  const used = lines.map(() => 0);
  return shuffle(Array.from({ length: n }, (_, i) => i)).map((i) => {
    const li = i % lines.length;
    const e = lines[li]!;
    const k = used[li]!;
    used[li] = k + 1;
    const span = tHi(e) - tLo();
    const seg = span / share[li]!;
    const lo = tLo() + seg * k;
    const hi = lo + seg;
    // 在自己这段里随机走一截：走多远随机，起点在这段里随机
    const len = seg * pick(RAND.walkFrac);
    const a = rnd(lo, hi - len);
    const b = a + len;
    return Math.random() < 0.5 ? { el: e.el, side: e.side, a, b } : { el: e.el, side: e.side, a: b, b: a };
  });
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 点到这些「信息栏」时小动物们会动一下 */
const TRIGGER = '.card, [data-slot="kpi"], nav a, [data-slot="tile"], [data-slot="cal-cell"]';

/** 松手时找最近的黑线：小动物身体中心到各条边的距离最小的那条 */
type Snap = { el: Element; side: Side; fx: number; x1: number; y1: number; x2: number; y2: number };
function nearestPerch(edges: Edge[], x: number, y: number): Snap | null {
  const cx = x + W / 2;
  const cy = y + H / 2;
  let best: Snap | null = null;
  let bestD = Infinity;
  for (const e of edges) {
    if (!e.el.isConnected) continue;
    const lo = tLo(), hi = tHi(e);
    if (hi < lo) continue;
    const a = footAt(e, 0);
    // 沿边的投影
    const along = horiz(e.side) ? cx - a.x : cy - a.y;
    const t = Math.min(hi, Math.max(lo, along));
    const f = footAt(e, t);
    // 身体在线的哪一侧：中心到「身体中心应在的位置」的距离
    const off = { top: [0, -H / 2], bottom: [0, H / 2], left: [-H / 2, 0], right: [H / 2, 0] }[e.side];
    const d = Math.hypot(f.x + off[0]! - cx, f.y + off[1]! - cy);
    if (d < bestD) {
      bestD = d;
      const s = footAt(e, 6), t2 = footAt(e, edgeLen(e) - 6);
      best = { el: e.el, side: e.side, fx: t, x1: s.x, y1: s.y, x2: t2.x, y2: t2.y };
    }
  }
  return best;
}

type Drag = { i: number; ox: number; oy: number; x: number; y: number; sx: number; sy: number; moved: boolean; snap: Snap | null; edges: Edge[] };
type Say = { text: string; side: 'left' | 'center' | 'right'; n: number };

export function Pets() {
  const { pathname } = useLocation();
  const names = usePetNames();
  const [pets, setPets] = useState<Pet[]>(() => PETS.map(() => ({ el: null, side: 'top', fx: 0, dir: 1, to: null, shown: false, walkMs: 5000, tilt: 0 })));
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
    setPets((old) => ps.map((p, i) => (p
      ? { el: p.el, side: p.side, fx: p.b, dir: p.b >= p.a ? 1 : -1, to: null, shown: true, walkMs: old[i]!.walkMs, tilt: pick(RAND.tiltDeg) }
      : { ...old[i]!, el: null, side: 'top', fx: 0, to: null, shown: false })));
  }, []);

  /** 散步：先在原地淡出，出现在新的边框线上，沿着线走一段（长短快慢随机），然后停下来不动 */
  const stroll = useCallback(() => {
    if (reduced()) { settle(); return; }
    clearTimers();
    plan(PETS.length).forEach((p, i) => {
      const d = Math.round(pick(RAND.appearMs));
      later(i, d, () => setPets((ps) => ps.map((x, j) => (j === i ? { ...x, fx: x.to ?? x.fx, to: null, shown: false } : x))));
      if (!p) return;
      const dir = p.b >= p.a ? 1 : -1;
      const tilt = pick(RAND.tiltDeg);
      // 这一轮懒得走：直接坐在终点
      if (Math.random() < RAND.stayChance) {
        later(i, d + 300, () => patch(i, { el: p.el, side: p.side, fx: p.b, dir, to: null, shown: true, tilt }));
        return;
      }
      // 出现在起点，随即开始走；走完（动画结束）时由 onAnimationEnd 把位置定在终点
      later(i, d + 300, () => patch(i, { el: p.el, side: p.side, fx: p.a, dir, to: p.b, shown: true, walkMs: Math.round(pick(RAND.walkMs)), tilt }));
    });
  }, [settle]);

  // 打开程序时走一圈，之后大约每 10 分钟走一次，间隔随机浮动（页面在后台时跳过）
  useEffect(() => {
    let next = 0;
    const loop = () => {
      next = window.setTimeout(() => { if (!document.hidden) stroll(); loop(); }, EVERY_MS * pick(RAND.everyJitter));
    };
    const start = window.setTimeout(() => { stroll(); loop(); }, 700);
    return () => { window.clearTimeout(start); window.clearTimeout(next); clearTimers(); sayTimers.current.forEach((t) => window.clearTimeout(t)); };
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
    // 框在页面里的滚动区（日记列表、阅读区等）里滚动时也跟着走
    document.addEventListener('scroll', bump, true);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect(); window.removeEventListener('resize', bump); document.removeEventListener('scroll', bump, true); };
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
  /** 现在画在页面上的位置：座位左上角（页面坐标），以绕脚底中点转的角度 */
  const posOf = (p: Pet) => {
    if (!p.el?.isConnected) return { x: 0, y: 0, rot: 0 };
    const f = footAt({ el: p.el, side: p.side }, p.fx);
    return { x: f.x - W / 2, y: f.y - H, rot: SIDE[p.side].rot };
  };

  // ---------- 拖动：按住拖走，松手吸附到最近的边框上；几乎没动就当作点了一下 ----------
  const onDown = (i: number, e: RPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const p = pets[i]!;
    // 量走路那一层（可能转过、正在走），拿起来时以它的中心为准摆正
    const box = (e.currentTarget.querySelector(`.${css.walker}`) ?? e.currentTarget).getBoundingClientRect();
    const x = box.left + box.width / 2 - W / 2 + scrollX;
    const y = box.top + box.height / 2 - H / 2 + scrollY;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ i, ox: e.pageX - x, oy: e.pageY - y, x, y, sx: e.pageX, sy: e.pageY, moved: false, snap: null, edges: inkEdges() });
    if (p.to !== null && p.el) {
      // 正在走：停在现在走到的地方
      clearTimers(i);
      const a = footAt({ el: p.el, side: p.side }, 0);
      const t = horiz(p.side) ? box.left + box.width / 2 + scrollX - a.x : box.top + box.height / 2 + scrollY - a.y;
      patch(i, { fx: t, to: null });
    }
  };
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const moved = drag.moved || Math.hypot(e.pageX - drag.sx, e.pageY - drag.sy) > 5;
    const x = e.pageX - drag.ox;
    const y = e.pageY - drag.oy;
    setDrag({ ...drag, x, y, moved, snap: moved ? nearestPerch(drag.edges, x, y) : null });
    if (moved && e.movementX) patch(drag.i, { dir: e.movementX > 0 ? 1 : -1 });
  };
  const onUp = () => {
    if (!drag) return;
    const { i, moved, x, y } = drag;
    setDrag(null);
    if (!moved) { speak(i, x); return; }
    const s = nearestPerch(drag.edges, x, y);
    if (s) {
      // 先从松手的地方弹到线上（顺势转成正站 / 倒挂 / 侧趴）
      setSnapping(i);
      patch(i, { el: s.el, side: s.side, fx: s.fx, to: null, shown: true, tilt: pick(RAND.tiltDeg) });
      window.setTimeout(() => setSnapping((v) => (v === i ? null : v)), 320);
    }
  };

  const guide = drag?.moved && drag.snap ? drag.snap : null;

  return (
    <div className={css.layer}>
      {guide && (
        <div
          className={css.guide}
          data-v={horiz(guide.side) ? undefined : ''}
          style={horiz(guide.side)
            ? { transform: `translate(${guide.x1}px, ${guide.y1 - 4}px)`, width: guide.x2 - guide.x1 }
            : { transform: `translate(${guide.x1 - 4}px, ${guide.y1}px)`, height: guide.y2 - guide.y1 }}
        />
      )}
      {PETS.map(({ key, Art }, i) => {
        const p = pets[i]!;
        const held = drag?.i === i && drag.moved;
        const { x, y, rot } = held ? { x: drag.x, y: drag.y, rot: 0 } : posOf(p);
        const sgn = held ? 1 : SIDE[p.side].sgn;
        const say = says[i];
        return (
          <div
            key={key}
            className={css.seat}
            data-walking={p.to !== null && !held ? '' : undefined}
            data-shown={(p.shown && p.el) || held ? '' : undefined}
            data-held={held ? '' : undefined}
            data-snap={snapping === i ? '' : undefined}
            data-perch={held ? undefined : p.side}
            style={{ width: W, height: H, transform: `translate(${x}px, ${y}px)`, '--face': p.dir * sgn === 1 ? -1 : 1, '--rot': `${rot + (held || p.to !== null ? 0 : p.tilt)}deg`, '--fy': `${H - FOOT}px` } as CSSProperties}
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
            <span className={css.pose}>
            <span
              className={css.walker}
              style={{ '--dx': `${((p.to ?? p.fx) - p.fx) * sgn}px`, '--walk': `${p.walkMs}ms` } as CSSProperties}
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
            </span>
          </div>
        );
      })}
    </div>
  );
}
