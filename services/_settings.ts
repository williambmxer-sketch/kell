import { WorkshopSettings } from '../types';
import { supabase } from './_client';
import { mapSettingsFromDB } from './_mappers';


const companyAssetPath = (value: string): string | null => {
    const referencePrefix = 'storage://company-assets/';
    if (value.startsWith(referencePrefix)) return value.slice(referencePrefix.length) || null;

    try {
        const url = new URL(value);
        const projectUrl = new URL(import.meta.env.VITE_SUPABASE_URL);
        if (url.origin !== projectUrl.origin) return null;
        const match = /^\/storage\/v1\/object\/(?:public|sign)\/company-assets\/(.+)$/.exec(url.pathname);
        return match ? decodeURIComponent(match[1]) : null;
    } catch {
        return null;
    }
};

const resolveCompanyAssetUrl = async (value: string): Promise<string> => {
    const path = companyAssetPath(value);
    if (!path) return value;

    const { data, error } = await supabase.storage.from('company-assets').createSignedUrl(path, 3600);
    if (error) throw error;
    return data.signedUrl;
};

const mapSettingsWithLogo = async (row: any): Promise<WorkshopSettings> => {
    const settings = mapSettingsFromDB(row);
    if (settings.logo_url) {
        try {
            settings.logo_url = await resolveCompanyAssetUrl(settings.logo_url);
        } catch (error) {
            console.error('Erro ao carregar a logo privada da oficina:', error);
            settings.logo_url = undefined;
        }
    }
    return settings;
};

// SETTINGS
export const fetchSettings = async (): Promise<WorkshopSettings | null> => {
    const { data: { user } } = await supabase.auth.getUser();

    const { data: globalData } = await supabase
        .from('configuracoes')
        .select('*')
        .eq('id', '01')
        .maybeSingle();

    if (globalData && globalData.nome_oficina && globalData.nome_oficina !== 'Oficina Master Pro') {
        return await mapSettingsWithLogo(globalData);
    }

    if (user) {
        const { data: userData } = await supabase
            .from('configuracoes')
            .select('*')
            .eq('id', user.id)
            .maybeSingle();

        if (userData) return await mapSettingsWithLogo(userData);
    }

    if (!user && (!globalData || globalData.nome_oficina === 'Oficina Master Pro')) {
        const { data: anyData } = await supabase.from('configuracoes').select('*').limit(1).maybeSingle();
        if (anyData) return await mapSettingsWithLogo(anyData);
    }

    if (!globalData) return null;
    return await mapSettingsWithLogo(globalData);
};

export const updateSettings = async (settings: Partial<WorkshopSettings>) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const dbPayload: any = { id: '01', user_id: user.id };

    if (settings.nome_oficina !== undefined) dbPayload.nome_oficina = settings.nome_oficina;
    if (settings.cnpj !== undefined) dbPayload.cnpj = settings.cnpj;
    if (settings.email !== undefined) dbPayload.email = settings.email;
    if (settings.telefone !== undefined) dbPayload.telefone = settings.telefone;
    if (settings.cep !== undefined) dbPayload.cep = settings.cep;
    if (settings.endereco !== undefined) dbPayload.endereco = settings.endereco;
    if (settings.numero !== undefined) dbPayload.numero = settings.numero;
    if (settings.bairro !== undefined) dbPayload.bairro = settings.bairro;
    if (settings.cidade !== undefined) dbPayload.cidade = settings.cidade;
    if (settings.estado !== undefined) dbPayload.estado = settings.estado;
    if (settings.logo_url !== undefined) dbPayload.logo_url = settings.logo_url;
    if (settings.horario_funcionamento !== undefined) dbPayload.horario_funcionamento = settings.horario_funcionamento;
    if (settings.whatsappMessageTemplate !== undefined) dbPayload.whatsapp_message_template = settings.whatsappMessageTemplate;
    if (settings.authTermTemplate !== undefined) dbPayload.auth_term_template = settings.authTermTemplate;
    if (settings.theme !== undefined) dbPayload.tema = settings.theme;
    if (settings.sidebarMode !== undefined) dbPayload.modo_barra_lateral = settings.sidebarMode;

    const { error } = await supabase.from('configuracoes').upsert(dbPayload);
    if (error) throw error;
};

export const uploadLogo = async (file: File): Promise<{ url: string | null; error?: string }> => {
    const fileExt = file.name.split('.').pop();
    const fileName = `logo-${Date.now()}.${fileExt}`;

    const { data, error } = await supabase.storage.from('company-assets').upload(fileName, file, {
        cacheControl: '3600',
        upsert: true
    });

    if (error) {
        console.error('Error uploading logo:', error);
        return { url: null, error: error.message };
    }

    const { data: signedData, error: signedError } = await supabase.storage
        .from('company-assets')
        .createSignedUrl(fileName, 3600);

    if (signedError) {
        console.error('Error creating signed logo URL:', signedError);
        return { url: null, error: signedError.message };
    }

    return { url: signedData.signedUrl };
};
