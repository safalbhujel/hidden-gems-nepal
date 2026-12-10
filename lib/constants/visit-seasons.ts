export const VISIT_SEASONS = [
  { value: 'Basanta (Chaitra–Baisakh)', label: 'Spring · Chaitra–Baisakh', nepali: 'चैत–वैशाख' },
  { value: 'Grishma (Jestha–Ashadh)', label: 'Summer · Jestha–Ashadh', nepali: 'जेठ–असार' },
  { value: 'Barsha (Shrawan–Bhadra)', label: 'Monsoon · Shrawan–Bhadra', nepali: 'साउन–भदौ' },
  { value: 'Sharad (Asoj–Kartik)', label: 'Autumn · Asoj–Kartik', nepali: 'असोज–कार्तिक' },
  { value: 'Hemanta (Mangsir–Poush)', label: 'Pre-winter · Mangsir–Poush', nepali: 'मंसिर–पुस' },
  { value: 'Shishir (Magh–Falgun)', label: 'Winter · Magh–Falgun', nepali: 'माघ–फागुन' },
  { value: 'Year-round', label: 'Year-round accessible', nepali: null },
] as const;

export function formatVisitSeason(value: string) {
  return VISIT_SEASONS.find((season) => season.value === value)?.label ?? value;
}
