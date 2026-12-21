import { tenantFrom } from './_tenant';
import { WorkshopOrder, OrderItem, OrderHistory, OrderDocument } from '../types';
import { supabase, getNextId, mathRandomString } from './_client';
import { mapOrderFromDB, mapHistoryFromDB } from './_mappers';
import { getOrderCompletionDates } from '../utils/vehicleVisitDates';
import { storageReference, tenantObjectPath } from './_storage';

export type VehicleVisit = Pick<WorkshopOrder, 'id' | 'status' | 'km' | 'reportedFault' | 'diagnosis' | 'createdAt'> & {
    items: Array<Pick<OrderItem, 'type' | 'description'>>;
};

export const fetchOrderCompletionDates = async (orderIds: string[]): Promise<Map<string, string>> => {
    const ids = [...new Set(orderIds)];
    const dates = new Map<string, string>();
    const pageSize = 100;
    for (let start = 0; start < ids.length; start += pageSize) {
        const batch = ids.slice(start, start + pageSize);
        const events: Array<Pick<OrderHistory, 'orderId' | 'action' | 'diff' | 'timestamp'>> = [];
        for (let offset = 0; ; offset += pageSize) {
            const { data, error } = await tenantFrom('historico_ordem')
                .select('id_ordem, acao, diff, data_hora')
                .in('id_ordem', batch)
                .ilike('acao', 'mudan%')
                .order('data_hora', { ascending: false })
                .order('id', { ascending: false })
                .range(offset, offset + pageSize - 1);
            if (error) throw error;
            for (const row of data || []) {
                events.push({ orderId: row.id_ordem, action: row.acao, diff: row.diff, timestamp: row.data_hora });
            }
            if (!data || data.length < pageSize) break;
        }
        for (const [id, timestamp] of getOrderCompletionDates(events)) dates.set(id, timestamp);
    }
    return dates;
};

export const fetchVehicleVisits = async (vehicleId: string, currentOrderId: string, currentCreatedAt: string): Promise<VehicleVisit[]> => {
    if (!vehicleId || !currentCreatedAt || !Number.isFinite(Date.parse(currentCreatedAt))) {
        throw new Error('Data ou veículo da OS indisponível.');
    }

    const visits: VehicleVisit[] = [];
    const pageSize = 100;
    for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await tenantFrom('ordens_servico')
            .select('id, status, quilometragem, defeito_relatado, diagnostico, criado_em, itens_ordem (tipo, descricao)')
            .eq('id_veiculo', vehicleId)
            .neq('id', currentOrderId)
            .lt('criado_em', currentCreatedAt)
            .order('criado_em', { ascending: false })
            .order('id', { ascending: false })
            .range(offset, offset + pageSize - 1);
        if (error) throw error;
        for (const row of data || []) {
            visits.push({
                id: row.id,
                status: row.status,
                km: row.quilometragem,
                reportedFault: row.defeito_relatado || '',
                diagnosis: row.diagnostico || undefined,
                createdAt: row.criado_em,
                items: (row.itens_ordem || []).map((item: { tipo: OrderItem['type']; descricao: string }) => ({
                    type: item.tipo,
                    description: item.descricao
                }))
            });
        }
        if (!data || data.length < pageSize) break;
    }
    return visits;
};

export const fetchOrders = async (): Promise<WorkshopOrder[]> => {
    const orders: WorkshopOrder[] = [];
    const pageSize = 100;
    for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await tenantFrom('ordens_servico')
            .select(`*, itens_ordem (*), itens_checklist (*), order_documents (*)`)
            .order('id', { ascending: true }).range(offset, offset + pageSize - 1);
        if (error) throw error;
        for (const order of data || []) orders.push(mapOrderFromDB(order, order.itens_ordem, order.itens_checklist));
        if (!data || data.length < pageSize) break;
    }
    return orders;
};

export const fetchOrderDetails = async (id: string): Promise<WorkshopOrder> => {
    const { data, error } = await tenantFrom('ordens_servico')
        .select('*, itens_ordem (*), itens_checklist (*), order_documents (*)')
        .eq('id', id).single();
    if (error) throw error;
    return mapOrderFromDB(data, data.itens_ordem || [], data.itens_checklist || []);
};

export const createOrder = async (order: WorkshopOrder): Promise<WorkshopOrder> => {
    const newId = await getNextId('ordens_servico');
    const { data: newOrder, error } = await tenantFrom('ordens_servico').insert({
        id: newId,
        id_veiculo: order.vehicleId,
        status: order.status,
        prioridade: order.priority,
        categoria: order.category,
        quilometragem: order.km,
        nivel_combustivel: order.fuelLevel ?? null,
        defeito_relatado: order.reportedFault,
        data_agendamento: order.scheduledDate || null,
        duracao_estimada: order.estimatedDuration,
        desconto: order.discount,
        tipo_desconto: order.discountType,
        observacoes: order.notes,
        criado_em: order.createdAt
    }).select().single();

    if (error) throw error;
    return mapOrderFromDB(newOrder);
};

export const updateOrder = async (orderId: string, updates: Partial<WorkshopOrder>) => {
    const db: any = {};
    if (updates.vehicleId !== undefined) db.id_veiculo = updates.vehicleId;
    if (updates.status !== undefined) db.status = updates.status;
    if (updates.priority !== undefined) db.prioridade = updates.priority;
    if (updates.category !== undefined) db.categoria = updates.category;
    if (updates.km !== undefined) db.quilometragem = updates.km;
    if (updates.fuelLevel !== undefined) db.nivel_combustivel = updates.fuelLevel;
    if (updates.reportedFault !== undefined) db.defeito_relatado = updates.reportedFault;
    if (updates.diagnosis !== undefined) db.diagnostico = updates.diagnosis;
    if (updates.mechanicId !== undefined) db.id_mecanico = updates.mechanicId;
    if (updates.scheduledDate !== undefined) db.data_agendamento = updates.scheduledDate;
    if (updates.estimatedDuration !== undefined) db.duracao_estimada = updates.estimatedDuration;
    if (updates.discount !== undefined) db.desconto = updates.discount;
    if (updates.discountType !== undefined) db.tipo_desconto = updates.discountType;
    if (updates.notes !== undefined) db.observacoes = updates.notes;

    db.atualizado_em = new Date().toISOString();

    const { error } = await tenantFrom('ordens_servico').update(db).eq('id', orderId);
    if (error) throw error;

    if (updates.checklist) {
        const { error: deleteError } = await tenantFrom('itens_checklist').delete().eq('id_ordem', orderId);
        if (deleteError) throw deleteError;

        if (updates.checklist.length > 0) {
            const { error: insertError } = await tenantFrom('itens_checklist').insert(
                updates.checklist.map(item => {
                    const dbItem: any = {
                        id_ordem: orderId,
                        rotulo: item.label,
                        marcado: item.checked
                    };
                    if (item.id && !item.id.startsWith('cl-')) {
                        dbItem.id = item.id;
                    }
                    return dbItem;
                })
            );
            if (insertError) throw insertError;
        }
    }
};

export const deleteOrder = async (id: string) => {
    await tenantFrom('itens_ordem').delete().eq('id_ordem', id);
    await tenantFrom('itens_checklist').delete().eq('id_ordem', id);
    await tenantFrom('historico_ordem').delete().eq('id_ordem', id);
    await tenantFrom('order_documents').delete().eq('order_id', id);
    const { error } = await tenantFrom('ordens_servico').delete().eq('id', id);
    if (error) throw error;
};

export const addOrderItem = async (orderId: string, item: OrderItem): Promise<OrderItem> => {
    const newId = await getNextId('itens_ordem');
    const { data, error } = await tenantFrom('itens_ordem').insert({
        id: newId,
        id_ordem: orderId,
        tipo: item.type,
        descricao: item.description,
        quantidade: item.quantity,
        preco: item.price,
        waiting_parts: item.waitingForParts,
        expected_arrival: item.expectedArrival
    }).select().single();

    if (error) throw error;

    return {
        id: data.id,
        type: data.tipo,
        description: data.descricao,
        quantity: Number(data.quantidade),
        price: Number(data.preco),
        waitingForParts: data.waiting_parts,
        expectedArrival: data.expected_arrival
    };
};

export const updateOrderItem = async (itemId: string, updates: { quantity: number; price?: number }) => {
    const { error } = await tenantFrom('itens_ordem').update({
        quantidade: updates.quantity,
        ...(updates.price && { preco: updates.price })
    }).eq('id', itemId);
    if (error) throw error;
};

export const deleteOrderItem = async (itemId: string) => {
    const { error } = await tenantFrom('itens_ordem').delete().eq('id', itemId);
    if (error) throw error;
};

export const fetchHistory = async (): Promise<OrderHistory[]> => {
    const history: OrderHistory[] = [];
    const pageSize = 100;
    for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await tenantFrom('historico_ordem').select('*')
            .order('data_hora', { ascending: false }).order('id', { ascending: false })
            .range(offset, offset + pageSize - 1);
        if (error) throw error;
        for (const event of data || []) history.push(mapHistoryFromDB(event));
        if (!data || data.length < pageSize) break;
    }
    return history;
};

export const addHistory = async (log: OrderHistory) => {
    const { error } = await tenantFrom('historico_ordem').insert({
        id: log.id,
        id_ordem: log.orderId,
        acao: log.action,
        diff: log.diff,
        data_hora: log.timestamp,
        id_usuario: null
    });
    if (error) throw error;
};

export const uploadDocument = async (orderId: string, file: File, customName?: string): Promise<{ data: OrderDocument | null; error?: string }> => {
    const fileExt = file.name.split('.').pop();
    const fileName = tenantObjectPath(`orders/${orderId}/${crypto.randomUUID()}.${fileExt}`);

    const { error: storageError } = await supabase.storage
        .from('documents')
        .upload(fileName, file);

    if (storageError) {
        console.error('Error uploading file to storage:', storageError);
        return { data: null, error: `Storage Error: ${storageError.message}` };
    }

    const reference = storageReference('documents', fileName);
    const newId = `doc-${Date.now()}-${mathRandomString()}`;

    const { data: docData, error: docError } = await tenantFrom('order_documents').insert({
        id: newId,
        order_id: orderId,
        name: customName || file.name,
        url: reference,
        type: fileExt?.toUpperCase() || 'FILE'
    }).select().single();

    if (docError) {
        console.error('Error inserting document metadata:', docError);
        await supabase.storage.from('documents').remove([fileName]);
        return { data: null, error: `Database Error: ${docError.message}` };
    }

    return {
        data: {
            id: docData.id,
            orderId: docData.order_id,
            name: docData.name,
            url: docData.url,
            type: docData.type,
            createdAt: docData.created_at
        }
    };
};

export const deleteDocument = async (id: string) => {
    const { error: dbError } = await tenantFrom('order_documents').delete().eq('id', id);
    if (dbError) throw dbError;
};
