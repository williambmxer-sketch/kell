export const agendaDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const agendaMonthWeekdays = [
  ['domingo', 'Dom'], ['segunda', 'Seg'], ['terca', 'Ter'], ['quarta', 'Qua'],
  ['quinta', 'Qui'], ['sexta', 'Sex'], ['sabado', 'Sáb']
] as const;

export const agendaMonthDays = (date: Date) => {
  const first = new Date(date.getFullYear(), date.getMonth(), 1, 12);
  const offset = first.getDay();
  const count = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const cells = Math.ceil((offset + count) / 7) * 7;
  return Array.from({ length: cells }, (_, index) => {
    const day = new Date(first);
    day.setDate(1 - offset + index);
    return { date: day, key: agendaDateKey(day), inMonth: day.getMonth() === date.getMonth() };
  });
};

export const agendaMinuteLabel = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`;

// Reduz os dias de fim de semana explicitamente fechados.
export const agendaMonthClosedColumns = (hours?: Record<string, { ativo: boolean }>) =>
  agendaMonthWeekdays.map(([day]) => (day === 'sabado' || day === 'domingo') && hours?.[day]?.ativo === false);

export const agendaMonthColumns = (closed: boolean[]) =>
  closed.map(isClosed => isClosed ? 'minmax(54px, 0.4fr)' : 'minmax(110px, 1fr)').join(' ');
