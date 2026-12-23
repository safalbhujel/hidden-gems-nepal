export const minimumPasswordLength = 15
export const passwordRequirements = 'Use at least 15 characters and at most 72 UTF-8 bytes.'

export function isNewPassword(value: unknown): value is string {
  return typeof value === 'string' && [...value].length >= minimumPasswordLength &&
    new TextEncoder().encode(value).length <= 72 && !value.includes('\0')
}
