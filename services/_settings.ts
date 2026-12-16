import { WorkshopSettings } from '../types';
import { supabase } from './_client';
import { mapSettingsFromDB } from './_mappers';
import { tenantFrom } from './_tenant';
import { resolveStorageUrl, storageReference, storedReference, tenantObjectPath } from './_storage';

// SETTINGS
export const fetchSettings = async (): Promise<WorkshopSettings | null> => {
    const { data, error } = await tenantFrom('configuracoes').select().maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const settings = mapSettingsFromDB(data);
    if (settings.logo_url) {
        try {
            settings.logo_url = await resolveStorageUrl(settings.logo_url);
        } catch (error) {
            console.error('Erro ao carregar a logo da oficina:', error);
            settings.logo_url = undefined;
            settings.logo_load_failed = true;
        }
    }
    return settings;
};

export const updateSettings = async (settings: Partial<WorkshopSettings>) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    let settingsId = settings.id;
    if (!settingsId) {
        const { data, error } = await tenantFrom('configuracoes').select('id').single();
        if (error) throw error;
        settingsId = data.id;
    }
    const dbPayload: any = {};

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
    if (settings.logo_url !== undefined) dbPayload.logo_url = storedReference(settings.logo_url);
    if (settings.horario_funcionamento !== undefined) dbPayload.horario_funcionamento = settings.horario_funcionamento;
    if (settings.whatsappMessageTemplate !== undefined) dbPayload.whatsapp_message_template = settings.whatsappMessageTemplate;
    if (settings.authTermTemplate !== undefined) dbPayload.auth_term_template = settings.authTermTemplate;
    if (settings.theme !== undefined) dbPayload.tema = settings.theme;
    if (settings.sidebarMode !== undefined) dbPayload.modo_barra_lateral = settings.sidebarMode;

    const { error } = await tenantFrom('configuracoes').update(dbPayload).eq('id', settingsId).select('id').single();
    if (error) throw error;
};

export const uploadLogo = async (file: File): Promise<{ url: string | null; error?: string }> => {
    const fileExt = file.name.split('.').pop();
    const fileName = tenantObjectPath(`logos/${crypto.randomUUID()}.${fileExt}`);

    const { data, error } = await supabase.storage.from('company-assets').upload(fileName, file, {
        cacheControl: '3600',
        upsert: false
    });

    if (error) {
        console.error('Error uploading logo:', error);
        return { url: null, error: error.message };
    }

    return { url: await resolveStorageUrl(storageReference('company-assets', fileName)) };
};
