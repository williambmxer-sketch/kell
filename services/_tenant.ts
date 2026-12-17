import { supabase } from './_client';
import { requireTenantId } from './_tenantContext';
import type { WorkshopRegistration } from '../utils/workshopRegistration';

export type Tenant = { id: string; name: string; role: 'admin' | 'member' };

export const listMyTenants = async (): Promise<Tenant[]> => {
    const { data, error, status } = await supabase.rpc('list_my_tenants');
    if (error) throw Object.assign(new Error(error.message), { code: error.code, status });
    return (data || []) as Tenant[];
};

export const createMyTenant = async (workshop: WorkshopRegistration): Promise<string> => {
    const { data, error } = await supabase.rpc('create_my_tenant', { p_details: workshop });
    if (error) throw error;
    if (typeof data !== 'string') throw new Error('Não foi possível criar a oficina.');
    return data;
};

// O banco aplica RLS em todas as operações. O filtro também limita as consultas
// à oficina selecionada quando a conta participa de mais de uma.
export const tenantFrom = (table: string) => {
    const tenantId = requireTenantId();
    const withTenant = (row: Record<string, any>) => ({ ...row, tenant_id: tenantId });
    return {
        select: <Columns extends string = '*'>(columns?: Columns) =>
            supabase.from(table).select((columns ?? '*') as Columns).eq('tenant_id', tenantId),
        insert: (rows: Record<string, any> | Record<string, any>[]) =>
            supabase.from(table).insert(Array.isArray(rows) ? rows.map(withTenant) : withTenant(rows)),
        update: (values: Record<string, any>) => supabase.from(table).update(values).eq('tenant_id', tenantId),
        delete: () => supabase.from(table).delete().eq('tenant_id', tenantId)
    };
};
