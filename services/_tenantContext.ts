let activeTenantId: string | null = null;

export const setActiveTenant = (id: string | null) => {
    activeTenantId = id;
};

export const requireTenantId = (): string => {
    if (!activeTenantId) throw new Error('Selecione uma oficina antes de acessar os dados.');
    return activeTenantId;
};
