import { tenantFrom } from './_tenant';
import { Mechanic } from '../types';
import { DEFAULT_MECHANIC_COLOR, isMechanicColor, validateMechanicPhoto } from '../utils/mechanicAppearance';
import { supabase, getNextId } from './_client';
import { tenantObjectPath } from './_storage';
import { requireTenantId } from './_tenantContext';

const PHOTO_BUCKET = 'mechanic-photos';
const PHOTO_URL_TTL = 3600;
const photoUrls = new Map<string, { url: string; expiresAt: number }>();

const mapMechanic = (row: { id: string; nome: string; ativo?: boolean | null; cor_agenda?: string | null; foto_path?: string | null }): Mechanic => ({
  id: row.id,
  name: row.nome,
  active: row.ativo !== false,
  color: row.cor_agenda && isMechanicColor(row.cor_agenda) ? row.cor_agenda : DEFAULT_MECHANIC_COLOR,
  photoPath: row.foto_path || null
});

export const fetchMechanics = async (): Promise<Mechanic[]> => {
  const { data, error } = await tenantFrom('usuarios').select('*').eq('papel', 'MECHANIC');
  if (error) throw error;
  return data.map(mapMechanic);
};

export const createMechanic = async (name: string, appearance?: Pick<Mechanic, 'color' | 'photoPath'>): Promise<Mechanic> => {
  if (appearance && !isMechanicColor(appearance.color)) throw new Error('Cor inválida.');
  const id = await getNextId('usuarios');
  const { data, error } = await tenantFrom('usuarios')
    .insert({ id, nome: name, papel: 'MECHANIC', ...(appearance && { cor_agenda: appearance.color, foto_path: appearance.photoPath }) })
    .select().single();
  if (error) throw error;
  return mapMechanic(data);
};

export const updateMechanic = async (id: string, updates: Partial<Omit<Mechanic, 'id'>>): Promise<Mechanic> => {
  const payload: { nome?: string; ativo?: boolean; cor_agenda?: string; foto_path?: string | null } = {};
  if (updates.name !== undefined) payload.nome = updates.name;
  if (updates.active !== undefined) payload.ativo = updates.active;
  if (updates.color !== undefined) {
    if (!isMechanicColor(updates.color)) throw new Error('Cor inválida.');
    payload.cor_agenda = updates.color;
  }
  if (updates.photoPath !== undefined) payload.foto_path = updates.photoPath;
  const { data, error } = await tenantFrom('usuarios').update(payload)
    .eq('id', id).eq('papel', 'MECHANIC').select().single();
  if (error) throw error;
  return mapMechanic(data);
};

export const uploadMechanicPhoto = async (file: File): Promise<string> => {
  const validation = validateMechanicPhoto(file);
  if (validation) throw new Error(validation);
  const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  const extension = extensions[file.type];
  const path = tenantObjectPath(`photos/${crypto.randomUUID()}.${extension}`);
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, file, {
    contentType: file.type, upsert: false, cacheControl: '3600'
  });
  if (error) throw error;
  return path;
};

export const deleteMechanicPhoto = async (path: string): Promise<void> => {
  const { error } = await supabase.storage.from(PHOTO_BUCKET).remove([path]);
  if (error) throw error;
  photoUrls.delete(`${requireTenantId()}:${path}`);
};

export const getMechanicPhotoUrl = async (path: string): Promise<string> => {
  const key = `${requireTenantId()}:${path}`;
  const cached = photoUrls.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.url;
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrl(path, PHOTO_URL_TTL);
  if (error) throw error;
  photoUrls.set(key, { url: data.signedUrl, expiresAt: Date.now() + 45 * 60 * 1000 });
  return data.signedUrl;
};
