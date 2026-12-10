import type { Ym, Ymd } from './dates.js';

export type Mood = 'happy' | 'calm' | 'soso' | 'tired' | 'low';
export const MOOD_ORDER: Mood[] = ['happy', 'calm', 'soso', 'tired', 'low'];
export const MOOD_LABEL: Record<Mood, string> = {
  happy: '开心',
  calm: '平静',
  soso: '一般',
  tired: '疲惫',
  low: '低落',
};

export interface DiaryEntry {
  id: string;
  date: Ymd;
  mood: Mood;
  title: string;
  body: string;
  joys: string[]; // 三件小确幸
  tags: string[];
}

export type Tone = 'blue' | 'pink' | 'yellow' | 'lilac';

export interface StudyProject {
  id: string;
  name: string;
  tag: string;
  tone: Tone;
  done: number;
  total: number;
  unit: string; // 天 / 节 / 本
  note: string;
}

/** 每天固定的学习打卡项 */
export interface StudyItem {
  id: string;
  projectId: string;
  title: string;
  minutes: number;
  meta: string;
}

export interface StudyCheckin {
  id: string;
  date: Ymd;
  itemId: string;
  minutes: number;
}

export interface StudyNote {
  id: string;
  date: Ymd;
  projectId: string;
  text: string;
}

export type GoalCategory = '健康' | '学习' | '财务' | '生活';
export const GOAL_CATEGORIES: GoalCategory[] = ['健康', '学习', '财务', '生活'];

export interface Goal {
  id: string;
  month: Ym;
  category: GoalCategory;
  name: string;
  current: number;
  target: number;
  /** '%' 时按百分比显示，否则显示 current / target */
  unit?: '%' | '次' | '天' | '本' | '节' | '项';
  /** 数据来自财智（预算/储蓄） */
  linkedToWealth?: boolean;
}

export interface Habit {
  id: string;
  name: string;
}

export type TodoTag = '学习' | '日记' | '计划' | '财智';

export interface Todo {
  id: string;
  date: Ymd;
  text: string;
  tag: TodoTag;
  done: boolean;
}

export interface PlanEvent {
  id: string;
  date: Ymd;
  title: string;
  note: string;
}

export interface MonthReview {
  month: Ym;
  good: string;
  improve: string;
  next: string;
  keywords: string[];
}

export interface WorkbenchState {
  diary: DiaryEntry[];
  projects: StudyProject[];
  studyItems: StudyItem[];
  checkins: StudyCheckin[];
  studyNotes: StudyNote[];
  goals: Goal[];
  habits: Habit[];
  /** habitId → 完成的日期 */
  habitLogs: Record<string, Ymd[]>;
  todos: Todo[];
  events: PlanEvent[];
  reviews: MonthReview[];
  monthKeywords: Record<Ym, string>;
}
