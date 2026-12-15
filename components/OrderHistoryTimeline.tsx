import React from 'react';
import { History } from 'lucide-react';
import { getHistoryDate, getHistoryPresentation } from '../utils/orderHistoryPresentation';
import type { GroupedOrderHistory, HistoryTone } from '../utils/orderHistoryPresentation';

const tones: Record<HistoryTone, { dot: string; label: string }> = {
  neutral: { dot: 'border-slate-400 dark:border-slate-500', label: 'text-slate-700 dark:text-dark-secondary' },
  green: { dot: 'border-emerald-500', label: 'text-emerald-700 dark:text-emerald-400' },
  blue: { dot: 'border-sky-500', label: 'text-sky-700 dark:text-sky-400' },
  violet: { dot: 'border-violet-500', label: 'text-violet-700 dark:text-violet-400' },
  amber: { dot: 'border-amber-500', label: 'text-amber-700 dark:text-amber-400' },
  red: { dot: 'border-rose-500', label: 'text-rose-700 dark:text-rose-400' }
};

const OrderHistoryTimeline: React.FC<{ entries: GroupedOrderHistory[] }> = ({ entries }) => {
  if (!entries.length) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-200 dark:border-dark-border p-4 text-slate-600 dark:text-dark-secondary">
        <History size={19} aria-hidden="true" />
        <p className="text-sm">Sem histórico registrado.</p>
      </div>
    );
  }

  const dates = entries.map(entry => getHistoryDate(entry.timestamp));
  const total = entries.reduce((sum, entry) => sum + entry.count, 0);
  return (
    <section aria-label="Histórico da ordem">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-dark-text">Linha do tempo</h3>
        <span className="text-xs text-slate-600 dark:text-dark-muted">{total} {total === 1 ? 'registro' : 'registros'}</span>
      </div>
      <ol aria-label="Eventos do mais recente ao mais antigo">
        {entries.map((entry, index) => {
          const date = dates[index];
          const firstOfDay = index === 0 || dates[index - 1].key !== date.key;
          const last = index === entries.length - 1;
          const { label, tone, description } = getHistoryPresentation(entry);
          const style = tones[tone];
          return (
            <li key={entry.id} className="grid grid-cols-[2rem_0.75rem_minmax(0,1fr)] gap-x-1.5 pb-2 last:pb-0">
              <div className="pt-2 text-left">
                {firstOfDay && (
                  <div title={date.full}>
                    <p className="text-base font-bold leading-5 text-slate-900 dark:text-dark-text">{date.day}</p>
                    <p className="text-[11px] leading-4 text-slate-600 dark:text-dark-muted">{date.month}</p>
                    {date.year && date.year !== String(new Date().getFullYear()) &&
                      <p className="text-[10px] leading-3 text-slate-600 dark:text-dark-muted">{date.year}</p>}
                  </div>
                )}
              </div>
              <div className="relative" aria-hidden="true">
                <span className="absolute left-1/2 w-px -translate-x-1/2 bg-slate-200 dark:bg-dark-border-strong"
                  style={{ top: index === 0 ? 18 : 0, bottom: last ? undefined : 0, height: last ? (index === 0 ? 0 : 18) : undefined }} />
                <span className={`absolute left-1/2 top-[13px] h-2.5 w-2.5 -translate-x-1/2 rounded-full border-2 bg-white dark:bg-dark-card ${style.dot}`} />
              </div>
              <article className="min-w-0 rounded-lg border border-slate-200 dark:border-dark-border bg-slate-50 dark:bg-dark-primary px-3 py-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <h4 className={`text-sm font-semibold leading-5 ${style.label}`}>{label}</h4>
                    {entry.count > 1 && <span title={`${entry.count} registros no mesmo minuto`}
                      className="rounded-full bg-slate-200 dark:bg-dark-elevated px-1.5 text-[10px] font-semibold text-slate-700 dark:text-dark-secondary">×{entry.count}</span>}
                  </div>
                  <time dateTime={date.key === 'unknown' ? undefined : entry.timestamp} title={date.full}
                    className="shrink-0 font-mono text-[11px] leading-5 text-slate-600 dark:text-dark-muted">{date.time}</time>
                </div>
                {description && <p className="mt-0.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-700 dark:text-dark-secondary">{description}</p>}
              </article>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

export default OrderHistoryTimeline;
