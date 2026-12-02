import { Moon, Sun } from 'lucide-react';
import { ThemeMode } from '../../hooks/useTheme.ts';

export function ThemeSwitch({
  theme,
  onToggle,
}: {
  theme: ThemeMode;
  onToggle: () => void;
}) {
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={onToggle}
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Mudar para modo diurno' : 'Mudar para modo noturno'}
      className="relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border border-zinc-200 bg-zinc-100 p-1 transition dark:border-zinc-800 dark:bg-zinc-900"
    >
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-full shadow-xs transition-transform ${
          isDark
            ? 'translate-x-6 bg-pink-500 text-white'
            : 'translate-x-0 bg-white text-zinc-900'
        }`}
      >
        {isDark ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
      </span>
    </button>
  );
}
