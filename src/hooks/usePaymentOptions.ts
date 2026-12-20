import { useEntitlements } from '@/hooks/useEntitlements';
import { repaymentMethods, type UiPaymentMethod } from '@/lib/paymentMethods';
import { useEffect, useState } from 'react';

/** Never substitute a different method for a choice that was just revoked. */
export function usePaymentOptions(preferred: UiPaymentMethod) {
  const entitlements = useEntitlements();
  const methods = repaymentMethods(entitlements);
  const initial = methods.find(({ id }) => id === preferred)?.id ?? methods[0]?.id;

  const [choice, setChoice] = useState<string | undefined>(initial);

  useEffect(() => {
    if (!choice && initial) setChoice(initial);
  }, [choice, initial]);

  return {
    methods,
    hasFeature: entitlements.hasFeature,
    selected: methods.find(({ id }) => id === choice),
    loading: entitlements.isLoading,
    setChoice,
  };
}
