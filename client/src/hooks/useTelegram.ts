import { useEffect, useState } from 'react';
import {
  initTelegramApp,
  getTelegramUser,
  showMainButton,
  hideMainButton,
  expandApp,
} from '@/lib/telegram';

export function useTelegram() {
  const [user, setUser] = useState<any>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    initTelegramApp();
    const tgUser = getTelegramUser();
    setUser(tgUser);
    setReady(true);
    expandApp();
  }, []);

  return { user, ready };
}

export function useMainButton({
  text,
  onClick,
  visible = true,
  disabled = false,
}: {
  text: string;
  onClick: () => void;
  visible?: boolean;
  disabled?: boolean;
}) {
  useEffect(() => {
    if (!visible) {
      hideMainButton();
      return;
    }
    showMainButton({ text, onClick });
    if (disabled) {
      // @telegram-apps/sdk doesn't expose disable directly here; keep simple
    }
    return () => {
      hideMainButton();
    };
  }, [text, visible]);
}
