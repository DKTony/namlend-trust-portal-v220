import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { InstitutionsDashboard } from './InstitutionsDashboard';

const state = vi.hoisted(() => ({
  isPlatformOwner: false,
  institutions: [] as unknown[],
  seed: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ isAdmin: true, isPlatformOwner: state.isPlatformOwner }),
}));

vi.mock('convex/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('convex/react')>()),
  useQuery: () => state.institutions,
  useMutation: () => state.seed,
}));

const LENDER = {
  _id: 'institution-1',
  name: 'Lender A',
  shortCode: 'LENDERA',
  type: 'lender',
  status: 'active',
  createdAt: 0,
};
const seedButtons = () => screen.queryAllByRole('button', { name: /seed og financial services/i });

describe('InstitutionsDashboard', () => {
  beforeEach(() => {
    state.isPlatformOwner = false;
    state.institutions = [];
    state.seed.mockReset().mockResolvedValue(undefined);
  });

  test.each([
    ['with no institutions', []],
    ['with an institution', [LENDER]],
  ])('an ordinary admin gets no seed button %s', (_name, institutions) => {
    state.institutions = institutions;
    render(<InstitutionsDashboard />);
    expect(seedButtons()).toHaveLength(0);
  });

  test('an ordinary admin is told who can add the first institution', () => {
    render(<InstitutionsDashboard />);
    expect(screen.getByText(/platform owner/i)).toBeInTheDocument();
  });

  test('a platform owner can seed', async () => {
    state.isPlatformOwner = true;
    render(<InstitutionsDashboard />);
    expect(seedButtons()).toHaveLength(2);
    fireEvent.click(seedButtons()[0]);
    await waitFor(() => expect(state.seed).toHaveBeenCalledWith({}));
  });
});
