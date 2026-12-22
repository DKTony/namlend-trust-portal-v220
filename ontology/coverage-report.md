# Ontology coverage report

Commit: `f7e2b16ea1c6e56608a95fe20142333558752068`

## Assurance summary

| Measure                                                              | Result |
| -------------------------------------------------------------------- | -----: |
| Required behavior/invariant mappings with named E0 test declarations |  18/18 |
| Effective Convex tables                                              |     99 |
| Application tables                                                   |     92 |
| Convex Auth tables                                                   |      7 |
| Indexes                                                              |    213 |
| Features / seeded plans                                              | 32 / 4 |
| Registered gaps                                                      |    146 |
| Resolved conflicts                                                   |     12 |

## Required behavior and invariants

These mappings are E0 evidence that an executable test is declared. Named passing results become E1 only in the current-SHA CI evidence artifact.

| Proof target             | Matching named E0 test declarations | Status  | Evidence                                                                              |
| ------------------------ | ----------------------------------: | ------- | ------------------------------------------------------------------------------------- |
| `approve`                |                                   2 | CURRENT | `evidence:025dabbb4b592591`, `evidence:86b23eb85ba66b80`                              |
| `APR_MAX_32`             |                                   2 | CURRENT | `evidence:cbce359a1785a514`, `evidence:d6c56b4db0e7c8d6`                              |
| `collect`                |                                   2 | CURRENT | `evidence:a4f4f8b244e903b6`, `evidence:f662acccefc77946`                              |
| `disburse`               |                                   2 | CURRENT | `evidence:0df48f8bcaa706c4`, `evidence:33aad037147cd5f2`                              |
| `FLAGS_DEFAULT_OFF`      |                                   1 | CURRENT | `evidence:bf1f8dcd3202acb0`                                                           |
| `KYC`                    |                                   2 | CURRENT | `evidence:994736d873f3ba90`, `evidence:e55691a5336699f5`                              |
| `KYC_REQUIRED`           |                                   2 | CURRENT | `evidence:994736d873f3ba90`, `evidence:bd1e5692c9737dc2`                              |
| `LEDGER_COMPLETION_ONLY` |                                   1 | CURRENT | `evidence:7bc766f2482e270d`                                                           |
| `LEDGER_IDEMPOTENT`      |                                   1 | CURRENT | `evidence:7869c7411fecc7ca`                                                           |
| `LEDGER_REVERSAL`        |                                   1 | CURRENT | `evidence:9cddc1137066924c`                                                           |
| `notify`                 |                                   2 | CURRENT | `evidence:5df7b3e5ac79d177`, `evidence:a1c4b34ff9b0b79c`                              |
| `onboard`                |                                   2 | CURRENT | `evidence:c1f4ec90b474b274`, `evidence:d694966c1f50bf0a`                              |
| `originate`              |                                   1 | CURRENT | `evidence:51c24e2588441a11`                                                           |
| `reconcile`              |                                   2 | CURRENT | `evidence:da92d4119a21bd81`, `evidence:ee6c684732c37d8c`                              |
| `repay`                  |                                   2 | CURRENT | `evidence:7bc766f2482e270d`, `evidence:926dd31f3843a91c`                              |
| `ROLE_LANDING`           |                                   2 | CURRENT | `evidence:6215a841ed2936c3`, `evidence:6aa9d4ff4b917eff`                              |
| `settle`                 |                                   2 | CURRENT | `evidence:909baae6e98d46aa`, `evidence:ee6c684732c37d8c`                              |
| `TENANT_ISOLATION`       |                                   3 | CURRENT | `evidence:6e8030b864197185`, `evidence:7b4dd1d662071ba5`, `evidence:a4f4f8b244e903b6` |

## Table connectivity

| Table                                 | Readers | Writers | Status / exception                                                |
| ------------------------------------- | ------: | ------: | ----------------------------------------------------------------- |
| `table:profiles`                      |       2 |       4 | connected                                                         |
| `table:userRoles`                     |       3 |       7 | connected                                                         |
| `table:kycDocuments`                  |       2 |       3 | connected                                                         |
| `table:documentAccessGrants`          |       0 |       4 | GAP-4D9749FB3614                                                  |
| `table:loans`                         |      42 |       9 | connected                                                         |
| `table:loanDocuments`                 |       2 |       2 | connected                                                         |
| `table:agreementTemplates`            |       2 |       3 | connected                                                         |
| `table:agreementSettings`             |       0 |       1 | GAP-14040B895A59                                                  |
| `table:loanAgreements`                |      12 |      11 | connected                                                         |
| `table:loanApprovals`                 |       1 |       3 | connected                                                         |
| `table:disbursements`                 |      10 |       7 | connected                                                         |
| `table:paymentTransactions`           |      10 |       7 | connected                                                         |
| `table:paymentSchedules`              |       1 |       7 | connected                                                         |
| `table:rescheduleRequests`            |       2 |       2 | connected                                                         |
| `table:communications`                |       2 |       2 | connected                                                         |
| `table:supportTickets`                |       3 |       4 | connected                                                         |
| `table:paymentAllocations`            |       0 |       4 | GAP-7D0721F9D61D                                                  |
| `table:approvalRequests`              |       6 |       5 | connected                                                         |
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
| `table:loanProcessingFailures`        |       1 |       2 | connected                                                         |
| `table:auditLogs`                     |       0 |     160 | GAP-27E9E39237FD                                                  |
| `table:viewLogs`                      |       1 |       1 | connected                                                         |
| `table:stateTransitions`              |       1 |       1 | connected                                                         |
| `table:complianceReports`             |       0 |       1 | GAP-0EEB6CAF8B87                                                  |
| `table:ippComplianceEvidence`         |       0 |       7 | GAP-F565DE673FC4                                                  |
| `table:reconciliationRuns`            |       2 |       1 | connected                                                         |
| `table:bankTransactions`              |       5 |       4 | connected                                                         |
| `table:collectionsInteractions`       |       1 |       1 | connected                                                         |
| `table:overdueReminders`              |       2 |       1 | connected                                                         |
| `table:promiseToPay`                  |       3 |       2 | connected                                                         |
| `table:sequenceCounters`              |       0 |       8 | GAP-CA6D193417AB                                                  |
| `table:systemConfiguration`           |       2 |       3 | connected                                                         |
| `table:eventJournal`                  |       1 |     167 | connected                                                         |
| `table:snapshots`                     |       0 |       1 | GAP-039C753A8E3B                                                  |
| `table:relationships`                 |       1 |      29 | connected                                                         |
| `table:mandates`                      |      12 |       8 | connected                                                         |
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
