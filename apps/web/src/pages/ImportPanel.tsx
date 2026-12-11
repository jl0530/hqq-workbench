import { useMemo, useRef, useState, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import { EXPENSE_CATEGORIES, type ExpenseNature, type ExpenseRecord } from '@hqq/core';
import {
  buildDrafts, detectHeaderRow, draftError, FIELD_OPTIONS, findDuplicates, guessMapping, natureOf, rowsToRecords,
  type BuildResult, type Draft, type ImportField,
} from '../lib/billImport';
import { AI_PRESETS, hostOf, loadAiConfig, recognizeBillImage, saveAiConfig, type AiConfig } from '../lib/aiVision';
import { isImageFile, isTableFile, readTableFile, type SheetData } from '../lib/tableFile';
import { progressText, recognizeLocally } from '../lib/ocr/localOcr';
import { parseBillLines } from '../lib/ocr/billLayout';
import { fmtYuan2 } from '../lib/wealth';
import { today, uid, useStore } from '../store/useStore';
import css from './ImportPanel.module.css';

const NATURES: ExpenseNature[] = ['必要刚性', '品质改善', '非必要消费'];

interface TableJob { file: File; sheets: SheetData[]; sheet: number; header: number; mapping: ImportField[] }
interface ImageJob { id: string; name: string; state: 'run' | 'done' | 'error'; msg: string; via: OcrMode; text?: string[] }
type OcrMode = 'local' | 'ai';
const MODE_KEY = 'hqq-ocr-mode';
const loadMode = (): OcrMode => (localStorage.getItem(MODE_KEY) === 'ai' ? 'ai' : 'local');

function skippedText(r: BuildResult) {
  const parts = [];
  if (r.skippedIncome) parts.push(`${r.skippedIncome} 条收入/不计收支`);
  if (r.skippedStatus) parts.push(`${r.skippedStatus} 条已关闭/退款`);
  if (r.skippedInvalid) parts.push(`${r.skippedInvalid} 条金额为空`);
  return parts.length ? `，跳过 ${parts.join('、')}` : '';
}

export default function ImportPanel() {
  const fin = useStore((s) => s.fin);
  const importExpenses = useStore((s) => s.importExpenses);
  const year = Number(today().slice(0, 4));
  const payments = useMemo(() => [{ id: 'cash', name: '现金 / 借记卡' }, ...fin.creditAccounts.map((c) => ({ id: c.id, name: c.name }))], [fin.creditAccounts]);

  const [ai, setAi] = useState<AiConfig | null>(() => loadAiConfig());
  const [showAi, setShowAi] = useState(false);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState('');
  const [table, setTable] = useState<TableJob | null>(null);
  const queue = useRef<File[]>([]);
  const [queueLen, setQueueLen] = useState(0);
  const [images, setImages] = useState<ImageJob[]>([]);
  const [waitingImages, setWaitingImages] = useState<File[]>([]);
  const [mode, setModeState] = useState<OcrMode>(loadMode);
  const setMode = (m: OcrMode) => { setModeState(m); localStorage.setItem(MODE_KEY, m); if (m === 'ai' && !ai) setShowAi(true); };
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [log, setLog] = useState<string[]>([]);
  const [saved, setSaved] = useState<{ count: number; total: number; ym: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const addLog = (s: string) => setLog((l) => [s, ...l].slice(0, 8));

  /** 新草稿加入预览；和已有记账重复的默认不勾选 */
  const mergeDrafts = (r: BuildResult) => {
    setDrafts((prev) => {
      const dups = findDuplicates([...prev, ...r.drafts], useStore.getState().fin.expenses);
      return [...prev, ...r.drafts.map((d) => (dups.get(d.key) ? { ...d, include: false } : d))];
    });
    setSaved(null);
  };

  /* ---------- 表格 ---------- */

  const openTable = async (file: File) => {
    try {
      const sheets = await readTableFile(file);
      const sheet = sheets.findIndex((s) => s.rows.length > 1);
      const rows = sheets[Math.max(0, sheet)]!.rows;
      const header = detectHeaderRow(rows);
      setTable({ file, sheets, sheet: Math.max(0, sheet), header, mapping: guessMapping(rows[header] ?? []) });
    } catch (e) {
      setError(`${file.name}：${(e as Error).message}`);
      nextTable();
    }
  };

  const nextTable = () => {
    setTable(null);
    const head = queue.current.shift();
    setQueueLen(queue.current.length);
    if (head) void openTable(head);
  };

  const setSheet = (i: number) => {
    if (!table) return;
    const rows = table.sheets[i]!.rows;
    const header = detectHeaderRow(rows);
    setTable({ ...table, sheet: i, header, mapping: guessMapping(rows[header] ?? []) });
  };
  const setHeader = (h: number) => {
    if (!table) return;
    const rows = table.sheets[table.sheet]!.rows;
    setTable({ ...table, header: h, mapping: guessMapping(rows[h] ?? []) });
  };

  const tableRows = table ? table.sheets[table.sheet]!.rows : [];
  const headerRow = tableRows[table?.header ?? 0] ?? [];
  const dataRows = tableRows.slice((table?.header ?? 0) + 1);
  const colCount = Math.max(headerRow.length, ...dataRows.slice(0, 30).map((r) => r.length));
  const mapped = new Set(table?.mapping ?? []);
  const tableReady = mapped.has('date') && mapped.has('amount');

  const confirmTable = () => {
    if (!table) return;
    const { recs, hasNegatives } = rowsToRecords(dataRows, table.mapping, year);
    const r = buildDrafts(recs, table.file.name, fin.creditAccounts, hasNegatives);
    mergeDrafts(r);
    addLog(`${table.file.name}：识别出 ${r.drafts.length} 条支出${skippedText(r)}`);
    nextTable();
  };

  /* ---------- 图片 ---------- */

  const setJob = (id: string, p: Partial<ImageJob>) => setImages((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));

  /** cfg 为空时用本机识别；否则用大模型 */
  const runImages = async (files: File[], cfg: AiConfig | null) => {
    for (const file of files) {
      const id = uid('img');
      const via: OcrMode = cfg ? 'ai' : 'local';
      setImages((l) => [...l, { id, name: file.name, state: 'run', via, msg: cfg ? `正在发送给 ${hostOf(cfg.baseUrl)} 识别…` : '准备本机识别…' }]);
      try {
        let recs;
        let text: string[] | undefined;
        if (cfg) recs = await recognizeBillImage(file, cfg, year);
        else {
          const res = await recognizeLocally(file, (p) => setJob(id, { msg: progressText(p) }));
          text = res.lines.map((l) => l.text);
          recs = parseBillLines(res.lines);
        }
        const r = buildDrafts(recs, file.name, useStore.getState().fin.creditAccounts);
        mergeDrafts(r);
        const none = !recs.length
          ? `没认出交易记录${text ? `（识别到 ${text.length} 行文字）` : ''}。可以换一张更清晰的截图${cfg ? '' : '，或改用大模型识别'}。`
          : '';
        setJob(id, { state: none ? 'error' : 'done', text, msg: none || `识别出 ${r.drafts.length} 条支出${skippedText(r)}` });
      } catch (e) {
        setJob(id, { state: 'error', msg: (e as Error).message });
      }
    }
  };

  /* ---------- 选文件 ---------- */

  const handleFiles = (list: FileList | File[]) => {
    setError('');
    const files = Array.from(list);
    const tables = files.filter(isTableFile);
    const imgs = files.filter((f) => !isTableFile(f) && isImageFile(f));
    const other = files.filter((f) => !isTableFile(f) && !isImageFile(f));
    if (other.length) setError(`不支持的文件：${other.map((f) => f.name).join('、')}。支持 .xlsx / .csv 表格和图片。`);
    if (tables.length) {
      queue.current.push(...(table ? tables : tables.slice(1)));
      setQueueLen(queue.current.length);
      if (!table) void openTable(tables[0]!);
    }
    if (imgs.length) {
      if (mode === 'local') void runImages(imgs, null);
      else if (ai) void runImages(imgs, ai);
      else { setWaitingImages((w) => [...w, ...imgs]); setShowAi(true); }
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
  };

  /* ---------- 预览 ---------- */

  const dups = useMemo(() => findDuplicates(drafts, fin.expenses), [drafts, fin.expenses]);
  const chosen = drafts.filter((d) => d.include);
  const invalid = chosen.filter((d) => draftError(d));
  const chosenTotal = chosen.reduce((s, d) => s + (Number(d.amount) || 0), 0);
  const dupCount = drafts.filter((d) => dups.get(d.key)).length;

  const patch = (key: string, p: Partial<Draft>) => setDrafts((l) => l.map((d) => (d.key === key ? { ...d, ...p } : d)));
  const remove = (key: string) => setDrafts((l) => l.filter((d) => d.key !== key));
  const allOn = drafts.length > 0 && drafts.every((d) => d.include);

  const save = () => {
    if (!chosen.length || invalid.length) return;
    const recs: ExpenseRecord[] = chosen.map((d) => {
      const pay = payments.find((p) => p.id === d.paymentId) ?? payments[0]!;
      return {
        id: uid('ex'), date: d.date, amount: Math.round(Number(d.amount) * 100) / 100, category: d.category, nature: d.nature,
        paymentId: pay.id, paymentName: pay.name, ...(d.note.trim() ? { note: d.note.trim() } : {}),
      };
    });
    importExpenses(recs);
    const latest = recs.map((r) => r.date).sort().at(-1)!;
    setSaved({ count: recs.length, total: chosenTotal, ym: latest.slice(0, 7) });
    setDrafts((l) => l.filter((d) => !d.include));
    setLog([]);
    setImages([]);
  };

  return (
    <>
      <section className="card">
        <div className="card-head">
          <span className="card-title">上传导入</span>
          <button type="button" className="card-link" onClick={() => setShowAi((v) => !v)} aria-expanded={showAi}>
            识图模型设置{ai ? `（${AI_PRESETS.find((p) => p.id === ai.preset)?.name ?? hostOf(ai.baseUrl)}）` : '（未设置）'} {showAi ? '▴' : '▾'}
          </button>
        </div>
        <p className={css.desc}>把微信 / 支付宝 / 银行导出的账单表格，或账单截图拖进来，先预览核对，再一次性记进「日常记账」。</p>

        <label className={`${css.drop} ${drag ? css.dropOn : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
          <input ref={inputRef} type="file" multiple className="sr-only"
            accept=".xlsx,.xlsm,.xlsb,.xls,.ods,.csv,.tsv,image/*" onChange={(e) => { if (e.target.files) handleFiles(e.target.files); e.target.value = ''; }} />
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 15.5V4.5 M7.5 9 12 4.5 16.5 9 M5 14.5v3.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5v-3.5" />
          </svg>
          <b>点这里选文件，或把文件拖进来</b>
          <span>Excel（.xlsx / .xls）· CSV · 账单截图 / 小票照片，可一次选多个</span>
        </label>

        <div className={css.privacy}>
          <span><i className={css.dotLocal} />表格只在这台电脑的浏览器里解析，不上传。</span>
          {mode === 'local'
            ? <span><i className={css.dotLocal} />截图在这台电脑上识别文字，图片不出本机。</span>
            : <span><i className={css.dotCloud} />截图会发送给你设置的识图模型{ai ? `（${hostOf(ai.baseUrl)}）` : ''}来识别，不会发到其他地方。</span>}
        </div>

        <fieldset className={css.modes}>
          <legend>截图识别方式</legend>
          <label className={mode === 'local' ? css.modeOn : undefined}>
            <input type="radio" name="ocr-mode" checked={mode === 'local'} onChange={() => setMode('local')} />
            <span><b>本机识别（默认）</b>
              <small>在这台电脑的浏览器里识别文字，图片不发到任何地方。第一次使用要准备约 36 MB 的识别模型，之后断网也能用。</small></span>
          </label>
          <label className={mode === 'ai' ? css.modeOn : undefined}>
            <input type="radio" name="ocr-mode" checked={mode === 'ai'} onChange={() => setMode('ai')} />
            <span><b>用大模型识别</b>
              <small>通常更准，复杂版式也能看懂；但图片会发给你设置的服务商{ai ? `（${hostOf(ai.baseUrl)}）` : '，需要先完成「识图模型设置」'}，按用量收费。</small></span>
          </label>
        </fieldset>

        {error && <p className={css.err} role="alert">{error}</p>}

        {showAi && <AiSettings value={ai} waiting={waitingImages.length} onSave={(c) => {
          saveAiConfig(c);
          setAi(c);
          setShowAi(false);
          if (!c && mode === 'ai') setMode('local');
          if (c && waitingImages.length) { void runImages(waitingImages, c); setWaitingImages([]); }
        }} onCancel={() => setShowAi(false)} />}

        {!showAi && waitingImages.length > 0 && (
          <p className={css.err}>有 {waitingImages.length} 张图片在等待识别：请先完成「识图模型设置」。
            <button type="button" className="card-link" onClick={() => { void runImages(waitingImages, null); setWaitingImages([]); setMode('local'); }}>改用本机识别</button>
            <button type="button" className="card-link" onClick={() => setWaitingImages([])}>不识别了</button></p>
        )}

        {(images.length > 0 || log.length > 0) && (
          <ul className={css.jobs}>
            {images.map((j) => (
              <li key={j.id} className={j.state === 'error' ? css.jobErr : undefined}>
                <span className={`pill ${j.state === 'run' ? 'tone-yellow' : j.state === 'done' ? 'tone-blue' : 'tone-pink'}`}>
                  {j.state === 'run' ? '识别中' : j.state === 'done' ? '完成' : '失败'}
                </span>
                <span className={css.via}>{j.via === 'local' ? '本机' : '大模型'}</span>
                <b>{j.name}</b><span>{j.msg}</span>
                {j.text && j.text.length > 0 && (
                  <details className={css.ocrText}>
                    <summary>查看识别出的文字（{j.text.length} 行）</summary>
                    <pre>{j.text.join('\n')}</pre>
                  </details>
                )}
              </li>
            ))}
            {log.map((s, i) => <li key={i}><span className="pill tone-blue">表格</span><span>{s}</span></li>)}
          </ul>
        )}
      </section>

      {table && (
        <section className="card">
          <div className="card-head">
            <span className="card-title">对应表格列 · {table.file.name}</span>
            {queueLen > 0 && <span className={css.muted}>后面还有 {queueLen} 个表格</span>}
          </div>
          <p className={css.desc}>已按列名自动对上，可以手动改。至少要有「日期」和「金额」。有「收 / 支」列时只导入支出。</p>
          <div className={css.tableOpts}>
            {table.sheets.length > 1 && (
              <label>工作表
                <select className="input" value={table.sheet} onChange={(e) => setSheet(Number(e.target.value))}>
                  {table.sheets.map((s, i) => <option key={i} value={i}>{s.name}（{s.rows.length} 行）</option>)}
                </select>
              </label>
            )}
            <label>表头在第几行
              <select className="input" value={table.header} onChange={(e) => setHeader(Number(e.target.value))}>
                {tableRows.slice(0, 40).map((r, i) => <option key={i} value={i}>第 {i + 1} 行：{r.filter(Boolean).slice(0, 4).join(' / ').slice(0, 40)}</option>)}
              </select>
            </label>
            <span className={css.muted}>共 {dataRows.length} 行数据</span>
          </div>
          <div className={css.mapScroll}>
            <table className={css.mapTable}>
              <thead>
                <tr>{Array.from({ length: colCount }, (_, i) => (
                  <th key={i}>
                    <div className={css.colName} title={headerRow[i]}>{headerRow[i] || `第 ${i + 1} 列`}</div>
                    <select className={`input ${table.mapping[i] && table.mapping[i] !== 'ignore' ? css.mapOn : ''}`} value={table.mapping[i] ?? 'ignore'}
                      aria-label={`「${headerRow[i] || `第 ${i + 1} 列`}」对应`}
                      onChange={(e) => {
                        const m = [...table.mapping];
                        while (m.length < colCount) m.push('ignore');
                        m[i] = e.target.value as ImportField;
                        setTable({ ...table, mapping: m });
                      }}>
                      {FIELD_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </th>
                ))}</tr>
              </thead>
              <tbody>
                {dataRows.slice(0, 4).map((r, ri) => (
                  <tr key={ri}>{Array.from({ length: colCount }, (_, i) => <td key={i} title={r[i]}>{r[i]}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={css.foot}>
            {!tableReady && <span className={css.errText}>请把某一列对应到「日期」和「金额」</span>}
            <button type="button" className="btn" onClick={nextTable}>跳过这个文件</button>
            <button type="button" className="btn primary" disabled={!tableReady} onClick={confirmTable}>加入预览</button>
          </div>
        </section>
      )}

      {saved && (
        <div className={css.saved} role="status">
          已保存 <b className="num">{saved.count}</b> 笔，合计 <b className="num">{fmtYuan2(saved.total)}</b>。
          <Link to="/wealth/edit?s=expense" className="card-link">去日常记账查看 ›</Link>
          <Link to="/wealth" className="card-link">回财智总览 ›</Link>
        </div>
      )}

      {drafts.length > 0 && (
        <section className="card">
          <div className="card-head">
            <span className="card-title">预览确认 · 共 {drafts.length} 条</span>
            <span className={css.muted}>已选 <b className="num">{chosen.length}</b> 条 · 合计 <b className="num">{fmtYuan2(chosenTotal)}</b></span>
          </div>
          <p className={css.desc}>
            逐条核对，可以直接改；不要的取消勾选或删掉。
            {dupCount > 0 && <> 标「可能重复」的是和已有记账（或本批前面某条）日期、金额、说明都一样的，默认不勾选。</>}
          </p>
          <div className={css.previewScroll}>
            <div className={css.pHead}>
              <input type="checkbox" checked={allOn} aria-label="全选" onChange={(e) => setDrafts((l) => l.map((d) => ({ ...d, include: e.target.checked })))} />
              <span>日期</span><span>金额</span><span>分类</span><span>性质</span><span>支付方式</span><span />
            </div>
            <ul className={css.pList}>
              {drafts.map((d) => {
                const dup = dups.get(d.key);
                const err = d.include ? draftError(d) : '';
                return (
                  <li key={d.key} className={`${css.pRow} ${d.include ? '' : css.pOff} ${dup ? css.pDup : ''}`}>
                    <input type="checkbox" checked={d.include} aria-label="导入这一条" onChange={(e) => patch(d.key, { include: e.target.checked })} />
                    <input className="input" type="date" value={d.date} aria-label="日期" aria-invalid={err === '缺日期' || undefined} onChange={(e) => patch(d.key, { date: e.target.value })} />
                    <input className="input num" type="number" inputMode="decimal" min={0} step={0.01} value={d.amount} aria-label="金额" aria-invalid={err === '金额不对' || undefined} onChange={(e) => patch(d.key, { amount: e.target.value })} />
                    <select className="input" value={d.category} aria-label="分类" onChange={(e) => patch(d.key, { category: e.target.value, nature: natureOf(e.target.value) })}>
                      {EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                    </select>
                    <select className="input" value={d.nature} aria-label="性质" onChange={(e) => patch(d.key, { nature: e.target.value as ExpenseNature })}>
                      {NATURES.map((n) => <option key={n}>{n}</option>)}
                    </select>
                    <select className="input" value={d.paymentId} aria-label="支付方式" onChange={(e) => patch(d.key, { paymentId: e.target.value })}>
                      {payments.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    <div className={css.pNote}>
                      <input className="input" value={d.note} aria-label="说明" placeholder="说明" onChange={(e) => patch(d.key, { note: e.target.value })} />
                      <div className={css.pTags}>
                        {dup && <span className="pill tone-pink">{dup === 'existing' ? '可能重复：已有相同记账' : '可能重复：本批已有'}</span>}
                        {err && <span className="pill tone-yellow">{err}</span>}
                        <span className={css.src} title={d.source}>{d.source}</span>
                      </div>
                    </div>
                    <button type="button" className={css.del} aria-label="删掉这一条" onClick={() => remove(d.key)}>×</button>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className={css.foot}>
            {invalid.length > 0 && <span className={css.errText}>有 {invalid.length} 条缺日期或金额不对，改好或取消勾选后才能保存</span>}
            <button type="button" className="btn" onClick={() => { setDrafts([]); setLog([]); setImages([]); }}>清空预览</button>
            <button type="button" className="btn primary" disabled={!chosen.length || invalid.length > 0} onClick={save}>
              保存 {chosen.length} 条到日常记账
            </button>
          </div>
        </section>
      )}
    </>
  );
}

/* ---------- 识图模型设置 ---------- */

function AiSettings({ value, waiting, onSave, onCancel }: { value: AiConfig | null; waiting: number; onSave: (c: AiConfig | null) => void; onCancel: () => void }) {
  const [form, setForm] = useState<AiConfig>(() => value ?? { preset: 'qwen', protocol: 'openai', baseUrl: AI_PRESETS[0]!.baseUrl, model: AI_PRESETS[0]!.model, apiKey: '' });
  const [showKey, setShowKey] = useState(false);
  const preset = AI_PRESETS.find((p) => p.id === form.preset);
  const ok = form.baseUrl.trim() && form.model.trim() && form.apiKey.trim() && /^https?:\/\//.test(form.baseUrl.trim());

  return (
    <div className={css.ai}>
      <div className={css.aiTitle}>识图模型设置{waiting > 0 && <span className="pill tone-yellow">{waiting} 张图片在等待</span>}</div>
      <p className={css.aiDesc}>
        账单截图要靠多模态大模型识别文字，需要你自己的 API Key。设置只保存在这台电脑的浏览器里，不会写进备份文件。
        调用费用由对应服务商按用量收取。
      </p>
      <div className={css.aiGrid}>
        <label>服务商
          <select className="input" value={form.preset} onChange={(e) => {
            const p = AI_PRESETS.find((x) => x.id === e.target.value)!;
            setForm({ ...form, preset: p.id, protocol: p.protocol, baseUrl: p.id === 'custom' ? form.baseUrl : p.baseUrl, model: p.model || (p.id === 'custom' ? form.model : '') });
          }}>
            {AI_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        {form.preset === 'custom' && (
          <label>接口格式
            <select className="input" value={form.protocol} onChange={(e) => setForm({ ...form, protocol: e.target.value as AiConfig['protocol'] })}>
              <option value="openai">OpenAI 兼容（/chat/completions）</option>
              <option value="anthropic">Anthropic（/v1/messages）</option>
            </select>
          </label>
        )}
        <label className={css.aiWide}>接口地址
          <input className="input" value={form.baseUrl} placeholder="https://…/v1" onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} />
        </label>
        <label>模型
          <input className="input" value={form.model} placeholder="支持看图的模型名" onChange={(e) => setForm({ ...form, model: e.target.value })} />
          {preset?.hint && <small>{preset.hint}</small>}
        </label>
        <label>API Key
          <span className={css.keyBox}>
            <input className="input" type={showKey ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={form.apiKey}
              placeholder="sk-…" onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
            <button type="button" className="card-link" onClick={() => setShowKey((v) => !v)}>{showKey ? '隐藏' : '显示'}</button>
          </span>
        </label>
      </div>
      <div className={css.foot}>
        {value && <button type="button" className="btn" onClick={() => onSave(null)}>清除设置</button>}
        <button type="button" className="btn" onClick={onCancel}>收起</button>
        <button type="button" className="btn primary" disabled={!ok} onClick={() => onSave({ ...form, baseUrl: form.baseUrl.trim(), model: form.model.trim(), apiKey: form.apiKey.trim() })}>
          保存设置{waiting > 0 ? '并开始识别' : ''}
        </button>
      </div>
    </div>
  );
}
