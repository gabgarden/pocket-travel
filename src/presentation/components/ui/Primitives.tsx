import React from 'react';
import { X } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  fullWidth?: boolean;
}

export function AppButton({
  variant = 'primary',
  fullWidth = false,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50';
  const variants = {
    primary: 'bg-pink-500 text-white hover:bg-pink-600 shadow-xs shadow-pink-500/20',
    secondary:
      'bg-white text-zinc-900 hover:bg-zinc-100 border border-zinc-200 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 dark:border-zinc-800',
    danger:
      'bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 border border-rose-500/25 dark:text-rose-300',
    ghost:
      'bg-transparent text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800/70',
  };

  return (
    <button
      className={`${base} ${variants[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function AppCard({
  className = '',
  children,
  onClick,
}: {
  className?: string;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={`rounded-3xl border border-zinc-200/80 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900 ${
        onClick
          ? 'cursor-pointer transition active:scale-[0.99] hover:border-pink-300 dark:hover:border-pink-500/40'
          : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

export function AppInput({ label, className = '', ...rest }: InputProps) {
  return (
    <label className="block min-w-0 space-y-1.5">
      <span className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</span>
      <input
        className={`box-border block w-full min-w-0 max-w-full appearance-none rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-pink-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-600 dark:focus:bg-zinc-950 ${className}`}
        {...rest}
      />
    </label>
  );
}

export function InlineAlert({
  type,
  message,
  onClose,
}: {
  type: 'error' | 'success';
  message: string;
  onClose?: () => void;
}) {
  const styles =
    type === 'error'
      ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-200'
      : 'border-pink-500/30 bg-pink-500/10 text-pink-700 dark:text-pink-200';

  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm ${styles}`}
    >
      <span>{message}</span>
      {onClose && (
        <button onClick={onClose} className="rounded-lg p-1 opacity-70 hover:opacity-100">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function ModalSheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-zinc-200 bg-white p-5 pb-safe dark:border-zinc-800 dark:bg-zinc-900 sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">{title}</h2>
          <button
            onClick={onClose}
            className="rounded-full bg-zinc-100 p-2 text-zinc-500 hover:text-zinc-900 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
