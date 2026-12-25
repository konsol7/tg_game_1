/**
 * Утилита для склеивания CSS-классов.
 * Аналог clsx, но собственная реализация без лишней зависимости.
 */

export function cn(...classes: (string | false | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}
