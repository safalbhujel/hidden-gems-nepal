export const DEFAULT_HIDDEN_SCORE = 50;
export const MIN_HIDDEN_SCORE = 0;
export const MAX_HIDDEN_SCORE = 100;
export const HIDDEN_SCORE_ERROR = 'Choose a whole-number Hidden Score from 0 to 100.';

export function parseHiddenScore(value: FormDataEntryValue) {
  if (typeof value !== 'string' || !/^\d{1,3}$/.test(value)) return null;
  const score = Number(value);
  return score >= MIN_HIDDEN_SCORE && score <= MAX_HIDDEN_SCORE ? score : null;
}
