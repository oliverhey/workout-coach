// Exercise tags (equipment + muscle group) and a small library of common exercises.
// Tags are inferred from the name; corrections are stored per exercise in state.exTags.
import { state } from './store.js';
import { db } from './db.js';

export const EQUIPMENT = [
  ['band', 'Bands'], ['dumbbell', 'Dumbbell'], ['barbell', 'Barbell'], ['cable', 'Cable'],
  ['machine', 'Machine'], ['bodyweight', 'Bodyweight'], ['other', 'Other'],
];
export const MUSCLES = [
  ['chest', 'Chest'], ['back', 'Back'], ['shoulders', 'Shoulders'], ['biceps', 'Biceps'],
  ['triceps', 'Triceps'], ['legs', 'Legs'], ['core', 'Core'], ['other', 'Other'],
];
export const EQ_LABEL = Object.fromEntries(EQUIPMENT);
export const MU_LABEL = Object.fromEntries(MUSCLES);

const key = n => String(n || '').trim().toLowerCase().replace(/\s+/g, ' ');

export function inferEquipment(name) {
  const l = key(name);
  if (/\bbands?\b|bandit/.test(l)) return 'band';
  if (/\btrx\b/.test(l)) return 'bodyweight';
  if (/hammer strength|technogym|machine|leg press|leg extension|leg curl|pec deck|butterfly|calf raise|assisted|smith/.test(l)) return 'machine';
  if (/cable|pulldown|pull ?down|pushdown|push ?down|\brope\b|straight-arm|face pull|crossover/.test(l)) return 'cable';
  if (/dumbbell|\bdb\b|hammer curl|goblet|kickback|arnold|concentration|split squat|lunge/.test(l)) return 'dumbbell';
  if (/barbell|ez-bar|ez bar|\bsz\b|skull|t-bar|deadlift|squat|hip thrust|close-grip bench|preacher/.test(l)) return 'barbell';
  if (/bodyweight|push-?up|pull-?up|chin-?up|\bdips?\b|plank|crunch|sit-?up|leg raise|burpee/.test(l)) return 'bodyweight';
  return 'other';
}

export function inferMuscle(name) {
  const l = key(name);
  if (/rear delt|reverse pec|reverse fly|face pull|pull-apart/.test(l)) return 'shoulders';
  if (/\bleg\b|leg |squat|lunge|calf|deadlift|hip thrust|glute|hamstring|quad/.test(l) && !/leg raise/.test(l)) return 'legs';
  if (/curl/.test(l)) return 'biceps';
  if (/tricep|pushdown|push ?down|skull|nose|\bdips?\b|kickback|close-grip bench|overhead.*extension|db extension/.test(l)) return 'triceps';
  if (/shoulder|lateral raise|front raise|overhead press|military|arnold|upright row/.test(l)) return 'shoulders';
  if (/\brows?\b|pulldown|pull ?down|pull-?up|chin-?up|\blat\b|t-bar|straight-arm|pullover/.test(l)) return 'back';
  if (/chest|bench|\bfly|flys|flies|butterfly|pec deck|crossover|push-?up|incline.*press|flat.*press|dumbbell press/.test(l)) return 'chest';
  if (/plank|crunch|\babs?\b|core|sit-?up|leg raise|russian twist|pallof/.test(l)) return 'core';
  return 'other';
}

export function tagsOf(name) {
  const o = (state.exTags || {})[key(name)] || {};
  return { equip: o.equip || inferEquipment(name), muscle: o.muscle || inferMuscle(name), custom: !!(o.equip || o.muscle) };
}

export async function setTags(name, equip, muscle) {
  state.exTags = state.exTags || {};
  const k = key(name);
  const auto = { equip: inferEquipment(name), muscle: inferMuscle(name) };
  const o = {};
  if (equip && equip !== auto.equip) o.equip = equip;
  if (muscle && muscle !== auto.muscle) o.muscle = muscle;
  if (Object.keys(o).length) state.exTags[k] = o; else delete state.exTags[k];
  await db.set('exTags', state.exTags);
}

export async function loadTags() { state.exTags = (await db.get('exTags')) || {}; }

// Default load type for an exercise with no history.
export const loadForEquip = eq => (eq === 'band' ? 'band' : eq === 'bodyweight' ? 'bw' : 'kg');

// Common exercises you haven't logged yet (shown when searching or filtering).
export const LIBRARY = [
  'Push-Up', 'Pull-Up', 'Chin-Up', 'Plank', 'Hanging Leg Raise', 'Cable Crunch',
  'Barbell Back Squat', 'Romanian Deadlift', 'Hip Thrust', 'Goblet Squat', 'Bulgarian Split Squat', 'Walking Lunge',
  'Face Pull', 'Cable Lateral Raise', 'Arnold Press', 'Barbell Overhead Press', 'Upright Row',
  'Preacher Curl', 'Concentration Curl', 'Close-Grip Bench Press', 'Dumbbell Kickback',
  'Dumbbell Pullover', 'Chest-Supported Dumbbell Row', 'Cable Crossover',
  'Band Pull-Apart', 'Band Face Pull', 'Band Squat', 'Band Romanian Deadlift', 'Band Lat Pulldown', 'Band Lateral Raise',
  'TRX Row', 'TRX Push-Up', 'TRX Squat',
];
