import type { Client, Mechanic, OSStatus, Vehicle, WorkshopOrder } from '../types';
import { PRIORITY_CONFIG, STATUS_CONFIG } from '../constants';
import { formatProductionDate, productionReportOrders } from '../utils/productionPanel';

export const exportProductionReport = async (orders: WorkshopOrder[], vehicles: Vehicle[], clients: Client[], mechanics: Mechanic[], workshop: string, filters: string, statusFilter: OSStatus | 'all') => {
  const reportOrders = productionReportOrders(orders, statusFilter);
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const widths = [16, 37, 22, 39, 36, 22, 34, 35, 36];
  const headings = ['OS', 'Veículo', 'Placa', 'Cliente', 'Status', 'Prioridade', 'Mecânico', 'Entrada', 'Agendamento'];
  const margin = 10;
  let y = 0;
  const header = () => {
    pdf.setTextColor(35, 35, 35);
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(15);
    pdf.text(`${workshop} - Painel de Produção`, margin, 15);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9);
    pdf.text(`Emitido em ${formatProductionDate(new Date().toISOString())} | ${reportOrders.length} OS`, margin, 21);
    const filterLines = pdf.splitTextToSize(`Filtros: ${filters}`, 277) as string[];
    pdf.text(filterLines, margin, 26);
    y = 29 + filterLines.length * 4;
    pdf.setFillColor(48, 48, 48); pdf.rect(margin, y, 277, 8, 'F');
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8); pdf.setTextColor(255, 255, 255);
    let x = margin;
    headings.forEach((heading, i) => { pdf.text(heading, x + 1.5, y + 5); x += widths[i]; });
    y += 8;
  };
  header();
  reportOrders.forEach((order, row) => {
    const vehicle = vehicles.find(v => v.id === order.vehicleId);
    const client = clients.find(c => c.id === vehicle?.clientId);
    const mechanic = mechanics.find(m => m.id === order.mechanicId);
    const values = [order.id, `${vehicle?.brand || ''} ${vehicle?.model || ''}`.trim(), vehicle?.plate || '—', client?.name || '—',
      STATUS_CONFIG[order.status]?.label || order.status, PRIORITY_CONFIG[order.priority]?.label.replace(' Prioridade', '') || '—',
      mechanic?.name || '—', formatProductionDate(order.createdAt), formatProductionDate(order.scheduledDate)];
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8);
    const lines = values.map((value, i) => {
      const wrapped = pdf.splitTextToSize(String(value), widths[i] - 3) as string[];
      return wrapped.length > 4 ? [...wrapped.slice(0, 3), `${wrapped[3].slice(0, -1)}…`] : wrapped;
    });
    const height = Math.max(1, ...lines.map(value => value.length)) * 3.7 + 3;
    if (y + height > 195) { pdf.addPage(); header(); }
    pdf.setFillColor(...(row % 2 ? [244, 244, 244] : [255, 255, 255]) as [number, number, number]);
    pdf.rect(margin, y, 277, height, 'F');
    pdf.setTextColor(35, 35, 35);
    let x = margin;
    lines.forEach((value, i) => { pdf.text(value, x + 1.5, y + 4.5); x += widths[i]; });
    pdf.setDrawColor(220, 220, 220); pdf.line(margin, y + height, margin + 277, y + height);
    y += height;
  });
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page); pdf.setFontSize(8); pdf.setTextColor(100, 100, 100);
    pdf.text(`${page} / ${pages}`, 287, 204, { align: 'right' });
  }
  pdf.save(`producao-${new Date().toISOString().slice(0, 10)}.pdf`);
};
