import { useState } from 'react';
import { toast } from 'sonner';
import { Transaction, PaymentMethod } from '../types';
import {
    fetchTransactions as fetchTransactionsService,
    createTransaction as createTransactionService,
    deleteTransaction as deleteTransactionService,
    reverseOrderFinance as reverseOrderFinanceService,
    fetchPaymentMethods as fetchPaymentMethodsService,
    createPaymentMethod as createPaymentMethodService,
    deletePaymentMethod as deletePaymentMethodService,
    togglePaymentMethod as togglePaymentMethodService
} from '../services/supabase';

export function useFinance() {
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);

    const load = async () => {
        const [transactionsData, paymentMethodsData] = await Promise.all([
            fetchTransactionsService(),
            fetchPaymentMethodsService()
        ]);
        setTransactions(transactionsData);
        setPaymentMethods(paymentMethodsData);
    };

    // Transactions
    const addTransaction = async (transaction: Transaction) => {
        try {
            const newTransaction = await createTransactionService(transaction);
            setTransactions(prev => [newTransaction, ...prev]);
            toast.success('Transação registrada com sucesso!');
        } catch (err: any) {
            console.error('Failed to add transaction', err);
            toast.error(`Erro ao salvar transação: ${err.message || 'Tente novamente.'}`);
        }
    };

    const deleteTransaction = async (id: string) => {
        const backup = transactions;
        setTransactions(prev => prev.filter(t => t.id !== id));
        try {
            await deleteTransactionService(id);
            toast.success('Transação removida.');
        } catch (err) {
            console.error('Failed to delete transaction', err);
            setTransactions(backup);
            toast.error('Erro ao remover transação.');
        }
    };

    const reverseOrderFinance = async (orderId: string) => {
        const count = await reverseOrderFinanceService(orderId);
        setTransactions(prev => prev.filter(t => t.orderId !== orderId));
        return count;
    };

    // Payment Methods
    const addPaymentMethod = async (name: string) => {
        try {
            const newMethod = await createPaymentMethodService(name);
            setPaymentMethods(prev => [...prev, newMethod]);
        } catch (err) {
            console.error('Failed to add payment method', err);
            toast.error('Erro ao adicionar forma de pagamento.');
        }
    };

    const deletePaymentMethod = async (id: string) => {
        setPaymentMethods(prev => prev.filter(p => p.id !== id));
        await deletePaymentMethodService(id);
    };

    const togglePaymentMethod = async (id: string, active: boolean) => {
        setPaymentMethods(prev => prev.map(p => p.id === id ? { ...p, active } : p));
        await togglePaymentMethodService(id, active);
    };

    return {
        transactions, setTransactions,
        paymentMethods, setPaymentMethods,
        load,
        addTransaction, deleteTransaction, reverseOrderFinance,
        addPaymentMethod, deletePaymentMethod, togglePaymentMethod
    };
}
