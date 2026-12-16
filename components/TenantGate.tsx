import React, { createContext, useContext, useEffect, useState } from 'react';
import { getSession, signOut, supabase } from '../services/supabase';
import { listMyTenants, Tenant } from '../services/_tenant';
import { setActiveTenant } from '../services/_tenantContext';
import { tenantIdFromPath, tenantPath } from '../pwa/identity.mjs';
import Login from './Login';

type TenantSelection = { userId: string; tenants: Tenant[]; selectedId: string; switchTenant: (id: string) => void };
const TenantContext = createContext<TenantSelection | null>(null);
export const useTenantSelection = () => useContext(TenantContext);

const readSelection = (userId: string) => {
    try { return localStorage.getItem(`kell:tenant:${userId}`); } catch { return null; }
};
const saveSelection = (userId: string, id: string) => {
    try { localStorage.setItem(`kell:tenant:${userId}`, id); } catch { /* armazenamento indisponível */ }
};

const Loading = () => (
    <div className="flex items-center justify-center h-screen bg-slate-50 dark:bg-dark-root">
        <div className="flex flex-col items-center gap-4 text-slate-500 dark:text-dark-secondary">
            <div className="w-8 h-8 border-4 border-slate-400 border-t-transparent rounded-full animate-spin" />
            <p>Carregando oficina...</p>
        </div>
    </div>
);

const TenantGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [userId, setUserId] = useState<string | null | undefined>(undefined);
    const [selection, setSelection] = useState<TenantSelection | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let live = true;
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            if (live) setUserId(session?.user.id ?? null);
        });
        getSession().then(session => { if (live) setUserId(session?.user.id ?? null); })
            .catch(() => { if (live) setUserId(null); });
        return () => { live = false; subscription.unsubscribe(); };
    }, []);

    useEffect(() => {
        let live = true;
        setSelection(null);
        setFailed(false);
        setActiveTenant(null);
        if (userId) {
            listMyTenants().then(tenants => {
                if (!live) return;
                if (!tenants.length) { setFailed(true); return; }
                const saved = readSelection(userId);
                const requested = tenantIdFromPath(window.location.pathname);
                if (requested && !tenants.some(t => t.id === requested)) { setFailed(true); return; }
                const selectedId = requested ?? tenants.find(t => t.id === saved)?.id ?? tenants[0].id;
                setActiveTenant(selectedId);
                saveSelection(userId, selectedId);
                setSelection({
                    userId, tenants, selectedId,
                    switchTenant: id => {
                        if (id === selectedId || !tenants.some(t => t.id === id)) return;
                        saveSelection(userId, id);
                        window.location.replace(tenantPath(id) + window.location.search + window.location.hash);
                    }
                });
            }).catch(error => {
                if (live) { console.error('Erro ao listar oficinas:', error); setFailed(true); }
            });
        }
        return () => { live = false; setActiveTenant(null); };
    }, [userId, attempt]);

    if (userId === undefined) return <Loading />;
    if (!userId) return <Login onSuccess={() => { void getSession().then(session => setUserId(session?.user.id ?? null)); }} />;
    if (failed) return (
        <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-50 dark:bg-dark-root text-slate-700 dark:text-dark-text">
            <p>Não foi possível acessar uma oficina vinculada a esta conta.</p>
            <div className="flex gap-3">
                <button className="px-4 py-2 rounded-lg border" onClick={() => setAttempt(n => n + 1)}>Tentar novamente</button>
                <button className="px-4 py-2 rounded-lg border" onClick={async () => {
                    await signOut();
                    window.location.replace('/');
                }}>Sair</button>
            </div>
        </div>
    );
    if (!selection || selection.userId !== userId) return <Loading />;
    return <TenantContext.Provider value={selection}>{children}</TenantContext.Provider>;
};

export default TenantGate;
