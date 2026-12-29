export type UserRole = 'super_admin' | 'discipleship_lead' | 'group_supervisor' | 'member';

export interface User {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  group_id: string | null;
  avatar_url?: string;
  bio?: string;
  is_minor?: number;
  points: number;
  streak_days: number;
  last_read_date?: string;
  last_bible_book?: string;
  last_bible_chapter?: number;
  simplified_mode?: number;
  font_scale?: number;
  recovery_code?: string;
  consent_show_results?: number;
  joined_at: string;
}

export interface Group {
  id: string;
  name: string;
  description: string;
  invite_code: string;
  allow_private_messages: number;
}

export interface BibleBookMeta {
  id: string;
  name: string;
  testament: 'old' | 'new';
  chapters: number;
  author: string;
  themes: string[];
  intro: string;
  references: string;
}

export interface ReadingPlan {
  id: string;
  group_id: string;
  season_id?: string;
  title: string;
  description: string;
  books_json: string;
  total_days: number;
  start_date: string;
  end_date: string;
  schedule_json: string;
  quiz_id?: string;
}

export type SyncState =
  | 'online'
  | 'offline'
  | 'syncing'
  | 'saved_local'
  | 'pending_sync'
  | 'sync_error';

export type NavTab = 'home' | 'bible' | 'discipleship' | 'community' | 'account';
