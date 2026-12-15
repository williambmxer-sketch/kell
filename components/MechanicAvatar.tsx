import React, { useEffect, useState } from 'react';
import { Mechanic } from '../types';
import { getMechanicPhotoUrl } from '../services/supabase';
import { DEFAULT_MECHANIC_COLOR, isMechanicColor, mechanicInitialColor } from '../utils/mechanicAppearance';

interface MechanicAvatarProps {
  name: string;
  color: string;
  photoPath?: Mechanic['photoPath'];
  previewUrl?: string;
  className?: string;
}

const MechanicAvatar: React.FC<MechanicAvatarProps> = ({ name, color, photoPath, previewUrl, className = 'w-10 h-10' }) => {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setSignedUrl(null);
    if (!photoPath || previewUrl) return;
    const refresh = async () => {
      try {
        const url = await getMechanicPhotoUrl(photoPath);
        if (active) setSignedUrl(url);
      } catch {
        if (active) setSignedUrl(null);
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 46 * 60 * 1000);
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [photoPath, previewUrl]);

  const background = isMechanicColor(color) ? color : DEFAULT_MECHANIC_COLOR;
  const image = previewUrl || (photoPath ? signedUrl : null);
  return (
    <span aria-hidden="true" className={`${className} shrink-0 overflow-hidden rounded-xl flex items-center justify-center font-black text-sm shadow-sm`}
      style={{ backgroundColor: background, color: mechanicInitialColor(background), padding: image ? 3 : 0 }}>
      {image ? <img src={image} alt="" className="w-full h-full rounded-lg object-cover" onError={() => setSignedUrl(null)} />
        : name.trim().charAt(0).toLocaleUpperCase('pt-BR') || '?'}
    </span>
  );
};

export default MechanicAvatar;
