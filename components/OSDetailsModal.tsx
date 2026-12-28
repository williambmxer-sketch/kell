// cspell:ignore WHATSAPP
import React, { useContext, useState, useEffect, useMemo, useRef } from 'react';
import { toast } from 'sonner';
import ReactDOM from 'react-dom';
import { WorkshopContext } from '../App';
import { WorkshopOrder, OSStatus, Priority, VehicleCategory, ChecklistItem, OrderItem, OrderDocument } from '../types';
import { X, ArrowRight, Activity, Wrench, Package, History, CarFront, Briefcase, UserCheck, UserRound, Phone, Sparkles, FileText, Printer, Share2, Save, CheckCircle2, Calendar, ChevronLeft, ChevronRight, ListChecks, Plus, Trash2, Clock, AlertCircle, Upload, File as FileIcon, Image as ImageIcon, Eye, Undo2, Download, CreditCard, FileSignature, AlignLeft, Ban } from 'lucide-react';
import { uploadDocument as uploadDocService, deleteDocument as deleteDocService, addOrderItem as addOrderItemService, updateOrderItem as updateOrderItemService, deleteOrderItem as deleteOrderItemService, } from '../services/supabase';
import { resolveStorageUrl } from '../services/supabase';
import { STATUS_CONFIG, PRIORITY_CONFIG } from '../constants';
import OrderHistoryTimeline from './OrderHistoryTimeline';
import VehicleOrderHistory from './VehicleOrderHistory';
import QuickBudgetItemModal from './QuickBudgetItemModal';
import BudgetDiscountInput from './BudgetDiscountInput';
import { groupOrderHistory } from '../utils/orderHistoryPresentation';
import { findScheduleConflict, nextFreeSchedule, scheduleSegments, scheduleSlotPreview, workshopDateTime, workshopInstant } from '../utils/mechanicScheduling';
import { plannedWeekday, shiftPlannedDate } from '../utils/plannedDate';
import { agendaMinuteLabel } from '../utils/agendaMonth';
import AssemblyDurationInput from './AssemblyDurationInput';
import { useMobileLayout } from '../hooks/useMobileLayout';
import { MobileOrderHeader, MobileOrderSummary, MobileOrderBudget, MobileOrderFooter } from './MobileOrderWorkspace';
import OrderClassificationFields from './OrderClassificationFields';

interface OSDetailsModalProps {
  order: WorkshopOrder;
  onClose: () => void;
}

const ORDER_TABS = [
  { id: 'details', label: 'Diagnóstico', icon: Activity },
  { id: 'items', label: 'Orçamento', icon: Package },
  { id: 'documents', label: 'Documentos', icon: FileText },
  { id: 'history', label: 'Histórico', icon: History },
  { id: 'vehicle', label: 'Hist. veículo', icon: CarFront }
] as const;

type OrderTab = typeof ORDER_TABS[number]['id'];

const joinNoteLines = (value: string) => value.replace(/\r\n?/g, '\n')
  .split(/\n\s*\n/).map(paragraph => paragraph.split('\n').map(line => line.trim()).filter(Boolean).join(' ')).join('\n\n');

const PrintStyles = () => (
  <style>{`
    @media print {
      @page { margin: 0; size: auto; }
      body * {
        visibility: hidden;
      }
      #print-layout-v3, #print-layout-v3 * {
        visibility: visible;
      }
      #print-layout-v3 {
        position: absolute !important;
        left: 0 !important;
        top: 0 !important;
        width: 100% !important;
        height: auto !important;
        z-index: 9999 !important;
        background: white !important;
        opacity: 1 !important;
        margin: 0 !important;
        padding: 0 !important;
        display: block !important;
        visibility: visible !important;
      }
      #whatsapp-pdf-content {
        width: 210mm !important;
        min-height: 296mm !important;
        margin: 0 auto !important;
        padding: 20mm !important;
        box-shadow: none !important;
        print-color-adjust: exact !important;
        -webkit-print-color-adjust: exact !important;
      }
    }
  `}</style>
);

const OSDetailsModal: React.FC<OSDetailsModalProps> = ({ order: initialOrder, onClose }) => {
  const mobile = useMobileLayout();
  const { orders, vehicles, clients, mechanics, settings, inventory, services, brands, gearboxes, updateOrder, addHistoryLog, updateOrderStatus, history, cancelOrder, paymentMethods, transactions, addTransaction, reverseOrderFinance } = useContext(WorkshopContext) || {
    orders: [], vehicles: [], clients: [], mechanics: [], settings: null, inventory: [], services: [], brands: [], gearboxes: [], updateOrder: async () => false, addHistoryLog: async () => { }, updateOrderStatus: async () => false, history: [], cancelOrder: async () => false, paymentMethods: [], transactions: [], addTransaction: async () => { }, reverseOrderFinance: async () => 0
  };
  const [activeTab, setActiveTab] = useState<OrderTab>('details');
  const [localDiagnosis, setLocalDiagnosis] = useState(initialOrder.diagnosis || '');
  const [discount, setDiscount] = useState<number>(initialOrder.discount || 0);
  const [discountType, setDiscountType] = useState<'value' | 'percent'>(initialOrder.discountType || 'value');
  const [localNotes, setLocalNotes] = useState(initialOrder.notes || '');
  const [hasChanges, setHasChanges] = useState(false);
  const [showScheduling, setShowScheduling] = useState(false);
  const [mobileSaving, setMobileSaving] = useState(false);
  const observationSaving = useRef(false);
  const closeRequestRef = useRef<() => void>(onClose);
  const contentRef = useRef<HTMLElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
    if (activeTab === 'items' && notesRef.current) notesRef.current.scrollTop = 0;
  }, [activeTab, showScheduling]);
  const [tempMechanicId, setTempMechanicId] = useState(initialOrder.mechanicId || '');
  const [tempDate, setTempDate] = useState(() => {
    return workshopDateTime(new Date()).date;
  });
  const [tempTime, setTempTime] = useState('');
  const [durationInput, setDurationInput] = useState({ hours: '1', minutes: '00' });
  const changePlannedDay = (offset: number) => {
    const next = shiftPlannedDate(tempDate, offset);
    if (!next || next < workshopDateTime(new Date()).date) return;
    setTempDate(next);
    setTempTime('');
  };
  const [previewDoc, setPreviewDoc] = useState<OrderDocument | null>(null);
  const openDocument = async (doc: OrderDocument, preview: boolean) => {
    const tab = preview ? null : window.open('about:blank', '_blank');
    if (tab) tab.opener = null;
    try {
      const url = await resolveStorageUrl(doc.url);
      if (preview) setPreviewDoc({ ...doc, url });
      else if (tab) tab.location.href = url;
      else toast.error('Permita a abertura de novas abas no navegador.');
    } catch (error) {
      tab?.close();
      console.error(error);
      toast.error('Não foi possível abrir o documento.');
    }
  };
  const [newChecklistItem, setNewChecklistItem] = useState('');



  // Payment Method State
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('');

  // Documents State
  const [documents, setDocuments] = useState<import('../types').OrderDocument[]>(initialOrder.documents || []);
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState(''); // Custom name for the file
  const [docToDelete, setDocToDelete] = useState<OrderDocument | null>(null); // State for doc deletion confirmation

  // WhatsApp Modal State
  const [whatsappModal, setWhatsappModal] = useState<{
    isOpen: boolean;
    step: 'confirm' | 'processing' | 'success' | 'error';
    message?: string;
  }>({ isOpen: false, step: 'confirm' });

  const handleWhatsAppProcess = async () => {
    setWhatsappModal(prev => ({ ...prev, step: 'processing' }));

    try {
      // 1. Generate PDF
      const wrapper = document.getElementById('print-layout-v3');
      const element = document.getElementById('whatsapp-pdf-content');
      if (!wrapper || !element) throw new Error("Conteúdo do orçamento não encontrado.");

      // 1b. Enhanced Strategy: Clone and Isolate
      // 1b. Enhanced Strategy: Live Fullscreen Overlay
      // Instead of cloning (which loses styles/images), we force the live wrapper
      // to cover the entire screen with a white background, ensuring clean capture.

      const prevStyle = {
        opacity: wrapper.style.opacity,
        zIndex: wrapper.style.zIndex,
        position: wrapper.style.position,
        top: wrapper.style.top,
        left: wrapper.style.left,
        background: wrapper.style.background,
        width: wrapper.style.width,
        height: wrapper.style.height,
        display: wrapper.style.display,
        overflow: wrapper.style.overflow,
        justifyContent: wrapper.style.justifyContent
      };

      // Force Wrapper to be visible, full screen, white background, on top of EVERYTHING
      wrapper.classList.add('is-capturing');
      wrapper.style.opacity = '1';
      wrapper.style.zIndex = '2147483647'; // Max Z-Index
      wrapper.style.position = 'fixed';
      wrapper.style.top = '0';
      wrapper.style.left = '0';
      wrapper.style.width = '100vw';
      wrapper.style.height = '100vh';
      wrapper.style.background = '#ffffff';
      wrapper.style.display = 'flex';
      wrapper.style.justifyContent = 'center'; // Center the A4 page
      wrapper.style.overflow = 'hidden'; // Prevent internal scroll bars affecting capture

      const filename = `Orcamento_${vehicle?.plate || 'MP'}_${order.id}.pdf`;
      const opt = {
        margin: 0,
        filename: filename,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, scrollY: 0 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' as const }
      };

      let blob;
      try {
        // Load the PDF renderer only when it is needed, especially on phones.
        // @ts-ignore
        const { default: html2pdf } = await import('html2pdf.js');
        // Generate from the element (which is now centered on a white fullscreen background)
        blob = await html2pdf().set(opt).from(element).output('blob');
      } finally {
        // Restore original styles
        wrapper.style.opacity = prevStyle.opacity;
        wrapper.style.zIndex = prevStyle.zIndex;
        wrapper.style.position = prevStyle.position;
        wrapper.style.top = prevStyle.top;
        wrapper.style.left = prevStyle.left;
        wrapper.style.background = prevStyle.background;
        wrapper.style.width = prevStyle.width;
        wrapper.style.height = prevStyle.height;
        wrapper.style.display = prevStyle.display;
        wrapper.style.justifyContent = prevStyle.justifyContent;
        wrapper.style.overflow = prevStyle.overflow;
        wrapper.classList.remove('is-capturing');
      }

      // 2. Upload to Documents
      const file = new File([blob], filename, { type: 'application/pdf' });
      const { data: newDoc, error } = await uploadDocService(order.id, file, filename);

      if (error) throw new Error(error);

      if (newDoc) {
        setDocuments(prev => [...prev, newDoc]);
        updateOrder(order.id, { documents: [...(order.documents || []), newDoc] });
      }

      // 3. Prepare Message
      const defaultTemplate = "Olá {CLIENTE}, segue o orçamento do seu {VEICULO} ({PLACA}).\n\n*Total: {VALOR}*";
      const template = settings?.whatsappMessageTemplate || defaultTemplate;

      let message = template
        .replace(/{CLIENTE}/g, client?.name || 'Cliente')
        .replace(/{VEICULO}/g, vehicle?.model || 'Veículo')
        .replace(/{PLACA}/g, vehicle?.plate || '')
        .replace(/{VALOR}/g, `R$ ${totalValue.toLocaleString()}`);

      if (newDoc?.url) {
        const shareUrl = await resolveStorageUrl(newDoc.url, 604800);
        message += `\n\n📄 *Link do Orçamento:* ${shareUrl}`;
      } else {
        throw new Error("Erro ao obter link do documento.");
      }

      // 4. Success & Open
      setWhatsappModal({ isOpen: true, step: 'success', message: 'PDF gerado e link anexado!' });
      addHistoryLog(order.id, 'WHATSAPP', 'Gerou Link PDF e enviou');

      setTimeout(() => {
        const phone = client?.phone?.replace(/\D/g, '') || '';
        window.open(`https://wa.me/55${phone}?text=${encodeURIComponent(message)}`, '_blank');
        setWhatsappModal({ isOpen: false, step: 'confirm' });
      }, 1500);

    } catch (err: any) {
      console.error(err);
      setWhatsappModal({ isOpen: true, step: 'error', message: err.message || "Erro desconhecido" });
    }
  };

  const handleDeleteDocument = async () => {
    if (!docToDelete) return;

    try {
      await deleteDocService(docToDelete.id);

      const newDocs = documents.filter(d => d.id !== docToDelete.id);
      setDocuments(newDocs);
      updateOrder(order.id, { documents: newDocs });
      addHistoryLog(order.id, 'DOCUMENTO', `Removeu documento: ${docToDelete.name}`);
      setDocToDelete(null);
    } catch (err) {
      console.error(err);
      toast.error('Erro ao excluir documento.');
    }
  };

  // Estados para adição de itens (Orçamento)
  const [isAddingItem, setIsAddingItem] = useState(false);
  const [newObservation, setNewObservation] = useState('');
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [revertModal, setRevertModal] = useState<{ isOpen: boolean; targetStatus: OSStatus; label: string; message: string } | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState<'cancel' | 'blocked' | 'reverse' | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [alertModal, setAlertModal] = useState<{ isOpen: boolean; title: string; message: string; type: 'error' | 'warning' } | null>(null);
  const [confirmModal, setConfirmModal] = useState<{ isOpen: boolean; title: string; message: string; onConfirm: () => void; confirmLabel?: string } | null>(null);
  const [showBudgetSentModal, setShowBudgetSentModal] = useState(false);
  const [isRescheduling, setIsRescheduling] = useState(false); // New state for rescheduling mode

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('.order-suboverlay, dialog[open]')) closeRequestRef.current();
    };
    const previousOverflow = document.body.style.overflow;
    window.addEventListener('keydown', handleEsc);
    document.body.style.overflow = 'hidden'; // Lock scroll

    return () => {
      window.removeEventListener('keydown', handleEsc);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const order = orders.find(o => o.id === initialOrder.id) || initialOrder;
  const vehicle = vehicles.find(v => v.id === order.vehicleId);
  const client = vehicle ? clients.find(c => c.id === vehicle.clientId) : null;
  const orderHistory = useMemo(() => groupOrderHistory(history, order.id), [history, order.id]);

  // Find linked gearbox/engine to get assembly time (match by vehicle brand)
  const gearbox = vehicle ? gearboxes.find(e => e.brand.toLowerCase() === vehicle.brand.toLowerCase()) : null;

  const plannedDuration = Number(durationInput.hours) * 60 + Number(durationInput.minutes);
  const durationValid = /^\d+$/.test(durationInput.hours) && /^\d+$/.test(durationInput.minutes) && Number(durationInput.minutes) < 60 && Number.isInteger(plannedDuration) && plannedDuration >= 1 && plannedDuration <= 525600;
  const resetAssemblyDuration = () => {
    const minutes = Math.min(99 * 60 + 59, parseDuration(gearbox?.assemblyTime));
    setDurationInput({ hours: String(Math.floor(minutes / 60)), minutes: String(minutes % 60).padStart(2, '0') });
  };
  const openScheduling = (rescheduling = false) => {
    setIsRescheduling(rescheduling);
    if (!rescheduling) setTempTime('');
    const minutes = order.estimatedDuration || parseDuration(gearbox?.assemblyTime);
    setDurationInput({ hours: String(Math.floor(minutes / 60)), minutes: String(minutes % 60).padStart(2, '0') });
    setShowScheduling(true);
  };
  const timeSlots = useMemo(() => {
    const slots: string[] = [];
    const dayIndex = new Date(tempDate + 'T12:00:00Z').getUTCDay();
    const day = settings?.horario_funcionamento?.[['domingo','segunda','terca','quarta','quinta','sexta','sabado'][dayIndex]];
    if (day?.ativo === false) return slots;
    const [oh, om] = (day?.inicio || '08:00').split(':').map(Number);
    const [ch, cm] = (day?.fim || '18:00').split(':').map(Number);
    for (let minute = oh * 60 + om; minute < ch * 60 + cm; minute += 15) {
      slots.push(String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0'));
    }
    return slots;
  }, [tempDate, settings]);

  const subtotalValue = useMemo(() => order.items?.reduce((acc, curr) => acc + (curr.price * curr.quantity), 0) || 0, [order.items]);
  const discountValue = useMemo(() => discountType === 'value' ? discount : (subtotalValue * discount / 100), [subtotalValue, discount, discountType]);
  const totalValue = subtotalValue - discountValue;

  const slotStatus = useMemo(() => {
    const result: Record<string, { state: 'free' | 'conflict' | 'invalid' }> = {};
    if (!tempMechanicId || !tempDate || !durationValid) return result;
    for (const slot of timeSlots) {
      try {
        const start = workshopInstant(tempDate, slot);
        if (new Date(start).getTime() < Date.now()) { result[slot] = { state: 'invalid' }; continue; }
        const segments = scheduleSegments(start, 15, settings?.horario_funcionamento);
        // A cor inicial representa os 15 minutos deste cartão. A duração completa
        // é validada na prévia e na confirmação da reserva.
        const first = segments[0];
        const slice = [{ ...first, duration: Math.min(15, first.duration) }];
        result[slot] = { state: findScheduleConflict(slice, orders, tempMechanicId, order.id, settings?.horario_funcionamento) ? 'conflict' : 'free' };
      } catch {
        result[slot] = { state: 'invalid' };
      }
    }
    return result;
  }, [orders, tempMechanicId, tempDate, timeSlots, plannedDuration, durationValid, settings, order.id]);
  const schedulePreview = useMemo(() => {
    if (!tempMechanicId || !tempDate || !tempTime || !durationValid) return null;
    try {
      const segments = scheduleSegments(workshopInstant(tempDate, tempTime), plannedDuration, settings?.horario_funcionamento);
      const conflict = findScheduleConflict(segments, orders, tempMechanicId, order.id, settings?.horario_funcionamento);
      return { segments, conflict };
    } catch { return null; }
  }, [tempMechanicId, tempDate, tempTime, durationValid, plannedDuration, settings, orders, order.id]);

  const mobileTimeOptions = useMemo(() => {
    if (!mobile || !showScheduling || !tempMechanicId || !durationValid) return [];
    return timeSlots.map(slot => {
      const state = slotStatus[slot]?.state;
      if (state !== 'free') return { slot, unavailable: true, label: state === 'conflict' ? 'Ocupado' : 'Indisponível' };
      try {
        const segments = scheduleSegments(workshopInstant(tempDate, slot), plannedDuration, settings?.horario_funcionamento);
        const conflict = findScheduleConflict(segments, orders, tempMechanicId, order.id, settings?.horario_funcionamento);
        return { slot, unavailable: !!conflict, label: conflict ? 'Conflito' : 'Livre' };
      } catch {
        return { slot, unavailable: true, label: 'Indisponível' };
      }
    });
  }, [mobile, showScheduling, tempMechanicId, durationValid, timeSlots, slotStatus, tempDate, plannedDuration, settings, orders, order.id]);
  // End of SlotStatus logic

  const isFinished = order.status === OSStatus.FINISHED || order.status === OSStatus.CANCELLED;
  const linkedTransactions = transactions.filter(t => t.orderId === order.id);



  const getNextStatus = (current: OSStatus): OSStatus | null => {
    // Define exact sequence compatible with OSStatus enum
    const seq: OSStatus[] = [
      OSStatus.BUDGET,
      OSStatus.APPROVAL,
      OSStatus.SCHEDULED,
      OSStatus.EXECUTION,
      OSStatus.FINISHED
    ];

    const idx = seq.indexOf(current);
    if (idx === -1) return null; // Handle unexpected or RECEPTION
    return idx < seq.length - 1 ? seq[idx + 1] : null;
  };

  const targetStatus = getNextStatus(order.status);
  const showItemsTab = true;

  const handleRevert = () => {
    const seq: OSStatus[] = [
      OSStatus.BUDGET,
      OSStatus.APPROVAL,
      OSStatus.SCHEDULED,
      OSStatus.EXECUTION,
      OSStatus.FINISHED
    ];
    const idx = seq.indexOf(order.status);
    if (idx <= 0) return;

    const prevStatus = seq[idx - 1];
    const prevLabel = STATUS_CONFIG[prevStatus].label;

    let message = `Deseja estornar o status para ${prevLabel}?`;
    if (order.status === OSStatus.SCHEDULED && prevStatus === OSStatus.APPROVAL) {
      message = "Deseja voltar para aprovação do cliente e excluir o agendamento?";
    }
    if (order.status === OSStatus.FINISHED) {
      message = `Deseja voltar para ${prevLabel}? Os lançamentos financeiros vinculados, se houver, serão estornados e excluídos.`;
    }

    setRevertModal({ isOpen: true, targetStatus: prevStatus, label: prevLabel, message });
  };

  const confirmRevert = async () => {
    if (!revertModal) return;
    if (cancelBusy) return;
    setCancelBusy(true);
    try {
      if (order.status === OSStatus.FINISHED) await reverseOrderFinance(order.id);
      if (!await updateOrderStatus(order.id, revertModal.targetStatus)) return;

      if (order.status === OSStatus.SCHEDULED) {
        await updateOrder(order.id, { scheduledDate: null, mechanicId: null } as any);
      }

      await addHistoryLog(order.id, 'ESTORNO', `Estornou para ${revertModal.label}`);
      setRevertModal(null);
      onClose();
    } catch (error) {
      console.error(error);
      toast.error('Não foi possível estornar o financeiro.');
    } finally { setCancelBusy(false); }
  };

  const handleAdvance = () => {
    // Validate Budget Share for 'Enviar para Aprovação' (Status BUDGET -> APPROVAL)
    if (order.status === OSStatus.BUDGET) {
      if (!order.items || order.items.length === 0) {
        setAlertModal({
          isOpen: true,
          title: "Orçamento Vazio",
          message: "Não é possível enviar um orçamento vazio.\nAdicione itens antes de prosseguir.",
          type: 'error'
        });
        return;
      }

      const hasShared = orderHistory.some(h =>
        h.action === 'IMPRESSÃO' ||
        h.action === 'WHATSAPP' ||
        h.diff?.includes('Imprimiu Orçamento') ||
        h.diff?.includes('Enviou Orçamento')
      );

      if (!hasShared) {
        setAlertModal({
          isOpen: true,
          title: "Não Enviado",
          message: "O orçamento ainda não foi impresso ou enviado.\n\nPor favor, imprima ou envie via WhatsApp antes de solicitar aprovação.",
          type: 'warning'
        });
        return;
      }

      // Show confirmation modal
      setShowBudgetSentModal(true);
      return;
    }

    if (order.status === OSStatus.SCHEDULED) {
      setConfirmModal({
        isOpen: true,
        title: "Iniciar Execução",
        message: "Deseja avançar o status para Em Execução?",
        confirmLabel: "Sim, Iniciar",
        onConfirm: () => {
          setConfirmModal(null);
          finalizeStageChange();
        }
      });
      return;
    }

    if (order.status === OSStatus.EXECUTION) {
      setPaymentModalOpen(true);
      return;
    }

    if (order.status === OSStatus.APPROVAL) {
      setShowApprovalModal(true);
    } else {
      finalizeStageChange();
    }
  };

  const requestDelete = () => {
    if (order.status === OSStatus.CANCELLED) return;
    setShowDeleteModal(linkedTransactions.length ? 'blocked' : 'cancel');
  };
  const confirmCancellation = async () => {
    if (cancelBusy) return;
    setCancelBusy(true);
    try {
      const result = await cancelOrder(order.id);
      if (result === 'finance') setShowDeleteModal('blocked');
      else if (result) { setShowDeleteModal(null); onClose(); }
    } finally { setCancelBusy(false); }
  };
  const confirmFinanceReversal = async () => {
    if (cancelBusy) return;
    setCancelBusy(true);
    try {
      await reverseOrderFinance(order.id);
      toast.success('Financeiro estornado. A OS pode ser cancelada.');
      setShowDeleteModal('cancel');
    } catch (error) {
      console.error(error);
      toast.error('Não foi possível estornar o financeiro.');
    } finally { setCancelBusy(false); }
  };
  const requestShare = () => {
    if (!order.items?.length) {
      setAlertModal({ isOpen: true, title: 'Orçamento vazio', message: 'Adicione itens antes de compartilhar.', type: 'error' });
      return;
    }
    if (!client?.phone?.replace(/\D/g, '')) { toast.error('Cliente sem telefone cadastrado.'); return; }
    setWhatsappModal({ isOpen: true, step: 'confirm' });
  };
  const saveMobile = async () => {
    if (mobileSaving) return false;
    setMobileSaving(true);
    try {
      const saved = await updateOrder(order.id, { diagnosis: localDiagnosis, discount, discountType, notes: localNotes });
      if (saved) { setHasChanges(false); toast.success('Alterações salvas.'); }
      return saved;
    } finally { setMobileSaving(false); }
  };
  const requestClose = () => {
    if (mobile && showScheduling) { setShowScheduling(false); return; }
    if (!mobile || (!hasChanges && !newObservation.trim())) { onClose(); return; }
    setConfirmModal({ isOpen: true, title: 'Sair da OS?', message: 'Há alterações ou uma observação ainda não salva. Deseja sair sem salvar?', confirmLabel: 'Sair sem salvar',
      onConfirm: () => { setConfirmModal(null); onClose(); } });
  };
  closeRequestRef.current = requestClose;
  const advanceMobile = async () => {
    if (mobileSaving) return;
    if (order.status === OSStatus.BUDGET && activeTab !== 'items') { setActiveTab('items'); return; }
    if (newObservation.trim()) { toast.error('Adicione ou limpe a nova observação antes de avançar.'); setActiveTab('details'); return; }
    if (hasChanges && !await saveMobile()) return;
    handleAdvance();
  };

  const finalizeStageChange = () => {
    if (!targetStatus && !isRescheduling) return;
    if (!showScheduling) { void executeStageChange(); return; }
    if (!mechanics.some(mechanic => mechanic.id === tempMechanicId && mechanic.active)) {
      toast.error('Selecione um mecânico ativo para agendar.');
      return;
    }
    if (!tempDate || !tempTime) { toast.error('Selecione a data e o horário.'); return; }
    if (!durationValid) { toast.error('Informe uma duração válida em horas e minutos.'); return; }
    try {
      const start = workshopInstant(tempDate, tempTime);
      if (new Date(start).getTime() < Date.now()) {
        toast.error('Não é possível agendar no passado.');
        return;
      }
      const segments = scheduleSegments(start, plannedDuration, settings?.horario_funcionamento);
      const conflict = findScheduleConflict(segments, orders, tempMechanicId, order.id, settings?.horario_funcionamento);
      if (conflict) {
        const next = nextFreeSchedule(start, plannedDuration, settings?.horario_funcionamento, orders, tempMechanicId, order.id);
        if (next) {
          const suggestion = workshopDateTime(new Date(next));
          setTempDate(suggestion.date);
          setTempTime(suggestion.time);
          toast.error('Conflito com a OS #' + conflict.id + '. Próximo horário livre selecionado para revisão.');
        } else {
          toast.error('Conflito com a OS #' + conflict.id + '. Nenhum horário livre encontrado em 90 dias.');
        }
        return;
      }
      if (segments.length > 1) {
        const lines = segments.map(segment => {
          const date = segment.date.split('-').reverse().join('/');
          const time = (n: number) => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
          return date + ' · ' + time(segment.startMin) + '–' + time(segment.startMin + segment.duration);
        });
        setConfirmModal({
          isOpen: true, title: 'Agendamento dividido',
          message: 'O serviço continuará no próximo expediente. Todos os intervalos estão livres.\n\n' + lines.join('\n'),
          confirmLabel: 'Confirmar agendamento',
          onConfirm: () => { setConfirmModal(null); void executeStageChange(); }
        });
        return;
      }
      void executeStageChange();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível validar o horário.');
    }
  };

  function parseDuration(str?: string) {
    if (!str) return 60;
    let minutes = 0;
    const hMatch = str.match(/(\d+)h/);
    if (hMatch) minutes += parseInt(hMatch[1]) * 60;
    const mMatch = str.match(/(\d+)min/);
    if (mMatch) minutes += parseInt(mMatch[1]);
    return minutes || 60;
  }

  const executeStageChange = async () => {
    const updateData: Partial<WorkshopOrder> = {};
    if (showScheduling) {
      updateData.mechanicId = tempMechanicId;
      updateData.scheduledDate = workshopInstant(tempDate, tempTime);
      updateData.estimatedDuration = plannedDuration;
      if (targetStatus && !isRescheduling) updateData.status = targetStatus;
      if (hasChanges) updateData.diagnosis = localDiagnosis;
      const saved = await updateOrder(order.id, updateData);
      if (!saved) return;
      if (targetStatus && !isRescheduling && targetStatus !== order.status) {
        await addHistoryLog(order.id, 'Mudança de Status', 'Alterado para ' + STATUS_CONFIG[targetStatus].label);
      }

      const mechanicName = mechanics.find(m => m.id === tempMechanicId)?.name || 'N/A';
      const [y, m, d] = tempDate.split('-');
      const formattedDate = `${d}/${m}/${y}`;

      if (isRescheduling) {
        addHistoryLog(order.id, 'Agendamento de Montagem', `Reagendado para ${formattedDate} às ${tempTime} com ${mechanicName}`);
      } else {
        addHistoryLog(order.id, 'Agendamento de Montagem', `Agendado para ${formattedDate} às ${tempTime} para o mecânico ${mechanicName}`);
      }
    } else if (hasChanges) {
      await updateOrder(order.id, { diagnosis: localDiagnosis });
    }

    if (targetStatus && !showScheduling && !await updateOrderStatus(order.id, targetStatus)) return;

    // Financial Integration: Create Transaction on Finish
    if (!isRescheduling && targetStatus === OSStatus.FINISHED) {
      // Check for existing transaction to avoid duplicates
      const existingTransaction = transactions.find(t => t.orderId === order.id);

      if (!existingTransaction) {
        const transactionValue = totalValue; // Uses the calculated value from render scope

        // Wrap in async IIFE or just call without await but handle promise catch properly
        // Better: Make executeStageChange async? It is not async currently.
        // Let's use then/catch to handle the promise side-effect without blocking UI excessively, 
        // but ideally we should block closure.

        addTransaction({
          id: crypto.randomUUID(),
          description: `Receita OS #${order.id} - ${client?.name || 'Cliente'}`,
          category: 'Serviços',
          amount: transactionValue,
          type: 'IN',
          status: 'PAID',
          date: new Date().toISOString().split('T')[0],
          orderId: order.id,
          paymentMethod: selectedPaymentMethod || undefined
        }).then(() => {
          addHistoryLog(order.id, 'FINANCEIRO', `Gerou receita de R$ ${transactionValue.toFixed(2)}`);
        }).catch(err => {
          console.error("Erro ao gerar financeiro:", err);
          // Fallback: Notify user that financial record failed (likely migration issue)
          toast.error('Atenção: A receita não foi gerada automaticamente. Banco de dados pode estar desatualizado.');
        });
      }
    }

    setIsRescheduling(false);
    onClose();
  };

  const addBudgetItem = async (draft: Omit<OrderItem, 'id'>) => {
    const existing = order.items?.find(item => item.type === draft.type &&
      item.description.trim().toLowerCase() === draft.description.toLowerCase() &&
      item.price === draft.price && !item.waitingForParts && !draft.waitingForParts);
    if (existing) {
      const quantity = existing.quantity + draft.quantity;
      await updateOrderItemService(existing.id, { quantity });
      await updateOrder(order.id, { items: order.items.map(item => item.id === existing.id ? { ...item, quantity } : item) });
      await addHistoryLog(order.id, 'Atualização de Item', `Qtd atualizada: ${existing.description} (${existing.quantity} -> ${quantity})`);
    } else {
      const saved = await addOrderItemService(order.id, { ...draft, id: '' });
      await updateOrder(order.id, { items: [...(order.items || []), saved] });
      await addHistoryLog(order.id, 'Adição de Item', `${draft.type === 'PART' ? 'Peça' : 'Serviço'}: ${draft.description}`);
    }
  };

  const removeItem = async (itemId: string) => {
    try {
      // Get item details before deletion for logging
      const itemToDelete = order.items.find(i => i.id === itemId);
      const itemType = itemToDelete?.type === 'PART' ? 'Peça' : 'Serviço';
      const itemDesc = itemToDelete?.description || 'Item';

      await deleteOrderItemService(itemId);
      const newItems = order.items.filter(i => i.id !== itemId);
      updateOrder(order.id, { items: newItems });

      // Log history with friendly message
      addHistoryLog(order.id, 'Remoção de Item', `${itemType} removido: ${itemDesc} (Qtd: ${itemToDelete?.quantity || 1} - R$ ${itemToDelete?.price?.toFixed(2) || '0.00'})`);
    } catch (error) {
      console.error("Failed to delete item", error);
      toast.error('Erro ao excluir item.');
    }
  };

  // Checklist handlers
  const handleAddChecklistItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChecklistItem.trim()) return;

    const newItem: ChecklistItem = {
      id: `cl-${Date.now()}`,
      label: newChecklistItem,
      checked: false
    };

    updateOrder(order.id, { checklist: [...(order.checklist || []), newItem] });
    setNewChecklistItem('');
  };

  const toggleChecklistItem = (itemId: string) => {
    const newChecklist = (order.checklist || []).map(item =>
      item.id === itemId ? { ...item, checked: !item.checked } : item
    );
    updateOrder(order.id, { checklist: newChecklist });
  };

  const removeChecklistItem = (itemId: string) => {
    const newChecklist = (order.checklist || []).filter(item => item.id !== itemId);
    updateOrder(order.id, { checklist: newChecklist });
  };

  const saveBudget = () => {
    updateOrder(order.id, { items: order.items });
    addHistoryLog(order.id, 'Orçamento Salvo', `Total de ${order.items.length} itens preservados.`);
    setHasChanges(false);
    toast.success('Orçamento salvo com sucesso!');
  };

  const handlePrint = () => {
    if (!order.items || order.items.length === 0) {
      setAlertModal({
        isOpen: true,
        title: "Orçamento sem ítem",
        message: "Não é possível imprimir um orçamento vazio.",
        type: 'warning'
      });
      return;
    }

    addHistoryLog(order.id, 'IMPRESSÃO', 'Imprimiu Orçamento');

    // Iframe Isolation Print Strategy
    const content = document.getElementById('whatsapp-pdf-content');
    if (content) {
      // Create hidden iframe
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.top = '0';
      iframe.style.left = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = 'none';
      iframe.style.visibility = 'hidden';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (doc) {
        doc.open();
        doc.write('<html><head><title>Imprimir Orçamento</title>');

        // Copy all styles from main page to preserve Tailwind/Fonts
        const styles = document.head.querySelectorAll('style, link[rel="stylesheet"]');
        styles.forEach(s => {
          doc.head.appendChild(s.cloneNode(true));
        });

        // Add specific print override to ensure visibility within iframe
        doc.write(`
          <style>
            @media print {
              @page { margin: 15mm 10mm; size: auto; }
              body { margin: 0; padding: 0; background: white; }
              #whatsapp-pdf-content { 
                visibility: visible !important; 
                box-shadow: none !important;
                margin: 0 !important;
                width: 100% !important;
              }
            }
          </style>
        `);

        doc.write('</head><body style="background:white;">');
        doc.write(content.innerHTML); // Layout content
        doc.write('</body></html>');
        doc.close();

        // Print after styles load
        setTimeout(() => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();

          // Cleanup iframe after print 
          setTimeout(() => {
            if (document.body.contains(iframe)) {
              document.body.removeChild(iframe);
            }
          }, 2000);
        }, 500);
      }
    }
  };

  const handlePrintAuthTerm = () => {
    if (!client || !vehicle) return;

    addHistoryLog(order.id, 'IMPRESSÃO', 'Imprimiu Termo de Autorização');

    // Default template if none configured
    const defaultTemplate = "Eu, {CLIENTE}, proprietário(a) do veículo {MARCA} {VEICULO}, placa {PLACA}, autorizo a oficina {OFICINA} a realizar a abertura e desmontagem do câmbio para fins de diagnóstico e elaboração de orçamento.\n\nDeclaro estar ciente de que, após a desmontagem, caso o serviço não seja aprovado, será cobrada uma taxa de montagem ou o veículo será devolvido com o câmbio desmontado, conforme previamente acordado.\n\n{DATA}";

    let template = settings?.authTermTemplate || defaultTemplate;

    // Replace variables
    const vars: Record<string, string> = {
      '{CLIENTE}': client.name,
      '{MARCA}': vehicle.brand,
      '{VEICULO}': `${vehicle.model} (${vehicle.year || ''})`,
      '{PLACA}': vehicle.plate,
      '{DATA}': new Date().toLocaleDateString('pt-BR'),
      '{OFICINA}': settings?.nome_oficina || 'Oficina Master Pro'
    };

    Object.keys(vars).forEach(key => {
      // Use split/join or replaceAll to avoid Regex special character issues with curly braces
      template = template.split(key).join(vars[key]);
    });

    // Create hidden iframe
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.top = '0';
    iframe.style.left = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write('<html><head><title>Imprimir Autorização</title>');
      // Inline styles for the term matching Budget Layout
      doc.write(`
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700;900&display=swap');
          /* Reduced margins to maximize space */
          @page { margin: 5mm; }
          body { 
            font-family: 'Inter', sans-serif; 
            margin: 0; 
            padding: 10mm; 
            color: #1e293b; 
            line-height: 1.5;
            min-height: 98vh; /* Force full height */
            display: flex;
            flex-direction: column;
            box-sizing: border-box;
          }
          
          /* Utility-like classes to mimic Tailwind */
          .box { border: 1px solid #94a3b8; border-radius: 12px; padding: 25px; margin-bottom: 15px; }
          .flex { display: flex; }
          .items-center { align-items: center; }
          .justify-between { justify-content: space-between; }
          .text-right { text-align: right; }
          .font-bold { font-weight: 700; }
          .text-sm { font-size: 14px; }
          .text-xs { font-size: 12px; }
          .uppercase { text-transform: uppercase; }
          .text-slate-500 { color: #64748b; }
          .mb-1 { margin-bottom: 4px; }
          
          /* Specifics */
          .logo-container { width: 80px; height: 80px; margin-right: 20px; display: flex; align-items: center; justify-content: center; }
          .logo { max-width: 100%; max-height: 100%; object-fit: contain; }
          
          .company-name { font-size: 24px; font-weight: 900; color: #0f172a; margin-bottom: 4px; line-height: 1.2; }
          
          .term-title { text-align: center; font-size: 18px; font-weight: 900; text-transform: uppercase; margin-bottom: 30px; letter-spacing: 1px; border-bottom: 2px solid #f1f5f9; padding-bottom: 15px; }
          .term-content { font-size: 14px; text-align: justify; line-height: 1.8; white-space: pre-wrap; }
          
          .signatures { margin-top: auto; display: flex; gap: 40px; width: 100%; }
          .sig-line { flex: 1; border-top: 1px solid #334155; padding-top: 8px; text-align: center; font-size: 11px; font-weight: 700; text-transform: uppercase; }
        </style>
      `);

      doc.write('</head><body>');

      // 1. Header Box (Company Info Only)
      doc.write('<div class="box flex items-center justify-between">');
      // Logo
      doc.write('<div class="logo-container">');
      if (settings?.logo_url) {
        doc.write(`<img src="${settings.logo_url}" class="logo" />`);
      } else {
        doc.write('<span style="color:#cbd5e1; font-size: 10px;">SEM LOGO</span>');
      }
      doc.write('</div>');

      // Company Info
      doc.write('<div class="text-right">');
      doc.write(`<div class="company-name">${settings?.nome_oficina || 'OFICINA MECÂNICA'}</div>`);
      doc.write('<div class="text-xs text-slate-500">');
      doc.write(`<p class="mb-1">${settings?.endereco || ''}${settings?.numero ? ', ' + settings.numero : ''}</p>`);
      doc.write(`<p class="mb-1">${settings?.cidade || ''} - ${settings?.estado || ''}</p>`);
      doc.write(`<p class="mb-1">Tel: ${settings?.telefone || ''} | Email: ${settings?.email || ''}</p>`);
      if (settings?.cnpj) doc.write(`<p class="font-bold">CNPJ: ${settings.cnpj}</p>`);
      doc.write('</div>');
      doc.write('</div>');
      doc.write('</div>');

      // 2. Term Body Box (Contains Title and Text only)
      doc.write('<div class="box">');
      doc.write('<h2 class="term-title">Termo de Autorização de Serviço</h2>');
      doc.write(`<div class="term-content">${template}</div>`);
      doc.write('</div>');

      // 3. Signatures (Outside the box now)
      doc.write('<div class="signatures">');
      doc.write(`<div class="sig-line">${client.name}<br><span style="font-weight:400; color:#64748b">Cliente / Responsável</span></div>`);
      doc.write(`<div class="sig-line">${settings?.nome_oficina || 'Oficina'}<br><span style="font-weight:400; color:#64748b">Responsável Técnico</span></div>`);
      doc.write('</div>');

      doc.write('</body></html>');
      doc.close();

      // Print
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => {
          if (document.body.contains(iframe)) document.body.removeChild(iframe);
        }, 2000);
      }, 500);
    }
  };



  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;

    setIsUploading(true);
    try {
      const { data: uploadedDoc, error } = await uploadDocService(order.id, selectedFile, fileName);

      if (error) {
        toast.error(error);
        return;
      }

      if (uploadedDoc) {
        const newDocs = [...documents, uploadedDoc];
        setDocuments(newDocs);
        updateOrder(order.id, { documents: newDocs });
        addHistoryLog(order.id, 'DOCUMENTO', `Enviou documento "${fileName || selectedFile.name}"`);
      }
    } catch (error) {
      console.error(error);
      toast.error('Erro ao enviar arquivo.');
    } finally {
      setIsUploading(false);
      setSelectedFile(null);
      setFileName('');
      setFilePreview(null);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setFileName(file.name.split('.')[0]); // Default name

      // Preview
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onloadend = () => setFilePreview(reader.result as string);
        reader.readAsDataURL(file);
      } else {
        setFilePreview(null);
      }
    }
  };

  const handleAddObservation = async () => {
    if (!newObservation.trim() || observationSaving.current) return;
    observationSaving.current = true;
    try {
      const timestamp = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const formattedNote = `[${timestamp}] ${newObservation}\n`;
      const updatedDiagnosis = (localDiagnosis ? localDiagnosis + '\n' : '') + formattedNote;
      if (!await updateOrder(order.id, { diagnosis: updatedDiagnosis })) return;
      setLocalDiagnosis(updatedDiagnosis);
      void addHistoryLog(order.id, 'Observação Adicionada', `"${newObservation}"`);
      setNewObservation(current => current === newObservation ? '' : current);
    } finally { observationSaving.current = false; }
  };



  return ReactDOM.createPortal(
    <>
      <style>{`
        @media print {
          body * { visibility: hidden !important; background: white !important; }
          #printable-budget, #printable-budget * { visibility: visible !important; }
          #printable-budget {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 210mm !important;
            height: auto !important;
            margin: 0 !important;
            padding: 20mm !important;
            background: white !important;
            color: black !important;
            display: block !important;
            z-index: 9999 !important;
            box-shadow: none !important;
          }
          .no-print { display: none !important; }
          @page { size: auto; margin: 0; }
        }
      `}</style>



      <div className="order-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200 no-print" onClick={requestClose}>
        <div role="dialog" aria-modal="true" aria-labelledby="order-details-title" className={`order-details-dialog bg-white dark:bg-dark-card w-full max-w-[960px] rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 dark:border-dark-border transition-colors ${mobile ? 'mobile-order-frame' : ''}`} onClick={(e) => e.stopPropagation()}>
          {mobile ? <MobileOrderHeader order={order} vehicle={vehicle} client={client} tab={activeTab} scheduling={showScheduling}
            onTab={setActiveTab} onClose={showScheduling ? () => setShowScheduling(false) : requestClose} onDelete={requestDelete} onRevert={handleRevert} /> : <>
          <header className={`${showScheduling ? 'px-4 py-2 sm:px-5' : 'px-5 py-4 sm:px-6'} border-b border-slate-100 dark:border-dark-border flex justify-between items-start gap-3 bg-white dark:bg-dark-card shrink-0 transition-colors`}>
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase tracking-wide ${PRIORITY_CONFIG[order.priority].bg} ${PRIORITY_CONFIG[order.priority].color} ${PRIORITY_CONFIG[order.priority].border}`}>OS: #{order.id}</span>
                <span className={`text-[9px] font-black px-2 py-0.5 rounded border uppercase tracking-widest shadow-sm ${STATUS_CONFIG[order.status].color}`}>{STATUS_CONFIG[order.status].label}</span>
                {order.category === 'RESTORATION' && (
                  <span className="text-[10px] font-black text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 uppercase tracking-widest shadow-sm flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    PROJETO DE RESTAURAÇÃO
                  </span>
                )}
              </div>
              <h2 id="order-details-title" className="text-xl font-black text-slate-900 dark:text-dark-text uppercase tracking-tight">{vehicle?.brand} {vehicle?.model} <span className="text-slate-500 dark:text-dark-muted font-mono text-sm ml-1">[{vehicle?.plate}]</span></h2>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-dark-secondary">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-dark-text">
                  <UserRound className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-dark-muted" aria-hidden="true" />
                  {client?.name || 'Cliente não informado'}
                </span>
                {client?.phone && (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-dark-muted" aria-hidden="true" />
                    {client.phone}
                  </span>
                )}
              </div>
            </div>
            <button onClick={onClose} aria-label="Fechar modal" className="shrink-0 p-2 hover:bg-slate-100 dark:hover:bg-dark-elevated/50 rounded-xl transition-colors text-slate-400 dark:text-dark-muted hover:text-slate-600 dark:hover:text-dark-secondary"><X className="w-5 h-5" /></button>
          </header>

          {!showScheduling && (
            <nav aria-label="Seções da ordem" className="order-section-nav flex overflow-x-auto border-b border-slate-100 dark:border-dark-border px-3 sm:px-4 bg-slate-50/30 dark:bg-dark-card/50 shrink-0">
              {ORDER_TABS.map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" onClick={() => setActiveTab(id)} aria-pressed={activeTab === id}
                  aria-label={id === 'vehicle' ? 'Histórico do veículo' : undefined}
                  className={`shrink-0 whitespace-nowrap px-3 py-4 text-[10px] font-black uppercase tracking-widest transition-all border-b-2 flex items-center gap-2 ${activeTab === id ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-white dark:bg-dark-card' : 'border-transparent text-slate-400 dark:text-dark-muted hover:text-slate-600 dark:hover:text-dark-secondary'}`}>
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" /> {label}
                </button>
              ))}
            </nav>
          )}

          </>}
          <main ref={contentRef} className={`order-details-content min-h-0 flex-1 bg-white dark:bg-dark-card custom-scrollbar transition-colors ${!mobile && !showScheduling && activeTab === 'details' ? 'order-diagnosis-content flex flex-col ' : ''}${showScheduling ? 'overflow-y-auto p-3 sm:px-5 sm:py-3' : activeTab === 'items' ? 'flex flex-col overflow-hidden p-3 sm:px-6 sm:py-4' : 'overflow-y-auto ' + (activeTab === 'history' ? 'py-6 pl-4 pr-6' : 'p-6')}`}>
            {mobile && !showScheduling && activeTab === 'details' && <MobileOrderSummary order={order}
              classification={<OrderClassificationFields order={order} disabled={isFinished} onUpdate={fields => updateOrder(order.id, fields)} />}
              mechanic={mechanics.find(m => m.id === order.mechanicId)} diagnosis={localDiagnosis} observation={newObservation}
              onObservation={setNewObservation} onAdd={handleAddObservation} onReschedule={() => {
                if (!order.scheduledDate) return;
                const local = workshopDateTime(new Date(order.scheduledDate));
                setTempDate(local.date); setTempTime(local.time); setTempMechanicId(order.mechanicId || ''); openScheduling(true);
              }} />}
            {mobile && !showScheduling && activeTab === 'items' && <MobileOrderBudget items={order.items || []}
              editable={[OSStatus.BUDGET, OSStatus.RECEPTION].includes(order.status)} subtotal={subtotalValue} discount={discount}
              discountType={discountType} discountValue={discountValue} total={totalValue} notes={localNotes}
              onDiscount={value => { setDiscount(value); setHasChanges(true); }}
              onDiscountType={value => { setDiscountType(value); setHasChanges(true); }}
              onNotes={value => { setLocalNotes(value); setHasChanges(true); }} onAdd={() => setIsAddingItem(true)}
              onRemove={id => setConfirmModal({ isOpen: true, title: 'Remover item?', message: 'O item será removido do orçamento.', confirmLabel: 'Remover', onConfirm: () => { setConfirmModal(null); void removeItem(id); } })}
              onPrint={handlePrint} onShare={requestShare} onAuth={[OSStatus.BUDGET, OSStatus.APPROVAL].includes(order.status) ? handlePrintAuthTerm : undefined} />}
            {showScheduling ? (
              <div className="space-y-3 animate-in slide-in-from-right-4 duration-300">
                <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-900/30 px-3 py-2 rounded-xl flex flex-wrap items-center gap-3 transition-colors">
                  <div className="bg-indigo-600 dark:bg-indigo-500 p-2 rounded-lg"><Calendar className="w-5 h-5 text-white" /></div>
                  <div className="flex-1">
                    <h3 className="text-xs font-black text-indigo-900 dark:text-indigo-200 uppercase tracking-widest">Agendar Montagem</h3>
                    <p className="text-[9px] text-indigo-500 dark:text-indigo-400 font-bold uppercase tracking-tight">Defina o técnico e escolha um slot de horário livre.</p>
                  </div>
                  <AssemblyDurationInput value={durationInput} onChange={setDurationInput} valid={durationValid} onReset={resetAssemblyDuration} />
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3">
                  <div className="space-y-1.5 col-span-1">
                    <div className="flex h-5 items-center">
                      <label className="text-[9px] font-black text-slate-500 dark:text-dark-muted uppercase tracking-widest ml-1">Mecânico</label>
                    </div>
                    <select
                      className="w-full p-3 bg-white dark:bg-dark-primary border border-slate-200 dark:border-dark-border/50 rounded-xl text-xs font-bold text-slate-900 dark:text-dark-text focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                      value={tempMechanicId}
                      onChange={(e) => { setTempMechanicId(e.target.value); setTempTime(''); }}
                    >
                      <option value="">Selecione o técnico...</option>
                      {mechanics.filter(m => m.active || m.id === tempMechanicId).map(m => (
                        <option key={m.id} value={m.id} disabled={!m.active}>{m.name}{!m.active ? ' (inativo)' : ''}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5 col-span-1">
                    <div className="flex h-5 items-center justify-between gap-2">
                      <label htmlFor="planned-date" className="text-[9px] font-black text-slate-500 dark:text-dark-muted uppercase tracking-widest ml-1">Data Planejada</label>
                      <span className="text-xs font-semibold capitalize text-indigo-700 dark:text-indigo-300">{plannedWeekday(tempDate)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button type="button" aria-label="Dia anterior" title="Dia anterior" disabled={!tempDate || tempDate <= workshopDateTime(new Date()).date}
                        onClick={() => changePlannedDay(-1)} className="flex h-[42px] w-[36px] shrink-0 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 disabled:opacity-40 disabled:cursor-not-allowed">
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <input id="planned-date" type="date" min={workshopDateTime(new Date()).date}
                        className="h-[42px] min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-900 dark:border-dark-border/50 dark:bg-dark-primary dark:text-dark-text focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        value={tempDate} onChange={(e) => { setTempDate(e.target.value); setTempTime(''); }} />
                      <button type="button" aria-label="Próximo dia" title="Próximo dia" disabled={!tempDate}
                        onClick={() => changePlannedDay(1)} className="flex h-[42px] w-[36px] shrink-0 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 disabled:opacity-40 disabled:cursor-not-allowed">
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {tempMechanicId && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">{mobile ? 'Disponibilidade' : 'Disponibilidade da Grade'}</label>
                      {!mobile && <div className="flex flex-wrap gap-3">
                        <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded bg-emerald-400"></div><span className="text-[9px] font-bold text-emerald-700 dark:text-emerald-300">Livre</span></div>
                        <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded bg-indigo-500"></div><span className="text-[9px] font-bold text-slate-500 dark:text-dark-secondary">Período selecionado</span></div>
                        <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded bg-red-400"></div><span className="text-[9px] font-bold text-red-700 dark:text-red-300">Ocupado / conflito</span></div>
                        <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded bg-amber-400"></div><span className="text-[9px] font-bold text-amber-700 dark:text-amber-300">Indisponível</span></div>
                      </div>}
                    </div>
                    {schedulePreview ? (() => {
                      const last = schedulePreview.segments[schedulePreview.segments.length - 1];
                      return <div role="status" className={`rounded-lg border px-3 py-2 text-xs font-semibold ${schedulePreview.conflict
                        ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300'
                        : 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300'}`}>
                        Término previsto: {agendaMinuteLabel(last.startMin + last.duration)} · {last.date.split('-').reverse().join('/')}
                        {schedulePreview.segments.length > 1 && <span className="block mt-0.5">Distribuído em {schedulePreview.segments.length} dias de expediente.</span>}
                        {schedulePreview.conflict && <span className="block mt-0.5">O período conflita com a OS #{schedulePreview.conflict.id}. Escolha outro início ou ajuste a duração.</span>}
                      </div>;
                    })() : <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 dark:border-dark-border dark:bg-dark-primary dark:text-dark-secondary">
                      Selecione um horário para ver o término previsto.
                    </div>}
                    {!timeSlots.length && <p className="rounded-lg bg-slate-100 dark:bg-dark-primary px-3 py-2 text-xs text-slate-600 dark:text-dark-secondary">A oficina não possui expediente nesta data. Selecione outro dia.</p>}
                    {mobile && <label className="mo-time-picker">
                      Horário de início
                      <select value={tempTime} onChange={event => setTempTime(event.target.value)} disabled={!durationValid || !timeSlots.length}>
                        <option value="">Selecione um horário</option>
                        {mobileTimeOptions.map(option => <option key={option.slot} value={option.slot} disabled={option.unavailable && option.slot !== tempTime}>
                          {option.slot} · {option.label}
                        </option>)}
                      </select>
                    </label>}
                    {!mobile && <div className="schedule-time-grid grid gap-1.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 145px), 1fr))' }}>
                      {timeSlots.map(slot => {
                        const status = slotStatus[slot] || { state: 'invalid' };
                        const minute = Number(slot.slice(0, 2)) * 60 + Number(slot.slice(3, 5));
                        const preview = schedulePreview ? scheduleSlotPreview(schedulePreview.segments, tempDate, minute, orders, tempMechanicId, order.id, settings?.horario_funcionamento) : null;
                        const isSelected = tempTime === slot;

                        return (
                          <button
                            key={slot}
                            disabled={status.state === 'invalid'}
                            type="button"
                            aria-pressed={isSelected}
                            title={status.state === 'conflict' ? 'Horário ocupado por outra OS' : undefined}
                            onClick={() => setTempTime(previous => previous === slot ? '' : slot)}
                            className={`
                            min-h-8 px-2 py-1 rounded-lg border text-sm font-bold tabular-nums transition-colors flex items-center justify-center gap-1.5 relative
                            ${preview === 'overlap' ? 'bg-red-100 dark:bg-red-900/30 border-red-400 dark:border-red-500/50 text-red-800 dark:text-red-300' :
                              preview === 'selected' ? 'bg-indigo-100 dark:bg-indigo-500/20 border-indigo-400 dark:border-indigo-400/60 text-indigo-800 dark:text-indigo-200' :
                              status.state === 'invalid' ? 'bg-amber-50 dark:bg-amber-500/5 border-amber-100 dark:border-amber-500/15 text-amber-700/60 dark:text-amber-300/60 cursor-not-allowed' :
                              status.state === 'conflict' ? 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 hover:border-red-400' :
                                'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25 text-emerald-800 dark:text-emerald-300 hover:border-emerald-400'}
                            ${isSelected ? 'ring-2 ring-indigo-400 ring-offset-1 dark:ring-offset-dark-card' : ''}
                          `}
                          >
                            <Clock className="w-3.5 h-3.5 shrink-0 opacity-75" />
                            {slot}
                          </button>
                        );
                      })}
                    </div>}
                  </div>
                )}

              </div>
            ) : (
              <>
                {!mobile && activeTab === 'details' && (
                  <div className="order-diagnosis-layout animate-in fade-in duration-300">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-stretch">
                      <div className="order-original-report">
                        <p>Relato original</p>
                        <blockquote>{order.reportedFault || 'Nenhum relato.'}</blockquote>
                      </div>
                      <OrderClassificationFields order={order} disabled={isFinished} onUpdate={fields => updateOrder(order.id, fields)} />

                    </div>

                    {/* Agendamento Info - Visible only if SCHEDULED or EXECUTION */}
                    {(order.status === OSStatus.SCHEDULED || order.status === OSStatus.EXECUTION) && order.scheduledDate && (
                      <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-900/30 rounded-2xl p-4 flex items-center gap-4 shadow-sm animate-in fade-in slide-in-from-top-2 mt-4">
                        <div className="bg-indigo-600 p-2.5 rounded-xl shadow-md text-white">
                          <Clock className="w-5 h-5" />
                        </div>
                        <div className="flex-1">
                          <h3 className="text-[10px] font-black text-indigo-900 dark:text-indigo-300 uppercase tracking-widest leading-tight">Agendamento Atual</h3>
                          <p className="text-xs font-bold text-indigo-700 dark:text-indigo-400 mt-0.5">
                            {new Date(order.scheduledDate).toLocaleDateString()} às {new Date(order.scheduledDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                          <p className="text-[9px] text-indigo-400 dark:text-indigo-500 font-bold uppercase tracking-wider mt-0.5">
                            Mecânico: {mechanics.find(m => m.id === order.mechanicId)?.name || 'N/A'}
                          </p>
                        </div>

                        {order.status === OSStatus.SCHEDULED && (
                          <button
                            onClick={() => {
                              setIsRescheduling(true);
                              const local = workshopDateTime(new Date(order.scheduledDate!));
                              setTempDate(local.date);
                              setTempMechanicId(order.mechanicId || '');
                              setTempTime(local.time);

                              openScheduling(true);
                            }}
                            className="px-3 py-2 bg-white border border-indigo-200 text-indigo-600 rounded-xl font-black text-[9px] uppercase tracking-widest hover:bg-indigo-50 transition-all shadow-sm active:scale-95"
                          >
                            Reagendar
                          </button>
                        )}
                      </div>
                    )}

                    <div className="order-diagnosis-fields">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-indigo-400" />
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Diagnóstico e Observações</label>
                      </div>

                      {/* History Log View */}
                      <div className="order-diagnosis-history bg-slate-50 dark:bg-dark-card/50 border border-slate-200 dark:border-dark-border/50 rounded-2xl p-4 min-h-[120px] max-h-[300px] overflow-y-auto shadow-inner custom-scrollbar">
                        {localDiagnosis ? (
                          <div className="whitespace-pre-wrap text-xs text-slate-700 dark:text-dark-secondary font-medium leading-relaxed">
                            {localDiagnosis}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 dark:text-dark-muted italic text-center py-8">Nenhuma observação registrada.</p>
                        )}
                      </div>

                      {/* Add New Observation Input */}
                      <div className="order-diagnosis-entry flex gap-2 items-start">
                        <textarea
                          placeholder="Digite uma nova observação para adicionar..."
                          className="flex-1 p-3 bg-white dark:bg-dark-primary border border-slate-200 dark:border-dark-border rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-xs text-slate-900 dark:text-dark-text font-medium shadow-sm transition-all h-[50px] min-h-[50px]"
                          value={newObservation}
                          onChange={(e) => setNewObservation(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleAddObservation();
                            }
                          }}
                          disabled={isFinished}
                        />
                        <button
                          onClick={handleAddObservation}
                          disabled={!newObservation.trim() || isFinished}
                          className="bg-indigo-600 text-white px-4 h-[50px] rounded-xl font-black text-[9px] uppercase tracking-widest shadow-md hover:bg-indigo-700 transition-all flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Plus className="w-4 h-4" />
                          Adicionar
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'documents' && (
                  <div className="order-documents space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-xs font-black uppercase tracking-widest text-slate-900 dark:text-dark-text">Documentação</h3>
                        <p className="text-[9px] text-slate-400 dark:text-dark-muted font-bold uppercase tracking-widest mt-0.5">Fotos, Laudos e PDFs</p>
                      </div>
                    </div>

                    <form onSubmit={handleUpload} className="bg-slate-50 dark:bg-dark-card/50 border-2 border-dashed border-slate-200 dark:border-dark-border rounded-xl p-6 text-center hover:bg-slate-50/80 dark:hover:bg-dark-card/80 transition-all">
                      {!selectedFile ? (
                        <>
                          <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 rounded-full flex items-center justify-center mx-auto mb-3">
                            <Upload className="w-6 h-6" />
                          </div>
                          <label className={`block ${isFinished ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
                            <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest hover:underline">Clique para enviar</span>
                            <span className="text-[10px] text-slate-400 dark:text-dark-muted font-bold uppercase tracking-wide"> ou arraste o arquivo</span>
                            <input type="file" className="hidden" onChange={handleFileSelect} accept="image/png,image/jpeg,application/pdf" disabled={isFinished} />
                          </label>
                          <p className="text-[9px] text-slate-400 dark:text-dark-muted font-bold uppercase tracking-widest mt-2">JPG, PNG ou PDF (Máx. 5MB)</p>
                        </>
                      ) : (
                        <div className="flex flex-col items-center gap-4">
                          {filePreview ? (
                            <img src={filePreview} alt="Preview" className="h-32 w-auto object-contain rounded-lg shadow-sm border border-slate-200" />
                          ) : (
                            <div className="h-32 w-32 bg-slate-200 rounded-lg flex items-center justify-center text-slate-400">
                              <FileText className="w-12 h-12" />
                            </div>
                          )}
                          <div className="w-full max-w-xs">
                            <label className="text-[9px] font-black text-slate-400 dark:text-dark-muted uppercase tracking-widest text-left block mb-1">Nome do Arquivo</label>
                            <input
                              type="text"
                              value={fileName}
                              onChange={e => setFileName(e.target.value)}
                              className="w-full p-2 bg-white dark:bg-dark-primary border border-slate-200 dark:border-dark-border rounded-lg text-xs font-bold text-slate-900 dark:text-dark-text outline-none uppercase"
                              autoFocus
                            />
                          </div>
                          <div className="flex gap-2">
                            <button type="button" onClick={() => setSelectedFile(null)} className="px-4 py-2 text-slate-400 font-black text-[10px] uppercase hover:text-slate-600">Cancelar</button>
                            <button type="submit" disabled={isUploading} className="px-4 py-2 bg-indigo-600 text-white rounded-lg font-black text-[10px] uppercase shadow-md hover:bg-indigo-700 transition-all disabled:opacity-50">
                              {isUploading ? 'Enviando...' : 'Confirmar Upload'}
                            </button>
                          </div>
                        </div>
                      )}
                    </form>

                    <div className="space-y-2">
                      {documents.length > 0 ? documents.map(doc => (
                        <div key={doc.id} className="group flex items-center justify-between p-3 bg-white dark:bg-dark-card border border-slate-200 dark:border-dark-border/50 rounded-xl hover:border-indigo-300 dark:hover:border-indigo-700 transition-all hover:shadow-sm">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-dark-elevated flex items-center justify-center text-slate-500 dark:text-dark-secondary">
                              {doc.type.includes('IMAGE') || doc.type === 'JPG' || doc.type === 'PNG' ? (
                                <ImageIcon className="w-4 h-4" />
                              ) : (
                                <FileText className="w-4 h-4" />
                              )}
                            </div>
                            <div>
                              <p className="text-xs font-black text-slate-900 dark:text-dark-text uppercase tracking-tight">{doc.name}</p>
                              <p className="text-[9px] font-bold text-slate-400 dark:text-dark-muted uppercase">{new Date(doc.createdAt).toLocaleDateString()} • {doc.type}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => openDocument(doc, true)}
                              className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                              title="Visualizar"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => openDocument(doc, false)}
                              className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-all"
                              title="Baixar / Abrir Original"
                            >
                              <Share2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setDocToDelete(doc)}
                              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                              title="Excluir Documento"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )) : (
                        <div className="py-8 text-center bg-slate-50 dark:bg-dark-card/30 rounded-xl border border-dashed border-slate-200 dark:border-dark-border/50">
                          <p className="text-[10px] font-black text-slate-300 dark:text-dark-muted uppercase">Nenhum documento anexado.</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {!mobile && activeTab === 'items' && (
                  <div id="budget-pdf-content" className="flex min-h-0 flex-1 flex-col gap-3 animate-in fade-in duration-300">
                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-col">
                        <h3 className="text-xs font-black uppercase tracking-widest text-slate-900 dark:text-dark-text">Orçamento Detalhado</h3>
                        <p className="text-[9px] text-slate-400 dark:text-dark-muted font-bold uppercase tracking-widest font-mono">Peças e Mão de Obra</p>
                      </div>
                      <div className="flex gap-2">
                        <div className="flex gap-2">
                          <button onClick={() => {
                            if (!order.items || order.items.length === 0) {
                              setAlertModal({
                                isOpen: true,
                                title: "Orçamento Vazio",
                                message: "Não é possível enviar um orçamento vazio.\nAdicione itens antes de prosseguir.",
                                type: 'error'
                              });
                              return;
                            }
                            const phone = client?.phone?.replace(/\D/g, '') || '';
                            if (!phone) {
                              toast.error('Cliente sem telefone cadastrado.');
                              return;
                            }
                            setWhatsappModal({ isOpen: true, step: 'confirm' });
                          }}
                            type="button"
                            disabled={order.status !== OSStatus.BUDGET && order.status !== OSStatus.RECEPTION}
                            style={{ display: (order.status === OSStatus.BUDGET || order.status === OSStatus.RECEPTION) ? 'flex' : 'none' }}
                            className="bg-[#25D366] text-white px-3 py-1.5 rounded-lg text-[9px] font-black uppercase shadow-sm hover:bg-[#128C7E] transition-all flex items-center gap-1.5"
                            title="Enviar no WhatsApp"
                          >
                            <div className="w-3 h-3 fill-current"><svg viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" /></svg></div>
                            WhatsApp
                          </button>
                          <button onClick={handlePrint} type="button" className="p-2 text-slate-400 hover:text-indigo-600 transition-all border border-slate-200 hover:border-indigo-200 hover:bg-indigo-50 rounded-lg flex items-center gap-2" title="Imprimir Orçamento">
                            <Printer className="w-4 h-4" />
                          </button>
                          {(order.status === OSStatus.BUDGET || order.status === OSStatus.APPROVAL) && (
                            <button onClick={handlePrintAuthTerm} type="button" className="p-2 text-slate-400 hover:text-indigo-600 transition-all border border-slate-200 hover:border-indigo-200 hover:bg-indigo-50 rounded-lg flex items-center gap-2" title="Imprimir Termo de Autorização">
                              <FileSignature className="w-4 h-4" />
                            </button>
                          )}
                          {!isAddingItem && !isFinished && (order.status === OSStatus.BUDGET || order.status === OSStatus.RECEPTION) && <button type="button" onClick={() => setIsAddingItem(true)} className="bg-indigo-600 text-white px-3 py-1.5 rounded-lg text-[9px] font-black uppercase shadow-sm hover:bg-indigo-700 transition-all flex items-center gap-1.5"><Plus className="w-3 h-3" /> Novo Item</button>}
                        </div>
                      </div>
                    </div>
                    <div className="budget-items-scroll min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 custom-scrollbar dark:border-dark-border">
                      <table className="w-full text-left">
                        <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-dark-elevated border-b border-slate-100 dark:border-dark-border text-[9px] font-black text-slate-400 dark:text-dark-muted uppercase tracking-widest">
                          <tr><th className="px-4 py-2.5">Descrição</th><th className="px-3 py-2.5 text-center">Tipo</th><th className="px-3 py-2.5 text-center">Qtd</th><th className="px-3 py-2.5 text-right">Total</th><th className="px-3 py-2.5 w-10"></th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 dark:divide-dark-border/50">
                          {order.items.length > 0 ? order.items.map(i => (
                            <tr key={i.id} className="hover:bg-slate-50 dark:hover:bg-dark-elevated/30 transition-colors group">
                              <td className="px-4 py-2 text-sm font-semibold leading-5 text-slate-700 dark:text-dark-text uppercase">{i.description}</td>
                              <td className="px-3 py-2 text-center"><span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase ${i.type === 'PART' ? 'bg-slate-50 dark:bg-slate-900/20 text-slate-600 dark:text-slate-400 border-slate-100 dark:border-slate-900/30' : 'bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 border-purple-100 dark:border-purple-900/30'}`}>{i.type === 'PART' ? 'Peça' : 'M.O'}</span></td>
                              <td className="px-3 py-2 text-center text-sm font-semibold text-slate-500 dark:text-dark-secondary">{i.quantity}</td>
                              <td className="px-3 py-2 text-right whitespace-nowrap font-mono text-sm text-slate-900 dark:text-dark-text font-bold">R$ {(i.price * i.quantity).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                              <td className="px-3 py-2 text-right"><button aria-label={`Remover ${i.description}`} onClick={() => removeItem(i.id)} disabled={!(order.status === OSStatus.BUDGET || order.status === OSStatus.RECEPTION)} className={`text-slate-300 dark:text-dark-muted hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100 focus-visible:opacity-100 ${!(order.status === OSStatus.BUDGET || order.status === OSStatus.RECEPTION) ? 'hidden' : ''}`}><Trash2 className="w-3.5 h-3.5" /></button></td>
                            </tr>
                          )) : <tr><td colSpan={5} className="px-5 py-12 text-center text-[10px] text-slate-300 dark:text-dark-muted font-black uppercase">Nenhum item adicionado.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                    {/* Budget Controls */}
                    <div className="budget-controls grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(190px,1fr)]">
                      {/* Notes Input */}
                      <div className="budget-control-card min-w-0 bg-slate-50 dark:bg-dark-card/80 border border-slate-200 dark:border-dark-border rounded-xl p-3 flex flex-col transition-all">
                        <div className="flex items-center gap-2 mb-1.5">
                          <FileText className="w-4 h-4 text-indigo-500" />
                          <label htmlFor="budget-notes" className="text-[10px] font-bold text-slate-500 dark:text-dark-secondary uppercase tracking-wider">Observações do orçamento · impresso</label>
                          {(order.status === OSStatus.BUDGET || order.status === OSStatus.RECEPTION) && !isFinished && /\n/.test(localNotes) && (
                            <button type="button" title="Unir linhas simples e manter parágrafos" onClick={() => { setLocalNotes(joinNoteLines(localNotes)); setHasChanges(true); }}
                              className="ml-auto inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-1 text-[10px] font-semibold text-slate-500 hover:bg-slate-200 dark:text-dark-secondary dark:hover:bg-dark-elevated">
                              <AlignLeft size={12} /> Unir linhas
                            </button>
                          )}
                        </div>
                        <textarea
                          id="budget-notes"
                          ref={notesRef}
                          rows={4}
                          wrap="soft"
                          value={localNotes}
                          onChange={(e) => { setLocalNotes(e.target.value); setHasChanges(true); }}
                          className="budget-notes min-h-[84px] max-h-[160px] w-full bg-white dark:bg-dark-primary border border-slate-200 dark:border-dark-border rounded-lg px-3 py-2 text-xs leading-[1.5] text-slate-700 dark:text-dark-secondary outline-none resize-y focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 transition-colors placeholder:text-slate-400 dark:placeholder:text-dark-muted custom-scrollbar"
                          placeholder="Ex: Garantia de 90 dias. Validade da proposta de 15 dias."
                          disabled={!(order.status === OSStatus.BUDGET || order.status === OSStatus.RECEPTION) || isFinished}
                        />
                      </div>

                      {/* Financials Input */}
                      <div className="budget-control-card min-w-0 bg-white dark:bg-dark-card border border-slate-200 dark:border-dark-border rounded-xl p-3 flex flex-col justify-between gap-2">
                        <div className="flex justify-between items-center gap-2 px-1">
                          <span className="text-[10px] font-black text-slate-400 dark:text-dark-muted uppercase tracking-widest">Subtotal</span>
                          <span className="text-sm font-bold text-slate-700 dark:text-dark-text whitespace-nowrap">R$ {subtotalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                        <div>
                          <label htmlFor="budget-discount" className="text-[9px] font-black text-slate-400 dark:text-dark-muted uppercase tracking-widest pl-1">Desconto</label>
                          <div className="flex gap-2 mt-1">
                            <select
                              aria-label="Tipo de desconto"
                              value={discountType}
                              onChange={(e) => { setDiscountType(e.target.value as 'value' | 'percent'); setHasChanges(true); }}
                              className="w-16 p-2 bg-slate-50 dark:bg-dark-primary border border-slate-200 dark:border-dark-border rounded-xl text-xs font-bold text-slate-700 dark:text-dark-secondary outline-none focus:border-indigo-500 text-center uppercase"
                              disabled={!(order.status === OSStatus.BUDGET || order.status === OSStatus.RECEPTION) || isFinished}
                            >
                              <option value="value">R$</option>
                              <option value="percent">%</option>
                            </select>
                            <BudgetDiscountInput
                              key={discountType}
                              value={discount}
                              onChange={(value) => { setDiscount(value); setHasChanges(true); }}
                              disabled={!(order.status === OSStatus.BUDGET || order.status === OSStatus.RECEPTION) || isFinished}
                            />
                          </div>
                          {discountType === 'percent' && <div className="mt-1 text-right text-[10px] text-slate-500 dark:text-dark-secondary">− R$ {discountValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>}
                        </div>
                        <div className="h-px bg-slate-100 dark:bg-dark-elevated my-1"></div>
                        <div className="flex justify-between items-center px-1">
                          <span className="text-[10px] font-black text-slate-400 dark:text-dark-muted uppercase tracking-widest">Total Final</span>
                          <span className="text-lg font-black text-indigo-700 dark:text-indigo-400">R$ {totalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'history' && <OrderHistoryTimeline entries={orderHistory} />}
              </>
            )}
            {activeTab === 'vehicle' && !showScheduling && <div>
              <VehicleOrderHistory currentOrder={order} orders={orders} history={history} />
            </div>}
          </main >
          {isAddingItem && <QuickBudgetItemModal inventory={inventory} services={services} onAdd={addBudgetItem} onClose={() => setIsAddingItem(false)} />}

          {/* Document Deletion Confirmation Modal */}
          {docToDelete && (
            <div className="order-suboverlay fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200" onClick={() => setDocToDelete(null)}>
              <div className="bg-white rounded-2xl shadow-2xl overflow-hidden max-w-sm w-full p-6 animate-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
                <div className="flex flex-col items-center text-center space-y-4">
                  <div className="w-12 h-12 bg-red-100 rounded-2xl flex items-center justify-center mb-1">
                    <Trash2 className="w-6 h-6 text-red-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-slate-900 leading-tight mb-2">Excluir Documento?</h3>
                    <p className="text-sm text-slate-500 font-medium">
                      Tem certeza que deseja excluir permanentemente o arquivo <span className="text-slate-900 font-black">"{docToDelete.name}"</span>?
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 w-full pt-2">
                    <button
                      className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs uppercase tracking-widest rounded-xl transition-colors"
                      onClick={() => setDocToDelete(null)}
                    >
                      Cancelar
                    </button>
                    <button
                      className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs uppercase tracking-widest rounded-xl transition-colors shadow-lg shadow-red-100"
                      onClick={handleDeleteDocument}
                    >
                      Sim, Excluir
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Payment Selection Modal */}
          {paymentModalOpen && (
            <div className="order-suboverlay fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
              <div className="bg-white rounded-2xl shadow-2xl overflow-hidden max-w-sm w-full p-6 animate-in zoom-in-95 duration-200">
                <div className="flex flex-col items-center text-center space-y-4">
                  <div className="w-12 h-12 bg-emerald-100 rounded-2xl flex items-center justify-center mb-1">
                    <CreditCard className="w-6 h-6 text-emerald-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-slate-900 leading-tight mb-2">Finalizar Serviço</h3>
                    <p className="text-sm text-slate-500 font-medium mb-4">
                      Selecione a forma de pagamento para registrar a receita de <span className="text-emerald-600 font-black">R$ {totalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>.
                    </p>
                    <select
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none mb-4"
                      value={selectedPaymentMethod}
                      onChange={(e) => setSelectedPaymentMethod(e.target.value)}
                    >
                      <option value="">Selecione...</option>
                      {paymentMethods?.filter(p => p.active).map(p => (
                        <option key={p.id} value={p.name}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3 w-full pt-2">
                    <button
                      className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs uppercase tracking-widest rounded-xl transition-colors"
                      onClick={() => setPaymentModalOpen(false)}
                    >
                      Cancelar
                    </button>
                    <button
                      className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs uppercase tracking-widest rounded-xl transition-colors shadow-lg shadow-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed"
                      onClick={() => {
                        if (!selectedPaymentMethod) return;
                        setPaymentModalOpen(false);
                        finalizeStageChange();
                      }}
                      disabled={!selectedPaymentMethod}
                    >
                      Confirmar
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {mobile && <MobileOrderFooter
            primary={showScheduling ? 'Confirmar agendamento' : order.status === OSStatus.BUDGET && activeTab !== 'items' ? 'Abrir orçamento' :
              order.status === OSStatus.BUDGET ? 'Enviar para aprovação' : order.status === OSStatus.APPROVAL ? 'Agendar montagem' :
                order.status === OSStatus.SCHEDULED ? 'Iniciar montagem' : order.status === OSStatus.EXECUTION ? 'Finalizar serviço' : 'Fechar OS'}
            onPrimary={() => { if (showScheduling) finalizeStageChange(); else if (!targetStatus) requestClose(); else void advanceMobile(); }}
            disabled={showScheduling && (!durationValid || !schedulePreview || !!schedulePreview.conflict || !mechanics.some(m => m.id === tempMechanicId && m.active))}
            onBack={showScheduling ? () => setShowScheduling(false) : undefined}
            onSave={!showScheduling && hasChanges && !isFinished ? () => { void saveMobile(); } : undefined} saving={mobileSaving} />}
          {!mobile && showScheduling && <footer className="order-scheduling-footer flex shrink-0 gap-3 border-t border-slate-200 bg-slate-50 px-3 py-3 dark:border-dark-border dark:bg-dark-card sm:px-5 no-print">
            <button type="button" onClick={() => setShowScheduling(false)} className="flex-1 rounded-lg border border-slate-200 py-2.5 text-xs font-bold text-slate-600 transition-colors hover:bg-slate-100 dark:border-dark-border dark:text-dark-secondary dark:hover:bg-dark-elevated">Voltar</button>
            <button type="button" onClick={finalizeStageChange}
              disabled={!durationValid || !schedulePreview || !!schedulePreview.conflict || !mechanics.some(mechanic => mechanic.id === tempMechanicId && mechanic.active)}
              className="flex-[2] rounded-lg bg-emerald-600 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45">
              Confirmar Agendamento
            </button>
          </footer>}
          {!mobile && !showScheduling && <footer className="order-actions-footer px-6 py-4 border-t border-slate-100 dark:border-dark-border flex justify-between items-center bg-slate-50/30 dark:bg-dark-card/50 shrink-0 no-print transition-colors">
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={requestDelete} disabled={order.status === OSStatus.CANCELLED}
                className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg disabled:opacity-30"
                title="Cancelar OS" aria-label="Cancelar OS"><Ban className="w-4 h-4" /></button>
              <div className="h-4 w-px bg-slate-200 dark:bg-dark-elevated mx-1"></div>
              <button type="button" onClick={handleRevert} className="p-2 text-slate-400 dark:text-dark-muted hover:text-amber-600 dark:hover:text-amber-400 transition-all border border-transparent hover:border-amber-100 dark:hover:border-amber-900/30 hover:bg-amber-50 dark:hover:bg-amber-900/10 rounded-lg" title="Estornar / Voltar"><Undo2 className="w-4 h-4" /></button>
            </div>

            <div className="flex items-center gap-3">
              {hasChanges && !showScheduling && !isFinished && (
                <button type="button" onClick={() => { updateOrder(order.id, { diagnosis: localDiagnosis, discount, discountType, notes: localNotes }); setHasChanges(false); }} className="order-save-button bg-emerald-600 text-white px-3 py-2 rounded-lg font-black text-[9px] uppercase tracking-widest shadow-md hover:bg-emerald-700 transition-all flex items-center gap-1.5 active:scale-95"><Save className="w-3.5 h-3.5" /> Salvar</button>
              )}
              {targetStatus && !showScheduling && !isFinished && (
                <button type="button" onClick={() => mobile && order.status === OSStatus.BUDGET && activeTab !== 'items' ? setActiveTab('items') : handleAdvance()} className="order-advance-button bg-indigo-600 text-white px-4 py-2 rounded-lg font-black text-[9px] uppercase tracking-widest shadow-md hover:bg-indigo-700 transition-all flex items-center gap-1.5 active:scale-95">
                  {mobile && order.status === OSStatus.BUDGET && activeTab !== 'items' ? 'Ver orçamento' : order.status === OSStatus.BUDGET ? 'ENVIAR PARA APROVAÇÃO' :
                    order.status === OSStatus.APPROVAL ? 'AGENDAR MONTAGEM' :
                      order.status === OSStatus.SCHEDULED ? 'INICIAR MONTAGEM' :
                        order.status === OSStatus.EXECUTION ? 'Finalizar serviço' : STATUS_CONFIG[targetStatus].label.split(' ')[0]}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </footer>}
        </div >
      </div >


      {/* Hidden Container for WhatsApp PDF Generation & System Print */}
      < PrintStyles />
      <div id="print-layout-v3" className="absolute top-0 left-0 -z-50 opacity-0 pointer-events-none print:opacity-100 print:z-[9999] print:cursor-auto print:pointer-events-auto">
        <div id="whatsapp-pdf-content" className="bg-white p-[15mm] font-sans text-slate-900 relative mx-auto shadow-2xl" style={{ width: '210mm', minHeight: '296mm' }}>

          {/* Header Section */}
          <div className="border border-slate-300 rounded-xl p-4 mb-4 flex items-center justify-between bg-slate-50/50">
            <div className="w-[80px] h-[80px] flex items-center justify-center mr-4 shrink-0">
              {settings?.logo_url ? (
                <img src={settings.logo_url} alt="Logo" className="max-w-full max-h-full object-contain" />
              ) : (
                <Wrench className="w-12 h-12 text-slate-300" />
              )}
            </div>
            <div className="flex-1 text-center">
              <h1 className="text-2xl font-black uppercase text-slate-900 leading-none mb-2">{settings?.nome_oficina || "OFICINA MECÂNICA"}</h1>
              <div className="text-[11px] font-medium text-slate-600 space-y-0.5">
                <p>{settings?.endereco}{settings?.numero ? `, ${settings.numero}` : ''} {settings?.bairro ? `- ${settings.bairro}` : ''}</p>
                <p>Tel: {settings?.telefone} | Email: {settings?.email}</p>
                {settings?.cnpj && <p>CNPJ: {settings?.cnpj}</p>}
              </div>
            </div>
          </div>

          {/* Client and Vehicle Section */}
          <div className="border border-slate-300 rounded-xl mb-4 overflow-hidden">
            <div className="bg-slate-200 py-1.5 px-4 text-center border-b border-slate-300">
              <h3 className="text-xs font-black uppercase text-slate-700 tracking-wider">DADOS DO CLIENTE E VEÍCULO</h3>
            </div>
            <div className="p-4 grid grid-cols-2 gap-x-8 gap-y-2 text-[11px]">
              <div className="flex flex-col gap-1">
                <span className="font-bold text-slate-900">Cliente: <span className="font-normal">{client?.name || '---'}</span></span>
                <span className="font-bold text-slate-900">Endereço: <span className="font-normal">{client?.address ? `${client.address}, ${client.addressNumber || 'S/N'}${client.neighborhood ? ` - ${client.neighborhood}` : ''}${client.city ? ` - ${client.city}` : ''}${client.state ? `/${client.state}` : ''}${client.zipCode ? ` - CEP ${client.zipCode}` : ''}` : '---'}</span></span>
                <span className="font-bold text-slate-900">Veículo: <span className="font-normal">{vehicle?.model || '---'} {vehicle?.year ? `- ${vehicle.year}` : ''}</span></span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-bold text-slate-900">Tel: <span className="font-normal">{client?.phone || '---'}</span></span>
                <span className="font-bold text-slate-900">Placa: <span className="font-normal">{vehicle?.plate || '---'}</span></span>

              </div>
            </div>
          </div>

          {/* Items Table Section */}
          <div className="border border-slate-300 rounded-xl mb-4 overflow-hidden flex-1 flex flex-col min-h-[400px]">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead>
                <tr className="bg-slate-200 border-b border-slate-300">
                  <th className="py-1.5 px-3 font-black uppercase text-slate-700 border-r border-slate-300 w-12 text-center">#</th>
                  <th className="py-1.5 px-3 font-black uppercase text-slate-700 border-r border-slate-300">DESCRIÇÃO DO SERVIÇO / PEÇA</th>
                  <th className="py-1.5 px-3 font-black uppercase text-slate-700 border-r border-slate-300 w-24 text-center">UNIDADE</th>
                  <th className="py-1.5 px-3 font-black uppercase text-slate-700 border-r border-slate-300 w-28 text-center">VALOR UNIT.</th>
                  <th className="py-1.5 px-3 font-black uppercase text-slate-700 w-28 text-center">TOTAL ITEM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300">
                {order.items?.map((item, idx) => (
                  <tr key={item.id} className="even:bg-slate-50/50">
                    <td className="py-2 px-3 border-r border-slate-300 text-center font-bold text-slate-500">{idx + 1}</td>
                    <td className="py-2 px-3 border-r border-slate-300 font-bold text-slate-800 uppercase">{item.description}</td>
                    <td className="py-2 px-3 border-r border-slate-300 text-center text-slate-600">{item.type === 'PART' ? '1 Un.' : 'Serviço'}</td>
                    <td className="py-2 px-3 border-r border-slate-300 text-center text-slate-600">R$ {item.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                    <td className="py-2 px-3 text-center font-bold text-slate-900">R$ {(item.price * item.quantity).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                  </tr>
                ))}
                {/* Fill empty rows to maintain layout structure */}
                {Array.from({ length: Math.max(0, 12 - (order.items?.length || 0)) }).map((_, i) => (
                  <tr key={`empty-${i}`} className="h-8">
                    <td className="border-r border-slate-300"></td>
                    <td className="border-r border-slate-300"></td>
                    <td className="border-r border-slate-300"></td>
                    <td className="border-r border-slate-300"></td>
                    <td></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Footer Section */}
          <div className="flex gap-4 h-[180px]">
            {/* Notes */}
            <div className="flex-[4] border border-slate-300 rounded-xl p-3 flex flex-col relative group">
              <h4 className="text-[11px] font-bold text-slate-700 mb-1 flex justify-between">
                Observações:
              </h4>
              <p className="w-full text-[10px] text-slate-500 italic leading-snug whitespace-pre-wrap">
                {localNotes || 'Sem observações adicionais.'}
              </p>
            </div>

            {/* Totals */}
            <div className="flex-[3] border border-slate-300 rounded-xl overflow-hidden flex flex-col text-[11px]">
              <div className="flex justify-between items-center px-4 py-2 border-b border-slate-300">
                <span className="font-bold text-slate-700 uppercase">SUBTOTAL:</span>
                <span className="font-medium text-slate-900">R$ {subtotalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between items-center px-4 py-2 border-b border-slate-300">
                <span className="font-bold text-slate-700 uppercase">DESCONTO:</span>
                <span className="font-medium text-slate-900">
                  {discount > 0 ? (
                    <>
                      {discountType === 'value' ? `R$ ${discount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : `${discount}%`}
                      <span className="text-[9px] text-slate-400 ml-1">(-R$ {discountValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })})</span>
                    </>
                  ) : 'R$ 0,00'}
                </span>
              </div>
              <div className="flex justify-between items-center px-4 py-3 bg-slate-200 border-b border-slate-300">
                <span className="font-black text-slate-900 uppercase text-xs">TOTAL GERAL:</span>
                <span className="font-black text-slate-900 text-sm">R$ {totalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
              </div>

              <div className="flex-1 flex flex-col justify-end p-4 gap-4">
                <div className="text-[10px] text-slate-500">
                  <span className="font-bold">Data:</span> <span className="border-b border-slate-400 px-2 min-w-[80px] inline-block text-center">{new Date().toLocaleDateString('pt-BR')}</span>
                </div>
                {/* Signature Block Removed as per user request */}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Document Preview Modal */}
      {
        previewDoc && (
          <div className="order-suboverlay fixed inset-0 z-[100] bg-slate-900/90 backdrop-blur-sm flex items-center justify-center p-4 md:p-10" onClick={() => setPreviewDoc(null)}>
            <div className="bg-white rounded-2xl w-full max-w-5xl h-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl relative animate-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
              <div className="p-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
                <div>
                  <h3 className="font-black text-slate-900 uppercase tracking-tight text-lg">{previewDoc.name}</h3>
                  <p className="text-xs font-bold text-slate-400 uppercase">{previewDoc.type} • {new Date(previewDoc.createdAt).toLocaleString()}</p>
                </div>
                <div className="flex items-center gap-2">
                  <a href={previewDoc.url} target="_blank" rel="noreferrer" className="p-2 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-indigo-600 transition-colors" title="Abrir em nova guia">
                    <Share2 className="w-5 h-5" />
                  </a>
                  <button onClick={() => setPreviewDoc(null)} className="p-2 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-red-500 transition-colors">
                    <X className="w-6 h-6" />
                  </button>
                </div>
              </div>

              <div className="flex-1 bg-slate-50 flex items-center justify-center overflow-auto p-4 relative">
                {previewDoc.type.includes('IMAGE') || previewDoc.type === 'JPG' || previewDoc.type === 'PNG' ? (
                  <img src={previewDoc.url} alt={previewDoc.name} className="max-w-full max-h-full object-contain rounded shadow-sm" />
                ) : (
                  <iframe src={previewDoc.url} className="w-full h-full rounded border border-slate-200" title="PDF Preview"></iframe>
                )}
              </div>
            </div>
          </div>
        )
      }
      {/* Modal de Confirmação de Aprovação */}
      {
        showApprovalModal && (
          <div className="order-suboverlay fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl w-full max-w-sm flex flex-col overflow-hidden shadow-2xl scale-100 animate-in zoom-in-95 duration-200">
              <div className="p-6 text-center space-y-4">
                <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center mx-auto text-indigo-600">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-black uppercase text-slate-900 leading-tight">Cliente Aprovou?</h3>
                  <p className="text-sm font-medium text-slate-500">Confirme se o cliente autorizou a execução do serviço.</p>
                </div>
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-100 grid grid-cols-2 gap-3">
                <button
                  onClick={() => setShowApprovalModal(false)}
                  className="py-2.5 px-4 bg-white border border-slate-200 text-slate-500 rounded-xl font-black text-xs uppercase hover:bg-slate-100 transition-colors"
                  title="Não, ainda não (Cancelar)"
                >
                  Não / Cancelar
                </button>
                <button
                  onClick={() => {
                    setShowApprovalModal(false);
                    openScheduling();
                  }}
                  className="py-2.5 px-4 bg-indigo-600 text-white rounded-xl font-black text-xs uppercase hover:bg-indigo-700 shadow-lg shadow-indigo-200 transition-all flex items-center justify-center gap-2"
                  title="Sim, o cliente aprovou"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Sim, Aprovou
                </button>
              </div>
            </div>
          </div>
        )
      }
      {/* Modal de Confirmação de Estorno */}
      {
        revertModal && revertModal.isOpen && (
          <div className="order-suboverlay fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl w-full max-w-sm flex flex-col overflow-hidden shadow-2xl scale-100 animate-in zoom-in-95 duration-200">
              <div className="p-6 text-center space-y-4">
                <div className="w-12 h-12 bg-amber-100 rounded-full flex items-center justify-center mx-auto text-amber-600">
                  <Undo2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-black uppercase text-slate-900 leading-tight">Confirmar Estorno</h3>
                  <p className="text-sm font-medium text-slate-500">{revertModal.message}</p>
                </div>
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-100 grid grid-cols-2 gap-3">
                <button
                  onClick={() => setRevertModal(null)}
                  className="py-2.5 px-4 bg-white border border-slate-200 text-slate-500 rounded-xl font-black text-xs uppercase hover:bg-slate-100 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={confirmRevert}
                  className="py-2.5 px-4 bg-amber-500 text-white rounded-xl font-black text-xs uppercase hover:bg-amber-600 shadow-lg shadow-amber-200 transition-all flex items-center justify-center gap-2"
                >
                  <Undo2 className="w-4 h-4" />
                  Sim, Estornar
                </button>
              </div>
            </div>
          </div>
        )
      }
      {/* Modal de Confirmação de Envio (Orçamento) */}
      {
        showBudgetSentModal && (
          <div className="order-suboverlay fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl w-full max-w-sm flex flex-col overflow-hidden shadow-2xl scale-100 animate-in zoom-in-95 duration-200">
              <div className="p-6 text-center space-y-4">
                <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center mx-auto text-indigo-600">
                  <Share2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-black uppercase text-slate-900 leading-tight">O orçamento foi enviado?</h3>
                  <p className="text-xs font-bold text-slate-400 uppercase">Confirme para avançar a etapa</p>
                </div>
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-100 grid grid-cols-2 gap-3">
                <button
                  onClick={() => setShowBudgetSentModal(false)}
                  className="py-2.5 px-4 bg-white border border-slate-200 text-slate-500 rounded-xl font-black text-xs uppercase hover:bg-slate-100 transition-colors"
                  title="Não, ainda não (Voltar)"
                >
                  NÃO
                </button>
                <button
                  onClick={() => {
                    setShowBudgetSentModal(false);
                    finalizeStageChange();
                  }}
                  className="py-2.5 px-4 bg-indigo-600 text-white rounded-xl font-black text-xs uppercase hover:bg-indigo-700 shadow-lg shadow-indigo-200 transition-all flex items-center justify-center gap-2"
                  title="Sim, já enviei (Avançar)"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  SIM
                </button>
              </div>
            </div>
          </div>
        )
      }
      {/* Modal WhatsApp */}
      {
        whatsappModal.isOpen && (
          <div className="order-suboverlay fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl w-full max-w-sm flex flex-col overflow-hidden shadow-2xl scale-100 animate-in zoom-in-95 duration-200">
              <div className="p-6 text-center space-y-4">

                {whatsappModal.step === 'confirm' && (
                  <>
                    <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto text-green-600">
                      <Share2 className="w-8 h-8" />
                    </div>
                    <div className="space-y-2">
                      <h3 className="text-lg font-black uppercase text-slate-900 leading-tight">Enviar via WhatsApp</h3>
                      <p className="text-sm font-medium text-slate-500">Iremos gerar o PDF, salvar na nuvem e criar um link público para enviar na mensagem.</p>
                      <p className="text-xs bg-slate-100 p-2 rounded text-slate-500">Isso permite o envio automático sem precisar baixar arquivos.</p>
                    </div>
                    <div className="flex gap-3 pt-2">
                      <button type="button" onClick={() => setWhatsappModal({ ...whatsappModal, isOpen: false })} className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold text-xs uppercase hover:bg-slate-200 transition-all">Cancelar</button>
                      <button type="button" onClick={handleWhatsAppProcess} className="flex-1 py-3 bg-green-500 text-white rounded-xl font-bold text-xs uppercase hover:bg-green-600 shadow-lg shadow-green-200 transition-all flex items-center justify-center gap-2">Enviar Agora <ArrowRight className="w-4 h-4" /></button>
                    </div>
                  </>
                )}

                {whatsappModal.step === 'processing' && (
                  <>
                    <div className="w-16 h-16 bg-indigo-50 rounded-full flex items-center justify-center mx-auto relative">
                      <Activity className="w-8 h-8 text-indigo-600 animate-spin" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-lg font-black uppercase text-slate-900 leading-tight">Processando...</h3>
                      <p className="text-sm font-medium text-slate-500">Gerando PDF e criando link...</p>
                    </div>
                  </>
                )}

                {whatsappModal.step === 'success' && (
                  <>
                    <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-8 h-8 text-green-600 animate-bounce" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-lg font-black uppercase text-slate-900 leading-tight">Sucesso!</h3>
                      <p className="text-sm font-medium text-slate-500">Abrindo WhatsApp...</p>
                    </div>
                  </>
                )}

                {whatsappModal.step === 'error' && (
                  <>
                    <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto">
                      <X className="w-8 h-8 text-red-600" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-lg font-black uppercase text-slate-900 leading-tight">Erro</h3>
                      <p className="text-sm font-medium text-red-500 max-h-32 overflow-auto">{whatsappModal.message}</p>
                    </div>
                    <div className="pt-2">
                      <button type="button" onClick={() => setWhatsappModal({ ...whatsappModal, isOpen: false })} className="w-full py-3 bg-slate-900 text-white rounded-xl font-bold text-xs uppercase hover:bg-slate-800 shadow-lg transition-all">Fechar</button>
                    </div>
                  </>
                )}

              </div>
            </div>
          </div>
        )
      }

      {/* Modal de Alerta Genérico */}
      {
        alertModal && alertModal.isOpen && (
          <div className="order-suboverlay fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl w-full max-w-sm flex flex-col overflow-hidden shadow-2xl scale-100 animate-in zoom-in-95 duration-200">
              <div className="p-6 text-center space-y-4">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${alertModal.type === 'error' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'}`}>
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-black uppercase text-slate-900 leading-tight">{alertModal.title}</h3>
                  <p className="text-sm font-medium text-slate-500 whitespace-pre-line">{alertModal.message}</p>
                </div>
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-100 grid grid-cols-1">
                <button
                  onClick={() => setAlertModal(null)}
                  className="py-2.5 px-4 bg-slate-900 text-white rounded-xl font-black text-xs uppercase hover:bg-slate-800 shadow-lg transition-all"
                >
                  Entendi
                </button>
              </div>
            </div>
          </div>
        )
      }
      {/* Cancelamento e estorno financeiro */}
      {
        showDeleteModal && (
          <div className="order-suboverlay fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl w-full max-w-sm flex flex-col overflow-hidden shadow-2xl scale-100 animate-in zoom-in-95 duration-200">
              <div className="p-6 text-center space-y-4">
                <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto text-red-600">
                  <Ban className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-slate-900 leading-tight">
                    {showDeleteModal === 'cancel' ? 'Cancelar ordem de serviço?' : showDeleteModal === 'blocked' ? 'Financeiro vinculado' : 'Confirmar estorno financeiro?'}
                  </h3>
                  <p className="text-sm text-slate-600">
                    {showDeleteModal === 'cancel' ? 'A OS ficará registrada como Cancelada, com seus itens e histórico.' :
                      showDeleteModal === 'blocked' ? 'Esta OS possui lançamentos financeiros. Estorne o financeiro antes de cancelar.' :
                        'Os lançamentos financeiros vinculados a esta OS serão excluídos. O estorno ficará registrado no histórico.'}
                  </p>
                </div>
                {showDeleteModal === 'cancel' && order.scheduledDate && Number.isFinite(Date.parse(order.scheduledDate)) &&
                  workshopDateTime(new Date(order.scheduledDate)).date >= workshopDateTime(new Date()).date && (
                  <p className="rounded-lg bg-amber-50 p-3 text-left text-sm text-amber-800">
                    O agendamento de hoje ou futuro será removido e a vaga ficará livre.
                  </p>
                )}
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-100 grid grid-cols-2 gap-3">
                <button
                  disabled={cancelBusy} onClick={() => setShowDeleteModal(null)}
                  className="py-2.5 px-4 bg-white border border-slate-200 text-slate-500 rounded-xl font-black text-xs uppercase hover:bg-slate-100 transition-colors"
                >
                  Voltar
                </button>
                <button
                  disabled={cancelBusy} onClick={() => {
                    if (showDeleteModal === 'blocked') setShowDeleteModal('reverse');
                    else if (showDeleteModal === 'reverse') void confirmFinanceReversal();
                    else void confirmCancellation();
                  }}
                  className="py-2.5 px-4 bg-red-600 text-white rounded-xl font-black text-xs uppercase hover:bg-red-700 shadow-lg shadow-red-200 transition-all flex items-center justify-center gap-2"
                >
                  {showDeleteModal === 'blocked' ? 'Estornar financeiro' : showDeleteModal === 'reverse' ? 'Confirmar estorno' : 'Cancelar OS'}
                </button>
              </div>
            </div>
          </div>
        )
      }
      {
        confirmModal && (
          <div className="order-suboverlay fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200" onClick={() => setConfirmModal(null)}>
            <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
              <div className="p-6 text-center">
                <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Clock className="w-8 h-8 text-amber-600" />
                </div>
                <h3 className="text-lg font-black text-slate-900 mb-2">{confirmModal.title}</h3>
                <p className="text-sm text-slate-600 font-medium leading-relaxed whitespace-pre-line">{confirmModal.message}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 p-6 bg-slate-50 border-t border-slate-100">
                <button
                  onClick={() => setConfirmModal(null)}
                  className="py-3 px-4 bg-white border border-slate-200 text-slate-700 font-black text-xs uppercase rounded-xl hover:bg-slate-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={confirmModal.onConfirm}
                  className="py-3 px-4 bg-slate-900 text-white font-black text-xs uppercase rounded-xl shadow-lg hover:bg-black transition-all active:scale-95"
                >
                  {confirmModal.confirmLabel || "Sim, Agendar"}
                </button>
              </div>
            </div>
          </div>
        )
      }
    </>, document.body
  );
};

export default OSDetailsModal;
