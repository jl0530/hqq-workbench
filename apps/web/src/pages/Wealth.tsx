import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { creditLedger, addMonths, formatYm, ymOf, type AdviceLevel, type CalendarEvent } from '@hqq/core';
import { Icon } from '../components/Icon';
import { Bar, Ring } from '../components/Ring';
import { today, useStore } from '../store/useStore';
import { fmtWan, fmtYuan, fmtYuan2, scoreLight, wealthMonth, wealthOverview, wealthUpcoming, isDemoFinance, canScoreFinance, hasFinanceData } from '../lib/wealth';
import css from './Wealth.module.css';

type Tone = 'pink' | 'yellow' | 'blue' | 'lilac';

const TONE_DOT: Record<Tone, string> = {
  pink: 'var(--pink-strong)', yellow: 'var(--yellow-strong)', blue: 'var(--blue-strong)', lilac: 'var(--lilac-strong)',
};
const ADVICE_TONE: Record<AdviceLevel, Tone> = { danger: 'pink', warning: 'yellow', good: 'blue' };
const CAT_TONE: Record<CalendarEvent['category'], Tone> = {
  房贷: 'blue', 消费贷: 'pink', 信用卡: 'yellow', 保单年费: 'lilac', '家庭礼金/旅行': 'lilac',
};

/** 功能入口：都通向录入页对应分类，还款日历通向日历 */
const MODULES: { name: string; tone: Tone; icon: string; to?: string }[] = [
  { name: '固定资产', tone: 'blue', to: '/wealth/edit?s=assets', icon: 'M4.5 11 12 5l7.5 6v8.5h-15z M10 19.5v-5h4v5' },
  { name: '贷款计划', tone: 'pink', to: '/wealth/edit?s=loans', icon: 'M6 18 18 6 M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z M16 17.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z' },
  { name: '还款日历', tone: 'yellow', to: '/calendar', icon: 'M5.5 6.5h13a1.5 1.5 0 0 1 1.5 1.5v10.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5V8a1.5 1.5 0 0 1 1.5-1.5z M4 10.5h16 M8.5 4.5v4 M15.5 4.5v4' },
  { name: '保单年费', tone: 'lilac', to: '/wealth/edit?s=insurancePolicies', icon: 'M12 4 5.5 6.5v5c0 4 2.8 7 6.5 8.5 3.7-1.5 6.5-4.5 6.5-8.5v-5z M9.5 12l1.8 1.8 3.4-3.6' },
  { name: '日常花销', tone: 'pink', to: '/wealth/edit?s=expense', icon: 'M6.5 4.5h11v15l-2.2-1.5-2 1.5-1.8-1.5-2.2 1.5-2.8-1.5z M9.5 9h5 M9.5 12.5h5' },
  { name: '提前消费', tone: 'blue', to: '/wealth/edit?s=creditAccounts', icon: 'M4 7.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z M4 10h16 M7.5 15h3' },
  { name: '收入现金', tone: 'yellow', to: '/wealth/edit?s=income', icon: 'M9.5 17.5h5 M10 20.5h4 M12 3.5a5.5 5.5 0 0 0-3.2 10c.5.4.7 1 .7 1.6v.4h5v-.4c0-.6.2-1.2.7-1.6a5.5 5.5 0 0 0-3.2-10z' },
  { name: '黄金外币', tone: 'lilac', to: '/wealth/edit?s=goldHoldings', icon: 'M5 15.5h14l-1.5 4h-11z M7 15.5l1.2-4h7.6l1.2 4 M9.5 11.5l1-3.5h3l1 3.5' },
];

function barTone(pct: number): string {
  return pct >= 80 ? 'var(--blue-strong)' : pct >= 60 ? 'var(--yellow-strong)' : 'var(--pink-strong)';
}

function lightTone(score: number): Tone {
  return score >= 80 ? 'blue' : score >= 60 ? 'yellow' : 'pink';
}

function dayText(n: number) {
  if (n === 0) return '今天到期';
  if (n > 0) return `还有 ${n} 天`;
  return `已过 ${-n} 天`;
}

export default function Wealth() {
  const fin = useStore((s) => s.fin);
  const togglePaid = useStore((s) => s.togglePaid);
  const demo = isDemoFinance(fin);
  const ready = canScoreFinance(fin);

  const t = today();
  const ym = ymOf(t);
  const [, curMonth] = ym.split('-').map(Number);

  const { metrics, advice } = useMemo(() => wealthOverview(fin, t), [fin, t]);
  const month = useMemo(() => wealthMonth(fin, ym, t), [fin, ym, t]);

  // 未来 13 个月贷款与信用卡待还趋势
  const trend = useMemo(() => {
    const rows = Array.from({ length: 13 }, (_, i) => {
      const mYm = addMonths(ym, i);
      const s = wealthMonth(fin, mYm, t);
      const paidDebt = s.events.reduce((sum, e) => sum + (e.paidAmount ?? (e.paid && (e.category === '房贷' || e.category === '消费贷') ? e.amount : 0)), 0);
      return { ym: mYm, fullLabel: formatYm(mYm), label: `${Number(mYm.slice(5))}月`, amount: Math.max(0, s.debtTotal - paidDebt) };
    });
    const max = Math.max(1, ...rows.map((r) => r.amount));
    const base = rows[0]?.amount ?? 0;
    return rows.map((r) => ({ ...r, h: (r.amount / max) * 100, up: base > 0 && r.amount > base * 1.1 }));
  }, [fin, ym, t]);
  const firstUp = trend.find((r) => r.up);
  const [pickedYm, setPickedYm] = useState<string | null>(null);
  const activeBar = trend.find((r) => r.ym === pickedYm) ?? trend[0];

  const light = scoreLight(metrics.iqScore);
  const tone = lightTone(metrics.iqScore);

  const upcoming = useMemo(() => wealthUpcoming(fin, t, 7), [fin, t]);
  const next = upcoming[0];

  const events = [...month.events].sort((a, b) => a.day - b.day);
  const paidTotal = events.reduce((s, e) => s + (e.paidAmount ?? (e.paid ? e.amount : 0)), 0);
  const overdue = fin.creditAccounts.flatMap(c => creditLedger(fin, c).bills)
    .filter(b => b.due < t && b.outstanding > 0);

  const kpis = [
    { label: '总资产', dot: 'var(--blue-strong)', value: fmtWan(metrics.totalAssets), note: '房产、存款、黄金等合计' },
    { label: '总负债', dot: 'var(--pink-strong)', value: fmtWan(metrics.totalLiabilities), note: '房贷、消费贷、信用卡' },
    { label: '净资产', dot: 'var(--yellow-strong)', value: fmtWan(metrics.netWorth), note: `资产负债率 ${metrics.debtToAssetRatio == null ? '—' : metrics.debtToAssetRatio.toFixed(1) + '%'}` },
    metrics.annualGap > 0
      ? { label: '年度缺口', dot: 'var(--lilac-strong)', value: fmtWan(metrics.annualGap), note: '收入减全口径刚性支出', warn: true }
      : { label: '年度缺口', dot: 'var(--lilac-strong)', value: '无缺口', note: '收入覆盖全口径刚性支出' },
  ];

  const scores = [
    { name: '杠杆与负债率', val: metrics.scoreLeverage, max: 30 },
    { name: '应急安全垫', val: metrics.scoreLiquidity, max: 25 },
    { name: '月供压力', val: metrics.scoreDti, max: 25 },
    { name: '提前消费纪律', val: metrics.scoreCredit, max: 20 },
  ];

  const keyNums = [
    { label: '月收入（含公积金）', value: fmtYuan(metrics.monthlyIncome) },
    { label: metrics.usesExpenseBudget ? '本月结余（按预算）' : '本月结余（按记账）', value: fmtYuan(metrics.monthlySurplus), warn: metrics.monthlySurplus < 0 },
    { label: '月供合计', value: fmtYuan(metrics.monthlyTotalLoans) },
    { label: '月供收入比', value: metrics.dtiRatio == null ? '—' : `${metrics.dtiRatio.toFixed(1)}%`, warn: metrics.dtiRatio != null && metrics.dtiRatio > 35 },
    { label: '应急金可撑', value: `${metrics.emergencyMonths.toFixed(1)} 个月`, warn: metrics.emergencyMonths < 6 },
    { label: '信用额度使用率', value: `${metrics.creditUtilRate.toFixed(1)}%`, warn: metrics.creditUtilRate > 30 },
    { label: '黄金市值', value: fmtYuan(metrics.goldTotalValue) },
    { label: '年度固定支出', value: fmtWan(metrics.totalAnnualFixedCny) },
  ];

  return (
    <>
      <header className="page-head">
        <div>
          <div className="page-sub">红旗财智 · 你的财务小管家</div>
          <h1 className="page-title">财智总览</h1>
        </div>
        <div className={css.tools}>
          {demo && <span className={css.demo}>当前为演示数据</span>}
          <Link to="/calendar" className="btn">查看还款日历</Link>
          <Link to="/wealth/edit?s=import" className="btn">上传导入</Link>
          <Link to={demo ? '/wealth/edit' : '/wealth/edit?s=expense'} className="btn primary">{demo ? '录入我的数据' : '+ 记一笔 / 录入'}</Link>
        </div>
      </header>

      {!hasFinanceData(fin) && (
        <section className={`card pink ${css.start}`}>
          <div className="card-title">从这里开始录入</div>
          <p>按顺序填这几项，大约 5 分钟。填入收入、资产或贷款后，就能看到财商评分和建议。</p>
          <ol>
            <li><Link to="/wealth/edit?s=income">收入与现金</Link><span>月薪、可动用现金、每月预算</span></li>
            <li><Link to="/wealth/edit?s=assets">资产</Link><span>房、车、存款理财</span></li>
            <li><Link to="/wealth/edit?s=loans">贷款</Link><span>房贷、消费贷，还款日会进日历</span></li>
            <li><Link to="/wealth/edit?s=creditAccounts">信用卡 / 花呗</Link><span>额度和还款日</span></li>
            <li><Link to="/wealth/edit?s=insurancePolicies">保单与年度开支</Link><span>一年一次的大额支出</span></li>
          </ol>
        </section>
      )}

      {overdue.length > 0 && <Link className="card pink" to="/wealth/edit?s=creditAccounts">
        信用账户有 {overdue.length} 期已过还款日，待还 {fmtYuan2(overdue.reduce((s, b) => s + b.outstanding, 0))} · 查看账单 ›
      </Link>}
      <Link to={next ? `/calendar?d=${next.date}` : '/calendar'} className={css.alert}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2h-14z" /><path d="M10 20.5h4" />
        </svg>
        <span className={css.alertTitle}>{upcoming.length > 0 ? `7 天内有 ${upcoming.length} 笔还款` : '7 天内没有待还款项'}</span>
        <span className={css.alertText}>
          {next
            ? `${next.month}月${next.day}日 ${next.title} · ${fmtYuan2(next.amount)} · ${dayText(next.daysLeft)}`
            : overdue.length ? '仍有逾期账单，请核对' : '近期没有待还提醒'}
        </span>
        <span className={css.alertLink}>在日历中查看 ›</span>
      </Link>

      <div className={css.kpis} data-slot="kpis">
        {kpis.map((k) => (
          <div key={k.label} className={css.kpi} data-slot="kpi">
            <div className={css.kpiLabel}><span style={{ background: k.dot }} />{k.label}</div>
            <div className={`num ${css.kpiValue}`} style={'warn' in k && k.warn ? { color: 'var(--pink-ink)' } : undefined}>{k.value}</div>
            <div className={css.kpiNote} title={k.note}>{k.note}</div>
          </div>
        ))}
      </div>

      <div className={css.board}>
      <div className={css.row}>
        <section className={`card ${css.narrow} ${css.aScore} ${css.scoreCard}`}>
          <div className="card-head">
            <span className="card-title">财商健康评分</span>
            {ready && <span className={`pill tone-${tone}`}>{light.label} · {metrics.iqGradeLabel}</span>}
          </div>
          {!ready ? <p className={css.empty}>录入收入、资产或贷款后，这里会显示 0–100 分的财商评分。</p> : <div className={css.scoreRow}>
            <Ring pct={metrics.iqScore} size={104} width={10} track="var(--yellow)" color={light.color}
              label={String(metrics.iqScore)} labelColor={light.textColor} fontSize={28}
              ariaLabel={`财商评分 ${metrics.iqScore} 分，${light.label}`} />
            <div className={css.scores}>
              {scores.map((s) => {
                const pct = (s.val / s.max) * 100;
                return (
                  <div key={s.name} className={css.score}>
                    <div><span>{s.name}</span><b className="num">{s.val} / {s.max}</b></div>
                    <Bar pct={pct} color={barTone(pct)} />
                  </div>
                );
              })}
            </div>
          </div>}
        </section>

        <section className={`card ${css.wide} ${css.aTrend}`}>
          <div className={`card-head ${css.wrapHead}`}>
            <span className="card-title">未来 13 个月还款趋势</span>
            <span className={css.hint}>
              {firstUp ? `${firstUp.fullLabel}起月供上升，建议提前预留差额` : '贷款月供与已记账的信用账户账单'}
            </span>
          </div>
          {activeBar && (
            <div className={css.chartFocus} aria-live="polite">
              <span>{activeBar.fullLabel}待还合计</span>
              <b className="num">{fmtYuan2(activeBar.amount)}</b>
            </div>
          )}
          <div className={css.chart} role="group" aria-label="未来 13 个月贷款与信用卡待还趋势（点击柱体查看当月金额）">
            {trend.map((r) => {
              const isPicked = activeBar?.ym === r.ym;
              return (
                <button
                  key={r.ym}
                  type="button"
                  className={`${css.chartBar} ${isPicked ? css.chartBarOn : ''}`}
                  aria-pressed={isPicked}
                  aria-label={`${r.fullLabel} ${fmtYuan2(r.amount)}`}
                  title={`${r.fullLabel} ${fmtYuan2(r.amount)}`}
                  onClick={() => setPickedYm(r.ym)}
                >
                  <i style={{ height: `${Math.max(3, r.h)}%`, background: r.up ? 'var(--pink-strong)' : 'var(--blue-line)' }} />
                </button>
              );
            })}
          </div>
          <div className={css.chartLabels} aria-hidden="true">
            {trend.map((r, idx) => (
              <span key={r.ym} data-even={idx % 2 === 0 ? '' : undefined} className={activeBar?.ym === r.ym ? css.chartLabelOn : undefined}>
                {r.label}
              </span>
            ))}
          </div>
          <div className={css.legend}>
            <span><i className={css.legendBase} />常规贷款+信用卡待还</span>
            <span><i className={css.legendUp} />月供上升后</span>
          </div>
        </section>
      </div>

      <div className={css.row}>
        <section className={`card ${css.narrow} ${css.mods} ${css.aMods}`}>
          {MODULES.map((m) => {
            const inner = (
              <>
                <span className={css.modIcon} style={{ background: `var(--${m.tone})`, color: `var(--${m.tone}-ink)` }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={m.icon} /></svg>
                </span>
                {m.name}
              </>
            );
            return m.to
              ? <Link key={m.name} to={m.to} className={css.mod}>{inner}</Link>
              : <div key={m.name} className={`${css.mod} ${css.modOff}`} title="后续版本开放">{inner}</div>;
          })}
        </section>

        <section className={`${css.wide} ${css.adviceCol} ${css.aAdv}`}>
          <div className={`card-head ${css.adviceColHead}`}>
            <span className="card-title">财商顾问说</span>
            <span className={css.hint}>建议仅供参考，不构成投资建议</span>
          </div>
          {advice.map((a) => {
            const at = ADVICE_TONE[a.level];
            return (
              <div key={a.id} className={css.advice}>
                <span className={css.adviceDot} style={{ background: TONE_DOT[at], borderColor: `var(--${at})` }} />
                <div className={css.grow}>
                  <div className={css.adviceHead}>
                    <span className={`pill tone-${at}`}>{a.badge}</span>
                    <span className={css.adviceCat}>{a.category}</span>
                  </div>
                  <div className={css.adviceTitle}>{a.title}</div>
                  <div className={css.adviceText}>{a.summary}</div>
                  <div className={css.adviceText}>{a.action}</div>
                </div>
              </div>
            );
          })}
          {advice.length === 0 && (
            <div className={css.advice}>
              <span className={css.adviceDot} style={{ background: TONE_DOT.blue, borderColor: 'var(--blue)' }} />
              <div className={css.grow}>
                <div className={css.adviceTitle}>目前没有需要注意的地方</div>
                <div className={css.adviceText}>各项指标都在健康线内，继续保持现在的节奏就好。</div>
              </div>
            </div>
          )}
        </section>
      </div>

      <div className={css.row}>
        <section className={`card ${css.wide} ${css.aRepay} ${css.repayCard}`}>
          <div className={`card-head ${css.listHead}`}>
            <span className="card-title">{curMonth}月还款清单</span>
            <Link to="/wealth/edit?s=creditAccounts" className="card-link">信用账单与部分还款 ›</Link>
            <Link to="/calendar" className="card-link">还款日历 ›</Link>
          </div>
          {events.map((e) => (
            <div key={e.key} className={css.event}>
              <span className={`num ${css.eventDay}`}>{e.day}日</span>
              <div className={css.eventMain}>
                <div className={e.paid ? css.paidText : undefined}>
                  {e.title} <span className={`pill tone-${CAT_TONE[e.category]}`}>{e.category}</span>
                </div>
                <div className={css.eventNote}>{e.note}{e.gjjOffset ? ' · 公积金对冲' : ''}{!e.paid && e.daysLeft >= 0 ? ` · ${dayText(e.daysLeft)}` : ''}</div>
              </div>
              <b className={`num ${css.eventAmt}`}>{fmtYuan2(e.paid ? e.amount : e.outstanding ?? e.amount)}</b>
              <button type="button" className={`${css.paidBtn} ${e.paid ? css.paidOn : ''}`} aria-pressed={e.paid}
                aria-label={`${e.title} ${e.paid ? '已还，点击撤销' : '标记已还'}`} onClick={() => togglePaid(e.key)}>
                {e.paid ? <><Icon name="check" size={14} stroke={2.4} />已还</> : '标记已还'}
              </button>
            </div>
          ))}
          {events.length === 0 && <p className={css.empty}>本月没有需要还的款项</p>}
          <div className={css.totals}>
            <div><span>本月应还合计</span><b className="num">{fmtYuan2(month.grandTotal)}</b></div>
            <div><span>公积金对冲</span><b className={`num ${css.gjjNum}`}>- {fmtYuan2(month.gjjTotal)}</b></div>
            <div><span>应付现金总额</span><b className={`num ${css.cashNum}`}>{fmtYuan2(month.cashOutOfPocket)}</b></div>
            <div><span>已标记还款</span><b className="num">{fmtYuan2(paidTotal)}</b></div>
          </div>
        </section>

        <section className={`card yellow ${css.narrow} ${css.aKey}`}>
          <div className="card-title">关键数字</div>
          <div className={css.kv}>
            {keyNums.map((k) => (
              <div key={k.label}>
                <span>{k.label}</span>
                <b className="num" style={k.warn ? { color: 'var(--pink-ink)' } : undefined}>{k.value}</b>
              </div>
            ))}
          </div>
          {demo
            ? <p className={css.demoNote}>以上为演示数据，用于体验计算效果。<Link to="/wealth/edit" className="card-link">录入我的数据 ›</Link></p>
            : <p className={css.demoNote}><Link to="/wealth/edit" className="card-link">修改数据 ›</Link></p>}
        </section>
      </div>
      </div>
    </>
  );
}
