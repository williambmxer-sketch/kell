import React, { useEffect, useState } from 'react';
import { downloadStorageImage } from '../services/_storage';

export default function CompanyLogo({ src, fallback, className = '', alt = 'Logo da oficina' }: {
    src?: string; fallback: React.ReactNode; className?: string; alt?: string;
}) {
    const [image, setImage] = useState<string>();
    useEffect(() => {
        let active = true;
        let objectUrl: string | undefined;
        setImage(undefined);
        if (src) {
            downloadStorageImage(src).then(blob => {
                if (!active) return;
                if (blob) {
                    objectUrl = URL.createObjectURL(blob);
                    setImage(objectUrl);
                } else {
                    setImage(src);
                }
            }).catch(error => {
                console.error('Não foi possível carregar a logo da oficina:', error);
            });
        }
        return () => {
            active = false;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [src]);

    return image
        ? <img src={image} alt={alt} className={className} onError={() => setImage(undefined)} />
        : <>{fallback}</>;
}
