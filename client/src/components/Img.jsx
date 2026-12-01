import { useState } from 'react';
import clsx from 'clsx';

/** Lazy image that fades in, and renders `fallback` if it fails or there's no src. */
export default function Img({ src, alt = '', className, imgClassName, fallback = null, priority = false, ...rest }) {
  const [state, setState] = useState(src ? 'loading' : 'error');
  const [prev, setPrev] = useState(src);
  if (src !== prev) { setPrev(src); setState(src ? 'loading' : 'error'); }
  if (state === 'error') return fallback;
  return (
    <div className={clsx('relative overflow-hidden', className)}>
      {state === 'loading' && <div className="skeleton absolute inset-0" />}
      <img
        src={src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        referrerPolicy="no-referrer"
        onLoad={() => setState('loaded')}
        onError={() => setState('error')}
        className={clsx('size-full object-cover transition-opacity duration-500', state === 'loaded' ? 'opacity-100' : 'opacity-0', imgClassName)}
        {...rest}
      />
    </div>
  );
}
