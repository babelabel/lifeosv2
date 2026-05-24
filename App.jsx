import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Home, Calendar, BookOpen, Dumbbell, Users, User,
  Plus, Check, Flame, Trophy, Brain, Heart, Zap, Play, Pause,
  Settings, X, ChevronLeft, ChevronRight, Moon, Sun, Target,
  Clock, Edit2, Trash2, Award, TrendingUp, Sparkles, RotateCcw,
  Coffee, ArrowRight, Bot, Send, Loader2, Mountain, Footprints,
  Crown, CircleDot
} from 'lucide-react';

// ============================================================
// FONTS — Injected once at mount. Display: Instrument Serif (italic),
// Mono: JetBrains Mono for XP numbers. Body uses system stack.
// ============================================================
const useGoogleFonts = () => {
  useEffect(() => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500;600&display=swap';
    document.head.appendChild(link);
    return () => { try { document.head.removeChild(link); } catch {} };
  }, []);
};

const serif = { fontFamily: "'Instrument Serif', Georgia, serif", fontStyle: 'italic' };
const mono = { fontFamily: "'JetBrains Mono', ui-monospace, monospace" };

// ============================================================
// UTILITIES
// ============================================================
const uid = () => Math.random().toString(36).slice(2, 10);
const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = (iso) => {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
};
const isSameDay = (a, b) => a?.slice(0, 10) === b?.slice(0, 10);
const daysBetween = (a, b) => {
  const ms = new Date(b).setHours(0,0,0,0) - new Date(a).setHours(0,0,0,0);
  return Math.round(ms / 86400000);
};

// XP curve: level n needs n*n*50 total XP.
// Level 1 = 50, Level 5 = 1250, Level 10 = 5000.
const levelFromXP = (xp) => Math.floor(Math.sqrt(Math.max(0, xp) / 50));
const xpForLevel = (lvl) => lvl * lvl * 50;
const progressInLevel = (xp) => {
  const level = levelFromXP(xp);
  const curr = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return {
    level,
    inLevel: xp - curr,
    needed: next - curr,
    percent: Math.min(100, ((xp - curr) / (next - curr)) * 100)
  };
};

// Stat configuration — colors used in stat bars and accents.
const STATS = {
  fitness:      { label: 'Fitness',      icon: Dumbbell, color: 'emerald', hex: '#10b981' },
  intelligence: { label: 'Intelligence', icon: Brain,    color: 'sky',     hex: '#0ea5e9' },
  discipline:   { label: 'Discipline',   icon: Target,   color: 'amber',   hex: '#f59e0b' },
  social:       { label: 'Social',       icon: Heart,    color: 'rose',    hex: '#f43f5e' }
};

// XP rewards per action.
const XP_REWARDS = {
  task: 10,
  workout: 50,
  studyPomodoro: 30, // per completed 25-min pomodoro
  studySession: 25,  // for manually logged sessions
  friendNote: 15,
  streakDay: 5       // bonus per consecutive day
};

const CATEGORY_COLORS = {
  school:   '#0ea5e9',
  personal: '#a855f7',
  workout:  '#10b981',
  study:    '#f59e0b',
  social:   '#f43f5e'
};

// ============================================================
// AURA SYSTEM — A single headline score (like the Aura app) plus
// rank tiers. Aura grows from XP across all stats + active streaks.
// ============================================================
const RANKS = [
  { min: 0,      name: 'Wanderer',   color: '#71717a', desc: 'Just getting started.' },
  { min: 500,    name: 'Apprentice', color: '#10b981', desc: 'The habit is forming.' },
  { min: 1500,   name: 'Skilled',    color: '#0ea5e9', desc: 'Showing up consistently.' },
  { min: 4000,   name: 'Adept',      color: '#a855f7', desc: 'Discipline is taking root.' },
  { min: 10000,  name: 'Expert',     color: '#f59e0b', desc: 'Operating at a high level.' },
  { min: 25000,  name: 'Master',     color: '#f43f5e', desc: 'Rare air.' },
  { min: 60000,  name: 'Legend',     color: '#fbbf24', desc: 'A force.' }
];

const getAuraScore = (data) => {
  const xpSum = Object.values(data.stats).reduce((s, st) => s + st.xp, 0);
  const streakBonus = Object.values(data.streaks).reduce((s, st) => s + st.current * 10, 0);
  return xpSum + streakBonus;
};

const getRank = (aura) => {
  for (let i = RANKS.length - 1; i >= 0; i--) if (aura >= RANKS[i].min) return RANKS[i];
  return RANKS[0];
};

const getNextRank = (aura) => {
  const i = RANKS.findIndex(r => aura < r.min);
  return i === -1 ? null : RANKS[i];
};

// ============================================================
// DAILY QUESTS — 3 quests per day, deterministic from date so they
// stay stable. Completing them is computed from existing data.
// ============================================================
const ALL_QUESTS = [
  { id: 'q_task3',    label: 'Complete 3 tasks',          goal: 3,  type: 'task',     reward: 30 },
  { id: 'q_task5',    label: 'Complete 5 tasks',          goal: 5,  type: 'task',     reward: 50 },
  { id: 'q_workout',  label: 'Log a workout',             goal: 1,  type: 'workout',  reward: 40 },
  { id: 'q_climb',    label: 'Do a climbing session',     goal: 1,  type: 'workout-climbing', reward: 60 },
  { id: 'q_run',      label: 'Go for a run',              goal: 1,  type: 'workout-running',  reward: 50 },
  { id: 'q_study30',  label: 'Study for 30 minutes',      goal: 30, type: 'studyMin', reward: 40 },
  { id: 'q_study60',  label: 'Study for 60 minutes',      goal: 60, type: 'studyMin', reward: 70 },
  { id: 'q_focus',    label: 'Complete a focus session',  goal: 1,  type: 'focus',    reward: 35 },
  { id: 'q_focus2',   label: 'Complete 2 focus sessions', goal: 2,  type: 'focus',    reward: 65 }
];

const getTodayQuests = (date = today()) => {
  // Hash-based shuffle keyed on the date so quests stay stable for the day.
  const seed = date.split('-').reduce((a, b) => a + parseInt(b, 10), 0);
  const scored = ALL_QUESTS.map(q => {
    const h = (q.id + seed).split('').reduce((s, c) => s + c.charCodeAt(0), 0);
    return { q, h };
  }).sort((a, b) => a.h - b.h);
  return scored.slice(0, 3).map(x => x.q);
};

const evaluateQuest = (quest, data) => {
  const t = today();
  let progress = 0;
  switch (quest.type) {
    case 'task':
      progress = data.tasks.filter(x => x.completed && x.completedAt?.slice(0,10) === t).length;
      break;
    case 'workout':
      progress = data.workouts.filter(x => x.date === t && x.completed).length;
      break;
    case 'workout-climbing':
      progress = data.workouts.filter(x => x.date === t && x.completed && x.type === 'Climbing').length;
      break;
    case 'workout-running':
      progress = data.workouts.filter(x => x.date === t && x.completed && x.type === 'Running').length;
      break;
    case 'studyMin':
      progress = data.studyLog.filter(x => x.date === t).reduce((s, l) => s + l.minutes, 0);
      break;
    case 'focus':
      progress = data.focusLog.filter(x => x.date === t && x.type === 'work').length;
      break;
  }
  return { progress: Math.min(progress, quest.goal), done: progress >= quest.goal };
};

// ============================================================
// ACTION EXECUTOR — Used by the AI agent to mutate app data.
// Returns a human-readable label for confirmation in chat.
// ============================================================
function executeAction(action, ctx) {
  const { data, update, awardXP, bumpStreak } = ctx;
  const { type, data: d = {} } = action;
  try {
    switch (type) {
      case 'add_task': {
        const date = d.date || today();
        update('tasks', ts => [...ts, { id: uid(), title: d.title, completed: false, date }]);
        return `Added task: ${d.title}${date !== today() ? ` (${fmtDate(date)})` : ''}`;
      }
      case 'add_event': {
        update('events', es => [...es, {
          id: uid(), title: d.title, date: d.date, time: d.time || '',
          category: d.category || 'personal', notes: d.notes || ''
        }]);
        return `Added event: ${d.title}${d.time ? ` @ ${d.time}` : ''} on ${fmtDate(d.date)}`;
      }
      case 'add_subject': {
        const palette = ['#0ea5e9','#10b981','#f59e0b','#f43f5e','#a855f7','#06b6d4'];
        const color = d.color || palette[Math.floor(Math.random()*palette.length)];
        update('subjects', ss => [...ss, { id: uid(), name: d.name, color }]);
        return `Added subject: ${d.name}`;
      }
      case 'log_study': {
        const subj = ctx.data.subjects.find(s =>
          s.name.toLowerCase() === (d.subjectName || '').toLowerCase() ||
          s.name.toLowerCase().includes((d.subjectName || '').toLowerCase())
        );
        if (!subj) return `Subject "${d.subjectName}" not found — add it first.`;
        const mins = Number(d.minutes) || 25;
        update('studyLog', log => [...log, {
          id: uid(), subjectId: subj.id, minutes: mins, notes: 'via Aura', date: today()
        }]);
        awardXP('intelligence', XP_REWARDS.studySession + Math.floor(mins/15)*5, `study (Aura)`);
        bumpStreak('study');
        return `Logged ${mins}m of ${subj.name}`;
      }
      case 'log_workout': {
        const validTypes = Object.keys(WORKOUT_LIBRARY);
        const t = validTypes.find(v => v.toLowerCase() === (d.type || '').toLowerCase()) || d.type;
        if (!validTypes.includes(t)) return `Unknown workout type: ${d.type}`;
        update('workouts', ws => [...ws, {
          id: uid(), date: today(), type: t, name: `${t} workout`, completed: true,
          exercises: WORKOUT_LIBRARY[t].map(n => ({ name: n }))
        }]);
        awardXP('fitness', XP_REWARDS.workout, `${t} (Aura)`);
        bumpStreak('workout');
        return `Logged ${t} workout`;
      }
      case 'add_friend': {
        update('friends', fs => [...fs, {
          id: uid(), name: d.name, birthday: d.birthday || '', notes: d.notes || ''
        }]);
        awardXP('social', XP_REWARDS.friendNote, 'friend added (Aura)');
        return `Added friend: ${d.name}`;
      }
      case 'schedule_workout': {
        // Schedule a workout on a given date by adding it as a calendar event.
        update('events', es => [...es, {
          id: uid(), title: `${d.type || 'Workout'} training`, date: d.date,
          time: d.time || '', category: 'workout', notes: d.notes || ''
        }]);
        return `Scheduled ${d.type || 'workout'} for ${fmtDate(d.date)}`;
      }
      default:
        return `Unknown action: ${type}`;
    }
  } catch (e) {
    return `Error doing ${type}: ${e.message}`;
  }
}

// ============================================================
// STORAGE — All app data lives under app:* keys in window.storage.
// Loaded once on mount, then saved on every state change (debounced).
// ============================================================
const DEFAULT_DATA = {
  profile: { name: '', createdAt: new Date().toISOString() },
  settings: { theme: 'dark', pomodoroWork: 25, pomodoroBreak: 5 },
  stats: {
    fitness:      { xp: 0 },
    intelligence: { xp: 0 },
    discipline:   { xp: 0 },
    social:       { xp: 0 }
  },
  streaks: {
    workout: { current: 0, best: 0, lastDate: null },
    study:   { current: 0, best: 0, lastDate: null },
    tasks:   { current: 0, best: 0, lastDate: null }
  },
  tasks: [],       // {id, title, completed, date, completedAt}
  events: [],      // {id, title, date, time, category, notes}
  subjects: [],    // {id, name, color}
  studyLog: [],    // {id, subjectId, minutes, date, notes}
  workouts: [],    // {id, name, type, date, completed, exercises:[{name,sets,reps}]}
  friends: [],     // {id, name, birthday, notes, lastInteraction}
  focusLog: []     // {id, date, minutes, type:'work'|'break'}
};

const STORAGE_KEYS = ['profile','settings','stats','streaks','tasks','events','subjects','studyLog','workouts','friends','focusLog'];

async function loadAll() {
  const data = { ...DEFAULT_DATA };
  for (const key of STORAGE_KEYS) {
    try {
      const v = localStorage.getItem(`app:${key}`);
      if (v) data[key] = JSON.parse(v);
    } catch {/* key doesn't exist yet */}
  }
  return data;
}

async function saveKey(key, value) {
  try {
    localStorage.setItem(`app:${key}`, JSON.stringify(value));
  } catch (e) {
    console.warn('Save failed for', key, e);
  }
}

// ============================================================
// THEME — All colors are CSS-variable driven so light/dark toggle
// is instantaneous and consistent across every component.
// ============================================================
const themeVars = {
  dark: {
    '--bg': '#0a0a0b',
    '--bg-elev': '#141416',
    '--bg-card': '#1a1a1d',
    '--border': '#27272a',
    '--border-soft': '#1f1f23',
    '--text': '#fafaf9',
    '--text-dim': '#a1a1aa',
    '--text-faint': '#71717a',
    '--accent': '#fafaf9',
    '--accent-dim': '#e4e4e7'
  },
  light: {
    '--bg': '#fafaf9',
    '--bg-elev': '#ffffff',
    '--bg-card': '#ffffff',
    '--border': '#e7e5e4',
    '--border-soft': '#f5f5f4',
    '--text': '#18181b',
    '--text-dim': '#52525b',
    '--text-faint': '#a1a1aa',
    '--accent': '#18181b',
    '--accent-dim': '#3f3f46'
  }
};

// ============================================================
// MAIN APP
// ============================================================
export default function App() {
  useGoogleFonts();
  const [data, setData] = useState(DEFAULT_DATA);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState('home');
  const [focusOpen, setFocusOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const [toast, setToast] = useState(null);

  // ---- Load on mount ----
  useEffect(() => {
    loadAll().then(d => { setData(d); setLoaded(true); });
  }, []);

  // ---- Apply theme vars to root ----
  useEffect(() => {
    const vars = themeVars[data.settings.theme] || themeVars.dark;
    Object.entries(vars).forEach(([k, v]) => document.documentElement.style.setProperty(k, v));
  }, [data.settings.theme]);

  // ---- Persisted setter: updates state AND saves the affected key ----
  const update = useCallback((key, updater) => {
    setData(prev => {
      const next = { ...prev, [key]: typeof updater === 'function' ? updater(prev[key]) : updater };
      saveKey(key, next[key]);
      return next;
    });
  }, []);

  // ---- Toast helper for XP feedback ----
  const showToast = useCallback((msg, stat) => {
    setToast({ msg, stat, id: uid() });
    setTimeout(() => setToast(null), 2200);
  }, []);

  // ---- Award XP to a stat + show feedback ----
  const awardXP = useCallback((stat, amount, reason) => {
    setData(prev => {
      const before = levelFromXP(prev.stats[stat].xp);
      const nextXP = prev.stats[stat].xp + amount;
      const after = levelFromXP(nextXP);
      const newStats = { ...prev.stats, [stat]: { xp: nextXP } };
      saveKey('stats', newStats);
      if (after > before) {
        setTimeout(() => showToast(`Level ${after} ${STATS[stat].label}!`, stat), 300);
      }
      return { ...prev, stats: newStats };
    });
    showToast(`+${amount} XP ${reason}`, stat);
  }, [showToast]);

  // ---- Streak bump: increments current streak if last day was yesterday,
  // resets to 1 if today is new, keeps it if today already counted. ----
  const bumpStreak = useCallback((kind) => {
    setData(prev => {
      const s = prev.streaks[kind];
      const t = today();
      if (s.lastDate === t) return prev; // already counted today
      let current = 1;
      if (s.lastDate && daysBetween(s.lastDate, t) === 1) current = s.current + 1;
      const newStreaks = {
        ...prev.streaks,
        [kind]: { current, best: Math.max(current, s.best), lastDate: t }
      };
      saveKey('streaks', newStreaks);
      return { ...prev, streaks: newStreaks };
    });
  }, []);

  if (!loaded) {
    return (
      <div style={{ background: 'var(--bg)', color: 'var(--text)' }} className="min-h-screen flex items-center justify-center">
        <div style={serif} className="text-3xl">loading your world…</div>
      </div>
    );
  }

  const shared = { data, update, awardXP, bumpStreak, showToast, setFocusOpen };

  return (
    <div
      style={{ background: 'var(--bg)', color: 'var(--text)' }}
      className="min-h-screen w-full transition-colors duration-300"
    >
      {/* Subtle grain texture overlay for warmth */}
      <div
        className="fixed inset-0 pointer-events-none opacity-[0.025] z-0"
        style={{
          backgroundImage: 'url("data:image/svg+xml,%3Csvg viewBox=\'0 0 200 200\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.9\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\'/%3E%3C/svg%3E")'
        }}
      />

      <TopBar data={data} update={update} setView={setView} />

      <main className="relative z-10 max-w-2xl mx-auto px-4 pb-28 pt-4">
        {view === 'home'     && <HomeScreen {...shared} setView={setView} />}
        {view === 'calendar' && <CalendarScreen {...shared} />}
        {view === 'study'    && <StudyScreen {...shared} />}
        {view === 'workout'  && <WorkoutScreen {...shared} />}
        {view === 'social'   && <SocialScreen {...shared} />}
        {view === 'profile'  && <ProfileScreen {...shared} />}
      </main>

      <BottomNav view={view} setView={setView} />

      {/* Floating AI agent button — sits just above the bottom nav, always reachable */}
      {!agentOpen && !focusOpen && (
        <button
          onClick={() => setAgentOpen(true)}
          className="fixed bottom-20 right-4 z-30 w-14 h-14 rounded-full flex items-center justify-center transition-transform active:scale-90 shadow-lg"
          style={{
            background: 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%)',
            color: '#0a0a0b',
            boxShadow: '0 8px 24px -4px rgba(251, 191, 36, 0.4), 0 0 0 1px rgba(251, 191, 36, 0.2)'
          }}
          aria-label="Open Aura AI agent"
        >
          <Bot size={22} strokeWidth={2.2} />
        </button>
      )}

      {focusOpen && <FocusMode data={data} update={update} awardXP={awardXP} onClose={() => setFocusOpen(false)} />}
      {agentOpen && <AIAgent data={data} update={update} awardXP={awardXP} bumpStreak={bumpStreak} onClose={() => setAgentOpen(false)} />}
      {toast && <Toast toast={toast} />}
    </div>
  );
}

// ============================================================
// TOP BAR
// ============================================================
function TopBar({ data, update, setView }) {
  const theme = data.settings.theme;
  return (
    <header className="sticky top-0 z-30 backdrop-blur-md" style={{ background: 'color-mix(in srgb, var(--bg) 75%, transparent)', borderBottom: '1px solid var(--border-soft)' }}>
      <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-baseline gap-2">
          <span style={serif} className="text-2xl leading-none">life</span>
          <span style={mono} className="text-xs uppercase tracking-widest" >os</span>
        </div>
        <div className="flex items-center gap-1">
          <IconBtn onClick={() => update('settings', s => ({ ...s, theme: theme === 'dark' ? 'light' : 'dark' }))}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </IconBtn>
          <IconBtn onClick={() => setView('profile')}>
            <User size={18} />
          </IconBtn>
        </div>
      </div>
    </header>
  );
}

// ============================================================
// BOTTOM NAV
// ============================================================
function BottomNav({ view, setView }) {
  const items = [
    { id: 'home',     icon: Home,     label: 'Home' },
    { id: 'calendar', icon: Calendar, label: 'Calendar' },
    { id: 'study',    icon: BookOpen, label: 'Study' },
    { id: 'workout',  icon: Dumbbell, label: 'Workout' },
    { id: 'social',   icon: Users,    label: 'Social' }
  ];
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30" style={{ background: 'color-mix(in srgb, var(--bg) 90%, transparent)', borderTop: '1px solid var(--border-soft)' }}>
      <div className="max-w-2xl mx-auto px-2 py-2 flex items-center justify-around">
        {items.map(({ id, icon: Icon, label }) => {
          const active = view === id;
          return (
            <button
              key={id}
              onClick={() => setView(id)}
              className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl transition-all"
              style={{ color: active ? 'var(--text)' : 'var(--text-faint)' }}
            >
              <Icon size={20} strokeWidth={active ? 2.2 : 1.6} />
              <span className="text-[10px] tracking-wide" style={{ opacity: active ? 1 : 0.6 }}>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

// ============================================================
// HOME SCREEN
// ============================================================
function HomeScreen({ data, update, awardXP, bumpStreak, setView, setFocusOpen }) {
  const todayISO = today();
  const todayTasks = data.tasks.filter(t => t.date === todayISO || (!t.date && !t.completed));
  const todayEvents = data.events
    .filter(e => e.date === todayISO)
    .sort((a, b) => (a.time || '').localeCompare(b.time || ''));

  // Recommend a subject: least studied recently
  const recommendSubject = () => {
    if (!data.subjects.length) return null;
    const scored = data.subjects.map(s => {
      const sessions = data.studyLog.filter(l => l.subjectId === s.id);
      const lastDate = sessions.length ? sessions.map(l => l.date).sort().slice(-1)[0] : '2000-01-01';
      return { subject: s, lastDate, count: sessions.length };
    });
    scored.sort((a, b) => a.lastDate.localeCompare(b.lastDate));
    return scored[0].subject;
  };
  const studyPick = recommendSubject();

  // Workout type rotation (push/pull/legs/cardio) based on day of week
  const dow = new Date().getDay();
  const workoutCycle = ['Cardio', 'Push', 'Pull', 'Legs', 'Push', 'Pull', 'Legs'];
  const todayWorkout = workoutCycle[dow];
  const workoutDoneToday = data.workouts.some(w => w.date === todayISO && w.completed);

  const toggleTask = (taskId) => {
    update('tasks', tasks => tasks.map(t => {
      if (t.id !== taskId) return t;
      const nowCompleted = !t.completed;
      if (nowCompleted) {
        awardXP('discipline', XP_REWARDS.task, 'task done');
        bumpStreak('tasks');
      }
      return { ...t, completed: nowCompleted, completedAt: nowCompleted ? new Date().toISOString() : null };
    }));
  };

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 5) return 'Up late';
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    if (h < 22) return 'Good evening';
    return 'Up late';
  })();

  return (
    <div className="space-y-4">
      {/* Greeting */}
      <div className="pt-2 pb-1">
        <p className="text-sm" style={{ color: 'var(--text-dim)' }}>{greeting}{data.profile.name ? ',' : ''}</p>
        <h1 style={serif} className="text-4xl">
          {data.profile.name || 'welcome back'}
        </h1>
        <p className="text-xs mt-1" style={{ color: 'var(--text-faint)', ...mono }}>
          {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()}
        </p>
      </div>

      {/* Hero: Aura score + rank — the headline metric, like the Aura app */}
      <AuraHero data={data} setFocusOpen={setFocusOpen} />

      {/* Daily quests — 3 quests per day, completing them boosts your aura */}
      <DailyQuests data={data} />

      {/* Streaks strip */}
      <div className="grid grid-cols-3 gap-2">
        <StreakPill icon={Dumbbell} label="Workout" count={data.streaks.workout.current} />
        <StreakPill icon={BookOpen} label="Study"   count={data.streaks.study.current} />
        <StreakPill icon={Check}    label="Tasks"   count={data.streaks.tasks.current} />
      </div>

      {/* Today's tasks */}
      <Section title="Today's tasks" action={<QuickAddTask update={update} />}>
        {todayTasks.length === 0 ? (
          <Empty text="Nothing on the list yet. Add one above." />
        ) : (
          <div className="space-y-2">
            {todayTasks.map(t => (
              <TaskRow key={t.id} task={t} onToggle={() => toggleTask(t.id)} onDelete={() => update('tasks', ts => ts.filter(x => x.id !== t.id))} />
            ))}
          </div>
        )}
      </Section>

      {/* Today at a glance */}
      <div className="grid grid-cols-1 gap-3">
        <MiniCard
          icon={Calendar}
          label="Upcoming events"
          onClick={() => setView('calendar')}
        >
          {todayEvents.length === 0
            ? <span style={{ color: 'var(--text-faint)' }} className="text-sm">No events today</span>
            : <div className="space-y-1.5">
                {todayEvents.slice(0, 3).map(e => (
                  <div key={e.id} className="flex items-center gap-2 text-sm">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: CATEGORY_COLORS[e.category] || '#888' }} />
                    <span style={{ ...mono, color:'var(--text-dim)' }} className="text-xs">{e.time || '—'}</span>
                    <span>{e.title}</span>
                  </div>
                ))}
              </div>
          }
        </MiniCard>

        <MiniCard
          icon={Dumbbell}
          label="Today's workout"
          onClick={() => setView('workout')}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm">
              <span style={serif} className="text-xl mr-2">{todayWorkout}</span>
              {workoutDoneToday && <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: STATS.fitness.hex + '22', color: STATS.fitness.hex }}>logged</span>}
            </span>
            <ArrowRight size={16} style={{ color: 'var(--text-faint)' }} />
          </div>
        </MiniCard>

        <MiniCard
          icon={BookOpen}
          label="Study focus"
          onClick={() => setView('study')}
        >
          {studyPick
            ? <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm">{studyPick.name}</p>
                  <p className="text-xs" style={{ color: 'var(--text-faint)' }}>Recommended — least studied recently</p>
                </div>
                <ArrowRight size={16} style={{ color: 'var(--text-faint)' }} />
              </div>
            : <span style={{ color: 'var(--text-faint)' }} className="text-sm">Add a subject to get recommendations</span>
          }
        </MiniCard>
      </div>
    </div>
  );
}

// ============================================================
// CALENDAR SCREEN
// ============================================================
function CalendarScreen({ data, update }) {
  const [mode, setMode] = useState('week');
  const [anchor, setAnchor] = useState(new Date());
  const [modalDate, setModalDate] = useState(null);

  const shiftWeek = (delta) => {
    const d = new Date(anchor);
    d.setDate(d.getDate() + delta * 7);
    setAnchor(d);
  };
  const shiftMonth = (delta) => {
    const d = new Date(anchor);
    d.setMonth(d.getMonth() + delta);
    setAnchor(d);
  };

  // Week starting Monday
  const weekStart = (() => {
    const d = new Date(anchor);
    const day = (d.getDay() + 6) % 7; // 0=Mon
    d.setDate(d.getDate() - day);
    d.setHours(0,0,0,0);
    return d;
  })();
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });

  // Month grid
  const monthGrid = (() => {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const startOffset = (first.getDay() + 6) % 7;
    const days = [];
    for (let i = 0; i < startOffset; i++) days.push(null);
    const lastDay = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
    for (let d = 1; d <= lastDay; d++) days.push(new Date(anchor.getFullYear(), anchor.getMonth(), d));
    while (days.length % 7 !== 0) days.push(null);
    return days;
  })();

  const eventsOn = (date) => {
    const iso = date.toISOString().slice(0, 10);
    return data.events.filter(e => e.date === iso).sort((a,b) => (a.time||'').localeCompare(b.time||''));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pt-2">
        <h1 style={serif} className="text-4xl">Calendar</h1>
        <div className="flex gap-1 p-1 rounded-full" style={{ background: 'var(--bg-elev)', border: '1px solid var(--border-soft)' }}>
          {['week', 'month'].map(m => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className="px-3 py-1 rounded-full text-xs uppercase tracking-wider"
              style={{
                background: mode === m ? 'var(--text)' : 'transparent',
                color: mode === m ? 'var(--bg)' : 'var(--text-dim)'
              }}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <IconBtn onClick={() => mode === 'week' ? shiftWeek(-1) : shiftMonth(-1)}><ChevronLeft size={18} /></IconBtn>
        <span style={serif} className="text-2xl">
          {mode === 'week'
            ? `${weekStart.toLocaleDateString(undefined,{month:'short',day:'numeric'})} – ${new Date(weekStart.getTime()+6*86400000).toLocaleDateString(undefined,{month:'short',day:'numeric'})}`
            : anchor.toLocaleDateString(undefined,{month:'long',year:'numeric'})}
        </span>
        <IconBtn onClick={() => mode === 'week' ? shiftWeek(1) : shiftMonth(1)}><ChevronRight size={18} /></IconBtn>
      </div>

      {mode === 'week' ? (
        <div className="space-y-2">
          {weekDays.map(d => {
            const isToday = d.toISOString().slice(0,10) === today();
            const dayEvents = eventsOn(d);
            return (
              <div key={d.toISOString()} className="rounded-2xl p-3" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-soft)' }}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-baseline gap-2">
                    <span style={serif} className="text-xl">{d.toLocaleDateString(undefined,{weekday:'long'})}</span>
                    <span style={{ ...mono, color:'var(--text-faint)' }} className="text-xs">{d.getDate()}</span>
                    {isToday && <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ background: 'var(--text)', color: 'var(--bg)' }}>TODAY</span>}
                  </div>
                  <IconBtn onClick={() => setModalDate(d.toISOString().slice(0,10))}><Plus size={14} /></IconBtn>
                </div>
                {dayEvents.length === 0
                  ? <p className="text-xs" style={{ color: 'var(--text-faint)' }}>—</p>
                  : <div className="space-y-1.5">
                      {dayEvents.map(e => <EventChip key={e.id} event={e} onDelete={() => update('events', es => es.filter(x => x.id !== e.id))} />)}
                    </div>
                }
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl p-3" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-soft)' }}>
          <div className="grid grid-cols-7 gap-1 mb-2">
            {['M','T','W','T','F','S','S'].map((d,i) => (
              <div key={i} className="text-center text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {monthGrid.map((d, i) => {
              if (!d) return <div key={i} />;
              const evs = eventsOn(d);
              const isToday = d.toISOString().slice(0,10) === today();
              return (
                <button
                  key={i}
                  onClick={() => setModalDate(d.toISOString().slice(0,10))}
                  className="aspect-square rounded-lg p-1 flex flex-col items-start justify-start transition-colors"
                  style={{
                    background: isToday ? 'var(--text)' : 'transparent',
                    color: isToday ? 'var(--bg)' : 'var(--text)',
                    border: '1px solid var(--border-soft)'
                  }}
                >
                  <span style={mono} className="text-[10px]">{d.getDate()}</span>
                  <div className="flex gap-0.5 mt-auto flex-wrap">
                    {evs.slice(0,3).map(e => (
                      <span key={e.id} className="w-1 h-1 rounded-full" style={{ background: isToday ? 'var(--bg)' : (CATEGORY_COLORS[e.category] || '#888') }} />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {modalDate && <EventModal date={modalDate} onClose={() => setModalDate(null)} update={update} data={data} />}
    </div>
  );
}

function EventChip({ event, onDelete }) {
  return (
    <div className="flex items-center gap-2 group">
      <span className="w-1 h-8 rounded-full flex-shrink-0" style={{ background: CATEGORY_COLORS[event.category] || '#888' }} />
      <div className="flex-1 min-w-0">
        <p className="text-sm truncate">{event.title}</p>
        <p style={{ ...mono, color:'var(--text-faint)' }} className="text-[10px]">{event.time || 'all day'} · {event.category}</p>
      </div>
      <button onClick={onDelete} className="opacity-0 group-hover:opacity-100 transition-opacity p-1" style={{ color: 'var(--text-faint)' }}>
        <X size={14} />
      </button>
    </div>
  );
}

function EventModal({ date, onClose, update, data }) {
  const [form, setForm] = useState({ title: '', time: '', category: 'personal', notes: '' });

  const save = () => {
    if (!form.title.trim()) return;
    const ev = { id: uid(), date, ...form, title: form.title.trim() };
    update('events', es => [...es, ev]);
    onClose();
  };

  const existing = data.events.filter(e => e.date === date);

  return (
    <Modal onClose={onClose} title={fmtDate(date)}>
      {existing.length > 0 && (
        <div className="mb-4 space-y-1.5">
          <p className="text-xs uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>Existing</p>
          {existing.map(e => (
            <div key={e.id} className="flex items-center gap-2 text-sm">
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: CATEGORY_COLORS[e.category] }} />
              <span style={{ ...mono, color:'var(--text-dim)' }} className="text-xs">{e.time||'—'}</span>
              <span className="flex-1">{e.title}</span>
              <button onClick={() => update('events', es => es.filter(x => x.id !== e.id))} style={{ color: 'var(--text-faint)' }}><Trash2 size={12} /></button>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs uppercase tracking-widest mb-2" style={{ color: 'var(--text-faint)' }}>New event</p>
      <Input placeholder="Title" value={form.title} onChange={v => setForm({ ...form, title: v })} />
      <Input placeholder="Time (optional, e.g. 14:00)" value={form.time} onChange={v => setForm({ ...form, time: v })} />
      <div className="flex flex-wrap gap-1.5 my-2">
        {Object.entries(CATEGORY_COLORS).map(([cat, color]) => (
          <button
            key={cat}
            onClick={() => setForm({ ...form, category: cat })}
            className="text-xs px-3 py-1 rounded-full transition-all"
            style={{
              background: form.category === cat ? color + '33' : 'transparent',
              color: form.category === cat ? color : 'var(--text-dim)',
              border: `1px solid ${form.category === cat ? color : 'var(--border)'}`
            }}
          >{cat}</button>
        ))}
      </div>
      <Input placeholder="Notes (optional)" value={form.notes} onChange={v => setForm({ ...form, notes: v })} />
      <PrimaryButton onClick={save}>Add event</PrimaryButton>
    </Modal>
  );
}

// ============================================================
// STUDY SCREEN
// ============================================================
function StudyScreen({ data, update, awardXP, bumpStreak }) {
  const [addingSubject, setAddingSubject] = useState(false);
  const [loggingFor, setLoggingFor] = useState(null);

  const subjectStats = data.subjects.map(s => {
    const sessions = data.studyLog.filter(l => l.subjectId === s.id);
    const totalMin = sessions.reduce((sum, l) => sum + l.minutes, 0);
    const lastDate = sessions.length ? sessions.map(l => l.date).sort().slice(-1)[0] : null;
    return { ...s, totalMin, sessionCount: sessions.length, lastDate };
  });

  const recommended = subjectStats.length
    ? [...subjectStats].sort((a,b) => (a.lastDate || '').localeCompare(b.lastDate || ''))[0]
    : null;

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between pt-2">
        <div>
          <h1 style={serif} className="text-4xl">Study</h1>
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>What's on the mind today?</p>
        </div>
        <IconBtn onClick={() => setAddingSubject(true)}><Plus size={18} /></IconBtn>
      </div>

      {recommended && (
        <Card>
          <p className="text-xs uppercase tracking-widest mb-1" style={{ color: 'var(--text-faint)' }}>Recommended</p>
          <div className="flex items-center justify-between">
            <div>
              <p style={serif} className="text-2xl">{recommended.name}</p>
              <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
                {recommended.lastDate ? `Last studied ${fmtDate(recommended.lastDate)}` : 'Never studied yet'}
              </p>
            </div>
            <PrimaryButton onClick={() => setLoggingFor(recommended.id)}>Log session</PrimaryButton>
          </div>
        </Card>
      )}

      <div className="space-y-2">
        {subjectStats.length === 0
          ? <Empty text="Add a subject to start tracking study sessions." />
          : subjectStats.map(s => (
              <div key={s.id} className="rounded-2xl p-3 flex items-center justify-between" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-soft)' }}>
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-1 h-12 rounded-full flex-shrink-0" style={{ background: s.color || '#888' }} />
                  <div className="min-w-0">
                    <p className="font-medium truncate">{s.name}</p>
                    <p style={{ ...mono, color:'var(--text-faint)' }} className="text-[10px] uppercase tracking-wider">
                      {s.sessionCount} sessions · {Math.round(s.totalMin/60*10)/10}h
                    </p>
                  </div>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => setLoggingFor(s.id)}
                    className="text-xs px-3 py-1.5 rounded-full"
                    style={{ background: 'var(--bg-elev)', color: 'var(--text)', border: '1px solid var(--border)' }}
                  >
                    Log
                  </button>
                  <IconBtn onClick={() => {
                    if (!confirm(`Delete subject "${s.name}"? Its study log stays.`)) return;
                    update('subjects', ss => ss.filter(x => x.id !== s.id));
                  }}><Trash2 size={14} /></IconBtn>
                </div>
              </div>
            ))
        }
      </div>

      <Section title="Recent sessions">
        {data.studyLog.length === 0
          ? <Empty text="No sessions logged yet." />
          : <div className="space-y-1.5">
              {[...data.studyLog].sort((a,b) => b.date.localeCompare(a.date)).slice(0,8).map(l => {
                const subj = data.subjects.find(s => s.id === l.subjectId);
                return (
                  <div key={l.id} className="flex items-center gap-2 text-sm">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: subj?.color || '#888' }} />
                    <span style={{ ...mono, color:'var(--text-faint)' }} className="text-xs w-20">{fmtDate(l.date)}</span>
                    <span className="flex-1">{subj?.name || 'Unknown'}</span>
                    <span style={{ ...mono, color:'var(--text-dim)' }} className="text-xs">{l.minutes}m</span>
                  </div>
                );
              })}
            </div>
        }
      </Section>

      {addingSubject && (
        <AddSubjectModal
          onClose={() => setAddingSubject(false)}
          onSave={(name, color) => {
            update('subjects', ss => [...ss, { id: uid(), name, color }]);
            setAddingSubject(false);
          }}
        />
      )}
      {loggingFor && (
        <LogSessionModal
          subject={data.subjects.find(s => s.id === loggingFor)}
          onClose={() => setLoggingFor(null)}
          onSave={(minutes, notes) => {
            update('studyLog', log => [...log, { id: uid(), subjectId: loggingFor, minutes, notes, date: today() }]);
            awardXP('intelligence', XP_REWARDS.studySession + Math.floor(minutes/15)*5, `${minutes}m study`);
            bumpStreak('study');
            setLoggingFor(null);
          }}
        />
      )}
    </div>
  );
}

function AddSubjectModal({ onClose, onSave }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState('#0ea5e9');
  const palette = ['#0ea5e9','#10b981','#f59e0b','#f43f5e','#a855f7','#06b6d4','#84cc16'];
  return (
    <Modal onClose={onClose} title="New subject">
      <Input placeholder="Subject name (e.g. History)" value={name} onChange={setName} autoFocus />
      <p className="text-xs uppercase tracking-widest my-2" style={{ color: 'var(--text-faint)' }}>Color</p>
      <div className="flex gap-2 mb-3">
        {palette.map(c => (
          <button key={c} onClick={() => setColor(c)}
            className="w-8 h-8 rounded-full transition-transform"
            style={{ background: c, transform: color === c ? 'scale(1.15)' : 'scale(1)', outline: color === c ? '2px solid var(--text)' : 'none', outlineOffset: '2px' }} />
        ))}
      </div>
      <PrimaryButton onClick={() => name.trim() && onSave(name.trim(), color)}>Create</PrimaryButton>
    </Modal>
  );
}

function LogSessionModal({ subject, onClose, onSave }) {
  const [minutes, setMinutes] = useState(25);
  const [notes, setNotes] = useState('');
  return (
    <Modal onClose={onClose} title={`Log session — ${subject?.name || ''}`}>
      <p className="text-xs uppercase tracking-widest mb-2" style={{ color: 'var(--text-faint)' }}>Duration</p>
      <div className="flex gap-2 mb-3">
        {[15,25,45,60,90].map(m => (
          <button key={m} onClick={() => setMinutes(m)}
            className="px-3 py-1.5 rounded-full text-sm"
            style={{
              background: minutes === m ? 'var(--text)' : 'var(--bg-elev)',
              color: minutes === m ? 'var(--bg)' : 'var(--text-dim)',
              border: '1px solid var(--border)'
            }}>{m}m</button>
        ))}
      </div>
      <Input placeholder="Notes (optional)" value={notes} onChange={setNotes} />
      <PrimaryButton onClick={() => onSave(minutes, notes)}>Log {minutes} minutes</PrimaryButton>
    </Modal>
  );
}

// ============================================================
// WORKOUT SCREEN
// ============================================================
const WORKOUT_LIBRARY = {
  Push: [
    'Bench press · 4×6–8',
    'Overhead press · 3×8',
    'Incline DB press · 3×10',
    'Tricep dips · 3×8–12',
    'Lateral raises · 3×12',
    'Cable tricep pushdown · 3×12',
    'Push-ups (burnout) · AMRAP'
  ],
  Pull: [
    'Pull-ups · 4×AMRAP',
    'Barbell row · 4×8',
    'Lat pulldown · 3×10',
    'Seated cable row · 3×10',
    'Face pulls · 3×15',
    'Bicep curls · 3×12',
    'Hammer curls · 3×12'
  ],
  Legs: [
    'Squat · 4×6–8',
    'Romanian deadlift · 3×8',
    'Leg press · 3×10',
    'Walking lunges · 3×10/side',
    'Leg curls · 3×12',
    'Calf raises · 4×15',
    'Plank · 3×60s'
  ],
  Cardio: [
    'Easy bike · 30 min',
    'HIIT bike intervals · 10×30s on / 30s off',
    'Rowing · 20 min steady',
    'Jump rope · 5×3min',
    'Stair climber · 20 min',
    'Brisk walk · 30 min incline'
  ],
  Climbing: [
    'Warm-up: easy traverse · 10 min',
    'Bouldering · 6–10 problems at your level',
    'Project session · 3–5 hard attempts on a goal problem',
    'Route climbing (4×4 or laps) · 4 routes',
    'Hangboard · 6×10s @ 70% bodyweight',
    'Antagonist push: push-ups · 3×12',
    'Core: hanging leg raises · 3×8',
    'Stretch: forearms, shoulders, hips · 10 min'
  ],
  Running: [
    'Warm-up jog · 10 min easy',
    'Easy run · 30 min Z2 pace (conversational)',
    'Tempo run · 20 min at threshold pace',
    'Intervals · 6×400m @ 5k pace, 90s rest',
    'Long run · 60–90 min easy',
    'Recovery jog · 20 min very easy',
    'Cooldown + stretch · 10 min'
  ]
};

const WORKOUT_ICONS = {
  Push:     Dumbbell,
  Pull:     Dumbbell,
  Legs:     Dumbbell,
  Cardio:   Heart,
  Climbing: Mountain,
  Running:  Footprints
};

const WORKOUT_ACCENTS = {
  Push:     '#f97316',
  Pull:     '#a855f7',
  Legs:     '#0ea5e9',
  Cardio:   '#f43f5e',
  Climbing: '#10b981',
  Running:  '#eab308'
};

function WorkoutScreen({ data, update, awardXP, bumpStreak }) {
  const [logging, setLogging] = useState(false);
  const [schedulingDay, setSchedulingDay] = useState(null);
  const todayISO = today();
  const todayLog = data.workouts.find(w => w.date === todayISO);
  const recent = [...data.workouts].sort((a,b) => b.date.localeCompare(a.date)).slice(0, 8);

  const completeQuick = (type) => {
    update('workouts', ws => [...ws, {
      id: uid(), date: todayISO, type, name: `${type} workout`,
      completed: true, exercises: WORKOUT_LIBRARY[type].map(n => ({ name: n, sets: '', reps: '' }))
    }]);
    awardXP('fitness', XP_REWARDS.workout, `${type} workout`);
    bumpStreak('workout');
  };

  // Week starting Monday for the planner row
  const weekStart = (() => {
    const d = new Date();
    const offset = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - offset);
    d.setHours(0,0,0,0);
    return d;
  })();
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });

  const plannedFor = (dateISO) =>
    data.events.find(e => e.date === dateISO && e.category === 'workout');

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between pt-2">
        <div>
          <h1 style={serif} className="text-4xl">Workout</h1>
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
            <Flame size={14} className="inline mb-0.5" /> {data.streaks.workout.current} day streak · best {data.streaks.workout.best}
          </p>
        </div>
        <IconBtn onClick={() => setLogging(true)}><Plus size={18} /></IconBtn>
      </div>

      {/* This week's plan — tap any day to schedule a session */}
      <Card>
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>This week's plan</p>
          <p className="text-[10px]" style={{ color: 'var(--text-faint)' }}>tap a day</p>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {weekDays.map(d => {
            const iso = d.toISOString().slice(0,10);
            const planned = plannedFor(iso);
            const isToday = iso === todayISO;
            const Icon = planned ? (WORKOUT_ICONS[planned.notes] || WORKOUT_ICONS[planned.title.split(' ')[0]] || Dumbbell) : null;
            const accent = planned ? (WORKOUT_ACCENTS[planned.notes] || WORKOUT_ACCENTS[planned.title.split(' ')[0]] || '#10b981') : null;
            return (
              <button
                key={iso}
                onClick={() => setSchedulingDay(iso)}
                className="rounded-xl p-1.5 text-center transition-transform active:scale-95"
                style={{
                  background: planned ? accent + '15' : 'var(--bg-elev)',
                  border: `1px solid ${isToday ? 'var(--text)' : (planned ? accent + '55' : 'var(--border-soft)')}`
                }}
              >
                <p className="text-[9px] uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
                  {d.toLocaleDateString(undefined,{weekday:'narrow'})}
                </p>
                <p style={mono} className="text-sm">{d.getDate()}</p>
                {Icon ? (
                  <Icon size={12} className="mx-auto mt-1" style={{ color: accent }} />
                ) : (
                  <CircleDot size={12} className="mx-auto mt-1" style={{ color: 'var(--text-faint)', opacity: 0.3 }} />
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {todayLog ? (
        <Card>
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-xs uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>Logged today</p>
              <p style={serif} className="text-2xl">{todayLog.type} workout</p>
            </div>
            <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: (WORKOUT_ACCENTS[todayLog.type] || STATS.fitness.hex) + '22', color: WORKOUT_ACCENTS[todayLog.type] || STATS.fitness.hex }}>
              <Check size={20} strokeWidth={2.5} />
            </div>
          </div>
          <div className="space-y-1 mt-3">
            {todayLog.exercises.map((ex, i) => (
              <div key={i} className="flex items-center gap-2 text-sm">
                <span className="w-1 h-1 rounded-full" style={{ background: 'var(--text-faint)' }} />
                <span>{ex.name}</span>
              </div>
            ))}
          </div>
        </Card>
      ) : (
        <Card>
          <p className="text-xs uppercase tracking-widest mb-2" style={{ color: 'var(--text-faint)' }}>Quick log</p>
          <div className="grid grid-cols-3 gap-2">
            {Object.keys(WORKOUT_LIBRARY).map(type => {
              const Icon = WORKOUT_ICONS[type];
              const accent = WORKOUT_ACCENTS[type];
              return (
                <button
                  key={type}
                  onClick={() => completeQuick(type)}
                  className="rounded-xl p-3 text-center transition-transform active:scale-[0.95]"
                  style={{ background: 'var(--bg-elev)', border: `1px solid ${accent}33` }}
                >
                  <Icon size={18} className="mx-auto mb-1" style={{ color: accent }} />
                  <p style={serif} className="text-base leading-none">{type}</p>
                  <p style={{ ...mono, color: 'var(--text-faint)' }} className="text-[9px] mt-1">+{XP_REWARDS.workout} XP</p>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      <Section title="Exercise library">
        <div className="space-y-2">
          {Object.entries(WORKOUT_LIBRARY).map(([type, items]) => {
            const Icon = WORKOUT_ICONS[type];
            const accent = WORKOUT_ACCENTS[type];
            return (
              <details key={type} className="rounded-xl p-3" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-soft)' }}>
                <summary className="flex items-center justify-between cursor-pointer list-none">
                  <div className="flex items-center gap-2">
                    <Icon size={14} style={{ color: accent }} />
                    <span style={serif} className="text-lg">{type}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ background: accent + '22', color: accent }}>
                      {items.length}
                    </span>
                  </div>
                  <ChevronRight size={14} style={{ color: 'var(--text-faint)' }} />
                </summary>
                <ul className="space-y-1 mt-2 pl-1">
                  {items.map(i => <li key={i} className="text-xs" style={{ color: 'var(--text-dim)' }}>· {i}</li>)}
                </ul>
              </details>
            );
          })}
        </div>
      </Section>

      <Section title="History">
        {recent.length === 0
          ? <Empty text="No workouts logged yet." />
          : <div className="space-y-1.5">
              {recent.map(w => {
                const Icon = WORKOUT_ICONS[w.type] || Dumbbell;
                const accent = WORKOUT_ACCENTS[w.type] || STATS.fitness.hex;
                return (
                  <div key={w.id} className="flex items-center gap-2 text-sm">
                    <Icon size={12} style={{ color: accent }} />
                    <span style={{ ...mono, color:'var(--text-faint)' }} className="text-xs w-20">{fmtDate(w.date)}</span>
                    <span className="flex-1">{w.type}</span>
                    <button onClick={() => update('workouts', ws => ws.filter(x => x.id !== w.id))} style={{ color: 'var(--text-faint)' }}><Trash2 size={12} /></button>
                  </div>
                );
              })}
            </div>
        }
      </Section>

      {logging && (
        <Modal onClose={() => setLogging(false)} title="Log workout">
          <p className="text-xs uppercase tracking-widest mb-2" style={{ color: 'var(--text-faint)' }}>Type</p>
          <div className="grid grid-cols-2 gap-2">
            {Object.keys(WORKOUT_LIBRARY).map(type => {
              const Icon = WORKOUT_ICONS[type];
              const accent = WORKOUT_ACCENTS[type];
              return (
                <button key={type} onClick={() => { completeQuick(type); setLogging(false); }}
                  className="rounded-xl p-3 text-left flex items-center gap-2"
                  style={{ background: 'var(--bg-elev)', border: `1px solid ${accent}33` }}>
                  <Icon size={16} style={{ color: accent }} />
                  <div>
                    <p style={serif} className="text-lg leading-none">{type}</p>
                    <p className="text-[10px] mt-0.5" style={{ color: 'var(--text-faint)' }}>{WORKOUT_LIBRARY[type].length} exercises</p>
                  </div>
                </button>
              );
            })}
          </div>
        </Modal>
      )}

      {schedulingDay && (
        <ScheduleDayModal
          date={schedulingDay}
          existing={plannedFor(schedulingDay)}
          onClose={() => setSchedulingDay(null)}
          onSave={(type) => {
            // Remove any existing workout event for that day, then add the new one.
            update('events', es => [
              ...es.filter(e => !(e.date === schedulingDay && e.category === 'workout')),
              { id: uid(), title: `${type} training`, date: schedulingDay, time: '', category: 'workout', notes: type }
            ]);
            setSchedulingDay(null);
          }}
          onClear={() => {
            update('events', es => es.filter(e => !(e.date === schedulingDay && e.category === 'workout')));
            setSchedulingDay(null);
          }}
        />
      )}
    </div>
  );
}

function ScheduleDayModal({ date, existing, onClose, onSave, onClear }) {
  return (
    <Modal onClose={onClose} title={`Plan — ${fmtDate(date)}`}>
      <p className="text-xs uppercase tracking-widest mb-2" style={{ color: 'var(--text-faint)' }}>
        {existing ? 'Currently planned: ' + existing.notes : 'Choose a workout type'}
      </p>
      <div className="grid grid-cols-2 gap-2 mb-3">
        {Object.keys(WORKOUT_LIBRARY).map(type => {
          const Icon = WORKOUT_ICONS[type];
          const accent = WORKOUT_ACCENTS[type];
          return (
            <button key={type} onClick={() => onSave(type)}
              className="rounded-xl p-3 text-left flex items-center gap-2 transition-transform active:scale-[0.97]"
              style={{ background: 'var(--bg-elev)', border: `1px solid ${accent}33` }}>
              <Icon size={16} style={{ color: accent }} />
              <span style={serif} className="text-lg">{type}</span>
            </button>
          );
        })}
      </div>
      {existing && (
        <button onClick={onClear} className="w-full text-xs py-2 rounded-full" style={{ color: '#ef4444', border: '1px solid #ef444433' }}>
          Clear plan for this day
        </button>
      )}
    </Modal>
  );
}

// ============================================================
// SOCIAL SCREEN
// ============================================================
function SocialScreen({ data, update, awardXP }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);

  // Upcoming birthdays in next 30 days
  const upcomingBirthdays = data.friends
    .filter(f => f.birthday)
    .map(f => {
      const today = new Date();
      const [m, d] = f.birthday.slice(5).split('-').map(Number);
      const nextBday = new Date(today.getFullYear(), m - 1, d);
      if (nextBday < today) nextBday.setFullYear(today.getFullYear() + 1);
      const days = Math.ceil((nextBday - today) / 86400000);
      return { ...f, daysUntil: days };
    })
    .filter(f => f.daysUntil <= 30)
    .sort((a, b) => a.daysUntil - b.daysUntil);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between pt-2">
        <div>
          <h1 style={serif} className="text-4xl">Social</h1>
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>The people in your life.</p>
        </div>
        <IconBtn onClick={() => setAdding(true)}><Plus size={18} /></IconBtn>
      </div>

      {upcomingBirthdays.length > 0 && (
        <Card>
          <p className="text-xs uppercase tracking-widest mb-2" style={{ color: 'var(--text-faint)' }}>Upcoming birthdays</p>
          <div className="space-y-2">
            {upcomingBirthdays.map(f => (
              <div key={f.id} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles size={14} style={{ color: STATS.social.hex }} />
                  <span>{f.name}</span>
                </div>
                <span style={{ ...mono, color:'var(--text-dim)' }} className="text-xs">
                  {f.daysUntil === 0 ? 'TODAY' : f.daysUntil === 1 ? 'TOMORROW' : `in ${f.daysUntil}d`}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="space-y-2">
        {data.friends.length === 0
          ? <Empty text="Add a friend to track birthdays and notes." />
          : data.friends.map(f => (
              <button
                key={f.id}
                onClick={() => setEditing(f)}
                className="w-full text-left rounded-2xl p-3 flex items-center gap-3 transition-transform active:scale-[0.99]"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border-soft)' }}
              >
                <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: STATS.social.hex + '22', color: STATS.social.hex }}>
                  {f.name[0]?.toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium truncate">{f.name}</p>
                  <p className="text-xs truncate" style={{ color: 'var(--text-faint)' }}>
                    {f.birthday ? `🎂 ${f.birthday.slice(5)}` : ''} {f.notes ? `· ${f.notes.slice(0,40)}${f.notes.length > 40 ? '…' : ''}` : ''}
                  </p>
                </div>
              </button>
            ))
        }
      </div>

      {adding && (
        <FriendModal
          onClose={() => setAdding(false)}
          onSave={(f) => {
            update('friends', fs => [...fs, { id: uid(), ...f }]);
            awardXP('social', XP_REWARDS.friendNote, 'added a friend');
            setAdding(false);
          }}
        />
      )}
      {editing && (
        <FriendModal
          friend={editing}
          onClose={() => setEditing(null)}
          onSave={(f) => {
            update('friends', fs => fs.map(x => x.id === editing.id ? { ...x, ...f } : x));
            awardXP('social', XP_REWARDS.friendNote, 'note updated');
            setEditing(null);
          }}
          onDelete={() => {
            update('friends', fs => fs.filter(x => x.id !== editing.id));
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function FriendModal({ friend, onClose, onSave, onDelete }) {
  const [form, setForm] = useState({
    name: friend?.name || '',
    birthday: friend?.birthday || '',
    notes: friend?.notes || ''
  });
  return (
    <Modal onClose={onClose} title={friend ? friend.name : 'New friend'}>
      <Input placeholder="Name" value={form.name} onChange={v => setForm({...form, name:v})} autoFocus />
      <Input placeholder="Birthday (YYYY-MM-DD)" value={form.birthday} onChange={v => setForm({...form, birthday:v})} />
      <textarea
        value={form.notes}
        onChange={e => setForm({...form, notes: e.target.value})}
        placeholder="Notes — what they like, important dates, things to remember…"
        className="w-full rounded-xl p-3 text-sm mb-2 resize-none focus:outline-none"
        rows={4}
        style={{ background: 'var(--bg-elev)', border: '1px solid var(--border)', color: 'var(--text)' }}
      />
      <div className="flex gap-2">
        <PrimaryButton onClick={() => form.name.trim() && onSave(form)}>{friend ? 'Save' : 'Add'}</PrimaryButton>
        {onDelete && (
          <button onClick={onDelete} className="px-4 py-2.5 rounded-full text-sm" style={{ background: 'transparent', color: '#ef4444', border: '1px solid #ef444433' }}>
            Delete
          </button>
        )}
      </div>
    </Modal>
  );
}

// ============================================================
// PROFILE SCREEN
// ============================================================
function ProfileScreen({ data, update }) {
  const aura = getAuraScore(data);
  const rank = getRank(aura);
  const nextRank = getNextRank(aura);

  return (
    <div className="space-y-4">
      <div className="pt-2 text-center">
        <div className="w-20 h-20 rounded-full mx-auto mb-2 flex items-center justify-center relative" style={{ background: 'var(--bg-card)', border: `2px solid ${rank.color}` }}>
          <span style={serif} className="text-4xl">{(data.profile.name || '?')[0]}</span>
          <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full flex items-center justify-center" style={{ background: rank.color, color: '#0a0a0b' }}>
            <Crown size={14} strokeWidth={2.5} />
          </div>
        </div>
        <input
          value={data.profile.name}
          onChange={e => update('profile', p => ({ ...p, name: e.target.value }))}
          placeholder="Your name"
          style={serif}
          className="text-3xl bg-transparent text-center focus:outline-none w-full"
        />
        <p className="text-[10px] uppercase tracking-[0.2em] mt-1" style={{ color: rank.color }}>
          {rank.name}
        </p>
        <p style={{ ...mono, color:'var(--text-faint)' }} className="text-xs mt-1">
          {aura.toLocaleString()} AURA{nextRank ? ` · ${(nextRank.min - aura).toLocaleString()} TO ${nextRank.name.toUpperCase()}` : ' · MAX RANK'}
        </p>
      </div>

      <Card>
        <p className="text-xs uppercase tracking-widest mb-3" style={{ color: 'var(--text-faint)' }}>Stats</p>
        <div className="space-y-3">
          {Object.entries(STATS).map(([key, cfg]) => {
            const p = progressInLevel(data.stats[key].xp);
            const Icon = cfg.icon;
            return (
              <div key={key}>
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <Icon size={14} style={{ color: cfg.hex }} />
                    <span className="text-sm">{cfg.label}</span>
                    <span style={{ ...mono, background:cfg.hex+'22',color:cfg.hex }} className="text-xs px-1.5 py-0.5 rounded">
                      LVL {p.level}
                    </span>
                  </div>
                  <span style={{ ...mono, color:'var(--text-faint)' }} className="text-xs">
                    {p.inLevel}/{p.needed}
                  </span>
                </div>
                <ProgressBar percent={p.percent} color={cfg.hex} />
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <p className="text-xs uppercase tracking-widest mb-3" style={{ color: 'var(--text-faint)' }}>Streaks</p>
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(data.streaks).map(([k, s]) => (
            <div key={k} className="rounded-xl p-3 text-center" style={{ background: 'var(--bg-elev)', border: '1px solid var(--border-soft)' }}>
              <Flame size={16} className="mx-auto mb-1" style={{ color: s.current > 0 ? '#f97316' : 'var(--text-faint)' }} />
              <p style={serif} className="text-2xl">{s.current}</p>
              <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>{k} · best {s.best}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <p className="text-xs uppercase tracking-widest mb-3" style={{ color: 'var(--text-faint)' }}>Focus settings</p>
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm">Work duration</span>
          <div className="flex gap-1">
            {[15,25,45,50].map(m => (
              <button key={m} onClick={() => update('settings', s => ({ ...s, pomodoroWork: m }))}
                className="px-2.5 py-1 rounded-full text-xs"
                style={{
                  background: data.settings.pomodoroWork === m ? 'var(--text)' : 'var(--bg-elev)',
                  color: data.settings.pomodoroWork === m ? 'var(--bg)' : 'var(--text-dim)',
                  border: '1px solid var(--border)'
                }}>{m}m</button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm">Break duration</span>
          <div className="flex gap-1">
            {[3,5,10,15].map(m => (
              <button key={m} onClick={() => update('settings', s => ({ ...s, pomodoroBreak: m }))}
                className="px-2.5 py-1 rounded-full text-xs"
                style={{
                  background: data.settings.pomodoroBreak === m ? 'var(--text)' : 'var(--bg-elev)',
                  color: data.settings.pomodoroBreak === m ? 'var(--bg)' : 'var(--text-dim)',
                  border: '1px solid var(--border)'
                }}>{m}m</button>
            ))}
          </div>
        </div>
      </Card>

      <button
        onClick={async () => {
          if (!confirm('This will erase ALL your data. Are you sure?')) return;
          for (const k of STORAGE_KEYS) {
            try { localStorage.removeItem(`app:${k}`); } catch {}
          }
          localStorage.removeItem('app:geminiKey');
          location.reload();
        }}
        className="w-full rounded-full p-3 text-sm"
        style={{ background: 'transparent', color: '#ef4444', border: '1px solid #ef444433' }}
      >
        <RotateCcw size={14} className="inline mr-1" /> Reset all data
      </button>
    </div>
  );
}

// ============================================================
// FOCUS MODE — Pomodoro with XP rewards on completion.
// ============================================================
function FocusMode({ data, update, awardXP, onClose }) {
  const workMin = data.settings.pomodoroWork;
  const breakMin = data.settings.pomodoroBreak;
  const [phase, setPhase] = useState('work'); // 'work' | 'break'
  const [seconds, setSeconds] = useState(workMin * 60);
  const [running, setRunning] = useState(false);
  const [completedCycles, setCompletedCycles] = useState(0);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (!running) return;
    intervalRef.current = setInterval(() => {
      setSeconds(s => {
        if (s <= 1) {
          // Phase complete
          if (phase === 'work') {
            awardXP('intelligence', XP_REWARDS.studyPomodoro, 'focus session');
            update('focusLog', log => [...log, { id: uid(), date: today(), minutes: workMin, type: 'work' }]);
            setCompletedCycles(c => c + 1);
            setPhase('break');
            return breakMin * 60;
          } else {
            setPhase('work');
            setRunning(false);
            return workMin * 60;
          }
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(intervalRef.current);
  }, [running, phase, workMin, breakMin, awardXP, update]);

  const total = (phase === 'work' ? workMin : breakMin) * 60;
  const percent = ((total - seconds) / total) * 100;
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6"
      style={{ background: 'color-mix(in srgb, var(--bg) 96%, transparent)', backdropFilter: 'blur(20px)' }}
    >
      <button onClick={onClose} className="absolute top-6 right-6 p-2" style={{ color: 'var(--text-dim)' }}>
        <X size={24} />
      </button>

      <p className="text-xs uppercase tracking-[0.3em] mb-2" style={{ color: 'var(--text-faint)' }}>
        {phase === 'work' ? 'Deep focus' : 'Break'}
      </p>

      <div className="relative w-72 h-72 my-4">
        <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
          <circle cx="50" cy="50" r="46" fill="none" stroke="var(--border)" strokeWidth="1" />
          <circle
            cx="50" cy="50" r="46" fill="none"
            stroke={phase === 'work' ? STATS.intelligence.hex : '#f97316'}
            strokeWidth="2"
            strokeDasharray={`${percent * 2.89} 289`}
            strokeLinecap="round"
            className="transition-all duration-1000"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div style={{ ...serif, fontStyle: 'normal' }} className="text-7xl tabular-nums" >{mm}:{ss}</div>
          <p style={{ ...mono, color:'var(--text-faint)' }} className="text-xs mt-2">
            {completedCycles} CYCLE{completedCycles !== 1 ? 'S' : ''} TODAY
          </p>
        </div>
      </div>

      <div className="flex gap-3 mt-4">
        <button
          onClick={() => setRunning(r => !r)}
          className="px-8 py-3 rounded-full text-base font-medium flex items-center gap-2 transition-transform active:scale-95"
          style={{ background: 'var(--text)', color: 'var(--bg)' }}
        >
          {running ? <><Pause size={18} /> Pause</> : <><Play size={18} /> Start</>}
        </button>
        <button
          onClick={() => { setRunning(false); setSeconds((phase === 'work' ? workMin : breakMin) * 60); }}
          className="px-5 py-3 rounded-full text-sm"
          style={{ background: 'var(--bg-elev)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}
        >
          <RotateCcw size={16} />
        </button>
      </div>

      <p className="text-xs mt-6 text-center max-w-xs" style={{ color: 'var(--text-faint)' }}>
        {phase === 'work'
          ? 'Phone face-down. Tabs closed. You earn +30 XP Intelligence per cycle.'
          : <><Coffee size={12} className="inline" /> Stand up. Look out a window. Don't open social.</>}
      </p>
    </div>
  );
}

// ============================================================
// AURA HERO — Big headline card with aura score, rank, and stat bars.
// ============================================================
function AuraHero({ data, setFocusOpen }) {
  const aura = getAuraScore(data);
  const rank = getRank(aura);
  const nextRank = getNextRank(aura);
  const progress = nextRank
    ? ((aura - rank.min) / (nextRank.min - rank.min)) * 100
    : 100;

  return (
    <Card>
      <div className="flex items-start justify-between mb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            <Crown size={12} style={{ color: rank.color }} />
            <p className="text-[10px] uppercase tracking-[0.2em]" style={{ color: rank.color }}>
              {rank.name}
            </p>
          </div>
          <div className="flex items-baseline gap-2">
            <span style={serif} className="text-6xl leading-none">{aura.toLocaleString()}</span>
            <span style={{ ...mono, color: 'var(--text-faint)' }} className="text-[10px] uppercase tracking-widest">
              aura
            </span>
          </div>
          <p className="text-xs mt-1" style={{ color: 'var(--text-dim)' }}>{rank.desc}</p>
        </div>
        <button
          onClick={() => setFocusOpen(true)}
          className="px-4 py-2.5 rounded-full text-sm font-medium flex items-center gap-2 transition-transform active:scale-95 flex-shrink-0"
          style={{ background: 'var(--text)', color: 'var(--bg)' }}
        >
          <Zap size={16} strokeWidth={2.5} /> Focus
        </button>
      </div>

      {/* Rank progress bar */}
      <div className="mb-4">
        <div className="flex items-center justify-between text-[10px] mb-1" style={{ color: 'var(--text-faint)' }}>
          <span style={mono}>{rank.name.toUpperCase()}</span>
          <span style={mono}>
            {nextRank ? `${(nextRank.min - aura).toLocaleString()} TO ${nextRank.name.toUpperCase()}` : 'MAX RANK'}
          </span>
        </div>
        <ProgressBar percent={progress} color={rank.color} />
      </div>

      {/* Stat sub-bars — these are the four pillars that feed your aura */}
      <div className="grid grid-cols-2 gap-3">
        {Object.entries(STATS).map(([key, cfg]) => (
          <StatChip key={key} stat={key} xp={data.stats[key].xp} cfg={cfg} />
        ))}
      </div>
    </Card>
  );
}

// ============================================================
// DAILY QUESTS — 3 quests per day, computed from existing data.
// Completing them awards a one-time bonus when first checked.
// ============================================================
function DailyQuests({ data }) {
  const quests = getTodayQuests();
  const completed = quests.filter(q => evaluateQuest(q, data).done).length;

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Sparkles size={14} style={{ color: '#fbbf24' }} />
          <p className="text-xs uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>
            Daily Quests
          </p>
        </div>
        <span style={mono} className="text-xs" >
          <span style={{ color: completed === quests.length ? '#fbbf24' : 'var(--text-dim)' }}>
            {completed}/{quests.length}
          </span>
        </span>
      </div>
      <div className="space-y-2">
        {quests.map(q => {
          const { progress, done } = evaluateQuest(q, data);
          return (
            <div key={q.id} className="flex items-center gap-3">
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0"
                style={{
                  background: done ? '#fbbf24' : 'transparent',
                  border: `1.5px solid ${done ? '#fbbf24' : 'var(--border)'}`,
                  color: '#0a0a0b'
                }}
              >
                {done && <Check size={12} strokeWidth={3} />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm" style={{
                  color: done ? 'var(--text-faint)' : 'var(--text)',
                  textDecoration: done ? 'line-through' : 'none'
                }}>{q.label}</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <div className="flex-1 h-1 rounded-full overflow-hidden" style={{ background: 'var(--border-soft)' }}>
                    <div
                      className="h-full transition-all duration-500"
                      style={{
                        width: `${(progress / q.goal) * 100}%`,
                        background: done ? '#fbbf24' : 'var(--text-dim)'
                      }}
                    />
                  </div>
                  <span style={mono} className="text-[10px] flex-shrink-0" >
                    <span style={{ color: 'var(--text-faint)' }}>{progress}/{q.goal}</span>
                  </span>
                </div>
              </div>
              <span style={mono} className="text-[10px] flex-shrink-0">
                <span style={{ color: done ? '#fbbf24' : 'var(--text-faint)' }}>+{q.reward}</span>
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// ============================================================
// AI AGENT — Aura, the in-app coach. Uses the Anthropic API directly.
// Responds with JSON: { message, actions[] }. Actions mutate app data.
// ============================================================
function AIAgent({ data, update, awardXP, bumpStreak, onClose }) {
  // Gemini API key — stored in localStorage per device.
  const [apiKey, setApiKey] = useState(() => {
    try { return localStorage.getItem('app:geminiKey') || ''; } catch { return ''; }
  });
  const [keyInput, setKeyInput] = useState('');

  // If no key set, show setup screen first.
  if (!apiKey) {
    return (
      <div
        className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6"
        style={{ background: 'color-mix(in srgb, var(--bg) 96%, transparent)', backdropFilter: 'blur(20px)' }}
      >
        <button onClick={onClose} className="absolute top-6 right-6 p-2" style={{ color: 'var(--text-dim)' }}>
          <X size={24} />
        </button>
        <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4" style={{ background: '#fbbf24' + '22', color: '#fbbf24' }}>
          <Bot size={32} />
        </div>
        <h2 style={serif} className="text-3xl mb-2">Connect Aura</h2>
        <p className="text-sm text-center mb-6 max-w-sm" style={{ color: 'var(--text-dim)' }}>
          Aura uses Google's Gemini API, which has a free tier. Get a key at <span style={{ color: 'var(--text)' }}>aistudio.google.com/apikey</span> — takes 30 seconds. Your key stays on this device only.
        </p>
        <input
          value={keyInput}
          onChange={e => setKeyInput(e.target.value)}
          placeholder="Paste your Gemini API key..."
          className="w-full max-w-sm rounded-xl px-4 py-3 text-sm mb-3 focus:outline-none"
          style={{ background: 'var(--bg-elev)', border: '1px solid var(--border)', color: 'var(--text)' }}
        />
        <button
          onClick={() => {
            if (!keyInput.trim()) return;
            try { localStorage.setItem('app:geminiKey', keyInput.trim()); } catch {}
            setApiKey(keyInput.trim());
          }}
          disabled={!keyInput.trim()}
          className="w-full max-w-sm px-4 py-3 rounded-full text-sm font-medium disabled:opacity-40"
          style={{ background: 'var(--text)', color: 'var(--bg)' }}
        >
          Save key & start
        </button>
        <a
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs mt-4 underline"
          style={{ color: 'var(--text-faint)' }}
        >
          Open Google AI Studio →
        </a>
      </div>
    );
  }

  const initialGreeting = (() => {
    const name = data.profile.name;
    const rank = getRank(getAuraScore(data));
    const greetings = [
      `Hey${name ? ` ${name}` : ''}. I'm Aura. Tell me what you want done — I can add tasks, schedule workouts, log study sessions, anything.`,
      `${name || 'Hey'}. Aura here. You're at ${rank.name} rank. What's the move today?`,
      `What's up${name ? ` ${name}` : ''}? Tell me what to add, schedule, or log.`
    ];
    return greetings[Math.floor(Math.random() * greetings.length)];
  })();

  const [messages, setMessages] = useState([{ role: 'assistant', text: initialGreeting, actions: [] }]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  const send = async (overrideText) => {
    const text = (overrideText || input).trim();
    if (!text || loading) return;
    const userMsg = { role: 'user', text };
    const conversation = [...messages, userMsg];
    setMessages(conversation);
    setInput('');
    setLoading(true);

    // Build context for the agent — current snapshot of the user's world.
    const aura = getAuraScore(data);
    const rank = getRank(aura);
    const subjectsList = data.subjects.map(s => s.name).join(', ') || '(none yet)';
    const statsLine = Object.entries(data.stats)
      .map(([k, v]) => `${k} L${levelFromXP(v.xp)}`)
      .join(', ');
    const todayTasksCount = data.tasks.filter(t => t.date === today() && !t.completed).length;
    const workoutToday = data.workouts.find(w => w.date === today());
    const recentWorkouts = data.workouts.slice(-3).map(w => w.type).join(', ') || '(none)';

    const systemPrompt = `You are Aura, an in-app AI coach inside a personal life-OS app for a teen who is into self-improvement, gaming, and building things. You are warm, direct, and motivating — like a senior teammate, not cringe. Match the user's language: if they write in Hungarian, reply in Hungarian.

You can mutate the app by returning ACTIONS. Always respond with EXACTLY this JSON shape, no markdown, no extra text:

{
  "message": "1–3 sentence reply",
  "actions": [ { "type": "...", "data": { ... } } ]
}

ACTION TYPES (use these EXACT type strings and data fields):

- {"type":"add_task","data":{"title":"string","date":"YYYY-MM-DD (optional, defaults to today)"}}
- {"type":"add_event","data":{"title":"string","date":"YYYY-MM-DD","time":"HH:MM (optional)","category":"school|personal|workout|study|social","notes":"string (optional)"}}
- {"type":"add_subject","data":{"name":"string"}}
- {"type":"log_study","data":{"subjectName":"must match an existing subject","minutes":number}}
- {"type":"log_workout","data":{"type":"Push|Pull|Legs|Cardio|Climbing|Running"}}
- {"type":"add_friend","data":{"name":"string","birthday":"YYYY-MM-DD (optional)","notes":"string (optional)"}}
- {"type":"schedule_workout","data":{"type":"Push|Pull|Legs|Cardio|Climbing|Running","date":"YYYY-MM-DD","notes":"string (optional)"}}

Batch multiple actions when it makes sense (e.g. scheduling a whole week of climbing). If the user is just chatting or asking a question, use [] for actions and answer in message.

CURRENT CONTEXT:
- Today: ${today()}
- User name: ${data.profile.name || '(not set)'}
- Aura: ${aura}, Rank: ${rank.name}
- Stats: ${statsLine}
- Subjects: ${subjectsList}
- Tasks open today: ${todayTasksCount}
- Today's workout: ${workoutToday ? workoutToday.type : 'none'}
- Recent workouts: ${recentWorkouts}
- Workout streak: ${data.streaks.workout.current} days
- Study streak: ${data.streaks.study.current} days

Remember: JSON only. No prose outside the JSON. No code fences.`;

    try {
      // Call Gemini API. The key is stored locally per device.
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: conversation.map(m => ({
              role: m.role === 'user' ? 'user' : 'model',
              parts: [{ text: m.text }]
            })),
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 1024,
              responseMimeType: 'application/json'
            }
          })
        }
      );

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`API ${response.status}: ${errText.slice(0,120)}`);
      }
      const apiData = await response.json();

      const rawText = (apiData.candidates?.[0]?.content?.parts || [])
        .map(p => p.text || '')
        .join('\n')
        .trim();

      // Strip markdown fences if Claude wrapped the JSON despite instructions.
      const cleaned = rawText.replace(/^```json\s*|^```\s*|```\s*$/gm, '').trim();
      let parsed;
      try {
        parsed = JSON.parse(cleaned);
      } catch {
        // Fallback: maybe the JSON is embedded somewhere in the text.
        const match = cleaned.match(/\{[\s\S]*\}/);
        if (!match) throw new Error('No JSON found');
        parsed = JSON.parse(match[0]);
      }

      // Execute each action and collect confirmation labels.
      const actionLabels = (parsed.actions || []).map(a =>
        executeAction(a, { data, update, awardXP, bumpStreak })
      );

      setMessages(m => [...m, {
        role: 'assistant',
        text: parsed.message || '(no reply)',
        actions: actionLabels
      }]);
    } catch (err) {
      setMessages(m => [...m, {
        role: 'assistant',
        text: `Hit a snag: ${err.message}. Try again or rephrase?`,
        actions: []
      }]);
    } finally {
      setLoading(false);
    }
  };

  const suggestions = [
    'Plan climbing 3x this week',
    'Add 3 study sessions for tomorrow',
    'I just finished a run',
    "What should I work on right now?"
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col"
      style={{ background: 'color-mix(in srgb, var(--bg) 96%, transparent)', backdropFilter: 'blur(20px)' }}
    >
      {/* Header */}
      <div className="px-4 py-3 flex items-center justify-between flex-shrink-0" style={{ borderBottom: '1px solid var(--border-soft)' }}>
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-full flex items-center justify-center" style={{ background: '#fbbf24' + '22', color: '#fbbf24' }}>
            <Bot size={18} />
          </div>
          <div>
            <p style={serif} className="text-xl leading-none">Aura</p>
            <p className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>
              your in-app coach
            </p>
          </div>
        </div>
        <IconBtn onClick={onClose}><X size={18} /></IconBtn>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className="max-w-[85%] rounded-2xl px-3.5 py-2.5"
              style={{
                background: m.role === 'user' ? 'var(--text)' : 'var(--bg-card)',
                color: m.role === 'user' ? 'var(--bg)' : 'var(--text)',
                border: m.role === 'assistant' ? '1px solid var(--border-soft)' : 'none'
              }}
            >
              <p className="text-sm whitespace-pre-wrap">{m.text}</p>
              {m.actions && m.actions.length > 0 && (
                <div className="mt-2 pt-2 space-y-1" style={{ borderTop: '1px solid var(--border-soft)' }}>
                  {m.actions.map((label, j) => (
                    <div key={j} className="flex items-center gap-1.5 text-[11px]" style={{ color: '#10b981' }}>
                      <Check size={11} strokeWidth={2.5} />
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="rounded-2xl px-3.5 py-2.5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-soft)' }}>
              <Loader2 size={14} className="animate-spin" style={{ color: 'var(--text-dim)' }} />
            </div>
          </div>
        )}
      </div>

      {/* Suggestion chips (only show when conversation is fresh) */}
      {messages.length <= 1 && !loading && (
        <div className="px-4 pb-2 flex gap-1.5 overflow-x-auto flex-shrink-0">
          {suggestions.map(s => (
            <button
              key={s}
              onClick={() => send(s)}
              className="text-xs px-3 py-1.5 rounded-full whitespace-nowrap flex-shrink-0"
              style={{ background: 'var(--bg-card)', color: 'var(--text-dim)', border: '1px solid var(--border-soft)' }}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <div className="px-4 py-3 flex-shrink-0" style={{ borderTop: '1px solid var(--border-soft)' }}>
        <div className="flex items-center gap-2">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), send())}
            placeholder="Ask Aura anything…"
            disabled={loading}
            className="flex-1 rounded-full px-4 py-2.5 text-sm focus:outline-none"
            style={{ background: 'var(--bg-elev)', border: '1px solid var(--border)', color: 'var(--text)' }}
          />
          <button
            onClick={() => send()}
            disabled={loading || !input.trim()}
            className="w-10 h-10 rounded-full flex items-center justify-center transition-transform active:scale-90 disabled:opacity-40"
            style={{ background: 'var(--text)', color: 'var(--bg)' }}
          >
            <Send size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// SHARED COMPONENTS
// ============================================================
function Card({ children, className = '' }) {
  return (
    <div
      className={`rounded-2xl p-4 ${className}`}
      style={{ background: 'var(--bg-card)', border: '1px solid var(--border-soft)' }}
    >
      {children}
    </div>
  );
}

function Section({ title, action, children }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2 px-1">
        <h2 className="text-xs uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>{title}</h2>
        {action}
      </div>
      <div className="rounded-2xl p-3" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-soft)' }}>
        {children}
      </div>
    </div>
  );
}

function ProgressBar({ percent, color }) {
  return (
    <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--border-soft)' }}>
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{ width: `${Math.min(100, percent)}%`, background: color }}
      />
    </div>
  );
}

function StatChip({ stat, xp, cfg }) {
  const p = progressInLevel(xp);
  const Icon = cfg.icon;
  return (
    <div className="rounded-xl p-2.5" style={{ background: 'var(--bg-elev)', border: '1px solid var(--border-soft)' }}>
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-1.5">
          <Icon size={12} style={{ color: cfg.hex }} />
          <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-dim)' }}>{cfg.label}</span>
        </div>
        <span style={{ ...mono, color:cfg.hex }} className="text-[10px]">L{p.level}</span>
      </div>
      <ProgressBar percent={p.percent} color={cfg.hex} />
    </div>
  );
}

function StreakPill({ icon: Icon, label, count }) {
  const active = count > 0;
  return (
    <div className="rounded-xl p-2 text-center" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-soft)' }}>
      <div className="flex items-center justify-center gap-1.5">
        <Flame size={14} style={{ color: active ? '#f97316' : 'var(--text-faint)' }} />
        <span style={serif} className="text-xl">{count}</span>
      </div>
      <p className="text-[9px] uppercase tracking-wider mt-0.5" style={{ color: 'var(--text-faint)' }}>{label}</p>
    </div>
  );
}

function MiniCard({ icon: Icon, label, children, onClick }) {
  return (
    <button
      onClick={onClick}
      className="w-full text-left rounded-2xl p-3.5 transition-transform active:scale-[0.99]"
      style={{ background: 'var(--bg-card)', border: '1px solid var(--border-soft)' }}
    >
      <div className="flex items-center gap-2 mb-1.5">
        <Icon size={14} style={{ color: 'var(--text-faint)' }} />
        <span className="text-xs uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>{label}</span>
      </div>
      {children}
    </button>
  );
}

function TaskRow({ task, onToggle, onDelete }) {
  return (
    <div className="flex items-center gap-2 group">
      <button
        onClick={onToggle}
        className="w-5 h-5 rounded-full flex items-center justify-center transition-all flex-shrink-0"
        style={{
          background: task.completed ? 'var(--text)' : 'transparent',
          border: `1.5px solid ${task.completed ? 'var(--text)' : 'var(--border)'}`,
          color: 'var(--bg)'
        }}
      >
        {task.completed && <Check size={12} strokeWidth={3} />}
      </button>
      <span className="flex-1 text-sm" style={{
        textDecoration: task.completed ? 'line-through' : 'none',
        color: task.completed ? 'var(--text-faint)' : 'var(--text)'
      }}>
        {task.title}
      </span>
      <button onClick={onDelete} className="opacity-0 group-hover:opacity-100 transition-opacity p-1" style={{ color: 'var(--text-faint)' }}>
        <Trash2 size={12} />
      </button>
    </div>
  );
}

function QuickAddTask({ update }) {
  const [value, setValue] = useState('');
  const submit = () => {
    if (!value.trim()) return;
    update('tasks', ts => [...ts, { id: uid(), title: value.trim(), completed: false, date: today() }]);
    setValue('');
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex items-center gap-1">
      <input
        value={value}
        onChange={e => setValue(e.target.value)}
        placeholder="Add task…"
        className="bg-transparent text-xs focus:outline-none w-24 text-right"
        style={{ color: 'var(--text-dim)' }}
      />
      <button type="submit" className="p-1 rounded-full" style={{ background: 'var(--bg-elev)' }}>
        <Plus size={12} />
      </button>
    </form>
  );
}

function Empty({ text }) {
  return <p className="text-sm py-2 text-center" style={{ color: 'var(--text-faint)' }}>{text}</p>;
}

function IconBtn({ onClick, children }) {
  return (
    <button
      onClick={onClick}
      className="w-9 h-9 rounded-full flex items-center justify-center transition-colors"
      style={{ background: 'var(--bg-elev)', border: '1px solid var(--border-soft)', color: 'var(--text)' }}
    >
      {children}
    </button>
  );
}

function PrimaryButton({ onClick, children, className = '' }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2.5 rounded-full text-sm font-medium transition-transform active:scale-95 ${className}`}
      style={{ background: 'var(--text)', color: 'var(--bg)' }}
    >
      {children}
    </button>
  );
}

function Input({ placeholder, value, onChange, autoFocus }) {
  return (
    <input
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      autoFocus={autoFocus}
      className="w-full rounded-xl px-3 py-2.5 text-sm mb-2 focus:outline-none"
      style={{ background: 'var(--bg-elev)', border: '1px solid var(--border)', color: 'var(--text)' }}
    />
  );
}

function Modal({ children, onClose, title }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-0 sm:p-4" style={{ background: 'rgba(0,0,0,0.5)' }} onClick={onClose}>
      <div
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 max-h-[90vh] overflow-y-auto"
        style={{ background: 'var(--bg-elev)', border: '1px solid var(--border)' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h2 style={serif} className="text-2xl">{title}</h2>
          <IconBtn onClick={onClose}><X size={16} /></IconBtn>
        </div>
        {children}
      </div>
    </div>
  );
}

function Toast({ toast }) {
  const cfg = toast.stat ? STATS[toast.stat] : null;
  return (
    <div
      className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-sm flex items-center gap-2"
      style={{
        background: cfg ? cfg.hex + 'ee' : 'var(--text)',
        color: cfg ? '#fff' : 'var(--bg)',
        animation: 'slideDown 0.3s ease-out'
      }}
    >
      <Sparkles size={14} />
      {toast.msg}
      <style>{`@keyframes slideDown { from { opacity: 0; transform: translate(-50%, -10px); } to { opacity: 1; transform: translate(-50%, 0); } }`}</style>
    </div>
  );
}
