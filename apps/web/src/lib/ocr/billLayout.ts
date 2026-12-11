/**
 * 把 OCR 得到的「一行行文字 + 位置」按账单版式变成交易记录。
 * 支持两类截图：
 * - 账单列表（微信「账单」、支付宝「账单」、银行 App 收支明细）：每笔左边是商户/说明，下面一行是时间，右边是带正负号的金额。
 * - 单笔详情（微信/支付宝的交易详情页）：中间一个大金额，下面是「支付时间 / 商品 / 商户全称 / 当前状态」等标签行。
 */
import type { RawRecord } from '../billImport';
import { parseDate } from '../billImport';
import type { OcrLine } from './localOcr';

interface L extends OcrLine { t: string; cy: number; h: number }

/** 全角转半角、去掉数字里的空格，方便正则 */
export function normalizeText(s: string) {
  return s
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[−—–一](?=\s*[¥￥]?\s*\d)/g, (m, i: number, str: string) => (i === 0 || /\s/.test(str[i - 1] ?? '') ? '-' : m))
    .replace(/(\d)\s+(?=[\d.,])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

const AMOUNT_ONLY = /^(?:(支出|收入|消费|入账)\s*)?([+-])?\s*[¥￥]?\s*([+-])?\s*(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2})\s*元?$/;
const AMOUNT_TAIL = /^(.*?\S)\s*([+-])\s*[¥￥]?\s*(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2})$/;
const SUMMARY = /余额|合计|总计|共计|本月|月支出|月收入|笔数|^支出[¥￥]|^收入[¥￥]|可用|额度|待还/;
const DATE_RE = /\d{4}\s*[-/.年]\s*\d{1,2}\s*[-/.月]\s*\d{1,2}|\d{1,2}月\d{1,2}日|(?<!\d)\d{1,2}[-/]\d{2}(?=\s*\d{1,2}:\d{2})|(?<![\d.,])\d{1,2}[-/]\d{1,2}(?![\d.,])|今天|昨天|前天|^\d{1,2}:\d{2}(:\d{2})?$/;
const MONTH_HEADER = /^(?:(\d{4})年)?\s*(\d{1,2})月(?:账单)?$|^(\d{4})[-/.](\d{1,2})$/;
const STATUS_RE = /已全额退款|退款成功|已退款|交易关闭|已关闭|支付失败|交易失败|已撤销/;
const DETAIL_LABEL = /^(支付时间|交易时间|创建时间|付款时间|转账时间|收款时间|到账时间|商品说明|商品|商户全称|收款方|交易对方|对方账户|当前状态|交易状态|支付方式|付款方式|收款方式|转账说明|备注|账单分类|交易单号|订单号)/;
const NOISE = /^(全部账单|账单|筛选|统计|收支分析|搜索|账单详情|全部|支出|收入|转账|查看|更多|>|›|返回)$/;

function amountOf(t: string): { amount: number; sign: '+' | '-' | ''; word: string; head?: string } | null {
  let m = AMOUNT_ONLY.exec(t);
  if (m) {
    const sign = (m[2] || m[3] || '') as '+' | '-' | '';
    return { amount: Number(`${m[4]!.replace(/,/g, '')}.${m[5]}`), sign, word: m[1] ?? '' };
  }
  m = AMOUNT_TAIL.exec(t);
  if (m && !/\d$/.test(m[1]!)) return { amount: Number(`${m[3]!.replace(/,/g, '')}.${m[4]}`), sign: m[2] as '+' | '-', word: '', head: m[1] };
  return null;
}

const p2 = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

/** 按截图上下文解析日期：「今天/昨天」相对今天；没有年份时用分组标题的年份；还不行就用今年，晚于今天就算去年 */
function resolveDate(text: string, today: Date, ctxYear?: number): string {
  const t = normalizeText(text).replace(/(?<!\d)(\d{1,2})([-/])(\d{2})(?=\d{1,2}:\d{2})/, '$1$2$3 ');
  const rel = /今天|昨天|前天/.exec(t)?.[0];
  if (rel) {
    const d = new Date(today);
    d.setDate(d.getDate() - (rel === '昨天' ? 1 : rel === '前天' ? 2 : 0));
    return ymd(d);
  }
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(t)) return ymd(today);
  const hasYear = /\d{4}\s*[-/.年]/.test(t) || /^\d{8}/.test(t);
  const year = ctxYear ?? today.getFullYear();
  let d = parseDate(t, year);
  if (d && !hasYear && !ctxYear && d > ymd(today)) d = parseDate(t, year - 1);
  return d;
}

const cleanTitle = (s: string) => normalizeText(s).replace(/^[^\p{L}\p{N}]+/u, '').replace(/\s*[>›]+$/, '').trim();

/** 主入口 */
export function parseBillLines(raw: OcrLine[], today = new Date()): RawRecord[] {
  if (!raw.length) return [];
  const lines: L[] = raw.map((l) => ({ ...l, t: normalizeText(l.text), cy: (l.y0 + l.y1) / 2, h: l.y1 - l.y0 }));
  const hs = lines.map((l) => l.h).sort((a, b) => a - b);
  const H = hs[Math.floor(hs.length / 2)] || 20;
  const sameRow = (a: L, b: L) => Math.abs(a.cy - b.cy) < Math.max(a.h, b.h) * 0.6;
  const rowText = (a: L) => lines.filter((b) => sameRow(a, b)).map((b) => b.t).join(' ');

  const amounts = lines
    .map((l) => ({ l, a: amountOf(l.t) }))
    .filter((x): x is { l: L; a: NonNullable<ReturnType<typeof amountOf>> } => !!x.a && x.a.amount > 0)
    .filter(({ l }) => !SUMMARY.test(l.t) && !SUMMARY.test(rowText(l).replace(l.t, '')) || /^[+-]/.test(l.t))
    .filter(({ l }) => !(/(支出|收入)/.test(rowText(l)) && /[¥￥]/.test(l.text) && /月|共|合计/.test(rowText(l))));

  const labels = lines.filter((l) => DETAIL_LABEL.test(l.t));
  if (amounts.length === 1 && labels.length >= 2) return [parseDetail(lines, amounts[0]!, labels, today, sameRow, H)];
  if (amounts.length === 0) return [];
  // 列表里有带正负号的金额时，不带符号的多半是月度汇总（如「支出 ¥113.80」），不算交易
  const signed = amounts.filter((x) => x.a.sign);
  return parseList(lines, signed.length ? signed : amounts, today, sameRow, H);
}

/* ---------- 单笔详情页 ---------- */

function parseDetail(lines: L[], hit: { l: L; a: NonNullable<ReturnType<typeof amountOf>> }, labels: L[], today: Date, sameRow: (a: L, b: L) => boolean, H: number): RawRecord {
  const valueOf = (re: RegExp) => {
    const lab = labels.find((l) => re.test(l.t));
    if (!lab) return '';
    const rest = lab.t.replace(re, '').replace(/^[:：\s]+/, '').trim();
    if (rest) return rest;
    const right = lines.filter((l) => l !== lab && sameRow(l, lab) && l.x0 > lab.x0).sort((a, b) => a.x0 - b.x0);
    return right.map((l) => l.t).join(' ');
  };
  const amountLine = hit.l;
  const above = lines
    .filter((l) => l.y1 <= amountLine.y0 + 2 && amountLine.y0 - l.y1 < H * 4 && !NOISE.test(l.t) && !DATE_RE.test(l.t) && !amountOf(l.t))
    .sort((a, b) => b.y1 - a.y1)[0];
  const merchant = valueOf(/^(商户全称|收款方|交易对方|对方账户)/) || (above ? cleanTitle(above.t) : '');
  const note = valueOf(/^(商品说明|商品|转账说明|备注)/);
  const status = valueOf(/^(当前状态|交易状态)/) || (lines.find((l) => STATUS_RE.test(l.t))?.t ?? '');
  const timeText = valueOf(/^(支付时间|交易时间|创建时间|付款时间|转账时间|收款时间|到账时间)/) || (lines.find((l) => DATE_RE.test(l.t))?.t ?? '');
  const income = hit.a.sign === '+' || /收入|入账/.test(hit.a.word) || /^收款|已收款|已存入零钱|退款/.test(status);
  return {
    date: resolveDate(timeText, today),
    amount: hit.a.amount,
    direction: income ? '收入' : '支出',
    status: STATUS_RE.test(status) ? status : '',
    merchant,
    note: note === merchant ? '' : note,
    payment: valueOf(/^(支付方式|付款方式)/),
  };
}

/* ---------- 账单列表 ---------- */

function parseList(lines: L[], amounts: { l: L; a: NonNullable<ReturnType<typeof amountOf>> }[], today: Date, sameRow: (a: L, b: L) => boolean, H: number): RawRecord[] {
  const used = new Set<L>(amounts.map((x) => x.l));
  const headers = lines
    .map((l) => ({ l, m: MONTH_HEADER.exec(l.t) }))
    .filter((x) => x.m)
    .map((x) => ({ y: x.l.cy, year: Number(x.m![1] || x.m![3]) || undefined }));
  const out: RawRecord[] = [];

  for (const { l: A, a } of amounts.sort((x, y) => x.l.y0 - y.l.y0)) {
    const leftOf = (l: L) => l.x1 <= A.x0 + H * 0.5 && !used.has(l) && !amountOf(l.t);
    // 商户 / 说明：同一行左边的文字；没有就取左上方最近的一行
    const rowLeft = lines.filter((l) => leftOf(l) && sameRow(l, A) && !DATE_RE.test(l.t) && !NOISE.test(l.t) && !MONTH_HEADER.test(l.t))
      .sort((x, y) => x.x0 - y.x0);
    let title = rowLeft[0];
    if (!title) {
      title = lines.filter((l) => leftOf(l) && l.y1 <= A.cy && A.y0 - l.y1 < H * 1.5 && !DATE_RE.test(l.t) && !NOISE.test(l.t) && !MONTH_HEADER.test(l.t))
        .sort((x, y) => y.y1 - x.y1)[0];
    }
    const top = title ? Math.min(title.y0, A.y0) : A.y0;
    const bottom = Math.max(title?.y1 ?? A.y1, A.y1);
    // 时间：标题下面（或上面）最近的一行日期文字
    const dateLine = lines
      .filter((l) => l !== title && !used.has(l) && l.x0 < A.x0 && DATE_RE.test(l.t) && !MONTH_HEADER.test(l.t) && l.y0 >= top - H * 2.2 && l.y1 <= bottom + H * 2.4)
      .sort((x, y) => Math.abs(x.cy - bottom) - Math.abs(y.cy - bottom))[0];
    // 金额下方的小字：退款、交易关闭等状态
    const under = lines.filter((l) => !used.has(l) && l !== dateLine && l.y0 >= A.y1 - 2 && l.y0 - A.y1 < H * 1.6 && l.x1 > A.x0 - H);
    const status = under.find((l) => STATUS_RE.test(l.t))?.t ?? (STATUS_RE.test(rowLeft.map((l) => l.t).join(' ')) ? (STATUS_RE.exec(rowLeft.map((l) => l.t).join(' '))?.[0] ?? '') : '');
    // 标题和时间之间的其他说明文字（如支付宝的分类 / 商品名）
    const extra = rowLeft.slice(1).map((l) => l.t).filter((t) => !STATUS_RE.test(t)).join(' ');

    if (title) used.add(title);
    if (dateLine) used.add(dateLine);
    const merchant = title ? cleanTitle(title.t) : a.head ? cleanTitle(a.head) : '';
    const header = headers.filter((h) => h.y < A.cy).at(-1);
    // 支付宝时间行前面的「日用百货·」是分类
    const catHint = dateLine ? dateLine.t.split(/[·•|｜]/)[0]!.replace(DATE_RE, '').replace(/\d{1,2}:\d{2}(:\d{2})?/, '').trim() : '';
    const words = `${merchant} ${extra} ${catHint} ${a.word}`;
    const income = a.sign === '+' || (a.sign === '' && /收入|入账|退款|转入|收款|工资|利息/.test(words));
    out.push({
      date: dateLine ? resolveDate(dateLine.t, today, header?.year) : '',
      amount: a.amount,
      direction: income ? '收入' : '支出',
      status,
      merchant,
      note: extra,
      category: /\d/.test(catHint) ? '' : catHint,
    });
  }
  return out;
}
