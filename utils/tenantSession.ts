import type { Tenant } from '../services/_tenant';

/** Select only from memberships returned by the server. */
export function selectLinkedTenant(tenants: Tenant[], requested: string | null, saved: string | null) {
    return tenants.find(t => t.id === requested)?.id
        ?? tenants.find(t => t.id === saved)?.id
        ?? tenants[0]?.id
        ?? null;
}

export async function restoreMemberships<T>(
    load: () => Promise<T>, refresh: () => Promise<void>,
    wait: (ms: number) => Promise<void> = ms => new Promise(resolve => setTimeout(resolve, ms))
): Promise<T> {
    let refreshed = false;
    for (let attempt = 0; ; attempt++) {
        try { return await load(); }
        catch (error) {
            const failure = error as { status?: number; code?: string };
            const authExpired = failure.status === 401 || failure.code === 'PGRST301';
            if (authExpired && !refreshed) {
                refreshed = true;
                await refresh();
                continue;
            }
            const temporary = failure.status === undefined || failure.status === 0 || failure.status >= 500;
            if (!temporary || attempt >= 2) throw error;
            await wait(attempt === 0 ? 400 : 1200);
        }
    }
}
