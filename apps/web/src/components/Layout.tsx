import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useBackup } from '../store/autoBackup';
import { PwaToast } from './PwaToast';
import { Icon, type IconName } from './Icon';
import { setTheme, useTheme } from '../lib/theme';
import { Mascot } from './Mascot';
import { Pets } from './Pets';
import css from './Layout.module.css';

export const NAV: { to: string; name: string; icon: IconName; gap?: boolean }[] = [
  { to: '/', name: '工作台', icon: 'home' },
  { to: '/diary', name: '日记本', icon: 'diary' },
  { to: '/study', name: '学习打卡', icon: 'study' },
  { to: '/plan', name: '月度计划', icon: 'plan' },
  { to: '/review', name: '月度总结', icon: 'review' },
  { to: '/calendar', name: '日历总览', icon: 'calendar' },
  { to: '/kids', name: '子女教育', icon: 'child', gap: true },
  { to: '/wealth', name: '财智 WealthIQ', icon: 'wealth' },
  { to: '/settings', name: '设置', icon: 'settings' },
];

export function Layout() {
  const theme = useTheme();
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
          <ThemeSwitch />
          <InstallButton />
          <p>数据只保存在本机浏览器</p>
        </div>
      </aside>
      <main className={css.main}>
        <div className={css.inner}>
          <BackupNotice />
          <Outlet />
        </div>
      </main>
      {theme === 'sketch' && <><Pets /><Mascot /></>}
      <PwaToast />
      {/* 手账风用：给边框加一点抖动，像铅笔画的线 */}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
        <filter id="hqq-rough" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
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

/** 自动备份需要用户处理时，在页面顶部提示（设置页本身不提示） */
function BackupNotice() {
  const { settings, folder } = useBackup();
  const { pathname } = useLocation();
  const [hidden, setHidden] = useState(false);
  if (hidden || pathname === '/settings' || !settings.enabled || folder === 'unsupported' || folder === 'granted') return null;
  const text = folder === 'none'
    ? '自动备份已开启，但还没有选择备份文件夹。'
    : '浏览器需要你重新允许访问备份文件夹，自动备份才能继续。';
  return (
    <div className={css.notice} role="status">
      <span>{text}</span>
      <Link to="/settings" className="btn primary">{folder === 'none' ? '去选择文件夹' : '去允许访问'}</Link>
      <button type="button" className={css.noticeClose} aria-label="暂时关闭提示" onClick={() => setHidden(true)}><Icon name="close" size={16} /></button>
    </div>
  );
}

/** 侧栏底部的风格切换（清爽 / 手账风） */
function ThemeSwitch() {
  const theme = useTheme();
  const on = theme === 'sketch';
  return (
    <label className={css.themeSwitch}>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => setTheme(e.target.checked ? 'sketch' : 'default')} />
      <span aria-hidden="true" />
      手账风
    </label>
  );
}
