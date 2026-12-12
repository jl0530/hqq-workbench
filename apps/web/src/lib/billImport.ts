/**
 * 批量导入记账：把表格行或识图结果变成「待确认」的花销草稿，再由用户在预览里确认保存。
 */
import { EXPENSE_CATEGORIES, type CreditAccount, type ExpenseNature, type ExpenseRecord } from '@hqq/core';

export type ImportField = 'ignore' | 'date' | 'amount' | 'direction' | 'status' | 'category' | 'merchant' | 'note' | 'payment';

export const FIELD_OPTIONS: { value: ImportField; label: string }[] = [
  { value: 'ignore', label: '不导入' },
  { value: 'date', label: '日期' },
  { value: 'amount', label: '金额' },
  { value: 'direction', label: '收 / 支' },
  { value: 'status', label: '交易状态' },
  { value: 'category', label: '分类' },
  { value: 'merchant', label: '商户 / 对方' },
  { value: 'note', label: '说明 / 备注' },
  { value: 'payment', label: '支付方式' },
];

/** 列名关键词（按优先顺序）。微信：交易时间/交易对方/商品/收/支/金额(元)/支付方式/当前状态；支付宝：交易时间/交易分类/交易对方/商品说明/收/支/金额/收/付款方式/交易状态 */
const GUESS: [ImportField, RegExp][] = [
  ['direction', /^收\s*\/?\s*支$|收支|收付类型|借贷|^方向$/],
  ['status', /状态/],
  ['date', /交易时间|交易日期|记账日期|入账日期|消费日期|创建时间|付款时间|^日期$|^时间$|日期|时间/],
  ['amount', /金额|支出|消费额|^发生额$|交易额|^amount$/i],
  ['category', /分类|类别|类型名|^消费类型$/],
  ['merchant', /交易对方|对方|商户|商家|收款方|店铺/],
  ['payment', /支付方式|付款方式|支付渠道|账户/],
  ['note', /商品|说明|备注|摘要|用途|描述|名称/],
];

export function guessField(header: string): ImportField {
  const h = header.replace(/\s/g, '');
  if (!h || /单号|订单号|流水号|编号|账号|卡号|余额/.test(h)) return 'ignore';
  for (const [f, re] of GUESS) if (re.test(h)) return f;
  return 'ignore';
}

/** 为每一列猜字段；同一个字段只给第一列（说明/备注例外，可以多列拼接） */
export function guessMapping(header: string[]): ImportField[] {
  const used = new Set<ImportField>();
  return header.map((h) => {
    const f = guessField(h);
    if (f === 'ignore') return f;
    if (f !== 'note' && used.has(f)) return 'ignore';
    used.add(f);
    return f;
  });
}

/** 找表头行：微信/支付宝导出前面有十几行说明文字，取「能认出最多列名」的那一行 */
export function detectHeaderRow(rows: string[][]): number {
  let best = 0;
  let bestScore = 0;
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const r = rows[i]!;
    const fields = new Set(r.map(guessField).filter((f) => f !== 'ignore'));
    const score = fields.size + (fields.has('date') ? 1 : 0) + (fields.has('amount') ? 1 : 0);
    if (score > bestScore && r.filter((c) => c).length >= 2) { best = i; bestScore = score; }
  }
  return best;
}

/* ---------- 值的解析 ---------- */

const p2 = (n: number) => String(n).padStart(2, '0');

function validYmd(y: number, m: number, d: number) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return '';
  const dt = new Date(y, m - 1, d);
  return dt.getMonth() === m - 1 ? `${y}-${p2(m)}-${p2(d)}` : '';
}

/** 各种日期写法 → YYYY-MM-DD；认不出返回空字符串 */
export function parseDate(raw: string, fallbackYear: number): string {
  const s = raw.trim();
  if (!s) return '';
  let m = /(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/.exec(s);
  if (m) return validYmd(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{4})(\d{2})(\d{2})(?:\D|$)/.exec(s);
  if (m) return validYmd(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:\s|$)/.exec(s);
  if (m) return validYmd(Number(m[3]), Number(m[1]), Number(m[2]));
  m = /(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?/.exec(s);
  if (m) return validYmd(fallbackYear, Number(m[1]), Number(m[2]));
  // Excel 日期序列号（CSV 里偶尔出现）
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 86400000);
    return validYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  return '';
}

/** "¥1,234.50" "-12.5" "(12.50)" "12.5元" → 数字；认不出返回 NaN */
export function parseAmount(raw: string): number {
  let s = raw.replace(/[\s,，¥￥元]|RMB|CNY/gi, '');
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (s.startsWith('-') || s.startsWith('−')) { neg = true; s = s.slice(1); }
  if (s.startsWith('+')) s = s.slice(1);
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
  const n = Math.round(Number(s) * 100) / 100;
  return neg ? -n : n;
}

const CAT_WORDS: [string, RegExp][] = [
  ['买菜', /买菜|菜场|菜市|生鲜|盒马|叮咚|朴朴|美团买菜|多多买菜|水果|超市|永辉|大润发|沃尔玛|山姆|物美|华润万家|7-?eleven|全家|罗森|便利/i],
  ['餐饮', /餐|饭|面馆|外卖|美团|饿了么|咖啡|奶茶|茶饮|瑞幸|星巴克|喜茶|蜜雪|肯德基|麦当劳|必胜客|汉堡|烧烤|火锅|小吃|食堂|饮品|烘焙|面包|甜品/],
  ['交通', /滴滴|打车|出行|地铁|公交|加油|中石化|中石油|停车|高速|ETC|铁路|12306|航空|机票|哈啰|单车|充电|曹操|高德/i],
  ['旅行', /酒店|宾馆|民宿|携程|飞猪|去哪儿|同程|景区|门票|旅游|旅行/],
  ['医疗', /医院|药|诊所|医疗|体检|挂号|牙科|卫生院/],
  ['孩子', /儿童|童装|母婴|奶粉|尿不湿|玩具|幼儿园|早教|绘本/],
  ['学习', /书店|图书|课程|教育|培训|学费|知识|得到|网课|考试/],
  ['娱乐', /电影|影城|游戏|会员|视频|音乐|腾讯视频|爱奇艺|优酷|B站|哔哩|网易云|KTV|剧本|演出|健身/i],
  ['居家', /水费|电费|燃气|物业|话费|宽带|充值|中国移动|中国联通|中国电信|家居|宜家|房租|保洁|维修/],
  ['人情', /红包|礼金|份子|礼物|鲜花/],
  ['购物', /淘宝|天猫|京东|拼多多|抖音|唯品会|商城|旗舰店|专卖店|百货|商场|服饰|优衣库/],
];

/** 根据分类列或商户/说明文字猜分类 */
export function guessCategory(...texts: string[]): string {
  for (const t of texts) {
    const s = t.trim();
    if (s && EXPENSE_CATEGORIES.includes(s)) return s;
  }
  const all = texts.join(' ');
  for (const [cat, re] of CAT_WORDS) if (re.test(all)) return cat;
  if (/餐饮|美食/.test(all)) return '餐饮';
  return '其他';
}

export function natureOf(category: string): ExpenseNature {
  if (category === '娱乐') return '非必要消费';
  if (category === '购物' || category === '旅行') return '品质改善';
  return '必要刚性';
}

/** 支付方式文字 → 已有的信用账户（花呗、信用卡等），对不上就是现金/借记卡 */
export function matchPayment(text: string, accounts: CreditAccount[]): string {
  const s = text.replace(/\s/g, '');
  if (!s) return 'cash';
  for (const a of accounts) {
    const n = a.name.replace(/\s/g, '');
    if (n && (s.includes(n) || n.includes(s))) return a.id;
  }
  if (/花呗/.test(s)) return accounts.find((a) => /花呗/.test(a.name))?.id ?? 'cash';
  if (/白条/.test(s)) return accounts.find((a) => /白条/.test(a.name))?.id ?? 'cash';
  if (/信用卡/.test(s)) {
    const cards = accounts.filter((a) => a.platform === '信用卡');
    const hit = cards.find((a) => s.includes(a.name.slice(0, 2)));
    return (hit ?? (cards.length === 1 ? cards[0] : undefined))?.id ?? 'cash';
  }
  return 'cash';
}

/* ---------- 草稿 ---------- */

export interface Draft {
  key: string;
  include: boolean;
  date: string;
  amount: string;
  category: string;
  nature: ExpenseNature;
  paymentId: string;
  note: string;
  /** 来自哪个文件 */
  source: string;
}

export interface RawRecord {
  date: string;
  amount: number;
  direction?: string;
  status?: string;
  category?: string;
  merchant?: string;
  note?: string;
  payment?: string;
}

export interface BuildResult {
  drafts: Draft[];
  skippedIncome: number;
  skippedStatus: number;
  skippedInvalid: number;
}

let seq = 0;
const draftKey = () => `d${Date.now().toString(36)}${(seq++).toString(36)}`;

const meaningful = (s?: string) => {
  const t = (s ?? '').trim();
  return t && !/^[-/—\\]+$/.test(t) ? t : '';
};

function joinNote(merchant?: string, note?: string) {
  const a = meaningful(merchant);
  const b = meaningful(note);
  if (a && b) return a === b || b.includes(a) ? b : `${a} · ${b}`;
  return a || b;
}

/** 收入、退款、关闭的交易不导入；只把支出变成草稿 */
export function buildDrafts(records: RawRecord[], source: string, accounts: CreditAccount[], hasNegatives = false): BuildResult {
  const out: BuildResult = { drafts: [], skippedIncome: 0, skippedStatus: 0, skippedInvalid: 0 };
  for (const r of records) {
    const dir = (r.direction ?? '').trim();
    const status = r.status ?? '';
    if (/关闭|失败|撤销|^退款$|已退款|全额退款|退款成功|已全额退/.test(status)) { out.skippedStatus++; continue; }
    let amount = r.amount;
    if (!Number.isFinite(amount) || amount === 0) { out.skippedInvalid++; continue; }
    if (/退款|退货|退回|还款|收入|入账|收款|^收$|^贷$/.test(dir)) { out.skippedIncome++; continue; }
    if (/不计|^\/$|其他/.test(dir)) { out.skippedIncome++; continue; }
    if (!/支出|付款|^支$|^借$/.test(dir)) {
      // 没有收/支列：负数是支出；整列都没有负数时，全部按支出
      if (amount > 0 && hasNegatives) { out.skippedIncome++; continue; }
    }
    amount = Math.abs(amount);
    const note = joinNote(r.merchant, r.note);
    const category = guessCategory(r.category ?? '', note, r.merchant ?? '');
    out.drafts.push({
      key: draftKey(), include: true, date: r.date, amount: String(amount), category, nature: natureOf(category),
      paymentId: matchPayment(r.payment ?? '', accounts), note, source,
    });
  }
  return out;
}

/** 按列对应关系把表格行变成原始记录 */
export function rowsToRecords(rows: string[][], mapping: ImportField[], fallbackYear: number) {
  const pick = (r: string[], f: ImportField) => mapping.map((m, i) => (m === f ? meaningful(r[i]) : '')).filter(Boolean).join(' · ');
  const recs: RawRecord[] = [];
  for (const r of rows) {
    if (!r.some((c) => c)) continue;
    const amountText = pick(r, 'amount');
    if (!amountText) continue;
    recs.push({
      date: parseDate(pick(r, 'date'), fallbackYear),
      amount: parseAmount(amountText.split(' · ')[0]!),
      direction: pick(r, 'direction'),
      status: pick(r, 'status'),
      category: pick(r, 'category'),
      merchant: pick(r, 'merchant'),
      note: pick(r, 'note'),
      payment: pick(r, 'payment'),
    });
  }
  // 银行流水常用「负数 = 支出」；如果有收/支列就不需要这个判断
  const hasNegatives = !mapping.includes('direction') && recs.some((x) => x.amount < 0);
  return { recs, hasNegatives };
}

/** 重复判断用的指纹：同日期 + 同金额 + 同说明 */
export const fingerprint = (date: string, amount: number | string, note?: string) =>
  `${date}|${(Math.round(Number(amount) * 100) / 100).toFixed(2)}|${(note ?? '').trim().replace(/\s+/g, ' ')}`;

export type DupKind = 'existing' | 'batch' | null;

/** 标出和已有记录重复、或本批里前面已经有一条一样的 */
export function findDuplicates(drafts: Draft[], expenses: ExpenseRecord[]): Map<string, DupKind> {
  const existing = new Set(expenses.map((e) => fingerprint(e.date, e.amount, e.note)));
  const seen = new Set<string>();
  const res = new Map<string, DupKind>();
  for (const d of drafts) {
    const fp = fingerprint(d.date, d.amount, d.note);
    if (existing.has(fp)) res.set(d.key, 'existing');
    else if (seen.has(fp)) res.set(d.key, 'batch');
    else res.set(d.key, null);
    seen.add(fp);
  }
  return res;
}

/** 校验一条草稿；没问题返回空字符串 */
export function draftError(d: Draft): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return '缺日期';
  const n = Number(d.amount);
  if (!(n > 0) || !Number.isSafeInteger(Math.round(n * 100)) || Math.round(n * 100) / 100 !== n) return '金额不对';
  return '';
}
