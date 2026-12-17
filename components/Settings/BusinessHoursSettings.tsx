import React, { useContext, useState } from 'react';
import { Clock } from 'lucide-react';
import { WorkshopContext } from '../../App';
import { SettingsSaveButton, settingsInput, settingsPanel, useSaveSettings } from './SettingsSection';

const days = [
    ['segunda', 'Segunda-feira'], ['terca', 'Terça-feira'], ['quarta', 'Quarta-feira'],
    ['quinta', 'Quinta-feira'], ['sexta', 'Sexta-feira'], ['sabado', 'Sábado'], ['domingo', 'Domingo']
] as const;

type Hours = Record<string, { ativo: boolean; inicio: string; fim: string }>;

const BusinessHoursSettings: React.FC = () => {
    const { settings } = useContext(WorkshopContext);
    const [hours, setHours] = useState<Hours>(() => {
        const defaults = Object.fromEntries(days.map(([key]) => [key, { ativo: true, inicio: '08:00', fim: '18:00' }]));
        let existing: unknown = settings?.horario_funcionamento;
        if (typeof existing === 'string') {
            try {
                existing = JSON.parse(existing);
            } catch {
                existing = {};
            }
        }
        return { ...defaults, ...(existing && typeof existing === 'object' ? existing : {}) };
    });
    const { save, saving, saved, setSaved } = useSaveSettings();
    const changeDay = (key: string, changes: Partial<Hours[string]>) => {
        setHours(previous => ({ ...previous, [key]: { ...previous[key], ...changes } }));
        setSaved(false);
    };

    return <form className="max-w-4xl space-y-4" onSubmit={async event => {
        event.preventDefault();
        await save({ horario_funcionamento: hours });
    }}>
        <section className={settingsPanel}>
            <div className="mb-5 flex items-start gap-3">
                <div className="rounded-lg bg-indigo-100 p-2 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                    <Clock className="h-5 w-5" />
                </div>
                <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-dark-text">Horário de funcionamento</h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-dark-secondary">Defina os dias e horários disponíveis para a agenda da oficina.</p>
                </div>
            </div>
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-dark-border dark:border-dark-border">
                {days.map(([key, label]) => {
                    const day = hours[key];
                    return <div key={key} className="flex flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-4">
                        <div className="flex items-center gap-3">
                            <button type="button" role="switch" aria-checked={day.ativo} aria-label={'Funcionamento em ' + label}
                                onClick={() => changeDay(key, { ativo: !day.ativo })}
                                className="business-hours-switch">
                                <span aria-hidden="true" />
                            </button>
                            <span className="text-sm font-semibold text-slate-700 dark:text-dark-text">{label}</span>
                        </div>
                        {day.ativo ? <div className="flex items-center gap-2">
                            <input type="time" required aria-label={'Início de ' + label} className={settingsInput + ' max-w-32'}
                                value={day.inicio} onChange={event => changeDay(key, { inicio: event.target.value })} />
                            <span className="text-xs text-slate-500 dark:text-dark-secondary">até</span>
                            <input type="time" required aria-label={'Fim de ' + label} className={settingsInput + ' max-w-32'}
                                value={day.fim} onChange={event => changeDay(key, { fim: event.target.value })} />
                        </div> : <span className="text-xs text-slate-500 dark:text-dark-secondary">Fechado</span>}
                    </div>;
                })}
            </div>
        </section>
        <div className="flex justify-end"><SettingsSaveButton saving={saving} saved={saved} /></div>
    </form>;
};

export default BusinessHoursSettings;
