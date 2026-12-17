import { useEffect } from 'react';
import { downloadStorageImage } from '../services/_storage';

// Mantém a proporção original dentro do quadrado exigido pelo navegador.
export const useCompanyFavicon = (logo?: string) => {
  useEffect(() => {
    if (!logo) return;
    let active = true;
    let objectUrl: string | undefined;
    let link: HTMLLinkElement | undefined;
    const prepare = async () => {
      const blob = await downloadStorageImage(logo);
      if (!active) return;
      if (blob) objectUrl = URL.createObjectURL(blob);
      const image = new Image();
      image.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('Falha ao carregar a logo.'));
        image.src = objectUrl || logo;
      });
      if (!active || !image.naturalWidth || !image.naturalHeight) return;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const context = canvas.getContext('2d');
      if (!context) return;
      const scale = 60 / Math.max(image.naturalWidth, image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      context.drawImage(image, (64 - width) / 2, (64 - height) / 2, width, height);
      link = document.createElement('link');
      link.rel = 'icon';
      link.type = 'image/png';
      link.sizes = '64x64';
      link.href = canvas.toDataURL('image/png');
      document.head.appendChild(link);
    };
    void prepare().catch(error => {
      if (active) console.error('Não foi possível atualizar o ícone da aba:', error);
    });
    return () => {
      active = false;
      link?.remove();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [logo]);
};
