import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConvexError } from 'convex/values';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CORRECTABLE_PROFILE_FIELDS,
  onFileMessage,
} from '../../../../../convex/lib/agreement/validation';
import { BorrowerDetailsDialog } from './BorrowerDetailsDialog';

const update = vi.fn();
vi.mock('convex/react', () => ({ useMutation: () => update }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

type Props = ComponentProps<typeof BorrowerDetailsDialog>;

function openDialog(profile: Partial<Props['source']>, missing: string[] = []) {
  const source = Object.fromEntries(
    CORRECTABLE_PROFILE_FIELDS.map((field) => [field, profile[field] ?? null])
  ) as Props['source'];
  const onOpenChange = vi.fn();
  render(
    <BorrowerDetailsDialog
      open
      onOpenChange={onOpenChange}
      loanId={'fixture-loan' as Props['loanId']}
      fields={missing.map((key) => ({
        key,
        category: 'application',
        section: 'Borrower',
        required: true,
        label: key,
        value: null,
      }))}
      source={source}
      fullName="Sample Borrower"
    />
  );
  return onOpenChange;
}

beforeEach(() => {
  update.mockReset();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Borrower details in a draft agreement', () => {
  it('treats whitespace as missing, suggests name parts and submits only the trimmed fills', async () => {
    openDialog({ surname: '  ', firstNames: ' Sample ', phone: '\t ', accountType: '  ' }, [
      'surname',
      'firstNames',
      'mobile',
      'accountType',
    ]);
    expect(screen.queryByLabelText(/Full first names/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Surname/)).toHaveValue('Borrower');
    expect(screen.getByLabelText(/Surname/)).toBeEnabled();
    expect(screen.getByText(/Suggested from the full name/)).toBeVisible();
    expect(screen.getByRole('combobox', { name: /Account type/ })).toBeEnabled();
    const mobile = screen.getByLabelText(/Mobile no/);
    expect(mobile).toBeEnabled();
    expect(mobile).toHaveValue('');
    fireEvent.change(mobile, { target: { value: ' 0810000000 ' } });
    update.mockResolvedValue({ changed: ['surname', 'phone'] });
    fireEvent.click(screen.getByRole('button', { name: 'Save to profile' }));
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        loanId: 'fixture-loan',
        values: { surname: 'Borrower', phone: '0810000000' },
      })
    );
  });

  it.each(['Savings', 'Legacy account'])(
    'shows the locked account type %s and omits unchanged fields',
    (type) => {
      const close = openDialog({
        accountType: ' ' + type + ' ',
        employerName: '  Employer  ',
        phone: '   ',
        firstNames: 'Sample',
        surname: 'Borrower',
      });
      const account = screen.getByRole('combobox', { name: 'Account type' });
      expect(account).toBeDisabled();
      expect(account).toHaveTextContent(type);
      expect(screen.getByLabelText('Employer')).toBeEnabled();
      fireEvent.click(screen.getByRole('button', { name: 'Save to profile' }));
      expect(close).toHaveBeenCalledWith(false);
      expect(update).not.toHaveBeenCalled();
    }
  );

  it('directs corrections to the lender, KYC or the profile according to the field', () => {
    openDialog({
      idNumber: 'On file',
      addressLine1: 'On file',
      city: 'On file',
      bankName: 'On file',
    });
    for (const field of ['Address line 1', 'Town / City']) {
      expect(screen.getByLabelText(field)).toBeDisabled();
      expect(screen.getByLabelText(field)).toHaveAccessibleDescription(/contact the lender/);
    }
    expect(screen.getByLabelText('ID / Passport no.')).toHaveAccessibleDescription(/KYC review/);
    expect(screen.getByLabelText('Bank name')).toHaveAccessibleDescription(
      /their own profile or contact the lender/
    );
  });

  it('keeps address guidance accurate when another user has already filled the field', async () => {
    openDialog({}, ['residentialAddress']);
    fireEvent.change(screen.getByLabelText(/Address line 1/), { target: { value: 'Test street' } });
    update.mockRejectedValue(
      new ConvexError({
        code: 'VALIDATION_ERROR',
        fields: { addressLine1: onFileMessage('addressLine1') },
      })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save to profile' }));
    expect(await screen.findByText(/contact the lender/)).toBeVisible();
  });
});
