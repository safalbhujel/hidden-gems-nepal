import { Eye, EyeOff } from 'lucide-react';

export function PasswordVisibilityToggle({
  inputId,
  visible,
  onToggle,
}: {
  inputId: string;
  visible: boolean;
  onToggle: () => void;
}) {
  const Icon = visible ? EyeOff : Eye;

  return (
    <button
      type="button"
      aria-controls={inputId}
      aria-label={visible ? 'Hide password' : 'Show password'}
      onClick={onToggle}
      className="absolute inset-y-1 end-1 grid w-13 cursor-pointer place-items-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Icon aria-hidden="true" className="size-4" />
    </button>
  );
}
