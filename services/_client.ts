import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { requireTenantId } from './_tenantContext';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Missing Supabase URL or Anon Key');
}

// Keep the SDK's existing storage key so installed apps retain their sessions.
export const supabase = createSupabaseClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

export const getUserId = async () => {
    const { data } = await supabase.auth.getUser();
    return data.user?.id;
};

export const getSession = async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data.session;
};

export const signIn = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
};

export const signUp = async (email: string, password: string, workshopName: string) => {
    const { data, error } = await supabase.auth.signUp({
        email, password,
        options: { data: { workshop_registration: { nome_oficina: workshopName.trim(), email } }, emailRedirectTo: window.location.origin + '/' }
    });
    if (error) throw error;
    return data;
};

export const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
};

export const updatePassword = async (newPassword: string) => {
    const { data, error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
    return data;
};

export const getNextId = async (table: string): Promise<string> => {
    const { data, error } = await supabase.rpc('allocate_tenant_record_id', {
        p_tenant_id: requireTenantId(), p_table: table
    });
    if (error) throw error;
    if (typeof data !== 'string') throw new Error('Não foi possível reservar o número do registro.');
    return data;
};

export function mathRandomString() {
    return Math.random().toString(36).substring(2, 15);
}
