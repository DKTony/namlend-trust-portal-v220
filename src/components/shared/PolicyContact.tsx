import type { BrandingGeneral } from '@/types/branding';
import { Mail, Phone } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const linkStyle =
  'inline-flex min-h-10 max-w-full scroll-my-24 items-center gap-2 rounded-sm font-medium text-primary underline underline-offset-4 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

/** Which support contacts are well-formed enough to link to. */
export function supportContact(contact?: BrandingGeneral) {
  const email = contact?.support_email?.trim() ?? '';
  const phone = contact?.support_phone?.trim() ?? '';
  const digits = phone.replace(/[\s().-]/g, '');
  return {
    email,
    phone,
    digits,
    canEmail: /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email),
    canCall: /^\+?\d{7,15}$/.test(digits),
  };
}

/** Email and phone links for the lender's support desk; renders nothing for a malformed contact. */
export function ContactLinks({ contact, subject }: { contact?: BrandingGeneral; subject: string }) {
  const { email, phone, digits, canEmail, canCall } = supportContact(contact);
  if (!canEmail && !canCall) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-5">
      {canEmail && (
        <a className={linkStyle} href={`mailto:${email}?subject=${encodeURIComponent(subject)}`}>
          <Mail className="size-4 shrink-0" aria-hidden />
          <span className="[overflow-wrap:anywhere]">{email}</span>
        </a>
      )}
      {canCall && (
        <a className={linkStyle} href={`tel:${digits}`}>
          <Phone className="size-4 shrink-0" aria-hidden />
          <span className="[overflow-wrap:anywhere]">{phone}</span>
        </a>
      )}
    </div>
  );
}

// Support contacts can help obtain copies. Do not send application details in a request.
export function PolicyContact({ contact }: { contact?: BrandingGeneral }) {
  const { t } = useTranslation('common');
  const { canEmail, canCall } = supportContact(contact);

  return (
    <div data-testid="policy-contact" className="text-sm leading-relaxed">
      <p className="[overflow-wrap:anywhere]">
        {t('policies.guidance')}{' '}
        {(canEmail || canCall) && t('policies.support', { company: contact?.company_name })}
      </p>
      <ContactLinks contact={contact} subject={t('policies.subject')} />
    </div>
  );
}
