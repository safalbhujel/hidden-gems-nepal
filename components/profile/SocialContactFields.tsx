import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { socialContactFields, socialContactInputLimit, type SocialContact } from '@/lib/profile-social-contact';

const labels = {
  instagram_username: { label: 'Instagram username or profile link', placeholder: '@yourname', type: 'text' },
  facebook_url: { label: 'Facebook username or profile link', placeholder: 'facebook.com/yourname', type: 'text' },
  whatsapp_number: { label: 'WhatsApp number with country code', placeholder: '+977 …', type: 'tel' },
};

export function SocialContactFields({
  idPrefix,
  values,
  disabled,
  collapsible = false,
}: {
  idPrefix: string;
  values?: SocialContact | null;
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
        const { label, placeholder, type } = labels[field];
        const id = `${idPrefix}-${field}`;

        return (
          <div key={field} className="space-y-1.5">
            <Label htmlFor={id} className="leading-snug">{label}</Label>
            <Input
              id={id}
              name={field}
              type={type}
              defaultValue={values?.[field] ?? ''}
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
