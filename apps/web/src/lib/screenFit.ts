import { useEffect, useState } from 'react';

/**
 * 「一屏式」铺满判断，全站只在这里定义一次。
 * Layout 把结果写到内容区的 data-screen 属性上，各页样式用
 *   [data-screen] .x        —— 桌面且窗口够高：内容铺满一屏、卡片拉伸到底
 *   [data-screen='tall'] .x —— 窗口特别高（≥1000px）：可以放大字号、减少栏数
 * 来写铺满规则，不再在每个样式文件里重复写媒体查询。
 */
export const FILL_QUERY = '(min-width: 861px) and (min-height: 640px)';
export const TALL_QUERY = '(min-width: 861px) and (min-height: 1000px)';

function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const sync = () => setOn(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [query]);
  return on;
}

/** 返回内容区 data-screen 的取值：'tall' | 'fill' | undefined */
export function useScreenFit(): 'tall' | 'fill' | undefined {
  const fill = useMedia(FILL_QUERY);
  const tall = useMedia(TALL_QUERY);
  return tall ? 'tall' : fill ? 'fill' : undefined;
}
