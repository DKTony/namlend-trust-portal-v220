import { recordedPaymentMethod } from '@/lib/paymentMethods';
/**
 * Self-Service Portal Component
 * Allows clients to manage their loans and request services
 */

import { Badge } from '@/components/ui/badge';
import { CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ThemedButton } from '@/components/ui/ThemedButton';
import { ThemedCard } from '@/components/ui/ThemedCard';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/integrations/convex/api';
import { formatNAD } from '@/utils/currency';
import { useMutation, useQuery as useConvexQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import type { Id } from '@/integrations/convex/api';
import {
  AlertCircle,
  Calendar,
  CheckCircle,
  Clock,
  Download,
  FileText,
  HelpCircle,
  Loader2,
  Receipt,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
// Inline type (previously from collectionsService)
interface RescheduleRequest {
  id: string;
  user_id: string;
  loan_id: string;
  original_due_date: string;
  requested_date: string;
  reason: string;
  status: string;
  created_at: string;
  admin_notes?: string;
}

interface Loan {
  id: string;
  number: string;
  amount: number;
  term_months: number;
  interest_rate: number;
  monthly_payment?: number;
  total_repayment?: number;
  purpose: string;
  status: string;
  created_at: string;
  disbursed_at?: string;
}

type Payment = FunctionReturnType<typeof api.payments.getMyPayments>[number];
const ACTIVITY_LIMIT = 50;
const activityScope = `The download shows entries for the selected loan from the latest ${ACTIVITY_LIMIT} payment records across your loans.`;

const paymentLabels: Record<Payment['status'], string> = {
  pending: 'Pending instruction',
  processing: 'Processing',
  failed: 'Failed attempt',
  reversed: 'Reversed',
  refunded: 'Refunded',
  completed: 'Completed',
};

function canDownloadReceipt(payment: Payment) {
  return payment.status === 'completed';
}

function paymentReference(payment: Payment) {
  return payment.referenceNumber || payment._id;
}

function paymentMethod(payment: Payment) {
  const method = payment.method || payment.paymentMethod;
  return recordedPaymentMethod(method)?.label ?? (method || 'Unknown method').replace(/_/g, ' ');
}

function recordedAt(payment: Payment) {
  // The payment date can be the original instruction date, even after completion.
  return new Date(payment.paymentDate ?? payment.paidAt ?? payment.createdAt);
}

function downloadText(filename: string, contents: string) {
  const url = URL.createObjectURL(new Blob([contents.trim()], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function SelfServicePortal() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('activity');

  // Reschedule dialog state
  const [showRescheduleDialog, setShowRescheduleDialog] = useState(false);
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null);
  const [originalDueDate, setOriginalDueDate] = useState('');
  const [requestedDate, setRequestedDate] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Convex reactive queries
  const rawLoans = useConvexQuery(api.loans.getMyLoans, {});
  const payments = useConvexQuery(api.payments.getMyPayments, { limit: ACTIVITY_LIMIT });
  const rawRescheduleRequests = useConvexQuery(api.collections.getMyRescheduleRequests, {});
  const requestRescheduleMutation = useMutation(api.collections.requestReschedule);

  const rescheduleRequests: RescheduleRequest[] = useMemo(
    () =>
      (rawRescheduleRequests ?? []).map((r) => ({
        id: String(r._id),
        user_id: String(r.userId),
        loan_id: String(r.loanId),
        original_due_date: r.originalDueDate,
        requested_date: r.requestedDate,
        reason: r.reason,
        status: r.status,
        created_at: new Date(r.createdAt).toISOString(),
        admin_notes: r.adminNotes,
      })),
    [rawRescheduleRequests]
  );

  const loading = rawLoans === undefined;

  const loans: Loan[] = useMemo(() => {
    if (!rawLoans) return [];
    return rawLoans.map((l) => ({
      id: String(l._id),
      number: l.loanNumber || l._id,
      amount: l.principal ?? l.amount ?? 0,
      term_months: l.termMonths ?? 0,
      interest_rate: l.interestRate ?? 0,
      monthly_payment: l.monthlyPayment,
      total_repayment: l.totalRepayment,
      purpose: l.purpose ?? '',
      status: l.status ?? 'pending',
      created_at: l.createdAt ? new Date(l.createdAt).toISOString() : '',
      disbursed_at: l.disbursedAt ? new Date(l.disbursedAt).toISOString() : undefined,
    }));
  }, [rawLoans]);

  const downloadActivity = (loan: Loan) => {
    if (!payments) return;
    const loanPayments = payments.filter((p) => p.loanId === loan.id);
    const activity = `
=====================================
RECENT LOAN ACTIVITY
=====================================

Personal reference only. ${activityScope}
For a complete statement, contact your lender using the details in your loan agreement.

Account Holder: ${user?.email || 'Unavailable'}
Downloaded: ${new Date().toLocaleDateString('en-ZA')}

LOAN DETAILS
-------------------------------------
Loan: ${loan.number}
Original Amount: ${formatNAD(loan.amount)}
Interest Rate: ${loan.interest_rate}% APR
Term: ${loan.term_months} months
Monthly Payment: ${loan.monthly_payment == null ? 'Unavailable' : formatNAD(loan.monthly_payment)}
Scheduled Repayment: ${loan.total_repayment == null ? 'Unavailable' : formatNAD(loan.total_repayment)}
Status: ${loan.status.toUpperCase()}
Disbursed: ${loan.disbursed_at ? new Date(loan.disbursed_at).toLocaleDateString('en-ZA') : 'N/A'}

RECENT PAYMENT ACTIVITY
-------------------------------------
${
  loanPayments.length > 0
    ? loanPayments
        .map(
          (p) =>
            `${recordedAt(p).toLocaleDateString('en-ZA')} - ${paymentLabels[p.status]} - ${formatNAD(p.amount)} - ${paymentMethod(p)} - Ref: ${paymentReference(p)}`
        )
        .join('\n')
    : 'No entries for this loan in the recent records.'
}
    `;
    downloadText(
      `Loan_Activity_${loan.number}_${new Date().toISOString().split('T')[0]}.txt`,
      activity
    );
    toast({ title: 'Loan activity download started' });
  };

  const generateReceipt = (payment: Payment) => {
    if (!canDownloadReceipt(payment)) return;
    const loan = loans.find((l) => l.id === payment.loanId);
    const date = recordedAt(payment);

    const receipt = `
=====================================
PAYMENT RECEIPT
=====================================

Recorded: ${date.toLocaleString('en-ZA')}

PAYMENT DETAILS
-------------------------------------
Amount: ${formatNAD(payment.amount)}
Included fees: ${payment.feesPaid == null ? 'Unavailable' : formatNAD(payment.feesPaid)}
Payment Method: ${paymentMethod(payment).toUpperCase()}
Status: ${payment.status.toUpperCase()}
Reference: ${paymentReference(payment)}

LOAN INFORMATION
-------------------------------------
Loan: ${loan?.number ?? payment.loanId}
Original Amount: ${loan ? formatNAD(loan.amount) : 'N/A'}

=====================================
Thank you for your payment!
For queries, contact your lender using the details in your loan agreement.
=====================================
    `;
    downloadText(
      `Payment_Receipt_${paymentReference(payment)}_${date.toISOString().split('T')[0]}.txt`,
      receipt
    );
    toast({ title: 'Receipt download started' });
  };

  const handleRescheduleSubmit = async () => {
    if (!selectedLoan || !originalDueDate || !requestedDate || !rescheduleReason) {
      toast({
        title: 'Missing Information',
        description: 'Please fill in all required fields.',
        variant: 'destructive',
      });
      return;
    }

    setSubmitting(true);
    try {
      await requestRescheduleMutation({
        loanId: selectedLoan.id as Id<'loans'>,
        originalDueDate,
        requestedDate,
        reason: rescheduleReason,
      });
      toast({
        title: 'Request Submitted',
        description: 'Your reschedule request has been submitted for review.',
      });
      setShowRescheduleDialog(false);
      resetRescheduleForm();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to submit request';
      toast({
        title: 'Error',
        description: message,
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const resetRescheduleForm = () => {
    setSelectedLoan(null);
    setOriginalDueDate('');
    setRequestedDate('');
    setRescheduleReason('');
  };

  const getStatusBadge = (status: string) => {
    switch (status.toLowerCase()) {
      case 'approved':
        return (
          <Badge className="bg-green-100  text-green-700  hover:bg-green-100/80 ">
            <CheckCircle className="h-3 w-3 mr-1" />
            Approved
          </Badge>
        );
      case 'rejected':
        return (
          <Badge variant="destructive">
            <XCircle className="h-3 w-3 mr-1" />
            Rejected
          </Badge>
        );
      case 'pending':
        return (
          <Badge variant="secondary">
            <Clock className="h-3 w-3 mr-1" />
            Pending
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  if (loading) {
    return (
      <div role="status" className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 motion-safe:animate-spin text-muted-foreground" aria-hidden />
        <span className="sr-only">Loading…</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Self-Service Portal</h2>
          <p className="text-muted-foreground">
            Review recent activity, download receipts and manage requests.
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3 sm:w-fit">
          <TabsTrigger value="activity">
            <FileText className="mr-2 hidden h-4 w-4 sm:block" aria-hidden />
            Activity
          </TabsTrigger>
          <TabsTrigger value="receipts">
            <Receipt className="mr-2 hidden h-4 w-4 sm:block" aria-hidden />
            Receipts
          </TabsTrigger>
          <TabsTrigger value="requests">
            <Calendar className="mr-2 hidden h-4 w-4 sm:block" aria-hidden />
            Requests
          </TabsTrigger>
        </TabsList>

        <TabsContent value="activity" className="space-y-4">
          <ThemedCard className="p-0" hoverEffect={false}>
            <CardHeader>
              <CardTitle>Recent loan activity</CardTitle>
              <CardDescription>
                {activityScope} Contact support for an official statement.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loans.length === 0 ? (
                <div className="text-center py-8">
                  <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="font-medium mb-2">No Loans Found</h3>
                  <p className="text-sm text-muted-foreground">
                    Your loan activity will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {loans.map((loan) => (
                    <div
                      key={loan.id}
                      className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-medium tabular-nums text-foreground">
                            {formatNAD(loan.amount)}
                          </h4>
                          <Badge variant={loan.status === 'active' ? 'default' : 'secondary'}>
                            {loan.status}
                          </Badge>
                        </div>
                        <p className="text-sm">Loan {loan.number}</p>
                        <p className="text-sm text-muted-foreground">
                          {loan.purpose} • {loan.term_months} months • {loan.interest_rate}% APR
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Created: {new Date(loan.created_at).toLocaleDateString('en-ZA')}
                        </p>
                      </div>
                      <ThemedButton
                        variant="outline"
                        size="sm"
                        className="shrink-0"
                        aria-label={`Download activity for loan ${loan.number}`}
                        disabled={payments === undefined}
                        onClick={() => downloadActivity(loan)}
                      >
                        <Download className="h-4 w-4 mr-2" aria-hidden />
                        Download activity
                      </ThemedButton>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </ThemedCard>
        </TabsContent>

        {/* Receipts Tab */}
        <TabsContent value="receipts" className="space-y-4">
          <ThemedCard className="p-0" hoverEffect={false}>
            <CardHeader>
              <CardTitle>Payment Receipts</CardTitle>
              <CardDescription>
                Receipts are available for completed payments only. Showing up to {ACTIVITY_LIMIT}{' '}
                recent records across your loans.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {payments === undefined ? (
                <p role="status" className="text-sm text-muted-foreground">
                  Loading payment records…
                </p>
              ) : payments.length === 0 ? (
                <div className="text-center py-8">
                  <Receipt className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="font-medium mb-2">No Payments Found</h3>
                  <p className="text-sm text-muted-foreground">
                    Your payment receipts will appear here
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {payments.map((payment) => (
                    <div
                      key={payment._id}
                      className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-medium tabular-nums">{formatNAD(payment.amount)}</h4>
                          <Badge variant={canDownloadReceipt(payment) ? 'default' : 'secondary'}>
                            {paymentLabels[payment.status]}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {paymentMethod(payment)} • Ref: {paymentReference(payment)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Recorded {recordedAt(payment).toLocaleString('en-ZA')}
                        </p>
                      </div>
                      {canDownloadReceipt(payment) && (
                        <ThemedButton
                          variant="outline"
                          size="sm"
                          className="shrink-0"
                          aria-label={`Receipt for ${paymentReference(payment)}`}
                          onClick={() => generateReceipt(payment)}
                        >
                          <Download className="h-4 w-4 mr-2" aria-hidden />
                          Receipt
                        </ThemedButton>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </ThemedCard>
        </TabsContent>

        {/* Requests Tab */}
        <TabsContent value="requests" className="space-y-4">
          <ThemedCard className="p-0">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Service Requests</CardTitle>
                  <CardDescription>
                    Request payment reschedules and view request status
                  </CardDescription>
                </div>
                <ThemedButton
                  onClick={() => setShowRescheduleDialog(true)}
                  disabled={
                    loans.filter((l) => l.status === 'active' || l.status === 'disbursed')
                      .length === 0
                  }
                >
                  <Calendar className="h-4 w-4 mr-2" />
                  Request Reschedule
                </ThemedButton>
              </div>
            </CardHeader>
            <CardContent>
              {rescheduleRequests.length === 0 ? (
                <div className="text-center py-8">
                  <HelpCircle className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="font-medium mb-2">No Requests</h3>
                  <p className="text-sm text-muted-foreground">
                    Your service requests will appear here
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {rescheduleRequests.map((request) => (
                    <div key={request.id} className="p-4 border rounded-lg">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <h4 className="font-medium">Payment Reschedule Request</h4>
                          <p className="text-sm text-muted-foreground">
                            From {new Date(request.original_due_date).toLocaleDateString('en-ZA')}{' '}
                            to {new Date(request.requested_date).toLocaleDateString('en-ZA')}
                          </p>
                        </div>
                        {getStatusBadge(request.status)}
                      </div>
                      <p className="text-sm mb-2">{request.reason}</p>
                      {request.admin_notes && (
                        <div className="p-2 bg-muted rounded text-sm">
                          <strong>Admin Response:</strong> {request.admin_notes}
                        </div>
                      )}
                      <p className="text-xs text-muted-foreground mt-2">
                        Submitted: {new Date(request.created_at).toLocaleDateString('en-ZA')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </ThemedCard>

          {/* Help Card */}
          <ThemedCard className="p-0">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5" />
                Need Help?
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 text-sm">
                <p>
                  <strong>Payment Issues:</strong> If you're experiencing difficulties making a
                  payment, contact us immediately to discuss options.
                </p>
                <p>
                  <strong>Reschedule Requests:</strong> Submit your request at least 3 days before
                  the original due date. Requests are typically processed within 24-48 hours.
                </p>
                <p>Use the contact details in your loan agreement to reach your lender.</p>
              </div>
            </CardContent>
          </ThemedCard>
        </TabsContent>
      </Tabs>

      {/* Reschedule Request Dialog */}
      <Dialog open={showRescheduleDialog} onOpenChange={setShowRescheduleDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request Payment Reschedule</DialogTitle>
            <DialogDescription>
              Submit a request to change your payment due date. Requests are reviewed within 24-48
              hours.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Select Loan</Label>
              <Select
                value={selectedLoan?.id || ''}
                onValueChange={(value) =>
                  setSelectedLoan(loans.find((l) => l.id === value) || null)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a loan..." />
                </SelectTrigger>
                <SelectContent>
                  {loans
                    .filter((l) => l.status === 'active' || l.status === 'disbursed')
                    .map((loan) => (
                      <SelectItem key={loan.id} value={loan.id}>
                        {formatNAD(loan.amount)} - {loan.purpose}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Original Due Date</Label>
              <Input
                type="date"
                value={originalDueDate}
                onChange={(e) => setOriginalDueDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Requested New Date</Label>
              <Input
                type="date"
                value={requestedDate}
                onChange={(e) => setRequestedDate(e.target.value)}
                min={new Date().toISOString().split('T')[0]}
              />
            </div>

            <div className="space-y-2">
              <Label>Reason for Request</Label>
              <Textarea
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
                placeholder="Please explain why you need to reschedule this payment..."
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <ThemedButton variant="outline" onClick={() => setShowRescheduleDialog(false)}>
              Cancel
            </ThemedButton>
            <ThemedButton
              onClick={handleRescheduleSubmit}
              disabled={
                submitting ||
                !selectedLoan ||
                !originalDueDate ||
                !requestedDate ||
                !rescheduleReason
              }
            >
              {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Submit Request
            </ThemedButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default SelfServicePortal;
