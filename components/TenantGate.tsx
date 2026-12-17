import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { getSession, signOut, supabase } from '../services/supabase';
import { createMyTenant, listMyTenants, Tenant } from '../services/_tenant';
import { setActiveTenant } from '../services/_tenantContext';
import { tenantIdFromPath, tenantPath } from '../pwa/identity.mjs';
import Login from './Login';
import WorkshopRegistrationFields from './WorkshopRegistrationFields';
import { emptyWorkshopRegistration, isCompleteWorkshopRegistration, type WorkshopRegistration } from '../utils/workshopRegistration';
import { restoreMemberships, selectLinkedTenant } from '../utils/tenantSession';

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

const TenantSetup = () => {
    const [workshop, setWorkshop] = useState<WorkshopRegistration>(emptyWorkshopRegistration);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(true);
    const initialized = useRef(false);
    const create = async (details: WorkshopRegistration) => {
        setSaving(true);
        setError('');
        try {
            const id = await createMyTenant(details);
            window.location.replace(tenantPath(id));
        } catch (err: any) {
            setError(err.message || 'Não foi possível criar a oficina.');
            setSaving(false);
        }
    };
    useEffect(() => {
        if (initialized.current) return;
        initialized.current = true;
        void getSession().then(session => {
            const saved = session?.user.user_metadata?.workshop_registration;
            const details = { ...emptyWorkshopRegistration };
            if (saved && typeof saved === 'object') {
                for (const key of Object.keys(details) as (keyof WorkshopRegistration)[]) {
                    if (typeof saved[key] === 'string') details[key] = saved[key];
                }
            }
            if (!details.email) details.email = session?.user.email || '';
            setWorkshop(details);
            if (isCompleteWorkshopRegistration(details)) void create(details);
            else setSaving(false);
        }).catch(() => setSaving(false));
    }, []);
    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        if (!isCompleteWorkshopRegistration(workshop)) { setError('Confira os dados obrigatórios da oficina.'); return; }
        void create(workshop);
    };
    if (saving) return <Loading />;
    return <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-dark-root p-4">
        <form onSubmit={submit} className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-card p-6 space-y-4 text-slate-800 dark:text-dark-text">
            <h1 className="text-xl font-bold">Criar oficina</h1>
            <p className="text-sm">Conclua o cadastro do seu espaço de trabalho.</p>
            <WorkshopRegistrationFields value={workshop} onChange={setWorkshop} />
            {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
            <button disabled={saving} className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 font-semibold text-white disabled:opacity-60">{saving ? 'Criando...' : 'Criar minha oficina'}</button>
            <button type="button" className="w-full text-sm" onClick={async () => { await signOut(); window.location.replace('/'); }}>Sair da conta</button>
        </form>
    </div>;
};

const TenantGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [userId, setUserId] = useState<string | null | undefined>(undefined);
    const [selection, setSelection] = useState<TenantSelection | null>(null);
    const [failed, setFailed] = useState(false);
    const [needsSetup, setNeedsSetup] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [authError, setAuthError] = useState(false);

    useEffect(() => {
        let live = true;
        let authEvent = 0;
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            authEvent++;
            if (live) { setAuthError(false); setUserId(session?.user.id ?? null); }
        });
        const initialEvent = authEvent;
        getSession().then(session => {
            if (live && authEvent === initialEvent) { setAuthError(false); setUserId(session?.user.id ?? null); }
        }).catch(() => {
            if (live && authEvent === initialEvent) setAuthError(true);
        });
        return () => { live = false; subscription.unsubscribe(); };
    }, [attempt]);

    useEffect(() => {
        let live = true;
        setSelection(null);
        setFailed(false);
        setNeedsSetup(false);
        setActiveTenant(null);
        if (userId) {
            restoreMemberships(listMyTenants, async () => {
                const { error } = await supabase.auth.refreshSession();
                if (error) throw error;
            }).then(tenants => {
                if (!live) return;
                if (!tenants.length) { setNeedsSetup(true); return; }
                const saved = readSelection(userId);
                const requested = tenantIdFromPath(window.location.pathname);
                const selectedId = selectLinkedTenant(tenants, requested, saved);
                if (!selectedId) { setFailed(true); return; }
                // Installed copies may launch at "/" or with an old workshop URL.
                // Keep the authenticated session and use only a verified membership.
                if (window.location.pathname !== tenantPath(selectedId)) {
                    window.history.replaceState(window.history.state, '', tenantPath(selectedId) + window.location.search + window.location.hash);
                }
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

    useEffect(() => {
        if (!failed && !authError) return;
        const retry = () => { if (document.visibilityState === 'visible' && navigator.onLine) setAttempt(n => n + 1); };
        window.addEventListener('online', retry);
        document.addEventListener('visibilitychange', retry);
        return () => { window.removeEventListener('online', retry); document.removeEventListener('visibilitychange', retry); };
    }, [failed, authError]);

    if (authError) return <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-4">
        <p>Não foi possível restaurar a sessão. Verifique a conexão e tente novamente.</p>
        <button className="px-4 py-2 rounded-lg border" onClick={() => { setAuthError(false); setAttempt(n => n + 1); }}>Tentar novamente</button>
    </div>;
    if (userId === undefined) return <Loading />;
    if (!userId) return <Login onSuccess={() => { void getSession().then(session => setUserId(session?.user.id ?? null)); }} />;
    if (needsSetup) return <TenantSetup />;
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
