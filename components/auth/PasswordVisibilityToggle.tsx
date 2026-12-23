export function PasswordVisibilityToggle({
  inputId,
  visible,
  onToggle,
}: {
  inputId: string;
  visible: boolean;
  onToggle: () => void;
}) {
  const label = visible ? 'Hide' : 'Show';

  return (
    <button
      type="button"
      aria-controls={inputId}
      aria-label={`${label} password`}
      onClick={onToggle}
      className="absolute inset-y-1 end-1 w-13 cursor-pointer rounded-lg text-xs font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      {label}
    </button>
  );
}
