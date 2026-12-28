import { OSStatus, Priority } from './types';

export const STATUS_CONFIG: Record<OSStatus, { label: string; color: string }> = {
  [OSStatus.RECEPTION]: { label: 'Recepção', color: 'bg-slate-100 text-slate-800 border-slate-300' },
  [OSStatus.BUDGET]: { label: 'Montagem de Orçamento', color: 'bg-amber-100 text-amber-800 border-amber-300' },
  [OSStatus.APPROVAL]: { label: 'Aprovação do Cliente', color: 'bg-indigo-100 text-indigo-800 border-indigo-300' },
  [OSStatus.SCHEDULED]: { label: 'Agendado Montagem', color: 'bg-purple-100 text-purple-800 border-purple-300' },
  [OSStatus.EXECUTION]: { label: 'Em Execução', color: 'bg-orange-100 text-orange-800 border-orange-300' },
  [OSStatus.FINISHED]: { label: 'Finalizado (Qualidade)', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  [OSStatus.CANCELLED]: { label: 'Cancelada', color: 'bg-red-100 text-red-800 border-red-300 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30' },
};

export const PRIORITY_CONFIG: Record<Priority, { label: string; color: string; border: string; bg: string }> = {
  [Priority.LOW]: { label: 'Baixa Prioridade', color: 'text-emerald-700 dark:text-emerald-300', border: 'border-emerald-200 dark:border-emerald-500/30', bg: 'bg-emerald-50 dark:bg-emerald-500/10' },
  [Priority.MEDIUM]: { label: 'Média Prioridade', color: 'text-amber-700 dark:text-amber-300', border: 'border-amber-200 dark:border-amber-500/30', bg: 'bg-amber-50 dark:bg-amber-500/10' },
  [Priority.HIGH]: { label: 'Alta Prioridade', color: 'text-red-700 dark:text-red-300', border: 'border-red-200 dark:border-red-500/30', bg: 'bg-red-50 dark:bg-red-500/10' },
};

export const APP_VERSION = '2026.01.00034';
