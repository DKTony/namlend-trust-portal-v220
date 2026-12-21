import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { usePaymentOptions } from '@/hooks/usePaymentOptions';
import { api, type Id } from '@/integrations/convex/api';
import { useQuery } from 'convex/react';

/** Identify the contracting lender separately from a transfer recipient. */
export function LenderVerification({ loanId }: { loanId: string }) {
  const agreement = useQuery(
    api.loanAgreements.getMyAgreement,
    loanId ? { loanId: loanId as Id<'loans'> } : 'skip'
  );
  const lender =
    agreement?.acceptance && ['accepted', 'archived'].includes(agreement.status)
      ? agreement.snapshot.fields.find((field) => field.key === 'registeredName')?.value?.trim()
      : undefined;
  return (
    <p
      className="text-sm text-muted-foreground [overflow-wrap:anywhere]"
      data-testid="lender-verification"
    >
      {lender ? (
        <>
          Use your signed agreement to verify the details with{' '}
          <strong className="text-foreground">{lender}</strong>.
        </>
      ) : (
        'Verify payment details with your lender using the contact information in your loan agreement.'
      )}
    </p>
  );
}

export function PaymentMethodPicker({
  options: { methods, selected, loading, setChoice },
  loanId,
}: {
  options: ReturnType<typeof usePaymentOptions>;
  loanId: string;
}) {
  if (!methods.length) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {loading
          ? 'Checking payment methods…'
          : 'No payment methods are available. Contact your lender for repayment instructions.'}
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium text-foreground">Payment method</h3>
      <Tabs value={selected?.id ?? ''} onValueChange={setChoice}>
        <TabsList
          aria-label="Payment method"
          className="grid h-auto w-full grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] items-stretch gap-2 bg-transparent p-0"
        >
          {methods.map(({ id, label, icon: Icon }) => (
            <TabsTrigger
              key={id}
              value={id}
              data-testid={`payment-method-${id}`}
              className="min-h-12 gap-2 whitespace-normal rounded-lg border border-border bg-card px-2 py-2 text-left text-foreground hover:bg-muted data-[state=active]:border-primary data-[state=active]:bg-primary/10 data-[state=active]:text-foreground data-[state=active]:shadow-none motion-reduce:transition-none"
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {selected ? (
          <TabsContent
            value={selected.id}
            className="mt-3 space-y-2 rounded-xl border border-border bg-muted/50 p-4 text-sm text-foreground"
            data-testid="payment-guidance"
          >
            <p className="font-medium">
              {selected.id === 'ips'
                ? 'The recipient address is unavailable before you send a request.'
                : 'You’ll receive a reference for a pending instruction. No money moves here.'}
            </p>
            <p>{selected.guidance}</p>
            <LenderVerification loanId={loanId} />
          </TabsContent>
        ) : (
          <p role="status" className="mt-3 text-sm text-muted-foreground">
            Choose an available payment method to continue.
          </p>
        )}
      </Tabs>
    </div>
  );
}
