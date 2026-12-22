/**
 * Payment IPS Modal E2E Tests
 *
 * Validates that the IPS payment method correctly opens the IPSPaymentModal
 * while non-IPS methods use the generic payment flow.
 */

import 'dotenv/config';
import { test, expect, TEST_USERS } from './fixtures';
import { waitForAppShell } from './helpers/auth';

const SUPABASE_STORAGE_KEY = 'namlend-auth';

async function waitForShell(page: import('@playwright/test').Page) {
  await waitForAppShell(page, 20000);
}

async function loginAsClient(page: import('@playwright/test').Page) {
  await page.goto('/auth');
  await page.fill('[data-testid="email-input"]', TEST_USERS.client1.email);
  await page.fill('[data-testid="password-input"]', TEST_USERS.client1.password);
  await page.click('[data-testid="login-button"]');
  await page.waitForURL(/\/(dashboard|loans)/);
  await waitForShell(page);

  await page
    .waitForFunction(
      (key) => {
        const stored = window.localStorage.getItem(key);
        return stored && stored.includes('access_token');
      },
      SUPABASE_STORAGE_KEY,
      { timeout: 5000 }
    )
    .catch(() => {});
}

async function gotoWithAuth(page: import('@playwright/test').Page, path: string) {
  await page.goto(path);
  await page.waitForTimeout(2000);

  if (page.url().includes('/auth')) {
    // The session from loginAsClient may still be hydrating, in which case the
    // app bounces through /auth and back on its own. Filling the login form
    // during that bounce races the redirect (inputs detach mid-fill), so let
    // the transient redirect settle before deciding to re-authenticate.
    await page
      .waitForURL(/\/(dashboard|admin|loans|payment|budget)/, { timeout: 10000 })
      .catch(() => {});
  }

  if (page.url().includes('/auth')) {
    await page.fill('[data-testid="email-input"]', TEST_USERS.client1.email);
    await page.fill('[data-testid="password-input"]', TEST_USERS.client1.password);
    await page.click('[data-testid="login-button"]');
    await page.waitForURL(/\/(dashboard|admin|loans|payment|budget)/, { timeout: 20000 });
    await waitForShell(page);

    if (!page.url().includes(path.replace(/^\//, ''))) {
      await page.goto(path);
      await page.waitForTimeout(2000);
    }
  }

  try {
    await waitForShell(page);
  } catch {
    if (page.url().includes('/auth')) {
      await page.fill('[data-testid="email-input"]', TEST_USERS.client1.email);
      await page.fill('[data-testid="password-input"]', TEST_USERS.client1.password);
      await page.click('[data-testid="login-button"]');
      await page.waitForURL(/\/(dashboard|admin|loans|payment|budget)/, { timeout: 20000 });
    }
  }
}

async function openPaymentPageOrSkip(page: import('@playwright/test').Page) {
  await loginAsClient(page);
  await gotoWithAuth(page, '/payment');

  const noActiveLoans = page.getByText(/No Active Loans/i).first();
  if (await noActiveLoans.isVisible({ timeout: 2000 }).catch(() => false)) {
    test.skip(
      true,
      'No active loans are available in E2E seed data for generic payment modal tests.'
    );
    return false;
  }

  // .first(): the layout header and the page body both render an h1 with this
  // text — strict mode would otherwise fail on the ambiguity.
  await page
    .locator('h1:has-text("Make a Payment")')
    .first()
    .waitFor({ state: 'visible', timeout: 15000 });

  // With multiple loans nothing is auto-selected (deliberate UX guard so a
  // payment can't silently target the wrong loan) — pick the first loan via
  // the Radix select, then explicitly choose the monthly amount.
  const loanTrigger = page.locator('#loan');
  if ((await loanTrigger.getAttribute('data-placeholder')) !== null) {
    await loanTrigger.click();
    await page.locator('[role="option"]').first().click();
    await page.waitForTimeout(300);
  }
  await page.getByTestId('payment-monthly-button').click();
  return true;
}

test.describe('Payment Page - IPS Modal Trigger', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('Payment page loads with payment form when client has active loans', async ({ page }) => {
    if (!(await openPaymentPageOrSkip(page))) return;

    // Verify the payment form renders (client1 has active/disbursed loans from global setup)
    const heading = page.locator('h1:has-text("Make a Payment")').first();
    await expect(heading).toBeVisible({ timeout: 15000 });

    // Verify IPS tab is available
    const ipsTab = page.getByRole('tab', { name: /IPS/i });
    await expect(ipsTab).toBeVisible();

    // Verify Pay button is present
    const payButton = page.getByTestId('payment-submit-button');
    await expect(payButton).toBeVisible();
  });

  test('Selecting IPS tab and clicking Pay opens IPS Payment Modal', async ({ page }) => {
    if (!(await openPaymentPageOrSkip(page))) return;

    // Must explicitly click IPS tab to set paymentMethod state
    const ipsTab = page.getByRole('tab', { name: /IPS/i });
    await ipsTab.click();
    await page.waitForTimeout(500);

    // Click the Pay button
    const payButton = page.getByTestId('payment-submit-button');
    await payButton.click();

    // IPS modal should open
    const modal = page.locator('[role="dialog"]');
    await expect(modal).toBeVisible({ timeout: 5000 });

    // Modal should show IPS-specific content
    await expect(modal.locator('text=/Outstanding Balance/i')).toBeVisible({ timeout: 5000 });
  });

  test('Selecting Debit order tab and clicking Pay does NOT open IPS modal', async ({ page }) => {
    if (!(await openPaymentPageOrSkip(page))) return;

    // Select the Debit order tab
    const cardTab = page.getByRole('tab', { name: /Debit order/i });
    await cardTab.click();
    await page.waitForTimeout(500);

    // Click the Pay button — this calls handlePayment() (generic flow)
    const payButton = page.getByTestId('payment-submit-button');
    await payButton.click();

    // Wait a moment and verify IPS modal did NOT open
    await page.waitForTimeout(2000);
    const modal = page.locator('[role="dialog"]');
    await expect(modal).not.toBeVisible();
  });

  test('Switching from Debit order back to IPS and clicking Pay opens IPS modal', async ({
    page,
  }) => {
    if (!(await openPaymentPageOrSkip(page))) return;

    // First select Debit order
    const cardTab = page.getByRole('tab', { name: /Debit order/i });
    await cardTab.click();
    await page.waitForTimeout(300);

    // Then switch back to IPS
    const ipsTab = page.getByRole('tab', { name: /IPS/i });
    await ipsTab.click();
    await page.waitForTimeout(300);

    // Click Pay
    const payButton = page.getByTestId('payment-submit-button');
    await payButton.click();

    // IPS modal should open
    const modal = page.locator('[role="dialog"]');
    await expect(modal).toBeVisible({ timeout: 5000 });
  });

  test('IPS payment method shows zero processing fee', async ({ page }) => {
    if (!(await openPaymentPageOrSkip(page))) return;

    // Select IPS tab
    const ipsTab = page.getByRole('tab', { name: /IPS/i });
    await ipsTab.click();
    await page.waitForTimeout(500);

    // Verify processing fee is N$0.00 in the Payment Summary card
    const summaryCard = page.locator('text="Processing Fee"').locator('..');
    await expect(summaryCard).toContainText('N$0.00');
  });
});
