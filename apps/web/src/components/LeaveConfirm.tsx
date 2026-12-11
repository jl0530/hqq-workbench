import { useEffect, useRef } from 'react';
import css from './LeaveConfirm.module.css';

/**
 * 有没保存的内容时，点导航离开页面会被拦下来。
 * 拦下时在屏幕正中弹出确认框，避免提示藏在编辑区顶上、看起来像导航点不动。
 */
export function LeaveConfirm({ message, onStay, onLeave }: {
  message: string;
  onStay: () => void;
  onLeave: () => void;
}) {
  const stayRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    stayRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onStay(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStay]);

  return (
    <div className={css.mask} onClick={onStay}>
      <div
        className={`card ${css.box}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="leave-confirm-text"
        onClick={(e) => e.stopPropagation()}
      >
        <p id="leave-confirm-text" className={css.text}>{message}</p>
        <div className={css.actions}>
          <button ref={stayRef} type="button" className="btn" onClick={onStay}>继续写</button>
          <button type="button" className="btn primary" onClick={onLeave}>放弃并离开</button>
        </div>
      </div>
    </div>
  );
}
