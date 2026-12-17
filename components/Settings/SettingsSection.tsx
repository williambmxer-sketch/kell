import React, { useContext, useState } from 'react';
import { Check, Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { WorkshopContext } from '../../App';
import { updateSettings } from '../../services/supabase';
import { WorkshopSettings } from '../../types';

export const settingsPanel = 'rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-card p-4 sm:p-6';
export const settingsInput = 'w-full min-w-0 rounded-lg border border-slate-200 dark:border-dark-border bg-slate-50 dark:bg-dark-primary px-3 py-2.5 text-sm text-slate-800 dark:text-dark-text outline-none focus:ring-2 focus:ring-indigo-500';

export function SettingsField({ label, children, className = '' }: {
    label: string; children: React.ReactNode; className?: string;
}) {
    return <label className={'block min-w-0 ' + className}>
        <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-dark-secondary">{label}</span>
        {children}
    </label>;
}

export function useSaveSettings() {
    const context = useContext(WorkshopContext);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const save = async (changes: Partial<WorkshopSettings>) => {
        if (!context.settings) {
            toast.error('Configuração da oficina indisponível.');
            return false;
        }
        setSaving(true);
        setSaved(false);
        try {
            await updateSettings({ id: context.settings.id, ...changes });
            context.setSettings(previous => previous ? { ...previous, ...changes } : previous);
            setSaved(true);
            return true;
        } catch (error) {
            console.error('Erro ao salvar configurações:', error);
            toast.error('Não foi possível salvar as alterações.');
            return false;
        } finally {
            setSaving(false);
        }
    };
    return { save, saving, saved, setSaved };
}

export function SettingsSaveButton({ saving, saved }: { saving: boolean; saved: boolean }) {
    return <button type="submit" disabled={saving}
        className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : saved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
        {saving ? 'Salvando...' : saved ? 'Salvo' : 'Salvar alterações'}
    </button>;
}
