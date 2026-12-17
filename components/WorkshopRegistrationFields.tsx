import React, { useEffect, useRef, useState } from 'react';
import type { WorkshopRegistration } from '../utils/workshopRegistration';

const fields: { key: keyof WorkshopRegistration; label: string; placeholder: string; max: number; mode?: 'numeric' | 'tel' | 'email' }[] = [
  { key: 'nome_oficina', label: 'Nome da oficina', placeholder: 'Nome da empresa', max: 120 },
  { key: 'cnpj', label: 'CPF / CNPJ', placeholder: 'CPF ou CNPJ', max: 18, mode: 'numeric' },
  { key: 'telefone', label: 'Telefone / WhatsApp', placeholder: '(00) 00000-0000', max: 20, mode: 'tel' },
  { key: 'email', label: 'E-mail de contato', placeholder: 'contato@empresa.com', max: 254, mode: 'email' },
  { key: 'cep', label: 'CEP', placeholder: '00000-000', max: 9, mode: 'numeric' },
  { key: 'endereco', label: 'Logradouro', placeholder: 'Rua, avenida...', max: 160 },
  { key: 'numero', label: 'Número', placeholder: 'Número ou S/N', max: 20 },
  { key: 'bairro', label: 'Bairro', placeholder: 'Bairro', max: 100 },
  { key: 'cidade', label: 'Cidade', placeholder: 'Cidade', max: 100 },
  { key: 'estado', label: 'UF', placeholder: 'SP', max: 2 }
];

export default function WorkshopRegistrationFields({ value, onChange, light = false }: {
  value: WorkshopRegistration; onChange: (value: WorkshopRegistration) => void; light?: boolean;
}) {
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };
  const cep = value.cep.replace(/\D/g, '');
  const initialCep = useRef(cep);
  const [cepStatus, setCepStatus] = useState('');
  useEffect(() => {
    setCepStatus('');
    if (cep.length !== 8 || cep === initialCep.current) return;
    const controller = new AbortController();
    const before = latest.current.value;
    const timer = window.setTimeout(async () => {
      setCepStatus('Consultando CEP...');
      try {
        const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: controller.signal });
        if (!response.ok) throw new Error('Falha na consulta');
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (data.erro) { setCepStatus('CEP não encontrado. Preencha o endereço manualmente.'); return; }
        const current = latest.current.value;
        const next = { ...current };
        const address = { endereco: data.logradouro, bairro: data.bairro, cidade: data.localidade, estado: data.uf };
        for (const key of Object.keys(address) as (keyof typeof address)[]) {
          if (typeof address[key] === 'string' && address[key] && current[key] === before[key]) next[key] = address[key];
        }
        latest.current.onChange(next);
        setCepStatus('Endereço preenchido. Confira os dados e informe o número.');
      } catch {
        if (!controller.signal.aborted) setCepStatus('Não foi possível consultar o CEP. Preencha o endereço manualmente.');
      }
    }, 350);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [cep]);
  return <div className="grid grid-cols-2 gap-x-3 gap-y-3">
    {fields.map(field => <label key={field.key} className={field.key === 'nome_oficina' || field.key === 'endereco' ? 'col-span-2' : ''}>
      <span className={`mb-1 block text-xs font-semibold ${light ? 'text-slate-600' : 'text-slate-600 dark:text-dark-secondary'}`}>{field.label}</span>
      <input required type={field.mode === 'email' ? 'email' : 'text'} inputMode={field.mode} maxLength={field.max}
        minLength={field.key === 'nome_oficina' ? 2 : undefined} value={value[field.key]} placeholder={field.placeholder}
        onChange={event => onChange({ ...value, [field.key]: field.key === 'estado' ? event.target.value.toUpperCase() : event.target.value })}
        className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500 ${light ? 'border-slate-300 bg-white text-slate-900' : 'border-slate-300 dark:border-dark-border bg-white dark:bg-dark-elevated text-slate-900 dark:text-dark-text'}`} />
    </label>)}
    {cepStatus && <p role="status" className="col-span-2 text-xs text-slate-500">{cepStatus}</p>}
  </div>;
}
