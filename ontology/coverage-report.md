# Ontology coverage report

Commit: `49017a92811107c3b9411784ff9247a8a1341d02`

## Assurance summary

| Measure                                                              | Result |
| -------------------------------------------------------------------- | -----: |
| Required behavior/invariant mappings with named E0 test declarations |  18/18 |
| Effective Convex tables                                              |     99 |
| Application tables                                                   |     92 |
| Convex Auth tables                                                   |      7 |
| Indexes                                                              |    213 |
| Features / seeded plans                                              | 32 / 4 |
| Registered gaps                                                      |    151 |
| Resolved conflicts                                                   |     11 |

## Required behavior and invariants

These mappings are E0 evidence that an executable test is declared. Named passing results become E1 only in the current-SHA CI evidence artifact.

| Proof target             | Matching named E0 test declarations | Status  | Evidence                                                                              |
| ------------------------ | ----------------------------------: | ------- | ------------------------------------------------------------------------------------- |
| `approve`                |                                   2 | CURRENT | `evidence:0a11f87aa2d92c60`, `evidence:a495c6d23c1382f0`                              |
| `APR_MAX_32`             |                                   2 | CURRENT | `evidence:423dc72c9fd0280c`, `evidence:b921c5823d6f2736`                              |
| `collect`                |                                   2 | CURRENT | `evidence:0667d01d28563347`, `evidence:a19fbf048b494c46`                              |
| `disburse`               |                                   2 | CURRENT | `evidence:395c108134375e4b`, `evidence:83f4c731f5615412`                              |
| `FLAGS_DEFAULT_OFF`      |                                   1 | CURRENT | `evidence:c338a7933e64e01b`                                                           |
| `KYC`                    |                                   2 | CURRENT | `evidence:56a714a30b66a7fd`, `evidence:d8f2caadf3e59afc`                              |
| `KYC_REQUIRED`           |                                   2 | CURRENT | `evidence:1072115cfe41bb08`, `evidence:d8f2caadf3e59afc`                              |
| `LEDGER_COMPLETION_ONLY` |                                   1 | CURRENT | `evidence:69667d74e8a138b1`                                                           |
| `LEDGER_IDEMPOTENT`      |                                   1 | CURRENT | `evidence:23a187f367fa09a2`                                                           |
| `LEDGER_REVERSAL`        |                                   1 | CURRENT | `evidence:ca7b8c4263b25a5f`                                                           |
| `notify`                 |                                   2 | CURRENT | `evidence:2e14182e2e1d6af2`, `evidence:765880ada4d7c78c`                              |
| `onboard`                |                                   2 | CURRENT | `evidence:ba688fb405cbad5e`, `evidence:c906809aae66be88`                              |
| `originate`              |                                   1 | CURRENT | `evidence:e3131c551ae2e6e1`                                                           |
| `reconcile`              |                                   2 | CURRENT | `evidence:98aff7c23bdc4674`, `evidence:ee7a20dcc9d109d6`                              |
| `repay`                  |                                   2 | CURRENT | `evidence:22d0c477cfe3cf09`, `evidence:69667d74e8a138b1`                              |
| `ROLE_LANDING`           |                                   2 | CURRENT | `evidence:72c058821e4ab65d`, `evidence:8f614d9bbe561aad`                              |
| `settle`                 |                                   2 | CURRENT | `evidence:07d1e26bca716e2e`, `evidence:98aff7c23bdc4674`                              |
| `TENANT_ISOLATION`       |                                   3 | CURRENT | `evidence:0681888cfc099802`, `evidence:a19fbf048b494c46`, `evidence:e955c1b2c45ee74b` |

## Table connectivity

| Table                                 | Readers | Writers | Status / exception                                                |
| ------------------------------------- | ------: | ------: | ----------------------------------------------------------------- |
| `table:profiles`                      |       2 |       4 | connected                                                         |
| `table:userRoles`                     |       3 |       7 | connected                                                         |
| `table:kycDocuments`                  |       2 |       3 | connected                                                         |
| `table:documentAccessGrants`          |       0 |       4 | GAP-4D9749FB3614                                                  |
| `table:loans`                         |      40 |       9 | connected                                                         |
| `table:loanDocuments`                 |       2 |       2 | connected                                                         |
| `table:agreementTemplates`            |       2 |       3 | connected                                                         |
| `table:agreementSettings`             |       0 |       1 | GAP-14040B895A59                                                  |
| `table:loanAgreements`                |      12 |      11 | connected                                                         |
| `table:loanApprovals`                 |       1 |       3 | connected                                                         |
| `table:disbursements`                 |      10 |       7 | connected                                                         |
| `table:paymentTransactions`           |       9 |       7 | connected                                                         |
| `table:paymentSchedules`              |       1 |       7 | connected                                                         |
| `table:rescheduleRequests`            |       2 |       2 | connected                                                         |
| `table:communications`                |       2 |       2 | connected                                                         |
| `table:supportTickets`                |       3 |       4 | connected                                                         |
| `table:paymentAllocations`            |       0 |       4 | GAP-7D0721F9D61D                                                  |
| `table:approvalRequests`              |       5 |       5 | connected                                                         |
| `table:approvalHistory`               |       0 |       4 | GAP-24582697D5BF                                                  |
| `table:workflowDefinitions`           |       2 |       2 | connected                                                         |
| `table:workflowInstances`             |       0 |       0 | GAP-AA1015CAC102                                                  |
| `table:notifications`                 |       1 |       7 | connected                                                         |
| `table:notificationTemplates`         |       1 |       0 | GAP-63620DA82BF7                                                  |
| `table:notificationQueue`             |       1 |       2 | connected                                                         |
| `table:notificationPreferences`       |       0 |       1 | GAP-512E383B3BA8                                                  |
| `table:communicationLogs`             |       0 |       0 | GAP-4DE4D174E8E0                                                  |
| `table:ipsTransactions`               |       8 |       6 | connected                                                         |
| `table:vpaRegistry`                   |       0 |       1 | GAP-5513CC12071A                                                  |
| `table:ipsApiLogs`                    |       0 |       1 | GAP-2E899E24A27D                                                  |
| `table:ipsAlerts`                     |       0 |       6 | GAP-E8EA4EBF9E5B                                                  |
| `table:ippRiskEvents`                 |       1 |       3 | connected                                                         |
| `table:ippHandleListings`             |       1 |       4 | connected                                                         |
| `table:ipsOnboardingApplications`     |      16 |      17 | connected                                                         |
| `table:ipsDeviceBindings`             |       0 |       1 | GAP-73D98AC3584D                                                  |
| `table:ipsAliasDirectory`             |       4 |       7 | connected                                                         |
| `table:settlementParticipants`        |       2 |       2 | connected                                                         |
| `table:settlementWindows`             |       1 |       0 | GAP-509E5E4A37C1                                                  |
| `table:settlementHolidays`            |       1 |       0 | GAP-1964130F3CFA                                                  |
| `table:settlementFeeRules`            |       1 |       0 | GAP-E78676534A3D                                                  |
| `table:settlementRuns`                |       6 |       5 | connected                                                         |
| `table:settlementObligations`         |       1 |       1 | connected                                                         |
| `table:settlementExposures`           |       0 |       1 | GAP-1B00EC98F59D                                                  |
| `table:settlementNetInstructions`     |       1 |       1 | connected                                                         |
| `table:settlementPacs009Batches`      |       2 |       1 | connected                                                         |
| `table:settlementReports`             |       1 |       2 | connected                                                         |
| `table:settlementAdjustments`         |       4 |       4 | connected                                                         |
| `table:settlementTimeoutTransactions` |       3 |       2 | connected                                                         |
| `table:settlementAcknowledgements`    |       2 |       3 | connected                                                         |
| `table:ippDisputeCases`               |       1 |       2 | connected                                                         |
| `table:ippTransactionReceipts`        |       1 |       1 | connected                                                         |
| `table:tigerBeetleOutbox`             |       3 |      14 | connected                                                         |
| `table:tigerBeetleAccounts`           |       0 |       1 | GAP-1592DE439864                                                  |
| `table:tigerBeetleTransfers`          |       0 |       2 | GAP-14A7F45E9A75                                                  |
| `table:tigerBeetleReconciliation`     |       0 |       1 | GAP-0153FC69A0F7                                                  |
| `table:loanProcessingFailures`        |       0 |       2 | GAP-11FA22723A0F                                                  |
| `table:auditLogs`                     |       0 |     160 | GAP-27E9E39237FD                                                  |
| `table:viewLogs`                      |       1 |       1 | connected                                                         |
| `table:stateTransitions`              |       1 |       1 | connected                                                         |
| `table:complianceReports`             |       0 |       1 | GAP-0EEB6CAF8B87                                                  |
| `table:ippComplianceEvidence`         |       0 |       7 | GAP-F565DE673FC4                                                  |
| `table:reconciliationRuns`            |       1 |       1 | connected                                                         |
| `table:bankTransactions`              |       3 |       4 | connected                                                         |
| `table:collectionsInteractions`       |       1 |       1 | connected                                                         |
| `table:overdueReminders`              |       1 |       1 | connected                                                         |
| `table:promiseToPay`                  |       3 |       2 | connected                                                         |
| `table:sequenceCounters`              |       0 |       8 | GAP-CA6D193417AB                                                  |
| `table:systemConfiguration`           |       2 |       3 | connected                                                         |
| `table:eventJournal`                  |       1 |     167 | connected                                                         |
| `table:snapshots`                     |       0 |       1 | GAP-039C753A8E3B                                                  |
| `table:relationships`                 |       1 |      29 | connected                                                         |
| `table:mandates`                      |      11 |       8 | connected                                                         |
| `table:mandateExecutions`             |       2 |       3 | connected                                                         |
| `table:consentRecords`                |       1 |       3 | connected                                                         |
| `table:institutions`                  |      43 |       6 | connected                                                         |
| `table:institutionDocuments`          |       1 |       1 | connected                                                         |
| `table:institutionConfig`             |       0 |       4 | GAP-D1CF003240B8                                                  |
| `table:platformAdmins`                |       3 |       3 | connected                                                         |
| `table:plans`                         |       4 |       2 | connected                                                         |
| `table:tenantSubscriptions`           |       0 |       3 | GAP-E4BAF2AD052C                                                  |
| `table:tenantEntitlements`            |       3 |       1 | connected                                                         |
| `table:featuresCatalog`               |       2 |       2 | connected                                                         |
| `table:platformGuardrails`            |       0 |       1 | GAP-F87A7F4D9DAF                                                  |
| `table:supportAccessAudit`            |       3 |       3 | connected                                                         |
| `table:paymentRails`                  |       4 |       4 | connected                                                         |
| `table:productDefinitions`            |       6 |       4 | connected                                                         |
| `table:productVersions`               |       1 |       2 | connected                                                         |
| `table:accounts`                      |       5 |       5 | connected                                                         |
| `table:portfolioMetrics`              |       0 |      11 | GAP-7320B29C86FA                                                  |
| `table:businessRules`                 |       1 |       5 | connected                                                         |
| `table:budgetEntries`                 |       0 |       2 | GAP-ED6C6DBA601B                                                  |
| `table:savingsGoals`                  |       1 |       2 | connected                                                         |
| `table:budgetLimits`                  |       0 |       1 | GAP-FA5356EE9894                                                  |
| `table:users`                         |       3 |       2 | Reads and writes are mediated by the @convex-dev/auth dependency. |
| `table:authSessions`                  |       0 |       0 | Reads and writes are mediated by the @convex-dev/auth dependency. |
| `table:authAccounts`                  |       0 |       2 | Reads and writes are mediated by the @convex-dev/auth dependency. |
| `table:authRefreshTokens`             |       0 |       0 | Reads and writes are mediated by the @convex-dev/auth dependency. |
| `table:authVerificationCodes`         |       0 |       0 | Reads and writes are mediated by the @convex-dev/auth dependency. |
| `table:authVerifiers`                 |       0 |       0 | Reads and writes are mediated by the @convex-dev/auth dependency. |
| `table:authRateLimits`                |       0 |       0 | Reads and writes are mediated by the @convex-dev/auth dependency. |
