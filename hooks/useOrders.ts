import { useState } from 'react';
import { toast } from 'sonner';
import { WorkshopOrder, OSStatus, OrderHistory } from '../types';
import {
    fetchOrders as fetchOrdersService,
    createOrder as createOrderService,
    updateOrder as updateOrderService,
    cancelOrder as cancelOrderService,
    fetchHistory as fetchHistoryService,
    addHistory as addHistoryService
} from '../services/supabase';
import { STATUS_CONFIG } from '../constants';

export function useOrders() {
    const [orders, setOrders] = useState<WorkshopOrder[]>([]);
    const [history, setHistory] = useState<OrderHistory[]>([]);

    const load = async () => {
        const [ordersData, historyData] = await Promise.all([
            fetchOrdersService(),
            fetchHistoryService()
        ]);
        setOrders(ordersData);
        setHistory(historyData);
    };

    const addHistoryLog = async (orderId: string, action: string, diff?: string) => {
        const newLog: OrderHistory = {
            id: crypto.randomUUID(),
            orderId,
            action,
            diff,
            timestamp: new Date().toISOString(),
            userId: 'admin-01'
        };
        setHistory(prev => [newLog, ...prev]);
        try {
            await addHistoryService(newLog);
        } catch (err) {
            console.error('Failed to add history log', err);
        }
    };

    const createAuditLog = (orderId: string, oldData: WorkshopOrder, newData: Partial<WorkshopOrder>) => {
        const changes: string[] = [];
        const ignoreKeys = ['updatedAt', 'status', 'mechanicId', 'scheduledDate', 'documents', 'items'];

        (Object.keys(newData) as Array<keyof WorkshopOrder>).forEach(key => {
            if (ignoreKeys.includes(key)) return;
            const oldVal = oldData[key];
            const newVal = newData[key];
            if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
                if (key === 'diagnosis') {
                    // Handled by specific log in OSDetailsModal
                } else if (key === 'discount') {
                    const val = typeof newVal === 'number' ? newVal : 0;
                    changes.push(`Alterou o desconto para ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`);
                } else if (key === 'discountType') {
                    changes.push(`Alterou tipo de desconto para ${newVal === 'percent' ? '%' : 'R$'}`);
                } else if (key === 'notes') {
                    changes.push('Atualizou observações do orçamento');
                } else {
                    changes.push(`Alterou ${key}`);
                }
            }
        });

        if (changes.length > 0) {
            addHistoryLog(orderId, 'Alteração de dados', changes.join(' | '));
        }
    };

    const updateOrderStatus = async (orderId: string, status: OSStatus) => {
        const order = orders.find(o => o.id === orderId);
        if (order && order.status !== status) {
            setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status, updatedAt: new Date().toISOString() } : o));
            try {
                await updateOrderService(orderId, { status });
            } catch (err) {
                console.error('Failed to update status', err);
                setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: order.status } : o));
                const error = err as { code?: string; message?: string };
                toast.error(error.code === '23P01' || error.code === '22023'
                    ? error.message || 'Conflito de agendamento.' : 'Erro ao atualizar status da OS.');
                return false;
            }
            await addHistoryLog(orderId, 'Mudança de Status', `Alterado para ${STATUS_CONFIG[status]?.label || status}`);
        }
        return !!order;
    };

    const updateOrder = async (orderId: string, data: Partial<WorkshopOrder>) => {
        const order = orders.find(o => o.id === orderId);
        if (!order) return false;
        setOrders(prev => prev.map(o => o.id === orderId ? { ...o, ...data, updatedAt: new Date().toISOString() } : o));
        try {
            await updateOrderService(orderId, data);
            createAuditLog(orderId, order, data);
            return true;
        } catch (err) {
            console.error('Failed to update order', err);
            setOrders(prev => prev.map(o => o.id === orderId ? order : o));
            const error = err as { code?: string; message?: string };
            toast.error(error.code === '23P01' || error.code === '22023'
                ? error.message || 'Horário indisponível.'
                : 'Erro ao salvar alterações na OS.');
            return false;
        }
    };

    const addNewOrder = async (order: WorkshopOrder) => {
        setOrders(prev => [order, ...prev]);
        try {
            const newOrder = await createOrderService(order);
            setOrders(prev => prev.map(o => o.id === order.id ? newOrder : o));
            toast.success('OS criada com sucesso!');
            return newOrder;
        } catch (err) {
            console.error('Failed to create order', err);
            setOrders(prev => prev.filter(o => o.id !== order.id));
            toast.error('Erro ao criar OS. Tente novamente.');
        }
    };

    const cancelOrder = async (id: string) => {
        try {
            const result = await cancelOrderService(id);
            setOrders(prev => prev.map(o => o.id === id ? {
                ...o, status: OSStatus.CANCELLED, scheduledDate: result.scheduledDate || undefined,
                mechanicId: result.mechanicId || undefined, updatedAt: result.updatedAt
            } : o));
            try { setHistory(await fetchHistoryService()); } catch (error) { console.error('Erro ao atualizar histórico', error); }
            toast.success('OS cancelada. Histórico preservado.');
            return true;
        } catch (err) {
            console.error('Failed to cancel order', err);
            const error = err as { code?: string; message?: string };
            if (error.code === '23514' && error.message?.includes('Estorne o financeiro')) return 'finance' as const;
            if (error.code === '23514' && error.message?.includes('ordens_servico_status_check')) {
                toast.error('O banco ainda não aceita o status Cancelada. Aplique a migration de atualização de status.');
                return false;
            }
            toast.error(error.message || 'Erro ao cancelar OS.');
            return false;
        }
    };

    return {
        orders, setOrders,
        history, setHistory,
        load,
        addHistoryLog,
        updateOrderStatus,
        updateOrder,
        addNewOrder,
        cancelOrder
    };
}
