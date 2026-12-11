import { useEffect, useRef, useState } from 'react';
import { supportApi } from './support-api';
import type { ChatAvailability } from './support-types';

export function useChatAvailability(userId?: string): ChatAvailability {
  const [visibleUser, setVisibleUser] = useState<string>();
  const [busy, setBusy] = useState(false);
  const pending = useRef<Promise<unknown> | null>(null);
  const visible = Boolean(userId && visibleUser === userId);

  useEffect(() => {
    if (!userId) setVisibleUser(undefined);
  }, [userId]);

  useEffect(() => {
    if (!visible) return;
    function heartbeat() {
      if (pending.current || document.visibilityState !== 'visible') return;
      const request = supportApi.updatePresence(true).catch(() => undefined).finally(() => {
        if (pending.current === request) pending.current = null;
      });
      pending.current = request;
    }
    const timer = window.setInterval(heartbeat, 20_000);
    document.addEventListener('visibilitychange', heartbeat);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', heartbeat);
    };
  }, [visible, userId]);

  async function setVisible(next: boolean) {
    if (!userId || busy) return;
    setBusy(true);
    const previous = pending.current;
    const request = Promise.resolve(previous).then(() => supportApi.updatePresence(next));
    pending.current = request;
    try {
      await request;
      setVisibleUser(next ? userId : undefined);
    } finally {
      pending.current = null;
      setBusy(false);
    }
  }

  return { visible, busy, setVisible };
}
