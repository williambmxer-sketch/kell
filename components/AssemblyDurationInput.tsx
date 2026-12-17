import React from 'react';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';

type Duration = { hours: string; minutes: string };

export default function AssemblyDurationInput({ value, onChange, valid, onReset }: {
  value: Duration;
  onChange: (value: Duration) => void;
  valid: boolean;
  onReset: () => void;
}) {
  const step = (field: keyof Duration, delta: number) => {
    const total = (Number(value.hours) || 0) * 60 + (Number(value.minutes) || 0);
    const next = Math.max(1, Math.min(99 * 60 + 59, total + delta * (field === 'hours' ? 60 : 1)));
    onChange({ hours: String(Math.floor(next / 60)), minutes: String(next % 60).padStart(2, '0') });
  };
  const field = (key: keyof Duration, label: string) => (
    <div className="flex items-center gap-1">
      <input aria-label={label} inputMode="numeric" type="text" maxLength={2} value={value[key]}
        onFocus={e => e.currentTarget.select()}
        onChange={e => {
          const next = e.target.value;
          if (/^\d{1,2}$/.test(next) && (key === 'hours' || Number(next) < 60)) onChange({ ...value, [key]: next });
        }}
        onBlur={() => { if (value[key] !== '' && (key === 'hours' || Number(value[key]) < 60)) onChange({ ...value, [key]: key === 'minutes' ? value[key].padStart(2, '0') : String(Number(value[key])) }); }}
        className="w-10 rounded-md border border-indigo-200 bg-indigo-50 px-1 py-1 text-center text-sm font-bold tabular-nums text-indigo-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300" />
      <span className="text-xs text-slate-600 dark:text-dark-secondary">{key === 'hours' ? 'h' : 'min'}</span>
      <div className="flex flex-col">
        <button type="button" aria-label={`Aumentar ${label.toLowerCase()}`} onClick={() => step(key, 1)} className="rounded text-indigo-600 hover:bg-indigo-100 dark:text-indigo-300 dark:hover:bg-indigo-500/20"><ChevronUp className="h-3.5 w-3.5" /></button>
        <button type="button" aria-label={`Diminuir ${label.toLowerCase()}`} onClick={() => step(key, -1)} className="rounded text-indigo-600 hover:bg-indigo-100 dark:text-indigo-300 dark:hover:bg-indigo-500/20"><ChevronDown className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  );
  return <fieldset className="assembly-duration-input shrink-0 rounded-xl border border-indigo-200 bg-white px-3 py-2 dark:border-indigo-500/30 dark:bg-dark-card">
    <legend className="px-1 text-[9px] font-bold uppercase tracking-wide text-slate-600 dark:text-dark-secondary">Tempo de montagem</legend>
    <div className="flex items-center gap-3">{field('hours', 'Horas')}{field('minutes', 'Minutos')}
      <button type="button" onClick={onReset} aria-label="Restaurar tempo padrão do câmbio" title="Restaurar tempo padrão do câmbio"
        className="flex items-center gap-1 rounded-md p-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-100 dark:text-indigo-300 dark:hover:bg-indigo-500/20"><RotateCcw size={16} /> <span>Restaurar</span></button>
    </div>
    {!valid && <p className="mt-1 text-xs text-red-700 dark:text-red-300">Duração inválida</p>}
  </fieldset>;
}
