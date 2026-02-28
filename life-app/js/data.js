/**
 * data.js — Local storage layer for Intentional app.
 *
 * Schema
 * ──────
 * Key: "intentional_data"
 * Value: JSON of shape:
 * {
 *   version: 1,
 *   habitLogs: {                   // keyed by "YYYY-MM-DD"
 *     "2025-10-01": {
 *       consistency: true,
 *       family_priority: false,
 *       work_focus: true,
 *       wife_checkin: true,
 *       said_no: false,
 *       stood_ground: true
 *     },
 *     ...
 *   },
 *   checkins: [                    // all wife check-in entries
 *     { id, date, method, notes },
 *     ...
 *   ],
 *   journal: [                     // boundaries journal entries
 *     { id, date, type, desc, feeling },
 *     ...
 *   ],
 *   lastSynced: ISO timestamp | null
 * }
 */

const STORAGE_KEY = 'intentional_data';

const HABITS = [
  {
    id: 'consistency',
    name: 'Daily Consistency',
    desc: 'Complete your planned actions for the day',
    icon: '🎯',
  },
  {
    id: 'family_priority',
    name: 'Family Priority',
    desc: 'Make your family a conscious priority today',
    icon: '❤️',
  },
  {
    id: 'work_focus',
    name: 'Work Focus',
    desc: 'Maintained deep focus blocks without distraction',
    icon: '💼',
  },
  {
    id: 'wife_checkin',
    name: 'Wife Check-in',
    desc: 'Consciously reached out to your wife today',
    icon: '💬',
  },
  {
    id: 'said_no',
    name: 'Said No',
    desc: 'Declined something you didn\'t want to do',
    icon: '🛑',
  },
  {
    id: 'stood_ground',
    name: 'Stood My Ground',
    desc: 'Didn\'t just go along to keep the peace',
    icon: '💪',
  },
];

const DB = {
  // ── internal helpers ─────────────────────────────────────────────

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore parse errors */ }
    return {
      version: 1,
      habitLogs: {},
      checkins: [],
      journal: [],
      lastSynced: null,
    };
  },

  _save(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.warn('Storage save failed', e);
    }
  },

  _today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  _uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  },

  // ── Habit Logs ────────────────────────────────────────────────────

  /** Returns today's habit completion map (habitId -> bool) */
  getTodayHabits() {
    const data = this._load();
    return data.habitLogs[this._today()] || {};
  },

  /** Returns habitLogs map for a given ISO date string */
  getHabitsForDate(dateStr) {
    const data = this._load();
    return data.habitLogs[dateStr] || {};
  },

  /** Toggle a habit's completion for today. Returns new value. */
  toggleHabit(habitId) {
    const data = this._load();
    const today = this._today();
    if (!data.habitLogs[today]) data.habitLogs[today] = {};
    const current = data.habitLogs[today][habitId] || false;
    data.habitLogs[today][habitId] = !current;
    this._save(data);
    return !current;
  },

  /** Mark a habit as completed for today (used by quick actions) */
  markHabitDone(habitId) {
    const data = this._load();
    const today = this._today();
    if (!data.habitLogs[today]) data.habitLogs[today] = {};
    data.habitLogs[today][habitId] = true;
    this._save(data);
  },

  /** Returns the current consecutive day streak for a habit */
  getStreak(habitId) {
    const data = this._load();
    let streak = 0;
    const d = new Date();
    // Start from yesterday (don't require today to count streak)
    d.setDate(d.getDate() - 1);
    while (streak < 365) {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (data.habitLogs[key] && data.habitLogs[key][habitId]) {
        streak++;
        d.setDate(d.getDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  },

  /**
   * Returns how many days in the last N days each habit was completed.
   * Result: { habitId: completedDays, ... }
   */
  getHabitStats(days = 30) {
    const data = this._load();
    const stats = {};
    HABITS.forEach(h => { stats[h.id] = 0; });

    const d = new Date();
    for (let i = 0; i < days; i++) {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const log = data.habitLogs[key] || {};
      HABITS.forEach(h => {
        if (log[h.id]) stats[h.id]++;
      });
      d.setDate(d.getDate() - 1);
    }
    return stats;
  },

  /** Returns total "perfect days" (all habits done) in last N days */
  getPerfectDays(days = 30) {
    const data = this._load();
    let count = 0;
    const d = new Date();
    for (let i = 0; i < days; i++) {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const log = data.habitLogs[key] || {};
      const allDone = HABITS.every(h => log[h.id]);
      if (allDone) count++;
      d.setDate(d.getDate() - 1);
    }
    return count;
  },

  /** Overall streak: consecutive days where ALL habits were completed */
  getOverallStreak() {
    const data = this._load();
    let streak = 0;
    const d = new Date();
    d.setDate(d.getDate() - 1);
    while (streak < 365) {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const log = data.habitLogs[key] || {};
      const allDone = HABITS.every(h => log[h.id]);
      if (allDone) {
        streak++;
        d.setDate(d.getDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  },

  // ── Check-ins ─────────────────────────────────────────────────────

  /** Returns all check-ins, most recent first */
  getCheckins() {
    const data = this._load();
    return [...data.checkins].sort((a, b) => b.date.localeCompare(a.date));
  },

  /** Returns check-ins for today only */
  getTodayCheckins() {
    const data = this._load();
    const today = this._today();
    return data.checkins.filter(c => c.date.startsWith(today));
  },

  /** Adds a new check-in. Returns the created entry. */
  addCheckin(method, notes) {
    const data = this._load();
    const entry = {
      id: this._uid(),
      date: new Date().toISOString(),
      method,
      notes: notes || '',
    };
    data.checkins.push(entry);
    // Also mark the wife_checkin habit as done
    const today = this._today();
    if (!data.habitLogs[today]) data.habitLogs[today] = {};
    data.habitLogs[today].wife_checkin = true;
    this._save(data);
    return entry;
  },

  // ── Journal ───────────────────────────────────────────────────────

  /** Returns all journal entries, most recent first */
  getJournal(type = null) {
    const data = this._load();
    let entries = [...data.journal].sort((a, b) => b.date.localeCompare(a.date));
    if (type) entries = entries.filter(e => e.type === type);
    return entries;
  },

  /** Adds a journal entry. type: 'no' | 'ground' */
  addJournalEntry(type, desc, feeling) {
    const data = this._load();
    const entry = {
      id: this._uid(),
      date: new Date().toISOString(),
      type,
      desc,
      feeling: feeling || '',
    };
    data.journal.push(entry);
    // Mark relevant habit
    const today = this._today();
    if (!data.habitLogs[today]) data.habitLogs[today] = {};
    if (type === 'no')     data.habitLogs[today].said_no      = true;
    if (type === 'ground') data.habitLogs[today].stood_ground = true;
    this._save(data);
    return entry;
  },

  // ── Full data export / import (for sync) ─────────────────────────

  export() {
    return this._load();
  },

  import(remoteData) {
    // Merge strategy: union habit logs, concat unique checkins/journal
    const local = this._load();

    // Merge habit logs (remote wins on conflict)
    const mergedLogs = Object.assign({}, local.habitLogs, remoteData.habitLogs || {});

    // Merge checkins by id
    const ciMap = {};
    [...(local.checkins || []), ...(remoteData.checkins || [])].forEach(c => { ciMap[c.id] = c; });

    // Merge journal by id
    const jMap = {};
    [...(local.journal || []), ...(remoteData.journal || [])].forEach(j => { jMap[j.id] = j; });

    const merged = {
      version: 1,
      habitLogs: mergedLogs,
      checkins: Object.values(ciMap),
      journal: Object.values(jMap),
      lastSynced: new Date().toISOString(),
    };
    this._save(merged);
    return merged;
  },

  setLastSynced(ts) {
    const data = this._load();
    data.lastSynced = ts;
    this._save(data);
  },
};
