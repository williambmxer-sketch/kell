import { tenantFrom } from './_tenant';
import { requireTenantId } from './_tenantContext';
import { Transaction, Brand, PaymentMethod } from '../types';
import { supabase, getNextId, getUserId } from './_client';
import { mapTransactionFromDB, mapBrandFromDB, mapPaymentMethodFromDB } from './_mappers';
import { resolveStorageUrl, storedReference } from './_storage';

// TRANSACTIONS
export const fetchTransactions = async (): Promise<Transaction[]> => {
    const { data, error } = await tenantFrom('transacoes').select('*').order('data', { ascending: false });
    if (error) throw error;
    return data.map(mapTransactionFromDB);
};

export const createTransaction = async (transaction: Transaction): Promise<Transaction> => {
    const newId = await getNextId('transacoes');
    const { data, error } = await tenantFrom('transacoes').insert({
        id: newId,
        descricao: transaction.description,
        categoria: transaction.category,
        valor: transaction.amount,
        tipo: transaction.type,
        status: transaction.status,
        data: transaction.date,
        id_ordem: transaction.orderId,
        forma_pagamento: transaction.paymentMethod
    }).select().single();
    if (error) throw error;
    return mapTransactionFromDB(data);
};

export const deleteTransaction = async (id: string) => {
    const { error } = await tenantFrom('transacoes').delete().eq('id', id);
    if (error) throw error;
};

export const reverseOrderFinance = async (orderId: string): Promise<number> => {
    const { data, error } = await supabase.rpc('reverse_order_finance', {
        p_tenant_id: requireTenantId(), p_order_id: orderId
    });
    if (error) throw error;
    return Number(data || 0);
};

// BRANDS
export const fetchBrands = async (): Promise<Brand[]> => {
    const { data, error } = await tenantFrom('marcas').select('*').order('nome');
    if (error) throw error;
    return Promise.all(data.map(async row => {
        const brand = mapBrandFromDB(row);
        if (brand.logo) {
            try { brand.logo = await resolveStorageUrl(brand.logo); }
            catch (error) { console.error('Erro ao carregar logo da marca:', error); }
        }
        return brand;
    }));
};

export const createBrand = async (brand: Brand): Promise<Brand> => {
    const newId = await getNextId('marcas');
    const user_id = await getUserId();
    const { data, error } = await tenantFrom('marcas').insert({
        id: newId,
        user_id,
        nome: brand.name,
        logo_url: storedReference(brand.logo)
    }).select().single();
    if (error) throw error;
    return mapBrandFromDB(data);
};

export const deleteBrand = async (id: string) => {
    const { error } = await tenantFrom('marcas').delete().eq('id', id);
    if (error) throw error;
};

// PAYMENT METHODS
export const fetchPaymentMethods = async (): Promise<PaymentMethod[]> => {
    const { data, error } = await tenantFrom('formas_pagamento').select('*').order('name');
    if (error) throw error;
    return data.map(mapPaymentMethodFromDB);
};

export const createPaymentMethod = async (name: string): Promise<PaymentMethod> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('User not authenticated');
    const { data, error } = await tenantFrom('formas_pagamento').insert({
        name,
        active: true,
        user_id: user.id
    }).select().single();
    if (error) throw error;
    return mapPaymentMethodFromDB(data);
};

export const togglePaymentMethod = async (id: string, active: boolean) => {
    const { error } = await tenantFrom('formas_pagamento').update({ active }).eq('id', id);
    if (error) throw error;
};

export const deletePaymentMethod = async (id: string) => {
    const { error } = await tenantFrom('formas_pagamento').delete().eq('id', id);
    if (error) throw error;
};
