import { ThemedCard } from '@/components/ui/ThemedCard';
import { Badge } from '@/components/ui/badge';
import { useEntitlements } from '@/hooks/useEntitlements';
import { repaymentMethods } from '@/lib/paymentMethods';

export function PaymentMethodsTab({ isReady }: { isReady: boolean }) {
  const entitlements = useEntitlements();
  const methods = repaymentMethods(entitlements);
  return (
    <ThemedCard hoverEffect={false}>
      <h3 className="text-xl font-semibold text-foreground">Payment methods</h3>
      <p className="mt-2 text-sm text-muted-foreground" role="status">
        {entitlements.isLoading
          ? 'Checking payment methods…'
          : methods.length
            ? 'Use the contact details in your loan agreement to verify instructions before paying.'
            : 'No payment methods are available. Contact your lender for repayment instructions.'}
      </p>
      <ul className="mt-3 divide-y divide-border" data-testid="banking-payment-methods">
        {methods.map(({ id, label, guidance, icon: Icon }) => (
          <li key={id} className="flex items-start gap-3 py-4 last:pb-0">
            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-foreground" data-testid={`banking-method-${id}`}>
                  {label}
                </span>
                <Badge variant="secondary">
                  {id === 'ips' ? (isReady ? 'Request' : 'Setup required') : 'Instruction'}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">{guidance}</p>
            </div>
          </li>
        ))}
      </ul>
    </ThemedCard>
  );
}

export default PaymentMethodsTab;
