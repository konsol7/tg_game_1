/**
 * Клиентская библиотека для работы с Telegram Web App.
 *
 * Помогает получить initData, проверить платформу, открыть ссылки и
 * управлять основной кнопкой (MainButton) и вибрацией устройства.
 *
 * Использует window.Telegram.WebApp напрямую, так как пакет
 * @telegram-apps/sdk v2 экспортирует элементы под другими именами.
 */

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initDataUnsafe?: {
          rawData?: string;
          user?: any;
        };
        MainButton?: {
          setText: (text: string) => void;
          onClick: (cb: () => void) => void;
          show: () => void;
          hide: () => void;
        };
        HapticFeedback?: {
          impactOccurred: (style: string) => void;
          notificationOccurred: (type: string) => void;
        };
        ready: () => void;
        expand: () => void;
        close: () => void;
      };
    };
  }
}

let initialized = false;

export function initTelegramApp() {
  if (initialized) return;
  const tg = window.Telegram?.WebApp;
  if (tg) {
    tg.ready();
    tg.expand();
  }
  initialized = true;
}

export function getInitDataRaw(): string | null {
  const webApp = (window as any).Telegram?.WebApp;
  if (!webApp) return null;
  return webApp.initDataUnsafe?.rawData ?? null;
}

export function getTelegramUser(): any {
  const webApp = (window as any).Telegram?.WebApp;
  if (!webApp) return null;
  return webApp.initDataUnsafe?.user ?? null;
}

export function showMainButton({ text, onClick }: { text: string; onClick: () => void }) {
  const mb = (window as any).Telegram?.WebApp?.MainButton;
  if (!mb) return;
  mb.setText(text);
  mb.onClick(onClick);
  mb.show();
}

export function hideMainButton() {
  const mb = (window as any).Telegram?.WebApp?.MainButton;
  if (mb) mb.hide();
}

export function vibrate(type: 'impact' | 'notification' = 'impact') {
  try {
    const hf = (window as any).Telegram?.WebApp?.HapticFeedback;
    if (!hf) return;
    if (type === 'impact') {
      hf.impactOccurred('light');
    } else {
      hf.notificationOccurred('success');
    }
  } catch {
    // ignore
  }
}

export function expandApp() {
  const webApp = (window as any).Telegram?.WebApp;
  if (webApp) webApp.expand();
}

export function closeApp() {
  const webApp = (window as any).Telegram?.WebApp;
  if (webApp) webApp.close();
}
