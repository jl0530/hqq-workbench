import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { useBackup } from '../store/autoBackup';
import { flushPendingSaves, useStore } from '../store/useStore';
import { PwaToast } from './PwaToast';
import { Icon, type IconName } from './Icon';
import { setTheme, useTheme } from '../lib/theme';
import { Mascot } from './Mascot';
import { Pets } from './Pets';
import css from './Layout.module.css';

export const NAV: { to: string; name: string; shortName?: string; icon: IconName; gap?: boolean }[] = [
  { to: '/', name: '工作台', shortName: '工作台', icon: 'home' },
  { to: '/diary', name: '日记本', shortName: '日记', icon: 'diary' },
  { to: '/study', name: '学习打卡', shortName: '学习', icon: 'study' },
  { to: '/plan', name: '月度计划', shortName: '计划', icon: 'plan' },
  { to: '/review', name: '月度总结', shortName: '总结', icon: 'review' },
  { to: '/calendar', name: '日历总览', shortName: '日历', icon: 'calendar' },
  { to: '/kids', name: '子女教育', shortName: '育儿', icon: 'child', gap: true },
  { to: '/wealth', name: '红旗财智', shortName: '财智', icon: 'wealth' },
  { to: '/settings', name: '设置', shortName: '设置', icon: 'settings' },
];

/** 手机端底部 4 个高频直达项 + 第 5 项「更多」抽屉收纳其余 5 个入口 */
const MOBILE_PRIMARY_PATHS = new Set(['/', '/diary', '/calendar', '/wealth']);
const MOBILE_PRIMARY = NAV.filter((n) => MOBILE_PRIMARY_PATHS.has(n.to));
const MOBILE_MORE = NAV.filter((n) => !MOBILE_PRIMARY_PATHS.has(n.to));

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function Layout() {
  const theme = useTheme();
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const [kbOpen, setKbOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() => (typeof window !== 'undefined' ? window.innerWidth > 860 : true));
  const [installEvt, setInstallEvt] = useState<InstallPromptEvent | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  const hydrateError = useStore((s) => s.hydrateError);
  const saveError = useStore((s) => s.saveError);
  const backupVisible = useBackupNoticeVisible();
  const hasTopNotice = Boolean(hydrateError || saveError || backupVisible);

  // 统一提升 beforeinstallprompt 状态，桌面侧栏与手机顶栏/更多抽屉共享同一次安装机会
  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setInstallEvt(e as InstallPromptEvent); };
    const onInstalled = () => setInstallEvt(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // 跟踪 860px 桌面/移动切换，窄屏卸载浮动宠物以节省观察器开销并自动收起抽屉
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 861px)');
    const sync = () => {
      setIsDesktop(mq.matches);
      if (mq.matches) setMoreOpen(false);
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // 路由切换后自动关闭「更多」抽屉
  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  // 抽屉键盘无障碍：打开聚焦关闭按钮、支持 Esc 与 Tab 焦点循环、关闭归还焦点
  useEffect(() => {
    if (!moreOpen) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const sheet = sheetRef.current;
    sheet?.querySelector<HTMLElement>('button, a')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMoreOpen(false);
        moreBtnRef.current?.focus();
        return;
      }
      if (e.key === 'Tab' && sheet) {
        const focusables = [...sheet.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled)')];
        if (!focusables.length) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (prevFocus === moreBtnRef.current) moreBtnRef.current?.focus();
    };
  }, [moreOpen]);

  // 手机端软键盘弹起检测：输入框获焦且可视视口显著缩小时临时收起底栏，避免挤压编辑区
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const check = () => {
      if (window.innerWidth > 860) { setKbOpen(false); return; }
      const active = document.activeElement;
      const isEditable = active instanceof HTMLElement && (
        active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable
      );
      const shrunk = window.innerHeight - vv.height > 140 && (vv.scale ?? 1) < 1.08;
      setKbOpen(Boolean(isEditable && shrunk));
    };
    vv.addEventListener('resize', check);
    document.addEventListener('focusin', check);
    document.addEventListener('focusout', () => window.setTimeout(check, 60));
    return () => {
      vv.removeEventListener('resize', check);
      document.removeEventListener('focusin', check);
    };
  }, []);

  const triggerInstall = async () => {
    if (!installEvt) return;
    await installEvt.prompt();
    await installEvt.userChoice;
    setInstallEvt(null);
  };

  const inMoreGroup = MOBILE_MORE.some((n) => pathname === n.to || pathname.startsWith(`${n.to}/`));
  const activeMoreItem = MOBILE_MORE.find((n) => pathname === n.to || pathname.startsWith(`${n.to}/`));

  return (
    <div className={css.shell} data-kb={kbOpen ? '1' : undefined}>
      {/* 仅在 pathname 变化时重置滚动条，保留同页查询参数（?q= / ?d= / ?s= / ?t=）滚动位置 */}
      <ScrollRestoration getKey={(loc) => loc.pathname} />

      <aside className={css.side} data-slot="sidebar">
        <div className={css.topRow}>
          <Link to="/" className={css.brand}>
            <span className={css.logo} data-slot="logo">H</span>
            <span className={css.brandText}>
              <span className={css.brandName} data-slot="brand-name">红旗旗工作台</span>
              <span className={css.brandEn} data-slot="brand-en">HQQ Workbench</span>
            </span>
          </Link>
          <div className={css.mobileTopTools}>
            {installEvt && (
              <button type="button" className={css.mobileInstall} onClick={() => void triggerInstall()} aria-label="安装到桌面" title="安装到桌面">
                <Icon name="install" size={16} stroke={2} />
                <span>安装</span>
              </button>
            )}
            <ThemeSwitch compact />
          </div>
        </div>

        <nav aria-label="主导航" className={css.nav} data-slot="nav">
          {NAV.map((n) => (
            <div key={n.to}>
              {n.gap && <div className={css.sep} data-slot="sep" />}
              <NavLink
                to={n.to}
                end={n.to === '/'}
                data-slot="nav-link"
                className={({ isActive }) => `${css.link} ${isActive ? css.active : ''}`}
              >
                <Icon name={n.icon} />
                {n.name}
              </NavLink>
            </div>
          ))}
        </nav>

        <div className={css.foot} data-slot="sidebar-foot">
          <ThemeSwitch />
          {installEvt && (
            <button type="button" className={`btn ${css.install}`} onClick={() => void triggerInstall()}>
              安装到桌面
            </button>
          )}
          <p>数据只保存在本机浏览器</p>
        </div>
      </aside>

      <main
        className={css.main}
        data-slot="main"
        style={{ '--notice-space': hasTopNotice ? '76px' : '0px' } as React.CSSProperties}
      >
        <div className={css.inner}>
          <StorageNotice />
          <BackupNotice />
          <Outlet />
        </div>
      </main>

      {/* 手机端底部 5 项高频导航栏 */}
      <nav aria-label="移动端快捷导航" className={css.bottomBar}>
        {MOBILE_PRIMARY.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.to === '/'}
            className={({ isActive }) => `${css.tabItem} ${isActive ? css.tabActive : ''}`}
          >
            <span className={css.tabIcon}><Icon name={n.icon} size={20} stroke={1.9} /></span>
            <span className={css.tabLabel}>{n.shortName ?? n.name}</span>
          </NavLink>
        ))}
        <button
          ref={moreBtnRef}
          type="button"
          className={`${css.tabItem} ${moreOpen || inMoreGroup ? css.tabActive : ''}`}
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          aria-controls="mobile-more-sheet"
          onClick={() => setMoreOpen((v) => !v)}
        >
          <span className={css.tabIcon}><Icon name={activeMoreItem ? activeMoreItem.icon : 'more'} size={20} stroke={1.9} /></span>
          <span className={css.tabLabel}>{activeMoreItem ? (activeMoreItem.shortName ?? '更多') : '更多'}</span>
        </button>
      </nav>

      {/* 手机端「更多」抽屉面板 */}
      {moreOpen && (
        <div className={css.sheetMask} onClick={() => { setMoreOpen(false); moreBtnRef.current?.focus(); }}>
          <div
            id="mobile-more-sheet"
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="更多功能导航"
            className={css.sheet}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={css.sheetHead}>
              <span className={css.sheetTitle}>更多模块</span>
              <button
                type="button"
                className={css.sheetClose}
                aria-label="关闭菜单"
                onClick={() => { setMoreOpen(false); moreBtnRef.current?.focus(); }}
              >
                <Icon name="close" size={18} stroke={2} />
              </button>
            </div>
            <div className={css.sheetGrid}>
              {MOBILE_MORE.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) => `${css.sheetLink} ${isActive ? css.sheetLinkActive : ''}`}
                >
                  <span className={css.sheetIcon}><Icon name={n.icon} size={22} stroke={1.85} /></span>
                  <span>{n.name}</span>
                </NavLink>
              ))}
            </div>
            <div className={css.sheetFoot}>
              <ThemeSwitch />
              {installEvt && (
                <button type="button" className="btn" onClick={() => void triggerInstall()}>
                  <Icon name="install" size={16} stroke={2} />安装到桌面
                </button>
              )}
              <span className={css.sheetPrivacy}>数据只保存在本机浏览器</span>
            </div>
          </div>
        </div>
      )}

      {theme === 'sketch' && isDesktop && <><Pets /><Mascot /></>}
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

/** 本机数据库读写异常提示 */
function StorageNotice() {
  const hydrateError = useStore((s) => s.hydrateError);
  const saveError = useStore((s) => s.saveError);
  if (!hydrateError && !saveError) return null;
  return (
    <div className={`${css.notice} ${css.noticeDanger}`} data-slot="notice" role="alert">
      <span>
        {hydrateError
          ? `读取本机数据遇到问题（${hydrateError}），为保护你的备份文件，本次已暂停自动备份，请尝试刷新页面或从备份文件恢复。`
          : `最新修改写入本机数据库失败（${saveError}），请检查磁盘空间后点击重试。`}
      </span>
      {saveError && (
        <button type="button" className="btn primary" onClick={() => void flushPendingSaves()}>立即重试保存</button>
      )}
      {hydrateError && (
        <Link to="/settings" className="btn primary">去恢复备份</Link>
      )}
    </div>
  );
}

function useBackupNoticeVisible() {
  const { settings, folder } = useBackup();
  const { pathname } = useLocation();
  return pathname !== '/settings' && settings.enabled && folder !== 'unsupported' && folder !== 'granted';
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
    <div className={css.notice} data-slot="notice" role="status">
      <span>{text}</span>
      <Link to="/settings" className="btn primary">{folder === 'none' ? '去选择文件夹' : '去允许访问'}</Link>
      <button type="button" className={css.noticeClose} aria-label="暂时关闭提示" onClick={() => setHidden(true)}><Icon name="close" size={16} /></button>
    </div>
  );
}

/** 风格切换（清爽 / 手账风） */
function ThemeSwitch({ compact }: { compact?: boolean }) {
  const theme = useTheme();
  const on = theme === 'sketch';
  return (
    <label className={`${css.themeSwitch} ${compact ? css.themeSwitchCompact : ''}`}>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => setTheme(e.target.checked ? 'sketch' : 'default')} />
      <span aria-hidden="true" />
      手账风
    </label>
  );
}
