// « Prochaine étape » : programme à quota et délai pour monter de niveau.

import type { NextStepPlan, StepDays, StepDiscipline } from '../types/dek';
import { levelForXp } from './progression';

const DAY_MS = 86_400_000;

export const STEP_DAYS: { days: StepDays; label: string }[] = [
  { days: 2, label: 'En 2 jours' },
  { days: 7, label: 'En 1 semaine' },
];

export const STEP_DISCIPLINES: {
  id: StepDiscipline;
  label: string;
  unit: [singular: string, plural: string];
  defaultTime: string;
  /** Nombre d'activités à valider selon le délai */
  quota: Record<StepDays, number>;
}[] = [
  { id: 'outdoor', label: 'Outdoor', unit: ['mission réussie', 'missions réussies'], defaultTime: '06:00', quota: { 2: 1, 7: 3 } },
  { id: 'seance', label: 'Séances guidées', unit: ['séance validée', 'séances validées'], defaultTime: '18:00', quota: { 2: 1, 7: 3 } },
  { id: 'house', label: 'Défi House', unit: ['victoire', 'victoires'], defaultTime: '19:00', quota: { 2: 1, 7: 2 } },
  { id: 'gym', label: 'Gym Buddy', unit: ['séance en duo', 'séances en duo'], defaultTime: '17:00', quota: { 2: 1, 7: 2 } },
];

/**
 * Quota d'une discipline. Au moins deux activités au total : à elles deux elles rapportent
 * toujours plus qu'un niveau, même si une seule discipline est choisie.
 */
export function stepQuota(id: StepDiscipline, days: StepDays, chosenCount: number): number {
  const base = STEP_DISCIPLINES.find((d) => d.id === id)?.quota[days] ?? 1;
  return chosenCount === 1 ? Math.max(2, base) : base;
}

export function createNextStep(
  xp: number,
  days: StepDays,
  chosen: { id: StepDiscipline; time: string }[],
  now: number = Date.now(),
): NextStepPlan {
  return {
    startedAt: now,
    deadline: now + days * DAY_MS,
    days,
    targetLevel: levelForXp(xp) + 1,
    items: chosen.map(({ id, time }) => ({ id, time, quota: stepQuota(id, days, chosen.length), done: 0 })),
  };
}

/** Compte une activité réussie dans le programme (rien après le délai ni au-delà du quota). */
export function advanceNextStep(
  plan: NextStepPlan | undefined,
  id: StepDiscipline,
  now: number = Date.now(),
): NextStepPlan | undefined {
  if (!plan || now > plan.deadline) return plan;
  return {
    ...plan,
    items: plan.items.map((it) => (it.id === id && it.done < it.quota ? { ...it, done: it.done + 1 } : it)),
  };
}

export function stepTotals(plan: NextStepPlan): { done: number; quota: number } {
  return plan.items.reduce(
    (acc, it) => ({ done: acc.done + it.done, quota: acc.quota + it.quota }),
    { done: 0, quota: 0 },
  );
}

export function stepStatus(plan: NextStepPlan, now: number = Date.now()): 'active' | 'done' | 'expired' {
  if (plan.items.every((it) => it.done >= it.quota)) return 'done';
  return now > plan.deadline ? 'expired' : 'active';
}

/** « 1 j 5 h », « 5 h 12 min » ou « 12 min ». */
export function formatRemaining(ms: number): string {
  const totalMin = Math.max(0, Math.ceil(ms / 60_000));
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const min = totalMin % 60;
  if (d > 0) return `${d} j ${h} h`;
  if (h > 0) return `${h} h ${min} min`;
  return `${min} min`;
}

/** Vérifie un programme relu depuis le stockage du téléphone. */
export function isValidNextStep(v: unknown): v is NextStepPlan {
  if (!v || typeof v !== 'object') return false;
  const p = v as Partial<NextStepPlan>;
  return (
    typeof p.deadline === 'number' &&
    typeof p.targetLevel === 'number' &&
    Array.isArray(p.items) &&
    p.items.length > 0 &&
    p.items.every(
      (it) =>
        !!it &&
        STEP_DISCIPLINES.some((d) => d.id === it.id) &&
        typeof it.time === 'string' &&
        typeof it.quota === 'number' &&
        typeof it.done === 'number',
    )
  );
}
