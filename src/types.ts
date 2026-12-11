export interface Exercise {
  id: string;
  name: string;
  createdAt: number;
  /** Links to the bundled exercise library (instructions + animation). */
  catalogId?: string;
}

export type BodyMetric = 'weight' | 'chest' | 'arms' | 'upperBelly' | 'belly' | 'waist' | 'quads';

/** One day's body measurements. Weight in kg, everything else in inches. */
export interface Measurement {
  id: string;
  /** Local calendar date, YYYY-MM-DD. One entry per date. */
  date: string;
  createdAt: number;
  values: Partial<Record<BodyMetric, number>>;
}

export type PRKind = 'weight' | 'e1rm';

export interface SetEntry {
  id: string;
  weight: number; // kg
  reps: number;
  completedAt: number;
  /** Set when this set beat the exercise's previous best. */
  pr?: PRKind;
}

export interface WorkoutExercise {
  id: string;
  exerciseId: string;
  sets: SetEntry[];
  /** Planned number of sets when started from a template. */
  targetSets?: number;
}

/** A saved routine: which exercises to do and how many sets of each. */
export interface Template {
  id: string;
  name: string;
  createdAt: number;
  lastUsedAt?: number;
  exercises: { exerciseId: string; sets: number }[];
}

export interface Workout {
  id: string;
  name: string;
  startedAt: number;
  finishedAt: number;
  exercises: WorkoutExercise[];
}

export interface SetDraft {
  weight: string;
  reps: string;
}

/** The in-progress workout. Saved on every change so it survives refreshes and app restarts. */
export interface ActiveWorkout {
  id: string;
  name: string;
  startedAt: number;
  exercises: WorkoutExercise[];
  currentIndex: number;
  /** Unsaved numbers typed for the next set, keyed by WorkoutExercise id. */
  drafts: Record<string, SetDraft>;
  rest: { endsAt: number; duration: number } | null;
}

export interface Settings {
  restSeconds: number;
  weightStep: number;
  autoStartRest: boolean;
  vibrate: boolean;
  sound: boolean;
  keepAwake: boolean;
  /** Planned training weekdays, 0 = Monday … 6 = Sunday. Empty means no weekly goal. */
  trainingDays: number[];
}

export type SupplementUnit = 'g' | 'mg' | 'mcg' | 'IU' | 'ml' | 'scoop' | 'capsule' | 'tablet';
export type SupplementTiming = 'morning' | 'pre-workout' | 'post-workout' | 'with-meals' | 'evening' | 'bedtime';

/** A supplement the user takes. */
export interface Supplement {
  id: string;
  name: string;
  /** Amount per dose, e.g. 5 (g). Optional. */
  dose?: number;
  unit: SupplementUnit;
  /** Doses per day, 1–6. */
  timesPerDay: number;
  timing?: SupplementTiming;
  /** Only due on training days (planned weekly-goal days or days with a workout). */
  trainingDaysOnly?: boolean;
  /** Paused supplements stay in history but leave the daily checklist. */
  paused?: boolean;
  createdAt: number;
}

/** One dose taken. */
export interface SupplementLog {
  id: string;
  supplementId: string;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  takenAt: number;
}

export interface AppData {
  schemaVersion: 1;
  exercises: Exercise[];
  workouts: Workout[];
  measurements: Measurement[];
  templates: Template[];
  supplements: Supplement[];
  supplementLogs: SupplementLog[];
  settings: Settings;
}

export type Route = 'home' | 'workout' | 'history' | 'progress' | 'body' | 'library' | 'achievements' | 'supplements' | 'settings';
