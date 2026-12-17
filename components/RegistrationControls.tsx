import React from 'react';
import { Plus, Search } from 'lucide-react';

interface RegistrationSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label?: string;
}

export const RegistrationSearch: React.FC<RegistrationSearchProps> = ({ value, onChange, placeholder, label }) => (
  <div className="registration-search">
    <Search size={16} aria-hidden="true" />
    <input type="search" aria-label={label || placeholder} placeholder={placeholder} value={value}
      onChange={event => onChange(event.target.value)} />
  </div>
);

interface RegistrationAddButtonProps {
  onClick: () => void;
  children: React.ReactNode;
}

export const RegistrationAddButton: React.FC<RegistrationAddButtonProps> = ({ onClick, children }) => (
  <button type="button" className="registration-add-button" onClick={onClick}>
    <Plus size={16} aria-hidden="true" />{children}
  </button>
);
