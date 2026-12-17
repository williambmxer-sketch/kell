export type WorkshopRegistration = {
  nome_oficina: string; cnpj: string; telefone: string; email: string;
  cep: string; endereco: string; numero: string; bairro: string; cidade: string; estado: string;
};

export const emptyWorkshopRegistration: WorkshopRegistration = {
  nome_oficina: '', cnpj: '', telefone: '', email: '', cep: '', endereco: '',
  numero: '', bairro: '', cidade: '', estado: ''
};

export const isCompleteWorkshopRegistration = (value: Partial<WorkshopRegistration>) => {
  const digits = (text?: string) => (text || '').replace(/\D/g, '');
  return (value.nome_oficina?.trim().length || 0) >= 2 && [11, 14].includes(digits(value.cnpj).length) &&
    [10, 11].includes(digits(value.telefone).length) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email || '') &&
    digits(value.cep).length === 8 && ['endereco', 'numero', 'bairro', 'cidade'].every(
      key => typeof value[key as keyof WorkshopRegistration] === 'string' && !!value[key as keyof WorkshopRegistration]?.trim()
    ) && /^[A-Za-z]{2}$/.test(value.estado || '');
};
