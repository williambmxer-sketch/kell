import React, { useContext, useEffect, useRef, useState } from 'react';
import { Building, Camera, MapPin, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { WorkshopContext } from '../../App';
import { uploadLogo } from '../../services/supabase';
import { WorkshopSettings } from '../../types';
import { SettingsField, SettingsSaveButton, settingsInput, settingsPanel, useSaveSettings } from './SettingsSection';
import CompanyLogo from '../CompanyLogo';

const GeneralSettings: React.FC = () => {
    const { settings } = useContext(WorkshopContext);
    const [draft, setDraft] = useState<WorkshopSettings>(() => settings!);
    const [logoFile, setLogoFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<string>();
    const inputRef = useRef<HTMLInputElement>(null);
    const { save, saving, saved, setSaved } = useSaveSettings();
    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        if (!logoFile) {
            setPreview(undefined);
            return;
        }
        const url = URL.createObjectURL(logoFile);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [logoFile]);

    const change = (key: keyof WorkshopSettings, value: string) => {
        setDraft(previous => ({ ...previous, [key]: value }));
        setSaved(false);
    };

    const lookupCep = async () => {
        const cep = draft.cep?.replace(/\D/g, '');
        if (cep?.length !== 8) return;
        try {
            const response = await fetch('https://viacep.com.br/ws/' + cep + '/json/');
            if (!response.ok) throw new Error('Consulta de CEP indisponível');
            const address = await response.json();
            if (!address.erro) {
                setDraft(previous => previous.cep?.replace(/\D/g, '') === cep ? {
                    ...previous,
                    endereco: address.logradouro || previous.endereco,
                    bairro: address.bairro || previous.bairro,
                    cidade: address.localidade || previous.cidade,
                    estado: address.uf || previous.estado
                } : previous);
                setSaved(false);
            }
        } catch {
            toast.error('Não foi possível consultar o CEP.');
        }
    };

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!draft) return;
        let logoUrl = draft.logo_url;
        if (logoFile) {
            setUploading(true);
            try {
                const result = await uploadLogo(logoFile);
                if (!result.url) throw new Error(result.error || 'Falha no upload');
                logoUrl = result.url;
            } catch (error) {
                console.error(error);
                toast.error('Não foi possível enviar a logo.');
                return;
            } finally {
                setUploading(false);
            }
        }
        const changes = {
            nome_oficina: draft.nome_oficina, cnpj: draft.cnpj, telefone: draft.telefone,
            email: draft.email, cep: draft.cep, endereco: draft.endereco, numero: draft.numero,
            bairro: draft.bairro, cidade: draft.cidade, estado: draft.estado,
            ...(logoFile ? { logo_url: logoUrl, logo_load_failed: false } : {})
        };
        if (await save(changes)) {
            setDraft(previous => ({ ...previous, ...changes }));
            setLogoFile(null);
            if (inputRef.current) inputRef.current.value = '';
        }
    };

    if (!draft) return <p>Configuração da oficina indisponível.</p>;
    const field = (key: keyof WorkshopSettings, label: string, options: React.InputHTMLAttributes<HTMLInputElement> = {}) =>
        <SettingsField label={label}>
            <input {...options} className={settingsInput} value={String(draft[key] ?? '')}
                onChange={event => change(key, event.target.value)} />
        </SettingsField>;

    return <form onSubmit={submit} className="company-settings">
        <div className={settingsPanel + ' company-form-panel'}>
            <section>
                <div className="company-logo-row">
                    <button type="button" className="company-logo-trigger" onClick={() => inputRef.current?.click()}
                        aria-label="Alterar logo da oficina" title="Alterar logo">
                        <span className="company-logo-preview">
                            <CompanyLogo src={preview || draft.logo_url} className="company-logo-image"
                                fallback={<Building className="h-8 w-8 text-slate-400" />} />
                        </span>
                        <span className="company-logo-camera" aria-hidden="true"><Camera size={15} /></span>
                    </button>
                    <div className="company-logo-description">
                        <h3 className="text-base font-bold text-slate-900 dark:text-dark-text">Logo da oficina</h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-dark-secondary">
                            {logoFile ? 'Nova imagem selecionada. Salve para confirmar.' : 'Clique na imagem para alterar · PNG ou JPG, 512 × 512 px'}
                        </p>
                    </div>
                    <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={event => {
                        const file = event.target.files?.[0];
                        if (file) { setLogoFile(file); setSaved(false); }
                    }} />
                </div>
            </section>
            <section>
                <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-dark-text">
                    <UserRound className="h-4 w-4 text-indigo-500" /> Dados da empresa
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                    {field('nome_oficina', 'Nome da oficina', { required: true })}
                    {field('cnpj', 'CPF / CNPJ')}
                    {field('telefone', 'Telefone / WhatsApp', { type: 'tel' })}
                    {field('email', 'E-mail de contato', { type: 'email' })}
                </div>
            </section>
        <section>
            <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-dark-text">
                <MapPin className="h-4 w-4 text-indigo-500" /> Endereço
            </h3>
            <div className="grid gap-4 sm:grid-cols-4">
                <SettingsField label="CEP">
                    <input className={settingsInput} value={draft.cep || ''} placeholder="00000-000"
                        onChange={event => change('cep', event.target.value)} onBlur={lookupCep} />
                </SettingsField>
                <div className="sm:col-span-3">{field('endereco', 'Logradouro')}</div>
                {field('numero', 'Número')}
                {field('bairro', 'Bairro')}
                <div className="sm:col-span-2 sm:grid sm:grid-cols-[minmax(0,1fr)_80px] sm:gap-4">
                    {field('cidade', 'Cidade')}
                    {field('estado', 'UF', { maxLength: 2 })}
                </div>
            </div>
        </section>
        </div>
        <div className="flex justify-end">
            <SettingsSaveButton saving={saving || uploading} saved={saved} />
        </div>
    </form>;
};

export default GeneralSettings;
