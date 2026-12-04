export interface Exercise {
  id: string;
  name: string;
  createdAt: number;
}

export interface SetEntry {
  id: string;
  weight: number; // kg
  reps: number;
  completedAt: number;
}

export interface WorkoutExercise {
  id: string;
  exerciseId: string;
  sets: SetEntry[];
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
}

export interface AppData {
  schemaVersion: 1;
  exercises: Exercise[];
  workouts: Workout[];
  settings: Settings;
}

export type Route = 'home' | 'workout' | 'history' | 'progress' | 'settings';
