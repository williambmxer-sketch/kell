import React, { useState } from 'react';

interface BudgetDiscountInputProps {
  value: number;
  onChange: (value: number) => void;
  disabled: boolean;
}

const formatDiscount = (value: number) => value.toLocaleString('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const BudgetDiscountInput: React.FC<BudgetDiscountInputProps> = ({ value, onChange, disabled }) => {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      id="budget-discount"
      type="text"
      inputMode="decimal"
      value={draft ?? formatDiscount(value)}
      disabled={disabled}
      onFocus={(event) => {
        const input = event.currentTarget;
        setDraft(value.toFixed(2).replace('.', ','));
        requestAnimationFrame(() => input.select());
      }}
      onChange={(event) => {
        const next = event.target.value;
        if (!/^\d{0,12}([,.]\d{0,2})?$/.test(next)) return;
        setDraft(next);
        onChange(Number(next.replace(',', '.')) || 0);
      }}
      onBlur={() => setDraft(null)}
      className="min-w-0 flex-1 p-2 bg-slate-50 dark:bg-dark-primary border border-slate-200 dark:border-dark-border rounded-xl text-xs font-bold text-slate-900 dark:text-dark-text outline-none focus:border-indigo-500 text-right"
      placeholder="0,00"
    />
  );
};

export default BudgetDiscountInput;
