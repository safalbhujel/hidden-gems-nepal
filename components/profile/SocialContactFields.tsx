import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SocialPlatformIcon } from '@/components/ui/social-platform-icon';
import { socialContactFields, socialContactInput, socialContactInputLimit, type SocialContact } from '@/lib/profile-social-contact';

const labels = {
  instagram_username: { label: 'Instagram username or profile link', placeholder: '@yourname', platform: 'instagram' },
  facebook_url: { label: 'Facebook username or profile link', placeholder: 'facebook.com/yourname', platform: 'facebook' },
  whatsapp_number: { label: 'WhatsApp number or chat link', placeholder: '+977 … or https://wa.me/…', platform: 'whatsapp' },
} as const;

export function SocialContactFields({
  idPrefix,
  values,
  onChange,
  disabled,
  collapsible = false,
}: {
  idPrefix: string;
  values?: SocialContact | null;
  onChange?: (field: (typeof socialContactFields)[number], value: string) => void;
  disabled: boolean;
  collapsible?: boolean;
}) {
  const helpId = `${idPrefix}-social-help`;
  const title = 'Social links (optional)';
  const fields = (
    <fieldset disabled={disabled} aria-describedby={helpId} className="space-y-3">
      <legend className={collapsible ? 'sr-only' : 'text-sm font-semibold'}>{title}</legend>
      <p id={helpId} className="text-xs leading-relaxed text-muted-foreground">
        Signed-in members can see the links you add, including your WhatsApp number. Add only the details you want to share.
      </p>
      {socialContactFields.map((field) => {
        const { label, placeholder, platform } = labels[field];
        const id = `${idPrefix}-${field}`;

        return (
          <div key={field} className="space-y-1.5">
            <Label htmlFor={id} className="leading-snug">
              <SocialPlatformIcon platform={platform} className="size-3.5 shrink-0 text-primary-ink" />
              {label}
            </Label>
            <Input
              id={id}
              name={field}
              type="text"
              {...(onChange ? { value: values?.[field] ?? '', onChange: (event: React.ChangeEvent<HTMLInputElement>) => onChange(field, event.target.value) }
                : { defaultValue: socialContactInput(values, field) })}
              placeholder={placeholder}
              maxLength={socialContactInputLimit}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="h-11"
            />
          </div>
        );
      })}
    </fieldset>
  );

  if (!collapsible) return fields;

  return (
    <details open={values && Object.values(values).some(Boolean) ? true : undefined} className="rounded-xl border border-border/80 px-3.5">
      <summary className="cursor-pointer rounded-sm py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">
        {title}
      </summary>
      <div className="pb-3.5">{fields}</div>
    </details>
  );
}
