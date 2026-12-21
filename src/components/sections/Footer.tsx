import { PolicyContact } from '@/components/shared/PolicyContact';
import { DEFAULT_BRANDING } from '@/types/branding';
import { ExternalLink, MapPin, Shield } from 'lucide-react';

const linkStyle =
  'inline-flex min-h-10 scroll-my-24 items-center gap-2 rounded-sm text-primary underline underline-offset-4 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

const Footer = () => (
  <footer
    id="contact"
    className="scroll-mt-24 border-t border-border bg-background text-foreground"
  >
    <div className="container mx-auto px-4 py-6 md:px-8 md:py-10">
      <div className="grid gap-5 md:grid-cols-2 md:gap-8 lg:grid-cols-[1fr_0.8fr_1.2fr]">
        <div>
          <div className="mb-4 flex items-center gap-3">
            <img src="/og-financial-mark-v2.svg" alt="" className="size-10" />
            <h2 className="text-lg font-bold">{DEFAULT_BRANDING.general.company_name} CC</h2>
          </div>
          <div className="space-y-3 text-sm text-muted-foreground">
            <p className="flex items-start gap-2">
              <Shield className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <span>
                NAMFISA registered microlender
                <br />
                Licence 25/11/2366
              </span>
            </p>
            <p className="flex items-start gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <span>
                Maerua Mall, Centaurus Road
                <br />
                Windhoek
              </span>
            </p>
          </div>
        </div>

        <nav aria-label="Loan information" className="text-sm">
          <h2 className="mb-2 text-lg font-semibold">Loan information</h2>
          <ul className="grid grid-cols-2 gap-x-3 md:grid-cols-1">
            <li>
              <a className={linkStyle} href="#loans">
                Loan calculator
              </a>
            </li>
            <li>
              <a className={linkStyle} href="#how-it-works">
                How it works
              </a>
            </li>
            <li>
              <a className={linkStyle} href="#about">
                Lender licence
              </a>
            </li>
            <li>
              <a
                className={linkStyle}
                href="https://www.namfisa.com.na/consumer-complaints/"
                target="_blank"
                rel="noopener noreferrer"
              >
                NAMFISA complaints
                <ExternalLink className="size-4" aria-hidden />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </li>
          </ul>
        </nav>

        <div className="md:col-span-2 lg:col-span-1">
          <h2 className="mb-3 text-lg font-semibold">Terms and privacy</h2>
          <PolicyContact contact={DEFAULT_BRANDING.general} />
        </div>
      </div>

      <div className="mt-5 flex flex-col justify-between gap-3 border-t border-border pt-4 text-sm text-muted-foreground md:mt-8 md:flex-row md:pt-6">
        <p>&copy; {new Date().getFullYear()} OG Financial Services CC. All rights reserved.</p>
        <div className="md:text-right">
          <p className="font-semibold text-foreground">Representative APR up to 32% p.a.</p>
          <p>Rates depend on loan amount, term, and credit assessment.</p>
        </div>
      </div>
    </div>
  </footer>
);

export default Footer;
