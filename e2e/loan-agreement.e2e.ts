/**
 * Loan agreement: configure → generate → complete → finalize → issue → accept → archive.
 *
 * Drives the whole flow through the UI against a real Convex backend. The central check
 * is the evidence chain: the PDF the borrower downloads must hash to exactly the SHA-256
 * recorded with their acceptance and shown to staff.
 *
 * Serial: each test continues from the previous one. A retry restarts the group against
 * the same deployment, so every attempt applies for a new loan amount, and set-up that
 * already exists (settings, terms, borrower details) is not repeated.
 */

import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { ensureAdminReady, openAdminTab } from './helpers/admin';
import { baseURL, gotoAuthenticated, login } from './helpers/auth';

// Unique per attempt, so the approval request below can only be this attempt's loan.
const LOAN_AMOUNT = 2001 + (Math.floor(Date.now() / 1000) % 900);
const AMOUNT_TEXT = LOAN_AMOUNT.toLocaleString('en-US'); // e.g. "2,345"
const BORROWER = { firstNames: 'Client', surname: 'One', fullName: 'Client One' };
const SIGNING_PLACE = 'Windhoek';
/** The PDF is rendered by a scheduled Node action, which can cold-start. */
const PDF_TIMEOUT = 60_000;

let loanId = '';
let agreementNumber = '';
let borrowerIdNumber = '';
let issuedSha256 = '';

async function downloadPdf(page: Page, button: Locator) {
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  const bytes = await readFile(await download.path());
  expect(bytes.subarray(0, 5).toString('latin1'), 'the file must be a PDF').toBe('%PDF-');
  return {
    fileName: download.suggestedFilename(),
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
}

test.describe('Loan agreement', () => {
  test.describe.configure({ mode: 'serial' });
  test.setTimeout(180_000);

  test('Admin configures and approves the agreement settings and Standard Terms', async ({
    page,
  }) => {
    expect(await login(page, true)).toBe('admin');
    await gotoAuthenticated(page, '/admin/settings/loan-agreement');

    const ready = page.getByText('Ready to issue agreements');
    await expect(ready.or(page.getByText('Agreements cannot be issued yet'))).toBeVisible({
      timeout: 20_000,
    });

    // Terms first: the company form reloads from the server whenever the settings query
    // updates, so unsaved company details would not survive a template change.
    const loadTerms = page.getByRole('button', { name: 'Load terms from the source document' });
    if (await loadTerms.isVisible()) {
      await loadTerms.click();
      // Source terms carry drafting notes and must not be approvable as they are.
      await expect(
        page.getByRole('button', { name: 'Approve version 1 for issue' })
      ).toBeDisabled();
    }
    const replaceNotes = page.getByRole('button', { name: /Replace drafting notes/ });
    if (await replaceNotes.isVisible()) {
      await replaceNotes.click();
      const dialog = page.getByRole('dialog', { name: /Revise Standard Terms/ });
      const clauses = dialog.getByRole('textbox', { name: /^\d+\./ });
      await expect(clauses).toHaveCount(4);
      for (const clause of await clauses.all()) {
        await clause.fill('E2E test wording. Not legal text and never issued to a customer.');
      }
      await dialog.getByLabel(/Change summary/).fill('E2E: drafting notes replaced');
      await dialog.getByRole('button', { name: /Create version/ }).click();
      await expect(dialog).toBeHidden();
    }
    const approveTerms = page.getByRole('button', { name: /Approve version \d+ for issue/ });
    if (await approveTerms.isVisible()) await approveTerms.click();
    await expect(page.getByText(/Standard Terms: v\d+ approved/)).toBeVisible();

    if (await page.getByText('Company settings: not approved').isVisible()) {
      await page.getByRole('button', { name: 'Fill from source document' }).click();
      await page.locator('#rep-name').fill('E2E Representative');
      await page.locator('#rep-designation').fill('Credit Manager');
      const save = page.getByRole('button', { name: 'Save', exact: true });
      if (await save.isEnabled()) await save.click();
      await page.getByRole('button', { name: 'Approve settings' }).click();
    }
    await expect(page.getByText('Company settings: approved')).toBeVisible();
    await expect(ready).toBeVisible();
  });

  test('Approving a loan generates an agreement that staff complete, finalize and issue', async ({
    page,
    browser,
  }) => {
    await test.step('Borrower applies', async () => {
      const context = await browser.newContext();
      const client = await context.newPage();
      expect(await login(client, false)).toBe('client');
      await gotoAuthenticated(client, '/loan-application');
      await client.getByTestId('loan-amount-input').fill(String(LOAN_AMOUNT));
      await client.getByTestId('loan-term-select').click();
      await client.getByRole('option', { name: /3 months/i }).click();
      await client.getByTestId('loan-purpose-select').click();
      await client.getByRole('option', { name: /Personal Expenses/i }).click();
      await client.getByTestId('loan-next-button').click();
      await client.getByTestId('employment-select').click();
      await client
        .getByRole('option', { name: /Employed/i })
        .first()
        .click();
      await client.getByTestId('income-input').fill('15000');
      await client.getByTestId('expenses-input').fill('4000');
      await client.getByTestId('loan-next-button').click();
      await client.getByTestId('loan-submit-button').click();
      await client.waitForURL(/\/dashboard/, { timeout: 20_000 });
      await context.close();
    });

    await test.step('Staff approve it and land on the draft agreement', async () => {
      expect(await login(page, true)).toBe('admin');
      await page.setViewportSize({ width: 1366, height: 900 });
      await ensureAdminReady(page);
      await openAdminTab(page, 'approvals');
      // The request appears once background credit scoring has finished.
      const request = page
        .locator('[data-testid^="approvals-request-"]')
        .filter({ hasText: AMOUNT_TEXT })
        .filter({ hasText: 'pending' });
      await expect(request).toHaveCount(1, { timeout: 45_000 });
      await request.click();
      await page.getByTestId('approvals-approve-btn').click();
      await page.waitForURL(/\/admin\/loans\/[^/]+\/agreement$/, { timeout: 20_000 });
      loanId = new URL(page.url()).pathname.split('/')[3];

      const heading = page.getByRole('heading', { name: /^Loan Agreement .+-AG1$/ });
      await expect(heading).toBeVisible({ timeout: 20_000 });
      agreementNumber = ((await heading.textContent()) ?? '').replace('Loan Agreement', '').trim();
      await expect(page.getByText('Draft — in preparation').first()).toBeVisible();
    });

    await test.step('Staff fill the missing borrower details', async () => {
      const complete = page.getByRole('button', { name: 'Complete borrower details' });
      const allInPlace = page.getByText('Everything required is in place.');
      await expect(complete.or(allInPlace)).toBeVisible();
      if (await complete.isVisible()) {
        await expect(page.getByRole('button', { name: 'Finalize contract' })).toBeDisabled();
        await complete.click();
        const details: Record<string, string> = {
          surname: BORROWER.surname,
          firstNames: BORROWER.firstNames,
          addressLine1: '1 Test Street',
          addressLine2: 'Unit 1',
          city: 'Windhoek',
          postalCode: '10001',
          country: 'Namibia',
          employerName: 'E2E Employer',
          employeeNumber: 'E2E-001',
          workAddress: '2 Test Street, Windhoek',
          bankName: 'E2E Bank',
          accountHolderName: BORROWER.fullName,
          accountNumber: '0000012345',
          branchName: 'Main',
          branchCode: '280172',
        };
        for (const [field, value] of Object.entries(details)) {
          await page.locator(`#bd-${field}`).fill(value);
        }
        await page.locator('#bd-accountType').click();
        await page.getByRole('option', { name: 'Savings' }).click();
        await page.getByRole('button', { name: 'Save to profile' }).click();
      }
      await expect(allInPlace).toBeVisible();
    });

    await test.step('Identity, contact and banking details on file are locked for staff', async () => {
      await page.getByRole('button', { name: 'Edit missing fields' }).click();
      const dialog = page.getByRole('dialog', { name: 'Complete borrower details' });
      for (const field of ['idNumber', 'surname', 'phone', 'accountNumber', 'branchCode']) {
        await expect(dialog.locator(`#bd-${field}`), `${field} must be locked`).toBeDisabled();
      }
      await expect(dialog.locator('#bd-employerName')).toBeEnabled();
      borrowerIdNumber = await dialog.locator('#bd-idNumber').inputValue();
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await expect(dialog).toBeHidden();
    });

    await test.step('Staff finalize and send it', async () => {
      await page.getByRole('button', { name: 'Finalize contract' }).click();
      await page.getByRole('button', { name: 'Finalize', exact: true }).click();
      const send = page.getByRole('button', { name: 'Send to client' });
      await expect(send, 'sending unlocks once the PDF is rendered').toBeEnabled({
        timeout: PDF_TIMEOUT,
      });
      await send.click();
      await page.getByRole('button', { name: 'Send', exact: true }).click();
      await expect(page.getByText('Sent to client', { exact: true }).first()).toBeVisible();
    });
  });

  test('Borrower reviews, downloads and accepts the agreement', async ({ page }) => {
    expect(await login(page, false)).toBe('client');
    await page.getByTestId('notification-bell').click();
    await page.getByText('Your loan agreement is ready').first().click();
    await page.waitForURL(new RegExp(`/loans/${loanId}/agreement$`), { timeout: 15_000 });
    await expect(page.getByText('Please review and accept your agreement')).toBeVisible();

    await page.getByTestId('agreement-review-costs').click();
    // Named, because a page's root element also has the "document" role.
    const costs = page.getByRole('document', { name: /^Schedule A .* page \d+ of \d+$/ });
    await expect(costs).toContainText(AMOUNT_TEXT);
    await expect(costs).toContainText('32% per annum');

    const issued = await downloadPdf(page, page.getByRole('button', { name: 'Download PDF' }));
    expect(issued.fileName).toBe(`${agreementNumber}.pdf`);
    issuedSha256 = issued.sha256;

    await page.getByRole('button', { name: 'Accept agreement' }).click();
    const dialog = page.getByRole('dialog', { name: `Accept agreement ${agreementNumber}` });
    const accept = dialog.getByRole('button', { name: 'I accept' });
    const idLast4 = borrowerIdNumber.slice(-4);
    await dialog.locator('#typed-name').fill(BORROWER.fullName);
    await dialog.locator('#id-last4').fill(idLast4 === '9999' ? '1111' : '9999');
    await dialog.locator('#place').fill(SIGNING_PLACE);
    await expect(accept, 'acceptance needs the explicit confirmation').toBeDisabled();
    await dialog.locator('#agree').click();

    // The server checks identity: a wrong ID must not sign the contract.
    await accept.click();
    await expect(dialog.getByText(/last four characters do not match/i)).toBeVisible();
    await dialog.locator('#id-last4').fill(idLast4);
    await accept.click();

    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(/^Accepted on /)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Accept agreement' })).toHaveCount(0);

    const signedCopy = page.getByRole('button', { name: 'Signed copy' });
    await expect(signedCopy).toBeVisible({ timeout: PDF_TIMEOUT });
    const signed = await downloadPdf(page, signedCopy);
    expect(signed.fileName).toBe(`${agreementNumber}-signed.pdf`);
    expect(signed.sha256, 'the signed copy adds the acceptance record').not.toBe(issuedSha256);
  });

  test('Staff see the acceptance evidence for the exact document issued', async ({ page }) => {
    expect(await login(page, true)).toBe('admin');
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.getByTestId('notification-bell').click();
    await expect(page.getByText('Loan agreement accepted').first()).toBeVisible({
      timeout: 15_000,
    });

    await page.goto(`${baseURL}/admin/loans/${loanId}/agreement`);
    await expect(page.getByText('Accepted & archived', { exact: true }).first()).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText(`Accepted by: ${BORROWER.fullName}`)).toBeVisible();
    await expect(page.getByText(`Place: ${SIGNING_PLACE}`)).toBeVisible();
    await expect(page.getByText(`Document SHA-256: ${issuedSha256}`)).toBeVisible();
  });
});
