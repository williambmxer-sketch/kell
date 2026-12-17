import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { applyAppUpdate, checkForAppUpdate, useAppUpdate } from '../hooks/useAppUpdate';

export function AppUpdateButton({ sidebar = false, onClick }: { sidebar?: boolean; onClick?: () => void }) {
    const { available } = useAppUpdate();
    const [message, setMessage] = useState('');
    const [checking, setChecking] = useState(false);
    const check = async () => {
        if (available) { applyAppUpdate(available); return; }
        setChecking(true);
        const result = await checkForAppUpdate();
        setChecking(false);
        if (result === 'available') { setMessage('Nova versão disponível'); return; }
        setMessage(result === 'current' ? 'App atualizado' : 'Sem conexão para verificar');
        window.setTimeout(() => setMessage(''), 4000);
    };
    const label = available ? 'Atualizar aplicativo' : checking ? 'Verificando…' : message || 'Verificar atualizações';
    return <button type="button" className={sidebar ? 'sidebar-action' : 'mobile-menu-row'} title={label}
        aria-label={label} disabled={checking} onClick={() => { void check(); onClick?.(); }}>
        {sidebar ? <span className="sidebar-icon-slot"><RefreshCw size={22} />{available && <i className="app-update-dot" />}</span> : <RefreshCw size={20} />}
        <span className={sidebar ? 'sidebar-label' : undefined}>{label}</span>
    </button>;
}

export function AppUpdateNotice() {
    const { available } = useAppUpdate();
    const [dismissed, setDismissed] = useState<string | null>(null);
    if (!available || dismissed === available) return null;
    return <aside className="app-update-notice" role="status">
        <RefreshCw size={18} />
        <span>Nova versão disponível</span>
        <button type="button" onClick={() => applyAppUpdate(available)}>Atualizar</button>
        <button type="button" aria-label="Lembrar depois" onClick={() => setDismissed(available)}>×</button>
    </aside>;
}
