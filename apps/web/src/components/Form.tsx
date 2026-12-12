import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { getPath, setPath, type Field } from '../lib/finSchema';
import css from './Form.module.css';

type Draft = Record<string, string | boolean>;

function toDraft(fields: Field[], value: unknown): Draft {
  const d: Draft = {};
  for (const f of fields) {
    const v = getPath(value, f.key);
    d[f.key] = f.type === 'bool' ? Boolean(v) : v == null ? '' : String(v);
  }
  return d;
}

/** 把草稿转换回对象并校验；返回错误表（按字段 key） */
function fromDraft<T>(fields: Field[], base: T, draft: Draft): { value: T; errors: Record<string, string> } {
  let value = base;
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const visible = !f.showIf || f.showIf(draftView(draft));
    if (!visible) continue;
    const raw = draft[f.key];
    if (f.type === 'bool') { value = setPath(value, f.key, Boolean(raw)); continue; }
    const s = String(raw ?? '').trim();
    if (f.type === 'number') {
      if (s === '') {
        if (f.required) errors[f.key] = '请填写';
        value = setPath(value, f.key, f.nullable ? null : f.optional ? undefined : 0);
        continue;
      }
      const n = Number(s);
      if (!Number.isFinite(n)) { errors[f.key] = '请输入数字'; continue; }
      if (f.min != null && n < f.min) { errors[f.key] = `不能小于 ${f.min}`; continue; }
      if (f.max != null && n > f.max) { errors[f.key] = `不能大于 ${f.max}`; continue; }
      if (f.step === 0.01 && (!Number.isSafeInteger(Math.round(n * 100)) || Math.round(n * 100) / 100 !== n)) {
        errors[f.key] = '最多保留两位小数'; continue;
      }
      if (f.step === 1 && !Number.isInteger(n)) { errors[f.key] = '请输入整数'; continue; }
      value = setPath(value, f.key, n);
      continue;
    }
    if (f.required && s === '') errors[f.key] = '请填写';
    if (f.type === 'ym' && s && !/^\d{4}-\d{2}$/.test(s)) errors[f.key] = '格式为 YYYY-MM';
    value = setPath(value, f.key, s === '' && !f.required ? undefined : s);
  }
  return { value, errors };
}

/** showIf 判断用：把 'a.b' 这种 key 展开成嵌套对象，布尔保持布尔 */
function draftView(draft: Draft): Record<string, unknown> {
  let v: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(draft)) v = setPath(v, k, x);
  return v;
}

export function ItemForm<T>({
  fields, value, onSave, onCancel, saveLabel = '保存', title, validate, autoFocus,
}: {
  fields: Field[];
  value: T;
  onSave: (v: T) => void;
  onCancel?: () => void;
  saveLabel?: string;
  title?: string;
  validate?: (v: T) => Partial<Record<string, string>>;
  autoFocus?: boolean;
}) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(fields, value));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const formId = useId();
  const firstRef = useRef<HTMLFormElement>(null);
  const timerRef = useRef<number | undefined>(undefined);

  const clearSaved = () => {
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
    setSaved(false);
  };

  useEffect(() => () => { if (timerRef.current !== undefined) window.clearTimeout(timerRef.current); }, []);
  useEffect(() => { setDraft(toDraft(fields, value)); setErrors({}); clearSaved(); }, [value, fields]);
  // 仅在弹窗/内联新建编辑（带取消按钮或显式 autoFocus）时自动聚焦，避免常驻面板打开页面即抢滚动和弹起手机软键盘
  useEffect(() => {
    if (autoFocus ?? Boolean(onCancel)) {
      firstRef.current?.querySelector<HTMLElement>('input:not([type="checkbox"]),select')?.focus();
    }
  }, [autoFocus, onCancel]);

  const updateDraft = (key: string, nextVal: string | boolean) => {
    clearSaved();
    setDraft((prev) => ({ ...prev, [key]: nextVal }));
  };

  const view = draftView(draft);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    clearSaved();
    const r = fromDraft(fields, value, draft);
    const rawExtra = validate ? validate(r.value) : {};
    const extraErrors: Record<string, string> = {};
    for (const [k, msg] of Object.entries(rawExtra)) {
      if (msg) extraErrors[k] = msg;
    }
    const mergedErrors = Object.keys(r.errors).length ? r.errors : extraErrors;
    setErrors(mergedErrors);
    const firstErrKey = fields.find((f) => mergedErrors[f.key])?.key ?? Object.keys(mergedErrors)[0];
    if (firstErrKey) {
      window.setTimeout(() => {
        document.getElementById(`${formId}-${firstErrKey}`)?.focus();
      }, 0);
      return;
    }
    onSave(r.value);
    setSaved(true);
    timerRef.current = window.setTimeout(() => setSaved(false), 1600);
  };

  return (
    <form ref={firstRef} className={css.form} onSubmit={submit} noValidate aria-label={title}>
      {title && <div className={css.formTitle}>{title}</div>}
      <div className={css.grid} data-slot="form-grid">
        {fields.filter((f) => !f.showIf || f.showIf(view)).map((f) => {
          const id = `${formId}-${f.key}`;
          const err = errors[f.key];
          if (f.type === 'bool') {
            return (
              <label key={f.key} className={`${css.check} ${f.wide ? css.wide : ''}`}>
                <input type="checkbox" checked={Boolean(draft[f.key])} onChange={(e) => updateDraft(f.key, e.target.checked)} />
                <span>{f.label}{f.hint && <small>{f.hint}</small>}</span>
              </label>
            );
          }
          return (
            <div key={f.key} className={`${css.field} ${f.wide ? css.wide : ''}`}>
              <label htmlFor={id}>{f.label}{f.required && <span className={css.req} aria-hidden="true"> *</span>}</label>
              <div className={`${css.control} ${err ? css.bad : ''}`}>
                {f.type === 'select' ? (
                  <select id={id} value={String(draft[f.key])} onChange={(e) => updateDraft(f.key, e.target.value)}>
                    {(f.choices ?? (f.options ?? []).map((o) => ({ value: o, label: o }))).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                ) : (
                  <input
                    id={id}
                    type={f.type === 'number' ? 'number' : f.type === 'ym' ? 'month' : f.type === 'date' ? 'date' : 'text'}
                    inputMode={f.type === 'number' ? 'decimal' : undefined}
                    step={f.step} min={f.min} max={f.max}
                    value={String(draft[f.key])}
                    aria-invalid={err ? true : undefined}
                    aria-describedby={err || f.hint ? `${id}-help` : undefined}
                    onChange={(e) => updateDraft(f.key, e.target.value)}
                  />
                )}
                {f.suffix && <span className={css.suffix}>{f.suffix}</span>}
              </div>
              {(err || f.hint) && <small id={`${id}-help`} className={err ? css.err : css.hint}>{err || f.hint}</small>}
            </div>
          );
        })}
      </div>
      <div className={css.actions}>
        <span className={css.saved} role="status">{saved ? '已保存' : ''}</span>
        {onCancel && <button type="button" className="btn" onClick={onCancel}>取消</button>}
        <button type="submit" className="btn primary">{saveLabel}</button>
      </div>
    </form>
  );
}

/** 两步确认按钮：第一次点击变成"确认删除？"，3 秒内再点才执行。不使用浏览器弹窗。 */
export function ConfirmButton({ label = '删除', confirmLabel = '确认删除？', onConfirm, className, ariaLabel }: {
  label?: string; confirmLabel?: string; onConfirm: () => void; className?: string; ariaLabel?: string;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(t);
  }, [armed]);
  return (
    <button type="button" className={`${css.danger} ${armed ? css.armed : ''} ${className ?? ''}`} aria-label={armed ? confirmLabel : ariaLabel ?? label}
      onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>
      {armed ? confirmLabel : label}
    </button>
  );
}
