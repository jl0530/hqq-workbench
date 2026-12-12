import { toYm } from '@hqq/core';
import type {
  AnnualExpense, AppState, AssetItem, CreditAccount, EducationCourse, FinListKey, FxAccount, GoldHolding,
  InsurancePolicy, LoanItem,
} from '@hqq/core';
import { fmtYuan, fmtYuan2 } from './wealth';

/** 一个表单字段。key 支持点号路径，例如 comboConfig.startYm */
export interface Field {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'bool' | 'ym' | 'date';
  options?: readonly string[];
  /** 下拉框显示文字与保存值不同时使用（优先于 options） */
  choices?: readonly { value: string; label: string }[];
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  hint?: string;
  /** 数字可以留空（保存为 undefined） */
  optional?: boolean;
  /** 数字留空时保存为 null */
  nullable?: boolean;
  showIf?: (draft: Record<string, unknown>) => boolean;
  wide?: boolean;
}

export interface Section<K extends FinListKey = FinListKey> {
  key: K;
  title: string;
  desc: string;
  addLabel: string;
  fields: Field[];
  create: () => AppState[K][number];
  normalize?: (item: AppState[K][number]) => AppState[K][number];
  summary: (item: AppState[K][number], fin: AppState) => { title: string; sub: string; value: string };
}

const MONTH = { min: 1, max: 12, step: 1 };
const DAY = { min: 1, max: 31, step: 1 };
const MONEY = { min: 0, step: 0.01, suffix: '元' };

export function getPath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o == null ? undefined : (o as Record<string, unknown>)[k]), obj);
}

export function setPath<T>(obj: T, path: string, value: unknown): T {
  const [head, ...rest] = path.split('.');
  const src = (obj ?? {}) as Record<string, unknown>;
  return { ...src, [head!]: rest.length ? setPath(src[head!], rest.join('.'), value) : value } as T;
}

/* ---------- 单对象表单 ---------- */

export const PROFILE_FIELDS: Field[] = [
  { key: 'monthlySalary', label: '税后月薪', type: 'number', ...MONEY, required: true },
  { key: 'annualBonus', label: '年终奖（全年）', type: 'number', ...MONEY, hint: '按 12 个月摊到月收入里' },
  { key: 'monthlyGjjIncome', label: '每月公积金入账', type: 'number', ...MONEY, hint: '可以对冲公积金房贷' },
  { key: 'monthlySideIncome', label: '副业 / 兼职月均', type: 'number', ...MONEY },
  { key: 'childSupportMonthly', label: '其他固定月收入', type: 'number', ...MONEY, hint: '补助、生活费等' },
  { key: 'liquidCash', label: '可随时动用的现金', type: 'number', ...MONEY, hint: '活期、货币基金等，用来算应急金能撑几个月' },
  { key: 'monthlyExpenseBudget', label: '每月日常花销预算', type: 'number', ...MONEY },
  { key: 'safeYieldRate', label: '稳健理财参考年化', type: 'number', min: 0, max: 20, step: 0.01, suffix: '%' },
];

export const MARKET_FIELDS: Field[] = [
  { key: 'goldPriceCny', label: '金价', type: 'number', min: 0, step: 0.01, suffix: '元/克', required: true },
  { key: 'usdToCny', label: '美元兑人民币', type: 'number', min: 0, step: 0.0001, required: true },
  { key: 'hkdToCny', label: '港币兑人民币', type: 'number', min: 0, step: 0.0001, required: true },
];

/* ---------- 列表 ---------- */

const uid = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const assets: Section<'assets'> = {
  key: 'assets', title: '资产', desc: '房产、车辆、存款理财、基金股票等。车辆可以填负的年化来表示折旧。', addLabel: '添加资产',
  fields: [
    { key: 'name', label: '名称', type: 'text', required: true },
    { key: 'category', label: '类别', type: 'select', options: ['房产', '车辆', '存款理财', '基金股票', '黄金贵金属', '其他'] },
    { key: 'currentValue', label: '当前估值', type: 'number', ...MONEY, required: true },
    { key: 'purchasePrice', label: '买入价', type: 'number', ...MONEY, optional: true },
    { key: 'purchaseDate', label: '买入年月', type: 'ym' },
    { key: 'linkedToMortgage', label: '这是有房贷的自住房', type: 'bool', hint: '勾选后自动用房贷余额算净权益' },
    { key: 'manualDebt', label: '对应负债', type: 'number', ...MONEY, showIf: (d) => !d.linkedToMortgage, hint: '未关联房贷时手动填写' },
    { key: 'annualHoldingCost', label: '每年持有成本', type: 'number', ...MONEY, hint: '物业、保养、停车等' },
    { key: 'expectedAnnualReturn', label: '预期年化涨跌', type: 'number', min: -100, max: 100, step: 0.1, suffix: '%' },
    { key: 'note', label: '备注', type: 'text', wide: true },
  ],
  create: (): AssetItem => ({ id: uid('as'), name: '', category: '存款理财', currentValue: 0, linkedToMortgage: false, manualDebt: 0, annualHoldingCost: 0, expectedAnnualReturn: 0 }),
  normalize: (a) => (a.linkedToMortgage ? { ...a, manualDebt: 0 } : a),
  summary: (a) => ({ title: a.name, sub: `${a.category}${a.manualDebt ? ` · 负债 ${fmtYuan(a.manualDebt)}` : ''}`, value: fmtYuan(a.currentValue) }),
};

const gold: Section<'goldHoldings'> = {
  key: 'goldHoldings', title: '黄金', desc: '按克重和金价算市值。旧金饰可以不计成本，只算市值。', addLabel: '添加黄金',
  fields: [
    { key: 'label', label: '名称', type: 'text', required: true },
    { key: 'grams', label: '克重', type: 'number', min: 0, step: 0.01, suffix: '克', required: true },
    { key: 'ignoreCost', label: '不计成本（旧金饰）', type: 'bool' },
    { key: 'buyPrice', label: '买入单价', type: 'number', min: 0, step: 0.01, suffix: '元/克', nullable: true, showIf: (d) => !d.ignoreCost },
    { key: 'note', label: '备注', type: 'text', wide: true },
  ],
  create: (): GoldHolding => ({ id: uid('gd'), label: '', grams: 0, buyPrice: null, ignoreCost: false }),
  normalize: (g) => (g.ignoreCost ? { ...g, buyPrice: null } : g),
  summary: (g, fin) => ({ title: g.label, sub: `${g.grams} 克${g.buyPrice != null ? ` · 买入 ${g.buyPrice} 元/克` : ' · 不计成本'}`, value: fmtYuan(g.grams * fin.market.goldPriceCny) }),
};

const loans: Section<'loans'> = {
  key: 'loans', title: '贷款', desc: '房贷、消费贷、车贷等。组合还款（先息后本再转本金）会在还款日历里自动提示月供跳升。', addLabel: '添加贷款',
  fields: [
    { key: 'name', label: '名称', type: 'text', required: true },
    { key: 'type', label: '类型', type: 'select', options: ['公积金房贷', '商业房贷', '消费贷款', '汽车贷款', '经营贷款', '其他贷款'] },
    { key: 'isCoreMortgage', label: '这是自住房的房贷', type: 'bool' },
    { key: 'method', label: '还款方式', type: 'select', options: ['等额本息', '等额本金', '定额还款', '先息后本', '组合还款'] },
    { key: 'remainingPrincipal', label: '剩余本金', type: 'number', ...MONEY, required: true },
    { key: 'annualRate', label: '年利率', type: 'number', min: 0, max: 36, step: 0.01, suffix: '%', required: true },
    { key: 'startYm', label: '剩余期数起算月', hint: '填剩余第一期的还款月。更新剩余期数时请一起核对。', type: 'ym', required: true, showIf: (d) => d.method !== '组合还款' },
    { key: 'remainingPeriods', label: '剩余期数', type: 'number', min: 1, step: 1, suffix: '个月', required: true },
    { key: 'monthlyPayment', label: '当前月供', type: 'number', ...MONEY, required: true },
    { key: 'dueDay', label: '每月还款日', type: 'number', ...DAY, suffix: '日', optional: true },
    { key: 'comboConfig.startYm', required: true, label: '首次还款年月', type: 'ym', showIf: (d) => d.method === '组合还款' },
    { key: 'comboConfig.totalPeriods', label: '总期数', type: 'number', min: 1, step: 1, suffix: '期', showIf: (d) => d.method === '组合还款' },
    { key: 'comboConfig.interestOnlyPeriods', label: '只还利息的期数', type: 'number', min: 0, step: 1, suffix: '期', showIf: (d) => d.method === '组合还款' },
    { key: 'comboConfig.originalPrincipal', label: '借款本金', type: 'number', ...MONEY, showIf: (d) => d.method === '组合还款' },
    { key: 'note', label: '备注', type: 'text', wide: true },
  ],
  create: (): LoanItem => ({ id: uid('ln'), startYm: toYm(new Date()), name: '', type: '消费贷款', remainingPrincipal: 0, annualRate: 0, remainingPeriods: 12, monthlyPayment: 0, dueDay: 15, method: '等额本息', isCoreMortgage: false }),
  normalize: (l) => {
    if (l.method !== '组合还款') {
      const { comboConfig: _drop, ...rest } = l;
      return rest;
    }
    const c = l.comboConfig;
    return { ...l, comboConfig: { startYm: c?.startYm || '', totalPeriods: c?.totalPeriods || l.remainingPeriods, interestOnlyPeriods: c?.interestOnlyPeriods ?? 0, originalPrincipal: c?.originalPrincipal || l.remainingPrincipal } };
  },
  summary: (l) => ({ title: l.name, sub: `${l.type} · ${l.method} · ${l.annualRate}% · 剩 ${l.remainingPeriods} 期${l.dueDay ? ` · 每月 ${l.dueDay} 日` : ''}`, value: `${fmtYuan(l.monthlyPayment)}/月` }),
};

const credit: Section<'creditAccounts'> = {
  key: 'creditAccounts', title: '信用卡 / 花呗', desc: '账单日当天计入本期，还款日不晚于账单日时顺延至下月，短月按月末。旧余额作为期初，历史流水不重复计费。修改日期只影响新消费。', addLabel: '添加账户',
  fields: [
    { key: 'name', label: '名称', type: 'text', required: true },
    { key: 'platform', label: '平台', type: 'select', options: ['信用卡', '支付宝', '京东', '微信', '抖音', '其他'] },
    { key: 'fixedLimit', label: '固定额度', type: 'number', ...MONEY, optional: true },
    { key: 'creditLimit', label: '当前总额度', type: 'number', ...MONEY, required: true, hint: '含临时额度' },
    { key: 'openingAmount', label: '期初待还', type: 'number', ...MONEY, hint: '未另行记账的余额，已有流水请勿重复录入' },
    { key: 'openingYm', label: '期初还款月', type: 'ym', required: true },
    { key: 'billDay', label: '账单日', type: 'number', ...DAY, required: true, suffix: '日' },
    { key: 'dueDay', label: '还款日', type: 'number', ...DAY, required: true, suffix: '日' },
    { key: 'installmentAmount', label: '分期未还本金', type: 'number', ...MONEY, optional: true },
    { key: 'installmentApr', label: '分期真实年化', type: 'number', min: 0, max: 50, step: 0.01, suffix: '%', optional: true, hint: '可在「分期计算」里算出来' },
    { key: 'note', label: '备注', type: 'text', wide: true },
  ],
  create: (): CreditAccount => ({ id: uid('cc'), name: '', platform: '信用卡', creditLimit: 0, usedAmount: 0, openingAmount: 0, openingYm: toYm(new Date()), billDay: 1, dueDay: 20 }),
  summary: (c) => ({ title: c.name, sub: `${c.platform} · 额度 ${fmtYuan(c.creditLimit)} · 可用 ${fmtYuan2(Math.max(0, c.creditLimit - c.usedAmount))}${c.usedAmount > c.creditLimit ? '（超额 ' + fmtYuan2(c.usedAmount - c.creditLimit) + '）' : ''} · ${c.billDay} 日出账 · ${c.dueDay} 日还款`, value: `待还 ${fmtYuan2(c.usedAmount)}` }),
};

const policies: Section<'insurancePolicies'> = {
  key: 'insurancePolicies', title: '保单', desc: '每年续费的保单。到期月份会出现在还款日历里，外币按汇率折算。', addLabel: '添加保单',
  fields: [
    { key: 'name', label: '险种名称', type: 'text', required: true },
    { key: 'company', label: '保险公司', type: 'text' },
    { key: 'insured', label: '被保险人', type: 'text' },
    { key: 'policyType', label: '类型', type: 'select', options: ['保障型', '储蓄年金型'] },
    { key: 'currency', label: '币种', type: 'select', options: ['CNY', 'USD', 'HKD'] },
    { key: 'annualPremium', label: '年缴保费', type: 'number', min: 0, step: 0.01, required: true },
    { key: 'totalYears', label: '总缴费年数', type: 'number', min: 0, step: 1, suffix: '年', hint: '0 表示持续缴纳' },
    { key: 'paidYears', label: '已缴年数', type: 'number', min: 0, step: 1, suffix: '年' },
    { key: 'remindMonth', label: '续费月份', type: 'number', ...MONTH, required: true, suffix: '月' },
    { key: 'remindDay', label: '续费日', type: 'number', ...DAY, required: true, suffix: '日' },
    { key: 'cashValueCny', label: '现金价值', type: 'number', ...MONEY, optional: true, hint: '储蓄型保单可填，优先于已缴保费计入资产' },
    { key: 'note', label: '备注', type: 'text', wide: true },
  ],
  create: (): InsurancePolicy => ({ id: uid('pl'), insured: '本人', company: '', name: '', policyType: '保障型', currency: 'CNY', annualPremium: 0, totalYears: 20, paidYears: 0, remindMonth: 1, remindDay: 1 }),
  summary: (p) => ({ title: `${p.company}${p.name}`, sub: `${p.insured} · ${p.policyType} · 已缴 ${p.paidYears}/${p.totalYears || '∞'} 年 · ${p.remindMonth} 月 ${p.remindDay} 日续费`, value: `${p.currency === 'CNY' ? '¥' : p.currency + ' '}${p.annualPremium.toLocaleString('zh-CN')}/年` }),
};

const annual: Section<'annualExpenses'> = {
  key: 'annualExpenses', title: '年度开支', desc: '车险、体检、旅行、礼金等一年一次的大额开支，会摊到每月的刚性支出里。', addLabel: '添加年度开支',
  fields: [
    { key: 'name', label: '名称', type: 'text', required: true },
    { key: 'category', label: '类别', type: 'select', options: ['养车车险', '赡养', '旅行', '体检', '人情礼金', '宠物', '其他'] },
    { key: 'annualAmount', label: '每年金额', type: 'number', ...MONEY, required: true },
    { key: 'remindMonth', label: '发生月份', type: 'number', ...MONTH, required: true, suffix: '月' },
    { key: 'remindDay', label: '发生日', type: 'number', ...DAY, required: true, suffix: '日' },
    { key: 'showInCalendar', label: '在日历里提醒', type: 'bool' },
    { key: 'note', label: '备注', type: 'text', wide: true },
  ],
  create: (): AnnualExpense => ({ id: uid('an'), name: '', category: '其他', annualAmount: 0, remindMonth: 1, remindDay: 1, showInCalendar: true }),
  summary: (e) => ({ title: e.name, sub: `${e.category} · ${e.remindMonth} 月 ${e.remindDay} 日${e.showInCalendar ? ' · 日历提醒' : ''}`, value: `${fmtYuan(e.annualAmount)}/年` }),
};

const education: Section<'educationCourses'> = {
  key: 'educationCourses', title: '孩子课程', desc: '兴趣班、补习班等。可按 AA 比例只计算自己承担的部分。', addLabel: '添加课程',
  fields: [
    { key: 'name', label: '课程名称', type: 'text', required: true },
    { key: 'schedule', label: '上课时间', type: 'text', hint: '如：每周日 08:45' },
    { key: 'annualTotalCost', label: '每年总费用', type: 'number', ...MONEY, required: true },
    { key: 'aaRatio', label: '本人承担比例', type: 'number', min: 0, max: 1, step: 0.05, hint: '全部自己出填 1，AA 制填 0.5' },
    { key: 'prepaidBalance', label: '机构预存余额', type: 'number', ...MONEY },
    { key: 'remainingLessons', label: '剩余课时', type: 'text' },
    { key: 'note', label: '备注', type: 'text', wide: true },
  ],
  create: (): EducationCourse => ({ id: uid('ed'), name: '', schedule: '', annualTotalCost: 0, aaRatio: 1, prepaidBalance: 0 }),
  summary: (c) => ({ title: c.name, sub: `${c.schedule || '时间未填'} · 承担 ${Math.round(c.aaRatio * 100)}%`, value: `${fmtYuan(c.annualTotalCost * c.aaRatio)}/年` }),
};

const fx: Section<'fxAccounts'> = {
  key: 'fxAccounts', title: '外币账户', desc: '用来缴境外保单的港币、美元账户，会计算能覆盖多少外币保费。', addLabel: '添加外币账户',
  fields: [
    { key: 'bank', label: '银行', type: 'text', required: true },
    { key: 'hkdBalance', label: '港币余额', type: 'number', min: 0, step: 0.01, suffix: 'HKD' },
    { key: 'usdBalance', label: '美元余额', type: 'number', min: 0, step: 0.01, suffix: 'USD' },
    { key: 'cnyBalance', label: '人民币余额', type: 'number', ...MONEY },
    { key: 'usdActivated', label: '已开通美元', type: 'bool' },
    { key: 'isDormant', label: '长期没有进出（注意休眠）', type: 'bool' },
    { key: 'purpose', label: '用途', type: 'text' },
    { key: 'note', label: '备注', type: 'text', wide: true },
  ],
  create: (): FxAccount => ({ id: uid('fx'), bank: '', hkdBalance: 0, usdBalance: 0, cnyBalance: 0, usdActivated: false, isDormant: false }),
  summary: (a, fin) => ({ title: a.bank, sub: `HKD ${a.hkdBalance} · USD ${a.usdBalance}${a.isDormant ? ' · 休眠预警' : ''}`, value: fmtYuan(a.hkdBalance * fin.market.hkdToCny + a.usdBalance * fin.market.usdToCny + a.cnyBalance) }),
};

export const SECTIONS = [assets, gold, loans, credit, policies, annual, education, fx] as unknown as Section[];
