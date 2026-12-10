import { useEffect, useRef, useState } from 'react';
import css from './Mascot.module.css';

/** 戳一下旗旗，她会说的话 */
const CHEERS = [
  '冲鸭！今天也要元气满满',
  '旗开得胜，就在今天！',
  '立好的 flag，一个一个拿下～',
  '喝水了吗？喝一口再继续',
  '已经很棒啦，再坚持一下下',
  '累了就歇会儿，不着急',
  '今天的小目标，拿下！',
  '好耶！又是闪闪发光的一天',
];

/** 手账风的吉祥物：右下角探头、挥着小红旗的旗旗。点一下会说一句打气的话。 */
export function Mascot() {
  const [say, setSay] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const cheer = () => {
    setSay((prev) => {
      const rest = CHEERS.filter((c) => c !== prev);
      return rest[Math.floor(Math.random() * rest.length)]!;
    });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSay(null), 3200);
  };

  return (
    <div className={css.wrap}>
      <div className={css.bubble} role="status" data-show={say ? '' : undefined}>{say}</div>
      <button type="button" className={css.girl} onClick={cheer} aria-label="旗旗：点一下给你打气" title="戳戳旗旗">
        <svg viewBox="0 0 126 100" aria-hidden="true" focusable="false">
          <g stroke="#5A4A4E" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            {/* 双马尾 */}
            <path d="M30 54 C10 50 4 74 15 90 C22 84 27 74 32 64Z" fill="#7A5248" />
            <path d="M78 54 C98 50 104 74 93 90 C86 84 81 74 76 64Z" fill="#7A5248" />
            {/* 头发和脸 */}
            <ellipse cx="54" cy="64" rx="31" ry="30" fill="#7A5248" />
            <ellipse cx="54" cy="72" rx="25.5" ry="23" fill="#FFEDE2" />
            <path d="M27 68 C27 44 81 44 81 68 C75 59 68 56 61 62 C57 54 45 54 41 62 C36 57 30 60 27 68Z" fill="#7A5248" />
            {/* 红蝴蝶结 */}
            <g fill="#E4574D">
              <path d="M29 53 L20 47 L21 59Z M29 53 L37 46 L38 58Z" />
              <circle cx="29" cy="53" r="2.6" />
              <path d="M79 53 L70 46 L71 58Z M79 53 L88 47 L87 59Z" />
              <circle cx="79" cy="53" r="2.6" />
            </g>
          </g>
          {/* 五官：一只眼睁着，一只眼笑成弯 */}
          <ellipse cx="44" cy="75" rx="2.7" ry="3.5" fill="#5A4A4E" />
          <circle cx="45" cy="73.6" r="1" fill="#fff" />
          <path d="M60 76 q4 -5 8 0" fill="none" stroke="#5A4A4E" strokeWidth="1.9" strokeLinecap="round" />
          <ellipse cx="37" cy="82" rx="4.6" ry="2.6" fill="#F7A8B4" opacity=".85" />
          <ellipse cx="72" cy="82" rx="4.6" ry="2.6" fill="#F7A8B4" opacity=".85" />
          <path d="M50 83 q4.5 6.5 9 0Z" fill="#E4574D" stroke="#5A4A4E" strokeWidth="1.4" strokeLinejoin="round" />
          {/* 举着小红旗的手 */}
          <g className={css.flag} stroke="#5A4A4E" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M88 101 L93 88 L103 91 L102 101Z" fill="#F9CFD8" />
            <path d="M98 86 L104 44" fill="none" strokeWidth="2.2" />
            <path d="M104 46 C110 42 114 50 122 46 L120 60 C113 64 109 56 102.2 59.5Z" fill="#E4574D" />
            <circle cx="104.2" cy="43" r="2.4" fill="#F6C453" />
            <circle cx="98" cy="85" r="5" fill="#FFEDE2" />
          </g>
        </svg>
      </button>
    </div>
  );
}
