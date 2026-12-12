export type CurrencyCode = 'CNY' | 'USD' | 'HKD';

export type AssetCategory = '房产' | '车辆' | '存款理财' | '基金股票' | '黄金贵金属' | '其他';
export type LoanType = '公积金房贷' | '商业房贷' | '消费贷款' | '汽车贷款' | '经营贷款' | '其他贷款';
export type LoanMethod = '等额本息' | '等额本金' | '定额还款' | '先息后本' | '组合还款';
export type ExpenseNature = '必要刚性' | '品质改善' | '非必要消费';
export type PolicyType = '保障型' | '储蓄年金型';
export type AdviceLevel = 'good' | 'warning' | 'danger';

export interface UserProfile {
  monthlySalary: number;        // 税后月薪
  annualBonus: number;          // 年终奖（元/年）
  monthlyGjjIncome: number;     // 每月公积金入账（可全额或部分对冲公积金房贷）
  childSupportMonthly: number;  // 其他固定月度补助/生活费收入
  monthlySideIncome: number;    // 兼职/副业月均收入
  liquidCash: number;           // 国内活期/理财可用现金
  monthlyExpenseBudget: number; // 月度日常花销预算
  safeYieldRate: number;        // 无风险/稳健理财参考年化收益率 (%)
}

export interface MarketRates {
  goldPriceCny: number;         // 实时基础金价或零售金价 (元/克)
  usdToCny: number;             // 美元兑人民币参考汇率
  hkdToCny: number;             // 港币兑人民币参考汇率
}

export interface AssetItem {
  id: string;
  name: string;
  category: AssetCategory;
  currentValue: number;         // 当前估值 / 净可变现残值
  purchasePrice?: number;       // 历史买入价（可选，用于车辆/资产折旧对比）
  purchaseDate?: string;        // YYYY-MM
  linkedToMortgage: boolean;    // 是否自动关联主房贷计算净权益
  manualDebt: number;           // 若未关联主房贷，手工录入对应负债
  annualHoldingCost: number;    // 年度持有成本/杂费
  expectedAnnualReturn: number; // 预期年化涨跌幅 (%)；负值代表年折旧率（如 -12）
  note?: string;
}

export interface GoldHolding {
  id: string;
  label: string;
  grams: number;                // 克重 (g)
  buyPrice: number | null;      // 买入单价 (元/克)；旧金饰可为 null
  ignoreCost: boolean;          // true 表示旧金不计入成本与盈亏，仅计入实时市值
  note?: string;
}

export interface FxAccount {
  id: string;
  bank: string;
  hkdBalance: number;
  usdBalance: number;
  cnyBalance: number;
  usdActivated: boolean;
  isDormant: boolean;           // 是否处于无进支/休眠状态预警
  purpose?: string;
  note?: string;
}

export interface LoanItem {
  id: string;
  name: string;
  type: LoanType;
  remainingPrincipal: number;
  annualRate: number;           // 年化利率 (%)
  startYm?: string; // 剩余期数对应的首个还款月 YYYY-MM
  remainingPeriods: number;     // 剩余期数 (月)
  monthlyPayment: number;       // 当前阶段月供
  dueDay?: number;              // 每月还款日 (1-28)
  method: LoanMethod | string;
  isCoreMortgage: boolean;
  /** 组合还款扩展参数（如：前12期先息后本，第13期起等额本金） */
  comboConfig?: {
    startYm: string;            // 首次还款年月 YYYY-MM
    totalPeriods: number;
    interestOnlyPeriods: number;
    originalPrincipal: number;
  };
  /** 精确首若干期官方还款计划覆盖数组（如银行App截图前12期） */
  exactMonthlyOverrides?: number[];
  note?: string;
}

export interface MortgageRow {
  period: number;
  month: string;                // YYYY-MM
  remPeriods: number;
  gjjBal: number;
  gjjInt: number;
  gjjPrin: number;
  gjjTotal: number;
  jhBal: number;
  jhInt: number;
  jhPrin: number;
  jhTotal: number;
  heating: number;
  parking: number;
  propertyFee: number;
  utilities: number;
  subtotal: number;
  paid: boolean;
}

export interface InsurancePolicy {
  id: string;
  insured: string;
  company: string;
  name: string;
  policyType: PolicyType;
  currency: CurrencyCode;
  annualPremium: number;
  totalYears: number;           // 0 表示持续缴纳/待定
  paidYears: number;
  effectiveDate?: string;
  remindMonth: number;          // 1-12
  remindDay: number;            // 1-31
  cashValueCny?: number;        // 可选：保单实际退保现金价值（优先于累计已缴保费）
  note?: string;
}

export interface EducationCourse {
  id: string;
  name: string;
  schedule: string;             // 如 "每周日 08:45"
  billingNote?: string;
  annualTotalCost: number;
  aaRatio: number;              // 本人承担比例 (0~1，AA制为 0.5)
  prepaidBalance: number;       // 机构已预存余额
  remainingLessons?: string;
  note?: string;
}

export interface AnnualExpense {
  id: string;
  name: string;
  category: string;
  annualAmount: number;
  remindMonth: number;
  remindDay: number;
  showInCalendar?: boolean;     // 是否在自然月还款日历中作为专项提醒展示
  note?: string;
}

export interface CreditAccount {
  id: string;
  name: string;
  platform: string;
  fixedLimit?: number;          // 银行固定授信额度
  creditLimit: number;          // 当前总额度（含临时额度）
  usedAmount: number;           // 各期未还合计，供旧数据及资产负债表使用
  openingAmount?: number;
  openingYm?: string;
  payments?: Record<string, number>; // 到期月 → 已还金额（元）
  billDay: number;
  dueDay: number;
  installmentAmount?: number;
  installmentApr?: number;
  note?: string;
}

export interface ExpenseRecord {
  id: string;
  date: string;                 // YYYY-MM-DD
  amount: number;
  category: string;
  nature: ExpenseNature;
  paymentId: string;            // 'cash' 或 creditAccount.id
  paymentName: string;
  creditDueDate?: string; // 入账时锁定还款日，旧版流水已包含在期初余额中
  note?: string;
}

export interface AppState {
  profile: UserProfile;
  market: MarketRates;
  assets: AssetItem[];
  goldHoldings: GoldHolding[];
  fxAccounts: FxAccount[];
  loans: LoanItem[];
  mortgageSchedule: MortgageRow[];
  insurancePolicies: InsurancePolicy[];
  educationCourses: EducationCourse[];
  annualExpenses: AnnualExpense[];
  creditAccounts: CreditAccount[];
  expenses: ExpenseRecord[];
  paidCalendarItems: Record<string, boolean>;
  settings: {
    includeSavingsPolicyInAssets: boolean;
  };
}

export interface PrepaymentSimulation {
  origTotalInt: number;
  newTotalInt: number;
  savedInterest: number;
  origMonths: number;
  newMonths: number;
  monthsSaved: number;
  newMonthlyPmt: number;
  monthlyReduction: number;
}

export interface InstallmentIrrResult {
  monthlyPayment: number;
  totalFee: number;
  nominalApr: number;
  trueApr: number;
}

export interface AdviceItem {
  id: string;
  category: string;
  level: AdviceLevel;
  badge: string;
  title: string;
  summary: string;
  action: string;
  ctaTab: string;
  ctaLabel: string;
}

export interface CalendarEvent {
  id: string;
  key: string;
  day: number;
  title: string;
  category: '房贷' | '消费贷' | '信用卡' | '保单年费' | '家庭礼金/旅行';
  amount: number;
  gjjOffset: boolean;
  note: string;
  paid: boolean;
  paidAmount?: number;
  outstanding?: number;
  daysLeft: number;
}

export interface NaturalMonthSummary {
  ym: string;
  year: number;
  month: number;
  events: CalendarEvent[];
  debtTotal: number;
  policyTotal: number;
  gjjTotal: number;
  grandTotal: number;
  cashOutOfPocket: number;
}
