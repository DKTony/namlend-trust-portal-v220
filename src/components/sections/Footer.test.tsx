import '@/i18n';
import { PolicyContact } from '@/components/shared/PolicyContact';
import { DEFAULT_BRANDING } from '@/types/branding';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Footer from './Footer';

describe('Policy and support access', () => {
  it('retains public lender details and offers working section, support and regulator links', () => {
    render(<Footer />);
    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent('OG Financial Services CC');
    expect(footer).toHaveTextContent('25/11/2366');
    expect(footer).toHaveTextContent('32%');
    expect(footer).toHaveTextContent('Terms of Service and Privacy Policy');
    expect(within(footer).queryByRole('button')).not.toBeInTheDocument();
    const links = within(footer)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));
    expect(links).toEqual([
      '#loans',
      '#how-it-works',
      '#about',
      'https://www.namfisa.com.na/consumer-complaints/',
      'mailto:finance@mgholdingsptyltd.com?subject=Request%20for%20Terms%20of%20Service%20and%20Privacy%20Policy',
      'tel:+264814174288',
    ]);
    expect(screen.getByRole('link', { name: /NAMFISA complaints/ })).toHaveAttribute(
      'rel',
      'noopener noreferrer'
    );
  });

  it('keeps guidance without offering invalid or unresolved contact details', () => {
    const { rerender } = render(<PolicyContact />);
    expect(screen.getByText(/Ask your lender/)).toBeVisible();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    rerender(
      <PolicyContact
        contact={{
          ...DEFAULT_BRANDING.general,
          support_phone: 'not a number',
          support_email: 'help@example.test?bcc=someone',
        }}
      />
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText(/Terms of Service and Privacy Policy/)).toBeVisible();
  });
});
