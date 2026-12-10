import { addDays, addMonths, daysInMonth, toYm, toYmd, weekOf, type Ymd } from './dates.js';
import type { DiaryEntry, Goal, Mood, StudyCheckin, WorkbenchState } from './types.js';

/**
 * 工作台演示数据。所有日期都相对 today 生成，任何一天打开都是"正在使用中"的样子。
 * 仅用于首次体验与测试，不含真实个人信息。
 */
export function createWorkbenchSeed(now: Date = new Date()): WorkbenchState {
  const today = toYmd(now);
  const month = toYm(now);
  const prevMonth = addMonths(month, -1);
  const d = (n: number) => addDays(today, n);
  const dayOf = (ym: string, n: number) => `${ym}-${String(Math.min(n, daysInMonth(ym))).padStart(2, '0')}`;

  const recent: DiaryEntry[] = [
    {
      id: 'dy-1', date: d(-1), mood: 'calm', title: '下雨天的图书馆',
      body: '下午下起了雨，干脆在图书馆窗边坐了一下午。\n把拖了很久的读书笔记整理完了，一页一页翻过去，心里一下子轻松很多。\n回家路上买了烤红薯，手一直是暖的。',
      joys: ['笔记终于整理完了', '窗外的雨声很好听', '热乎乎的烤红薯'], tags: ['学习', '独处'],
    },
    {
      id: 'dy-2', date: d(-2), mood: 'happy', title: '和妈妈视频了一小时',
      body: '妈妈说家里的腊梅开了，镜头里黄澄澄的一片。\n约好下次回家陪她去拍照。今天的晚饭也很好吃。',
      joys: ['腊梅开了', '妈妈的笑声', '番茄牛腩炖得刚刚好'], tags: ['家人', '小确幸'],
    },
    {
      id: 'dy-3', date: d(-4), mood: 'tired', title: '有点累，但完成了',
      body: '月中的项目终于交了。\n奖励自己一杯热可可，早点睡觉，明天再好好休息。',
      joys: ['项目交付了', '热可可', '准时上床'], tags: ['工作'],
    },
    {
      id: 'dy-4', date: d(-5), mood: 'soso', title: '整理房间的周末',
      body: '把衣柜重新整理了一遍，清出了两大袋不穿的衣服。\n房间变空了，心情也跟着清爽一点。',
      joys: ['衣柜清爽了', '阳光很好', '找到一张旧照片'], tags: ['生活'],
    },
    {
      id: 'dy-5', date: d(-6), mood: 'calm', title: '平平淡淡的一天',
      body: '按部就班的一天，没什么特别的事。\n睡前读了二十页书，感觉还不错。',
      joys: ['准时下班', '读完一章', '一杯好喝的奶茶'], tags: ['日常'],
    },
  ];

  // 上个月：每天一条心情记录（跳过 4 天），用于月度总结
  const moodSeq: Mood[] = 'cHcScCtcHcHScCHtcHScLHcTHcSHcL'.split('').map((ch) =>
    ch === 'H' ? 'happy' : ch === 'c' || ch === 'C' ? 'calm' : ch === 'S' ? 'soso' : ch === 't' || ch === 'T' ? 'tired' : 'low'
  );
  const skip = new Set([3, 11, 19, 27]);
  const prevTitles = ['认真生活的一天', '早起跑了一圈', '读书笔记', '和朋友吃饭', '加班到很晚', '周末去了公园'];
  const prevEntries: DiaryEntry[] = [];
  for (let day = 1; day <= daysInMonth(prevMonth); day++) {
    if (skip.has(day)) continue;
    const mood = moodSeq[(day - 1) % moodSeq.length] ?? 'calm';
    if (day % 5 === 2) continue; // 只有部分天写成正文日记，其余只记心情
    prevEntries.push({
      id: `dy-p${day}`, date: dayOf(prevMonth, day), mood, title: prevTitles[day % prevTitles.length] ?? '日常',
      body: '今天的记录。', joys: [], tags: ['日常'],
    });
  }

  const studyItems = [
    { id: 'si-en', projectId: 'sp-en', title: '英语听力', minutes: 30, meta: '30 分钟 · 英语 B2 计划' },
    { id: 'si-read', projectId: 'sp-read', title: '阅读 20 页', minutes: 25, meta: '睡前阅读 · 已读到第 142 页' },
    { id: 'si-fin', projectId: 'sp-fin', title: '理财网课 第 3 节', minutes: 25, meta: '个人理财入门 · 约 25 分钟' },
  ];

  // 近 40 天打卡：今天只完成了英语；往前连续 11 天都有打卡，第 12 天前断过一次
  const checkins: StudyCheckin[] = [];
  for (let back = 0; back < 40; back++) {
    const date = d(-back);
    if (back === 12 || back === 20 || back === 21) continue;
    const pattern = back === 0 ? ['si-en'] : back % 3 === 0 ? ['si-en', 'si-read', 'si-fin'] : back % 3 === 1 ? ['si-en', 'si-read'] : ['si-en'];
    for (const itemId of pattern) {
      const item = studyItems.find((s) => s.id === itemId)!;
      checkins.push({ id: `ck-${back}-${itemId}`, date, itemId, minutes: item.minutes + ((back * 7) % 15) });
    }
  }

  const goal = (id: string, m: string, category: Goal['category'], name: string, current: number, target: number, extra: Partial<Goal> = {}): Goal =>
    ({ id, month: m, category, name, current, target, ...extra });

  const goals: Goal[] = [
    goal('g-1', month, '健康', '每周运动 3 次', 7, 12, { unit: '次' }),
    goal('g-2', month, '健康', '23:30 前睡觉', 6, 10, { unit: '天' }),
    goal('g-3', month, '学习', '读完 2 本书', 1, 2, { unit: '本' }),
    goal('g-4', month, '学习', '英语打卡不断', 10, 10, { unit: '天' }),
    goal('g-5', month, '学习', '理财课学完 6 节', 4, 6, { unit: '节' }),
    goal('g-6', month, '财务', '存下月收入的 20%', 50, 100, { unit: '%', linkedToWealth: true }),
    goal('g-7', month, '财务', '外卖控制在 8 次内', 5, 8, { unit: '次' }),
    goal('g-8', month, '生活', '每周给家人打电话', 2, 4, { unit: '次' }),
    goal('g-9', month, '生活', '整理冬季衣柜', 0, 1, { unit: '项' }),
    goal('g-10', month, '生活', '看一场电影', 1, 1, { unit: '项' }),
    goal('pg-1', prevMonth, '健康', '每周运动 2 次', 8, 8, { unit: '次' }),
    goal('pg-2', prevMonth, '学习', '读完 1 本书', 1, 1, { unit: '本' }),
    goal('pg-3', prevMonth, '学习', '英语打卡 20 天', 24, 20, { unit: '天' }),
    goal('pg-4', prevMonth, '财务', '存下月收入的 15%', 100, 100, { unit: '%', linkedToWealth: true }),
    goal('pg-5', prevMonth, '生活', '给家人打 4 次电话', 4, 4, { unit: '次' }),
    goal('pg-6', prevMonth, '生活', '整理照片', 1, 1, { unit: '项' }),
    goal('pg-7', prevMonth, '财务', '外卖控制在 10 次内', 8, 10, { unit: '次' }),
    goal('pg-8', prevMonth, '健康', '23:30 前睡觉 20 天', 14, 20, { unit: '天' }),
    goal('pg-9', prevMonth, '学习', '理财课学完 4 节', 2, 4, { unit: '节' }),
    goal('pg-10', prevMonth, '生活', '周末去一次郊外', 0, 1, { unit: '项' }),
  ];

  const week = weekOf(today).filter((x) => x <= today);
  const pick = (mask: number[]) => week.filter((_, i) => mask[i]);

  return {
    diary: [...recent, ...prevEntries],
    projects: [
      { id: 'sp-en', name: '英语 B2 计划', tag: '语言', tone: 'blue', done: 32, total: 50, unit: '天', note: '预计下月底完成' },
      { id: 'sp-fin', name: '个人理财入门', tag: '理财', tone: 'pink', done: 4, total: 10, unit: '节', note: '每周 2 节' },
      { id: 'sp-read', name: '今年读 12 本书', tag: '阅读', tone: 'yellow', done: 10, total: 12, unit: '本', note: '还差 2 本' },
    ],
    studyItems,
    checkins,
    studyNotes: [
      { id: 'sn-1', date: d(-1), projectId: 'sp-fin', text: '应急金最好留 3–6 个月的固定支出，放在随时能取的地方。' },
      { id: 'sn-2', date: d(-2), projectId: 'sp-en', text: '今天的听力材料讲的是城市里的小花园，记了 12 个新词。' },
      { id: 'sn-3', date: d(-4), projectId: 'sp-read', text: '读到一句很喜欢的话：慢慢来，比较快。' },
    ],
    goals,
    habits: [
      { id: 'hb-sleep', name: '早睡' },
      { id: 'hb-water', name: '喝水 8 杯' },
      { id: 'hb-takeout', name: '不点外卖' },
    ],
    habitLogs: {
      'hb-sleep': pick([1, 1, 0, 1, 0, 0, 0]),
      'hb-water': pick([1, 1, 1, 0, 0, 0, 0]),
      'hb-takeout': pick([0, 1, 1, 1, 0, 0, 0]),
    },
    todos: [
      { id: 'td-1', date: today, text: '英语听力 30 分钟', tag: '学习', done: true },
      { id: 'td-2', date: today, text: '整理本周照片', tag: '计划', done: true },
      { id: 'td-3', date: today, text: '晚间散步 20 分钟', tag: '计划', done: true },
      { id: 'td-4', date: today, text: '写今天的日记', tag: '日记', done: false },
      { id: 'td-5', date: today, text: '确认本月信用卡还款', tag: '财智', done: false },
    ],
    events: [
      { id: 'ev-1', date: dayOf(month, 1), title: '制定本月计划', note: '月度计划' },
      { id: 'ev-2', date: dayOf(month, 15), title: '整理冬季衣柜', note: '月度计划' },
      { id: 'ev-3', date: dayOf(month, 20), title: '年度体检', note: '上午 8:30 · 空腹' },
      { id: 'ev-4', date: dayOf(month, 24), title: '和朋友聚餐', note: '生活' },
      { id: 'ev-5', date: dayOf(month, 31), title: '写月度总结', note: '月度总结' },
    ],
    reviews: [
      {
        month: prevMonth,
        good: '坚持了 24 天学习打卡\n每周都和家人通了电话\n外卖比计划少了 2 次',
        improve: '有 9 天超过 0:30 才睡\n理财课落下了 2 节\n周末总想着休息，没出门',
        next: '把睡眠调回 23:30\n读完第二本书\n给自己留一个完整的休息周末',
        keywords: ['早睡', '少点外卖', '读完第二本书'],
      },
    ],
    monthKeywords: { [month]: '稳住节奏，好好睡觉' },
  };
}

/** 空白工作台：用户清空演示数据、开始自己使用时的初始状态 */
export function createEmptyWorkbench(): WorkbenchState {
  return {
    diary: [],
    projects: [],
    studyItems: [],
    checkins: [],
    studyNotes: [],
    goals: [],
    habits: [],
    habitLogs: {},
    todos: [],
    events: [],
    reviews: [],
    monthKeywords: {},
  };
}
