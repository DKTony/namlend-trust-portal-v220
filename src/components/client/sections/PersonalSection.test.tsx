import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PersonalSection } from './PersonalSection';

it('keeps ID read-only when editing personal details and explains the correction paths', () => {
  const profile = {
    first_name: 'Sample',
    last_name: 'Borrower',
    id_number: 'TEST-ID',
    phone_number: '',
  };
  const onInputChange = vi.fn();
  render(
    <PersonalSection
      profile={profile}
      isEditing
      editForm={profile}
      onEditStart={vi.fn()}
      onEditCancel={vi.fn()}
      onEditSave={vi.fn()}
      onInputChange={onInputChange}
    />
  );

  expect(screen.getByText('TEST-ID')).toBeVisible();
  expect(screen.queryByDisplayValue('TEST-ID')).not.toBeInTheDocument();
  expect(screen.getByText(/KYC review/)).toBeVisible();
  expect(screen.getByText(/contact your lender.*residential address/i)).toBeVisible();
  fireEvent.change(screen.getByRole('textbox', { name: 'First Name' }), {
    target: { value: 'Updated' },
  });
  expect(onInputChange).toHaveBeenCalledWith('first_name', 'Updated');
});
