import { useState } from 'react';
import { toast } from 'sonner';
import { Mechanic } from '../types';
import {
  fetchMechanics, createMechanic, updateMechanic as saveMechanic,
  uploadMechanicPhoto, deleteMechanicPhoto
} from '../services/supabase';

type MechanicUpdates = Partial<Pick<Mechanic, 'name' | 'active' | 'color'>>;

const removePhoto = async (path: string) => {
  try {
    await deleteMechanicPhoto(path);
  } catch (error) {
    console.error('Erro ao remover foto do mecânico', error);
    toast.warning('Não foi possível remover o arquivo anterior do armazenamento.');
  }
};

const reportError = (error: unknown, fallback: string) => {
  console.error(fallback, error);
  const code = (error as { code?: string })?.code;
  toast.error(code === 'PGRST204' || code === '42703'
    ? 'Aplique a migração de mecânicos para salvar estes dados.'
    : fallback);
};

export function useMechanics() {
  const [mechanics, setMechanics] = useState<Mechanic[]>([]);

  const load = async () => {
    setMechanics(await fetchMechanics());
  };

  const addMechanic = async (name: string, color: string, photo?: File): Promise<boolean> => {
    let uploadedPath: string | undefined;
    try {
      if (photo) uploadedPath = await uploadMechanicPhoto(photo);
      const mechanic = await createMechanic(name, { color, photoPath: uploadedPath ?? null });
      setMechanics(previous => [...previous, mechanic]);
      toast.success('Mecânico cadastrado.');
      return true;
    } catch (error) {
      if (uploadedPath) await removePhoto(uploadedPath);
      reportError(error, 'Erro ao cadastrar mecânico. Confira a migração e o bucket de fotos.');
      return false;
    }
  };

  const updateMechanic = async (id: string, updates: MechanicUpdates, photo?: File | null): Promise<boolean> => {
    const previousPath = mechanics.find(item => item.id === id)?.photoPath;
    let uploadedPath: string | undefined;
    let mechanic: Mechanic;
    try {
      if (photo) uploadedPath = await uploadMechanicPhoto(photo);
      mechanic = await saveMechanic(id, {
        ...updates,
        ...(photo !== undefined && { photoPath: uploadedPath ?? null })
      });
    } catch (error) {
      if (uploadedPath) await removePhoto(uploadedPath);
      reportError(error, 'Erro ao atualizar mecânico. Confira a migração e o bucket de fotos.');
      return false;
    }
    setMechanics(previous => previous.map(item => item.id === id ? mechanic : item));
    if (photo !== undefined && previousPath && previousPath !== mechanic.photoPath) await removePhoto(previousPath);
    toast.success(updates.active === false ? 'Mecânico inativado.' : updates.active === true ? 'Mecânico reativado.' : 'Mecânico atualizado.');
    return true;
  };

  return { mechanics, load, addMechanic, updateMechanic };
}
