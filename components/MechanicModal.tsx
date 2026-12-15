import React, { useContext, useEffect, useRef, useState } from 'react';
import { ImagePlus, Save, Wrench, X } from 'lucide-react';
import { WorkshopContext } from '../App';
import { Mechanic } from '../types';
import { DEFAULT_MECHANIC_COLOR, MECHANIC_COLORS, MECHANIC_PHOTO_TYPES, validateMechanicPhoto } from '../utils/mechanicAppearance';
import MechanicAvatar from './MechanicAvatar';

interface MechanicModalProps {
  mechanic?: Mechanic | null;
  onClose: () => void;
}

const MechanicModal: React.FC<MechanicModalProps> = ({ mechanic, onClose }) => {
  const context = useContext(WorkshopContext);
  const [name, setName] = useState(mechanic?.name ?? '');
  const [color, setColor] = useState(mechanic?.color ?? DEFAULT_MECHANIC_COLOR);
  const [photo, setPhoto] = useState<File | null | undefined>(undefined);
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!photo) {
      setPreviewUrl(undefined);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, saving]);

  if (!context) return null;
  const selectPhoto = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const error = validateMechanicPhoto(file);
    setPhotoError(error);
    if (!error) setPhoto(file);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    const saved = mechanic
      ? await context.updateMechanic(mechanic.id, { name: name.trim(), color }, photo)
      : await context.addMechanic(name.trim(), color, photo ?? undefined);
    setSaving(false);
    if (saved) onClose();
  };

  const hasPhoto = Boolean(photo || (photo === undefined && mechanic?.photoPath));
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={() => { if (!saving) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="mechanic-title" onClick={event => event.stopPropagation()}
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-dark-card border border-slate-200 dark:border-dark-border shadow-2xl p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 id="mechanic-title" className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-dark-text">
            <Wrench size={19} className="text-indigo-600" /> {mechanic ? 'Editar mecânico' : 'Novo mecânico'}
          </h2>
          <button type="button" aria-label="Fechar" disabled={saving} onClick={onClose} className="p-2 text-slate-500 rounded-lg hover:bg-slate-100 dark:hover:bg-dark-elevated"><X size={17} /></button>
        </div>
        <form onSubmit={submit} className="space-y-5">
          <div>
            <label htmlFor="mechanic-name" className="block text-xs font-bold text-slate-500 dark:text-dark-secondary mb-2">Nome completo</label>
            <input id="mechanic-name" autoFocus required value={name} onChange={event => setName(event.target.value)}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-dark-primary border border-slate-200 dark:border-dark-border text-sm text-slate-900 dark:text-dark-text focus:ring-2 focus:ring-indigo-500 outline-none" />
          </div>
          <fieldset>
            <legend className="text-xs font-bold text-slate-500 dark:text-dark-secondary mb-2">Cor na Agenda</legend>
            <div className="flex flex-wrap items-center gap-2">
              {MECHANIC_COLORS.map(option => (
                <button type="button" key={option.value} title={option.name} aria-label={option.name}
                  aria-pressed={color.toLowerCase() === option.value.toLowerCase()} onClick={() => setColor(option.value)}
                  className={`w-8 h-8 rounded-lg border-2 ${color.toLowerCase() === option.value.toLowerCase() ? 'border-slate-900 dark:border-white ring-2 ring-indigo-400' : 'border-slate-200 dark:border-dark-border-strong'}`}
                  style={{ backgroundColor: option.value }} />
              ))}
              <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-dark-secondary">
                <input type="color" aria-label="Cor personalizada" value={color} onChange={event => setColor(event.target.value)}
                  className="w-8 h-8 rounded cursor-pointer" /> Personalizada
              </label>
            </div>
          </fieldset>
          <div className="flex items-center gap-4">
            <MechanicAvatar name={name} color={color} photoPath={photo === undefined ? mechanic?.photoPath : null}
              previewUrl={photo ? previewUrl : undefined} className="w-16 h-16" />
            <div className="min-w-0">
              <input ref={fileInput} type="file" accept={MECHANIC_PHOTO_TYPES.join(',')} onChange={selectPhoto} className="sr-only" aria-label="Selecionar foto" />
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => fileInput.current?.click()} className="flex items-center gap-1 text-sm font-bold text-indigo-600 dark:text-indigo-400"><ImagePlus size={16} /> {hasPhoto ? 'Trocar foto' : 'Adicionar foto'}</button>
                {hasPhoto && <button type="button" onClick={() => { setPhoto(null); setPhotoError(null); }} className="text-sm font-bold text-red-600 dark:text-red-400">Remover</button>}
                {photo !== undefined && mechanic?.photoPath && <button type="button" onClick={() => { setPhoto(undefined); setPhotoError(null); }} className="text-sm font-bold text-slate-500">Desfazer</button>}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-dark-secondary">JPG, PNG ou WebP, até 2 MB.</p>
            </div>
          </div>
          {photoError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{photoError}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" disabled={saving} onClick={onClose} className="px-3 py-2 text-sm font-bold text-slate-500">Cancelar</button>
            <button type="submit" disabled={saving || !name.trim()} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold disabled:opacity-50">
              <Save size={16} /> {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default MechanicModal;
