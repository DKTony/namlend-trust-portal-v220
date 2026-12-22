/**
 * Banking Section Component
 * Consolidated view of user's accounts, payment methods, and IPP onboarding.
 * Orchestrates sub-components and the useIPPOnboarding hook.
 */

import { IPPActionDialog } from '@/components/banking/IPPActionDialog';
import { IPPEnrollmentSteps } from '@/components/banking/IPPEnrollmentSteps';
import { IPPOnboardingCard } from '@/components/banking/IPPOnboardingCard';
import { LinkedAccountsTab } from '@/components/banking/LinkedAccountsTab';
import { PaymentMethodsTab } from '@/components/banking/PaymentMethodsTab';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useIPPOnboarding } from '@/hooks/useIPPOnboarding';
import { cn } from '@/lib/utils';
import { Building2, CreditCard, Loader2, RefreshCw, Zap } from 'lucide-react';
import { useState } from 'react';

export function BankingSection() {
  const [reloadingBanks, setReloadingBanks] = useState(false);
  const {
    // State
    loading,
    onboardingData,
    sovProviders,
    availableAccounts,
    selectedAccount,
    availableVerificationMethods,
    activeTab,
    setActiveTab,

    // Action dialog state
    showActionDialog,
    setShowActionDialog,
    currentAction,
    actionLoading,

    // Form inputs
    selectedProvider,
    setSelectedProvider,
    selectedAccountRef,
    setSelectedAccountRef,
    verificationMethod,
    setVerificationMethod,
    mobileNumber,
    setMobileNumber,
    otpCode,
    setOtpCode,
    ipsPin,
    setIpsPin,
    ipsPinConfirm,
    setIpsPinConfirm,
    vpaUsername,
    setVpaUsername,

    // Computed
    currentStep,
    progress,
    isReady,

    // Actions
    fetchOnboardingStatus,
    handleStartAction,
    handleSubmitAction,
  } = useIPPOnboarding();

  const canReloadBanks = onboardingData?.state === 'DEVICE_BOUND' && sovProviders.length === 0;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12" role="status">
        <Loader2 className="h-8 w-8 motion-safe:animate-spin text-primary" aria-hidden />
        <span className="sr-only">Loading banking</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Banking & Payments</h2>
          <p className="text-muted-foreground">Manage your accounts and payment methods</p>
        </div>
        {/* Everything here updates live; the one manual step is asking again for the bank list. */}
        {canReloadBanks && (
          <Button
            variant="outline"
            size="sm"
            disabled={reloadingBanks}
            onClick={async () => {
              setReloadingBanks(true);
              try {
                await fetchOnboardingStatus();
              } finally {
                setReloadingBanks(false);
              }
            }}
          >
            <RefreshCw
              className={cn('mr-2 h-4 w-4', reloadingBanks && 'motion-safe:animate-spin')}
              aria-hidden
            />
            {reloadingBanks ? 'Reloading bank list…' : 'Reload bank list'}
          </Button>
        )}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid h-auto w-full grid-cols-3">
          <TabsTrigger value="ipp" className="min-h-11 gap-2 whitespace-normal px-1 md:px-3">
            <Zap className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden />
            IPP Instant Pay
          </TabsTrigger>
          <TabsTrigger value="accounts" className="min-h-11 gap-2 whitespace-normal px-1 md:px-3">
            <Building2 className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden />
            Accounts
          </TabsTrigger>
          <TabsTrigger value="methods" className="min-h-11 gap-2 whitespace-normal px-1 md:px-3">
            <CreditCard className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden />
            Payment Methods
          </TabsTrigger>
        </TabsList>

        {/* IPP Instant Payment Tab */}
        <TabsContent value="ipp" className="space-y-6">
          <IPPOnboardingCard
            onboardingData={onboardingData}
            currentStep={currentStep}
            progress={progress}
            isReady={isReady}
            actionLoading={actionLoading}
            onStartAction={handleStartAction}
          />
          <IPPEnrollmentSteps onboardingData={onboardingData} onStartAction={handleStartAction} />
        </TabsContent>

        {/* Accounts Tab */}
        <TabsContent value="accounts" className="space-y-6">
          <LinkedAccountsTab onboardingData={onboardingData} />
        </TabsContent>

        {/* Payment Methods Tab */}
        <TabsContent value="methods" className="space-y-6">
          <PaymentMethodsTab isReady={isReady} />
        </TabsContent>
      </Tabs>

      {/* Action Dialog */}
      <IPPActionDialog
        open={showActionDialog}
        onOpenChange={setShowActionDialog}
        currentAction={currentAction}
        currentStep={currentStep}
        actionLoading={actionLoading}
        onSubmit={handleSubmitAction}
        mobileNumber={mobileNumber}
        onMobileNumberChange={setMobileNumber}
        selectedProvider={selectedProvider}
        onSelectedProviderChange={setSelectedProvider}
        sovProviders={sovProviders}
        selectedAccountRef={selectedAccountRef}
        onSelectedAccountRefChange={setSelectedAccountRef}
        availableAccounts={availableAccounts}
        selectedAccount={selectedAccount}
        verificationMethod={verificationMethod}
        onVerificationMethodChange={setVerificationMethod}
        availableVerificationMethods={availableVerificationMethods}
        onboardingData={onboardingData}
        otpCode={otpCode}
        onOtpCodeChange={setOtpCode}
        ipsPin={ipsPin}
        onIpsPinChange={setIpsPin}
        ipsPinConfirm={ipsPinConfirm}
        onIpsPinConfirmChange={setIpsPinConfirm}
        vpaUsername={vpaUsername}
        onVpaUsernameChange={setVpaUsername}
      />
    </div>
  );
}

export default BankingSection;
