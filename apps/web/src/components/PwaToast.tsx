import { useRegisterSW } from 'virtual:pwa-register/react';
import { flushPendingSaves } from '../store/useStore';
import css from './PwaToast.module.css';

/** 离线可用 / 有新版本 的提示条 */
export function PwaToast() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!offlineReady && !needRefresh) return null;
  const close = () => { setOfflineReady(false); setNeedRefresh(false); };
  const refresh = async () => {
    if (!await flushPendingSaves()) return;
    await updateServiceWorker(true);
  };

  return (
    <div className={css.toast} role="status">
      <span>{needRefresh ? '有新版本可用。' : '已可离线使用，也可以从浏览器地址栏安装到桌面。'}</span>
      {needRefresh && <button type="button" className="btn primary" onClick={() => void refresh()}>刷新</button>}
      <button type="button" className="btn" onClick={close}>{needRefresh ? '稍后' : '知道了'}</button>
    </div>
  );
}
