import { addDays, toYmd, type Ymd } from '../workbench/dates.js';
import type { EduState, KidTask, Reward } from './types.js';

/** 推荐的三年级每日打卡项（新建空白数据时也会带上，方便直接开始） */
export const SUGGESTED_TASKS: KidTask[] = [
  { id: 'kt-hw', name: '独立完成当天作业', group: '学习', stars: 3, tip: '先自己做、自己检查，再给家长看' },
  { id: 'kt-read', name: '课外阅读 20 分钟', group: '学习', stars: 2, tip: '读完说一说讲了什么' },
  { id: 'kt-math', name: '口算练习 10 分钟', group: '学习', stars: 1, tip: '每天一张口算卡，计时更有趣' },
  { id: 'kt-en', name: '英语听读 15 分钟', group: '学习', stars: 1, tip: '跟读课文或听英文绘本' },
  { id: 'kt-write', name: '练字一页', group: '学习', stars: 1, tip: '三年级开始写钢笔字，重在姿势和工整' },
  { id: 'kt-bag', name: '自己整理书包和文具', group: '生活', stars: 1, tip: '对照课表收拾，第二天不丢三落四' },
  { id: 'kt-chore', name: '做一件家务', group: '生活', stars: 1, tip: '如摆碗筷、倒垃圾、叠衣服' },
  { id: 'kt-sleep', name: '21:20 前上床睡觉', group: '生活', stars: 1, tip: '小学生每天要睡够 10 小时' },
  { id: 'kt-sport', name: '户外运动 30 分钟', group: '运动', stars: 2, tip: '跳绳、跑步、骑车、球类都可以' },
];

export const SUGGESTED_REWARDS: Reward[] = [
  { id: 'rw-tv', name: '周末多看一集动画片', cost: 15 },
  { id: 'rw-game', name: '和爸爸妈妈玩一局桌游', cost: 20 },
  { id: 'rw-dinner', name: '周末晚餐由我点菜', cost: 30 },
  { id: 'rw-book', name: '买一本自己挑的书', cost: 50 },
  { id: 'rw-park', name: '周末去游乐场玩半天', cost: 80 },
];

/** 统编版语文三年级「快乐读书吧」及常见推荐课外书 */
export const RECOMMENDED_BOOKS: { title: string; author: string; why: string }[] = [
  { title: '格林童话', author: '格林兄弟', why: '三年级上册「快乐读书吧」' },
  { title: '安徒生童话', author: '安徒生', why: '三年级上册「快乐读书吧」' },
  { title: '稻草人', author: '叶圣陶', why: '三年级上册「快乐读书吧」' },
  { title: '中国古代寓言', author: '', why: '三年级下册「快乐读书吧」' },
  { title: '伊索寓言', author: '伊索', why: '三年级下册「快乐读书吧」' },
  { title: '克雷洛夫寓言', author: '克雷洛夫', why: '三年级下册「快乐读书吧」' },
  { title: '夏洛的网', author: 'E.B.怀特', why: '关于友谊和生命，适合亲子共读' },
  { title: '昆虫记（少儿版）', author: '法布尔', why: '激发观察和科学兴趣' },
  { title: '小巴掌童话', author: '张秋生', why: '短小优美，适合积累好词好句' },
];

export function createEmptyEducation(): EduState {
  return {
    child: { nickname: '孩子', grade: '三年级', screenLimit: 30, bedtime: '21:20' },
    tasks: SUGGESTED_TASKS.map((t) => ({ ...t })),
    taskLogs: [],
    homework: [],
    mistakes: [],
    books: [],
    readingLogs: [],
    scores: [],
    rewards: SUGGESTED_REWARDS.map((r) => ({ ...r })),
    redemptions: [],
    screen: {},
    notes: [],
  };
}

/** 演示数据：按打开当天的日期生成最近三周的记录 */
export function createEducationSeed(now = new Date()): EduState {
  const t = toYmd(now);
  const d = (n: number): Ymd => addDays(t, n);
  const s = createEmptyEducation();
  s.child.nickname = '小宝';

  // 打卡：过去 20 天，大部分天数完成大部分项目（按日期决定，结果稳定）
  let k = 0;
  for (let i = -20; i <= 0; i++) {
    s.tasks.forEach((task, j) => {
      const skip = i === 0 ? j >= 4 : (i * 7 + j * 3) % 11 === 0 || (i === -9 && j > 2);
      if (!skip) s.taskLogs.push({ id: `kl-${k++}`, date: d(i), taskId: task.id, stars: task.stars });
    });
  }

  s.homework = [
    { id: 'hw-1', date: t, subject: '语文', content: '抄写第 12 课生字，每个 3 遍', done: true, checked: false },
    { id: 'hw-2', date: t, subject: '数学', content: '练习册第 34–35 页', done: false, checked: false },
    { id: 'hw-3', date: t, subject: '英语', content: '跟读 Unit 5 课文 3 遍', done: false, checked: false },
    { id: 'hw-4', date: d(-1), subject: '语文', content: '小练笔：我的课余生活', done: true, checked: true },
    { id: 'hw-5', date: d(-1), subject: '数学', content: '口算卡 2 张', done: true, checked: true },
  ];

  s.mistakes = [
    { id: 'ms-1', date: d(-2), subject: '数学', content: '208 × 4 中间的 0 漏乘', reason: '粗心，没检查', mastered: false },
    { id: 'ms-2', date: d(-5), subject: '语文', content: '「辨」和「辩」写混', reason: '形近字没分清', mastered: true },
    { id: 'ms-3', date: d(-6), subject: '数学', content: '长方形周长算成了面积', reason: '概念混淆', mastered: false },
  ];

  s.books = [
    { id: 'bk-1', title: '稻草人', author: '叶圣陶', status: '在读', pagesRead: 86, totalPages: 160 },
    { id: 'bk-2', title: '格林童话', author: '格林兄弟', status: '读完', pagesRead: 220, totalPages: 220 },
    { id: 'bk-3', title: '夏洛的网', author: 'E.B.怀特', status: '想读' },
  ];
  s.readingLogs = Array.from({ length: 14 }, (_, i) => i - 13)
    .filter((i) => i !== -4 && i !== -10)
    .map((i, n) => ({ id: `rl-${n}`, date: d(i), bookId: i > -6 ? 'bk-1' : 'bk-2', minutes: [20, 25, 15, 30, 20][n % 5]! }));

  s.scores = [
    { id: 'sc-1', date: d(-40), subject: '语文', name: '第一单元', score: 88, full: 100 },
    { id: 'sc-2', date: d(-38), subject: '数学', name: '第一单元', score: 92, full: 100 },
    { id: 'sc-3', date: d(-36), subject: '英语', name: 'Unit 1-2', score: 95, full: 100 },
    { id: 'sc-4', date: d(-22), subject: '语文', name: '第二单元', score: 85, full: 100 },
    { id: 'sc-5', date: d(-20), subject: '数学', name: '第二单元', score: 86, full: 100 },
    { id: 'sc-6', date: d(-8), subject: '语文', name: '第三单元', score: 91, full: 100 },
    { id: 'sc-7', date: d(-7), subject: '数学', name: '第三单元', score: 94, full: 100 },
    { id: 'sc-8', date: d(-6), subject: '英语', name: 'Unit 3-4', score: 97, full: 100 },
  ];

  s.redemptions = [
    { id: 'rd-1', date: d(-2), name: '和爸爸妈妈玩一局桌游', cost: 20 },
    { id: 'rd-2', date: d(-6), name: '周末晚餐由我点菜', cost: 30 },
    { id: 'rd-3', date: d(-9), name: '周末去游乐场玩半天', cost: 80 },
    { id: 'rd-4', date: d(-13), name: '周末多看一集动画片', cost: 15 },
    { id: 'rd-5', date: d(-16), name: '买一本自己挑的书', cost: 50 },
  ];

  for (let i = -13; i <= 0; i++) s.screen[d(i)] = [20, 30, 45, 15, 30, 60, 25][(i + 14) % 7]!;

  s.notes = [
    { id: 'kn-1', date: d(-1), kind: '成长', text: '第一次自己把错题改完再拿给我看，表扬了「检查得很仔细」。' },
    { id: 'kn-2', date: d(-3), kind: '老师沟通', text: '班主任说上课发言积极，但写字速度偏慢，建议每天练字。' },
    { id: 'kn-3', date: d(-6), kind: '需关注', text: '数学计算题粗心较多，进位和中间有 0 的乘法容易错。' },
  ];
  return s;
}
