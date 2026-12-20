import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Progress } from './progress';

const bar = () => screen.getByRole('progressbar', { name: 'Repayment progress' });
const indicator = () => bar().firstElementChild as HTMLElement;

describe('Progress', () => {
  it('exposes its value to assistive technology', () => {
    render(<Progress value={40} aria-label="Repayment progress" />);
    expect(bar()).toHaveAttribute('aria-valuenow', '40');
    expect(bar()).toHaveAttribute('aria-valuemax', '100');
    expect(indicator().style.transform).toBe('translateX(-60%)');
  });

  it('clamps values outside the range instead of overflowing the track', () => {
    const { rerender } = render(<Progress value={140} aria-label="Repayment progress" />);
    expect(bar()).toHaveAttribute('aria-valuenow', '100');
    expect(indicator().style.transform).toBe('translateX(-0%)');
    rerender(<Progress value={-5} aria-label="Repayment progress" />);
    expect(bar()).toHaveAttribute('aria-valuenow', '0');
  });

  it('measures against a custom maximum', () => {
    render(<Progress value={2} max={4} aria-label="Repayment progress" />);
    expect(bar()).toHaveAttribute('aria-valuenow', '2');
    expect(bar()).toHaveAttribute('aria-valuemax', '4');
    expect(indicator().style.transform).toBe('translateX(-50%)');
  });

  it('is indeterminate when there is no number to show', () => {
    render(<Progress value={Number.NaN} aria-label="Repayment progress" />);
    expect(bar()).not.toHaveAttribute('aria-valuenow');
  });
});
