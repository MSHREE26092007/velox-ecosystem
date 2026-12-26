'use client';

import { useEffect, useRef, type ReactNode } from 'react';

const ALLOWED_ORIGINS = ['https://velox-connect.vercel.app'];

/** Reports the embedded form's live height to the parent Velox Connect page so the iframe resizes smoothly. */
export function EmbedHeightReporter({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof window === 'undefined' || window.parent === window) return;

    const sendHeight = () => {
      const height = Math.ceil(node.getBoundingClientRect().height) + 16;
      // Only send height metadata (no personal data) to the embedding parent window.
      const referrerOrigin = (() => {
        try {
          return document.referrer ? new URL(document.referrer).origin : null;
        } catch {
          return null;
        }
      })();
      const targetOrigin =
        referrerOrigin && (ALLOWED_ORIGINS.includes(referrerOrigin) || /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(referrerOrigin))
          ? referrerOrigin
          : 'https://velox-connect.vercel.app';
      window.parent.postMessage({ type: 'velox-request-height', height }, targetOrigin);
    };

    sendHeight();
    const observer = new ResizeObserver(sendHeight);
    observer.observe(node);
    const timer = window.setInterval(sendHeight, 1000);
    return () => {
      observer.disconnect();
      window.clearInterval(timer);
    };
  }, []);

  return (
    <div ref={ref} className="w-full">
      {children}
    </div>
  );
}
