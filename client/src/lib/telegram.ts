/**
 * Клиентская библиотека для работы с Telegram Web App.
 * Помогает получить initData, проверить Platform и открыть ссылки.
 */

import { init, WebApp, ready, MainButton, HapticFeedback } from '@telegram-apps/sdk';

let initialized = false;

export function initTelegramApp() {
  if (initialized) return;
  init();
  ready();
  initialized = true;
}

export function getInitDataRaw(): string | null {
  if (typeof WebApp === 'undefined') return null;
  return WebApp.initDataUnsafe?.rawData ?? null;
}

export function getTelegramUser(): any {
  if (typeof WebApp === 'undefined') return null;
  return WebApp.initDataUnsafe?.user ?? null;
}

export function showMainButton({ text, onClick }: { text: string; onClick: () => void }) {
  MainButton.setText(text);
  MainButton.onClick(onClick);
  MainButton.show();
}

export function hideMainButton() {
  MainButton.hide();
}

export function enableMainButton() {
  MainButton.enable();
}

export function disableMainButton() {
  MainButton.disable();
}

export function vibrate(type: 'impact' | 'notification' = 'impact') {
  try {
    if (type === 'impact') HapticFeedback.impactOccurred('light');
    else HapticFeedback.notificationOccurred('success');
  } catch {
    // ignore
  }
}

export function expandApp() {
  if (typeof WebApp !== 'undefined') WebApp.expand();
}

export function closeApp() {
  if (typeof WebApp !== 'undefined') WebApp.close();
}
