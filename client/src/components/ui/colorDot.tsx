import { cn } from './utils';

export function colorDot(color: string, className?: string) {
  return (
    <div
      className={cn(
        'w-8 h-8 rounded-full border-2 border-white shadow-md',
        className,
      )}
      style={{ backgroundColor: color }}
    />
  );
}
