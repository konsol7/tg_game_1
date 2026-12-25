/**
 * Универсальная кнопка для интерфейса игры.
 *
 * Поддерживает варианты: primary (основная), secondary (вторичная), danger (опасная),
 * full (растянута на всю ширину).
 */

import { cn } from '@/lib/utils';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  primary?: boolean;
  danger?: boolean;
  full?: boolean;
}

export function Button({ primary = false, danger = false, full = false, className = '', ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        'btn',
        primary && 'btn-primary',
        danger && 'btn-danger',
        !primary && !danger && 'btn-secondary',
        full && 'w-full',
        className,
      )}
      {...props}
    />
  );
}
