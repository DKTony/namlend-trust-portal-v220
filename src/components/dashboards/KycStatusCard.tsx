import { Progress } from '@/components/ui/progress';
import { ThemedBadge } from '@/components/ui/ThemedBadge';
import { ThemedButton } from '@/components/ui/ThemedButton';
import { ThemedCard } from '@/components/ui/ThemedCard';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useKYCEligibility } from '@/hooks/useKYCEligibility';
import { cn } from '@/lib/utils';
import { CheckCircle, FileText, Shield } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

/** Whether the borrower's identity checks are done, and what is still needed. */
export function KycStatusCard() {
  const { t } = useTranslation('dashboard');
  const navigate = useNavigate();
  const { hasFeature } = useEntitlements();
  const { eligibility, isEligible, verificationProgress, loading } = useKYCEligibility();

  return (
    <>
      {/* KYC Verification Status Card */}
      {!loading && !isEligible && (
        <ThemedCard className="border-yellow-500/20 bg-gradient-to-r from-yellow-500/5 to-transparent">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-yellow-500/10 flex items-center justify-center">
                <Shield className="h-6 w-6 text-yellow-500" />
              </div>
              <div>
                <h3 className={cn('font-bold', 'font-sans text-foreground')}>
                  {t('kyc.completeVerification')}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {eligibility
                    ? t('kyc.docsVerified', {
                        verified: eligibility.verified_docs,
                        required: eligibility.required_docs,
                      })
                    : t('kyc.uploadDocuments')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 w-full md:w-auto">
              {eligibility && (
                <div className="flex-1 md:w-32">
                  <Progress
                    value={verificationProgress}
                    aria-label={t('kyc.progressLabel')}
                    className="h-2 bg-muted"
                  />
                  <p className="text-xs text-muted-foreground mt-1 text-center">
                    {verificationProgress}%
                  </p>
                </div>
              )}
              {hasFeature('clientDocuments') && (
                <ThemedButton
                  onClick={() => navigate('/kyc')}
                  variant="secondary"
                  className="whitespace-nowrap"
                >
                  <FileText className="h-4 w-4 mr-2" />
                  {t('kyc.uploadButton')}
                </ThemedButton>
              )}
            </div>
          </div>
        </ThemedCard>
      )}

      {/* KYC Verified Success Badge */}
      {!loading && isEligible && (
        <ThemedCard className="border-green-500/20 bg-gradient-to-r from-green-500/5 to-transparent">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="h-10 w-10 rounded-xl bg-green-500/10 flex items-center justify-center">
                <CheckCircle className="h-5 w-5 text-green-500" />
              </div>
              <div>
                <h3 className={cn('font-medium', 'font-sans text-foreground')}>
                  {t('kyc.verificationComplete')}
                </h3>
                <p className="text-sm text-muted-foreground">{t('kyc.creditReview')}</p>
              </div>
            </div>
            <ThemedBadge className="bg-green-500/10 text-green-500 border-green-500/20">
              {t('kyc.verified')}
            </ThemedBadge>
          </div>
        </ThemedCard>
      )}
    </>
  );
}
