import type { Ymd } from '../workbench/dates.js';

/** 子女教育模块（面向小学生，默认按三年级设计） */

export const SUBJECTS = ['语文', '数学', '英语', '其他'] as const;
export type Subject = (typeof SUBJECTS)[number];

export const TASK_GROUPS = ['学习', '生活', '运动'] as const;
export type TaskGroup = (typeof TASK_GROUPS)[number];

export interface ChildProfile {
  nickname: string;
  grade: string;
  /** 每天非学习屏幕时间上限（分钟） */
  screenLimit: number;
  /** 就寝时间，如 21:20 */
  bedtime: string;
}

/** 每日打卡项 */
export interface KidTask {
  /** 旧任务无起始日期，沿用原来的全时段统计。 */
  startDate?: Ymd;
  id: string;
  name: string;
  group: TaskGroup;
  /** 完成奖励的星星数 */
  stars: number;
  tip?: string;
}

/** 打卡记录；记下当时的星星数，改了打卡项也不影响已得星星 */
export interface TaskLog {
  id: string;
  date: Ymd;
  taskId: string;
  stars: number;
}

export interface Homework {
  id: string;
  date: Ymd;
  subject: Subject;
  content: string;
  /** 孩子完成 */
  done: boolean;
  /** 家长已检查 / 签字 */
  checked: boolean;
}

export interface Mistake {
  id: string;
  date: Ymd;
  subject: Subject;
  /** 题目或知识点 */
  content: string;
  /** 错因 */
  reason?: string;
  mastered: boolean;
}

export const BOOK_STATUS = ['想读', '在读', '读完'] as const;
export type BookStatus = (typeof BOOK_STATUS)[number];

export interface Book {
  id: string;
  title: string;
  author?: string;
  status: BookStatus;
  pagesRead?: number;
  totalPages?: number;
}

export interface ReadingLog {
  id: string;
  date: Ymd;
  bookId?: string;
  minutes: number;
}

export interface ScoreRecord {
  id: string;
  date: Ymd;
  subject: Subject;
  /** 如：第三单元测验、期中 */
  name: string;
  score: number;
  full: number;
}

export interface Reward {
  id: string;
  name: string;
  cost: number;
}

export interface Redemption {
  id: string;
  date: Ymd;
  name: string;
  cost: number;
}

export const NOTE_KINDS = ['成长', '老师沟通', '需关注'] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export interface KidNote {
  id: string;
  date: Ymd;
  kind: NoteKind;
  text: string;
}

export interface EduState {
  child: ChildProfile;
  tasks: KidTask[];
  /** 删除当天停止计入，保留此前的打卡分母及任务名称。 */
  archivedTasks?: (KidTask & { endDate: Ymd })[];
  taskLogs: TaskLog[];
  homework: Homework[];
  mistakes: Mistake[];
  books: Book[];
  readingLogs: ReadingLog[];
  scores: ScoreRecord[];
  rewards: Reward[];
  redemptions: Redemption[];
  /** 每天的屏幕时间（分钟） */
  screen: Record<Ymd, number>;
  notes: KidNote[];
}
