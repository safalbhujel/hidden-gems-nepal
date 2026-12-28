import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';

export function PasswordVisibilityToggle({
  inputId,
  visible,
  onToggle,
  inline = false,
  disabled,
}: {
  inputId: string;
  visible: boolean;
  onToggle: () => void;
  inline?: boolean;
  disabled?: boolean;
}) {
  const Icon = visible ? EyeOff : Eye;

  return (
    <button
      type="button"
      aria-controls={inputId}
      aria-label={visible ? 'Hide password' : 'Show password'}
      onClick={onToggle}
      disabled={disabled}
      className={cn(
        'grid cursor-pointer place-items-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-50',
        inline ? 'size-11 shrink-0' : 'absolute inset-y-1 end-1 w-13',
      )}
    >
      <Icon aria-hidden="true" className="size-4" />
    </button>
  );
}
