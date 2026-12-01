import { useState } from 'react';
import { useDekNav } from '../context/DekNav';
import type { NextStepPlan, StepDays, StepDiscipline, UserProfile } from '../types/dek';
import {
  STEP_DAYS,
  STEP_DISCIPLINES,
  createNextStep,
  formatRemaining,
  stepQuota,
  stepStatus,
  stepTotals,
} from '../utils/nextStep';
import { getLevelInfo } from '../utils/progression';
import { BottomSheet, Button, ProgressBar } from './ui/kit';

interface NextStepSheetProps {
  open: boolean;
  onClose: () => void;
  user: UserProfile;
  /** `undefined` efface le programme. */
  onChange: (plan: NextStepPlan | undefined) => void;
}

export function NextStepSheet({ open, onClose, user, onChange }: NextStepSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Prochaine étape">
      {user.nextStep ? (
        <PlanProgress user={user} plan={user.nextStep} onClose={onClose} onClear={() => onChange(undefined)} />
      ) : (
        <PlanSetup user={user} onStart={onChange} />
      )}
    </BottomSheet>
  );
}

/** Choix du délai, des disciplines et de leurs heures. */
function PlanSetup({ user, onStart }: { user: UserProfile; onStart: (plan: NextStepPlan) => void }) {
  const level = getLevelInfo(user.xp);
  const [days, setDays] = useState<StepDays>(2);
  const [choices, setChoices] = useState(() =>
    STEP_DISCIPLINES.map((d) => ({ id: d.id, on: true, time: d.defaultTime })),
  );
  const chosen = choices.filter((c) => c.on);

  const patch = (id: StepDiscipline, change: { on?: boolean; time?: string }) =>
    setChoices((list) => list.map((c) => (c.id === id ? { ...c, ...change } : c)));

  return (
    <div className="space-y-4">
      <p className="text-[14px] font-medium leading-5 text-mute">
        Objectif : <span className="text-fg">niveau {level.level + 1}</span>. Il te manque{' '}
        <span className="num text-fg">{level.xpToNext}</span> XP. Choisis ton délai, tes disciplines et tes
        heures.
      </p>

      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Délai">
        {STEP_DAYS.map((d) => (
          <button
            key={d.days}
            type="button"
            role="radio"
            aria-checked={days === d.days}
            onClick={() => setDays(d.days)}
            className={`h-11 rounded-full text-[14px] font-bold transition active:scale-95 ${
              days === d.days ? 'bg-lime text-on-lime' : 'bg-tile text-mute'
            }`}
          >
            {d.label}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {choices.map((c) => {
          const meta = STEP_DISCIPLINES.find((d) => d.id === c.id)!;
          const quota = stepQuota(c.id, days, c.on ? chosen.length : chosen.length + 1);
          return (
            <div key={c.id} className="flex items-center gap-3 rounded-[20px] bg-tile p-3">
              <button
                type="button"
                role="switch"
                aria-checked={c.on}
                aria-label={meta.label}
                onClick={() => patch(c.id, { on: !c.on })}
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${c.on ? 'bg-lime' : 'bg-rim'}`}
              >
                <span
                  className={`absolute top-0.5 h-6 w-6 rounded-full transition-all ${
                    c.on ? 'left-[22px] bg-on-lime' : 'left-0.5 bg-fg'
                  }`}
                />
              </button>
              <div className="min-w-0 flex-1">
                <div className={`text-[14px] font-bold leading-5 ${c.on ? 'text-fg' : 'text-mute'}`}>{meta.label}</div>
                <div className="text-[12px] font-medium text-mute">
                  {quota} {meta.unit[quota > 1 ? 1 : 0]}
                </div>
              </div>
              <input
                type="time"
                aria-label={`Heure prévue : ${meta.label}`}
                value={c.time}
                disabled={!c.on}
                onChange={(e) => patch(c.id, { time: e.target.value })}
                className="num h-10 shrink-0 rounded-2xl bg-card px-2 text-[14px] font-semibold text-fg outline-none [color-scheme:dark] focus:ring-1 focus:ring-lime disabled:opacity-40"
              />
            </div>
          );
        })}
      </div>

      <Button
        fullWidth
        disabled={chosen.length === 0}
        onClick={() => onStart(createNextStep(user.xp, days, chosen))}
      >
        Let’s go
      </Button>
    </div>
  );
}

/** Suivi du programme : quotas, heures, temps restant. */
function PlanProgress({
  user,
  plan,
  onClose,
  onClear,
}: {
  user: UserProfile;
  plan: NextStepPlan;
  onClose: () => void;
  onClear: () => void;
}) {
  const nav = useDekNav();
  const [confirmStop, setConfirmStop] = useState(false);
  const [now] = useState(() => Date.now());
  const status = stepStatus(plan, now);
  const totals = stepTotals(plan);
  const reached = getLevelInfo(user.xp).level >= plan.targetLevel;

  const go = (id: StepDiscipline) => {
    onClose();
    if (id === 'outdoor') nav.goTab('missions');
    else if (id === 'seance') nav.goTab('workouts');
    else nav.openArena(id);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-[20px] bg-tile p-4">
        <div className="flex items-baseline justify-between gap-3">
          <div className="text-[18px] font-bold leading-6 text-fg">
            {status === 'done' ? 'Étape réussie' : status === 'expired' ? 'Délai dépassé' : `Reste ${formatRemaining(plan.deadline - now)}`}
          </div>
          <span className="num text-[13px] font-semibold text-mute">
            <span className="text-fg">{totals.done}</span> / {totals.quota}
          </span>
        </div>
        <ProgressBar value={(totals.done / totals.quota) * 100} className="mt-3" />
        <div className="mt-2 text-[13px] font-medium text-mute">
          {reached ? `Niveau ${plan.targetLevel} atteint` : `Objectif : niveau ${plan.targetLevel}`}
        </div>
      </div>

      <div className="space-y-2">
        {plan.items.map((it) => {
          const meta = STEP_DISCIPLINES.find((d) => d.id === it.id)!;
          const complete = it.done >= it.quota;
          return (
            <div key={it.id} className="flex items-center gap-3 rounded-[20px] bg-tile p-3">
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-bold leading-5 text-fg">{meta.label}</div>
                <div className="text-[12px] font-medium text-mute">
                  {it.time ? `Prévu à ${it.time} · ` : ''}
                  <span className="num text-fg">{it.done}</span> / {it.quota} {meta.unit[it.quota > 1 ? 1 : 0]}
                </div>
              </div>
              {complete ? (
                <span className="shrink-0 text-[13px] font-bold text-lime">Fait</span>
              ) : (
                status === 'active' && (
                  <button
                    type="button"
                    onClick={() => go(it.id)}
                    className="h-9 shrink-0 rounded-full bg-lime px-4 text-[13px] font-bold text-on-lime transition active:scale-95"
                  >
                    Y aller
                  </button>
                )
              )}
            </div>
          );
        })}
      </div>

      {status === 'active' ? (
        <Button variant="ghost" fullWidth onClick={() => (confirmStop ? onClear() : setConfirmStop(true))}>
          {confirmStop ? 'Confirmer : arrêter ce programme' : 'Arrêter ce programme'}
        </Button>
      ) : (
        <Button fullWidth onClick={onClear}>
          Nouvelle étape
        </Button>
      )}
    </div>
  );
}
