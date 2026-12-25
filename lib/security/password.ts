const minimumPasswordLength = 6
const characterHint = 'Include at least one special character.'
const passwordSymbols = "!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~"
export const passwordHint = `Use at least ${minimumPasswordLength} characters, including one special character.`

export function validateNewPassword(value: unknown, confirmation?: FormDataEntryValue | null): { password: string } | { error: string } {
  if (typeof value !== 'string' || [...value].length < minimumPasswordLength) {
    return { error: `Your password needs at least ${minimumPasswordLength} characters.` }
  }
  if (new TextEncoder().encode(value).length > 72) {
    return { error: 'That password is too long. Try a shorter phrase.' }
  }
  if (value.includes('\0')) return { error: 'Enter a valid password.' }
  if (![...value].some((character) => passwordSymbols.includes(character))) {
    return { error: characterHint }
  }
  if (confirmation != null && confirmation !== value) return { error: 'Passwords do not match.' }

  return { password: value }
}
