import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { PwaToast } from './PwaToast';
import { Icon, type IconName } from './Icon';
import css from './Layout.module.css';

export const NAV: { to: string; name: string; icon: IconName; gap?: boolean }[] = [
  { to: '/', name: '工作台', icon: 'home' },
  { to: '/diary', name: '日记本', icon: 'diary' },
  { to: '/study', name: '学习打卡', icon: 'study' },
  { to: '/plan', name: '月度计划', icon: 'plan' },
  { to: '/review', name: '月度总结', icon: 'review' },
  { to: '/calendar', name: '日历总览', icon: 'calendar' },
  { to: '/wealth', name: '财智 WealthIQ', icon: 'wealth', gap: true },
];

export function Layout() {
  return (
    <div className={css.shell}>
      <aside className={css.side}>
        <div className={css.brand}>
          <span className={css.logo}>H</span>
          <span className={css.brandText}><span className={css.brandName}>红旗工作台</span><span className={css.brandEn}>HQQ Workbench</span></span>
        </div>
        <nav aria-label="主导航" className={css.nav}>
          {NAV.map((n) => (
            <div key={n.to}>
              {n.gap && <div className={css.sep} />}
              <NavLink to={n.to} end={n.to === '/'} className={({ isActive }) => `${css.link} ${isActive ? css.active : ''}`}>
                <Icon name={n.icon} />
                {n.name}
              </NavLink>
            </div>
          ))}
        </nav>
        <div className={css.foot}>
          <InstallButton />
          <p>数据只保存在本机浏览器</p>
        </div>
      </aside>
      <main className={css.main}>
        <div className={css.inner}>
          <Outlet />
        </div>
      </main>
      <PwaToast />
    </div>
  );
}

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** 浏览器允许安装时（Chrome / Edge），在侧栏显示「安装到桌面」 */
function InstallButton() {
  const [evt, setEvt] = useState<InstallPromptEvent | null>(null);
  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as InstallPromptEvent); };
    const onInstalled = () => setEvt(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  if (!evt) return null;
  return (
    <button type="button" className={`btn ${css.install}`} onClick={async () => { await evt.prompt(); await evt.userChoice; setEvt(null); }}>
      安装到桌面
    </button>
  );
}
