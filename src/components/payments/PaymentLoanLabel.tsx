import { formatNAD } from '@/utils/currency';

interface PaymentLoanLabelProps {
  loan: { id: string; loanNumber?: string; purpose?: string };
  principal?: number;
}

/** Keep the same loan identifier visible from selection through IPS confirmation. */
export function PaymentLoanLabel({ loan, principal }: PaymentLoanLabelProps) {
  return (
    <span className="block min-w-0 text-left text-sm [overflow-wrap:anywhere]">
      <span className="block font-semibold">
        Loan {loan.loanNumber || loan.id}
        {principal !== undefined && <span className="font-normal"> · {formatNAD(principal)}</span>}
      </span>
      {loan.purpose && <span className="block text-sm">{loan.purpose}</span>}
    </span>
  );
}
