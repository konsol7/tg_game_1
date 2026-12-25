/**
 * Хуки для работы с Telegram Web App.
 *
 * useTelegram — инициализирует TMA и предоставляет данные пользователя.
 * useMainButton — управляет основной кнопкой Telegram (показ/скрытие/текст).
 */

import { useEffect, useState } from 'react';
import {
  initTelegramApp,
  getTelegramUser,
  showMainButton,
  hideMainButton,
} from '@/lib/telegram';

/**
 * Инициализирует Telegram Web App и возвращает данные пользователя.
 */
export function useTelegram() {
  const [user, setUser] = useState<any>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    initTelegramApp();
    const tgUser = getTelegramUser();
    setUser(tgUser);
    setReady(true);
  }, []);

  return { user, ready };
}

/**
 * Управляет основной кнопкой Telegram Web App (MainButton).
 */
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
    return () => {
      hideMainButton();
    };
  }, [text, visible]);
}
