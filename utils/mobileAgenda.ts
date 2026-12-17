import type { AgendaSlot } from './agendaPresentation';

export function groupMobileAgenda(slots: AgendaSlot[], mechanicId: string) {
  const groups = new Map<string, AgendaSlot[]>();
  for (const slot of slots) {
    if (mechanicId !== 'all' && slot.order.mechanicId !== mechanicId) continue;
    const entries = groups.get(slot.date) || [];
    entries.push(slot);
    groups.set(slot.date, entries);
  }
  return Array.from(groups, ([date, entries]) => ({ date, entries: entries.sort((a, b) => a.startMin - b.startMin) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
