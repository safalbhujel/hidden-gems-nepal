'use client';

import type { ComponentProps } from 'react';
import { OTPInput, REGEXP_ONLY_DIGITS } from 'input-otp';
import { cn } from '@/lib/utils';

type VerificationCodeInputProps = Pick<ComponentProps<typeof OTPInput>,
  'id' | 'name' | 'ref' | 'value' | 'onChange' | 'disabled' | 'readOnly' | 'aria-invalid'
>;

export function VerificationCodeInput(props: VerificationCodeInputProps) {
  return (
    <OTPInput
      {...props}
      maxLength={6}
      pattern={REGEXP_ONLY_DIGITS}
      inputMode="numeric"
      autoComplete="one-time-code"
      required
      pasteTransformer={(text) => text.replace(/\D/g, '')}
      containerClassName="grid w-full grid-cols-6 gap-1.5 sm:gap-2 has-disabled:opacity-50"
      render={({ slots }) => slots.map(({ char, isActive, hasFakeCaret }, index) => (
        <div
          key={index}
          aria-hidden="true"
          data-otp-slot
          className={cn(
            'grid h-12 min-w-0 place-items-center rounded-lg border border-border bg-background text-center font-mono text-xl font-semibold text-foreground sm:h-14 sm:text-2xl',
            props['aria-invalid'] && 'border-destructive/60',
            isActive && 'border-primary ring-2 ring-primary/30',
          )}
        >
          {char}
          {hasFakeCaret && <span className="h-5 w-px bg-foreground" />}
        </div>
      ))}
    />
  );
}
