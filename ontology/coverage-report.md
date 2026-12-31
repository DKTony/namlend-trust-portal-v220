# Ontology coverage report

Commit: `50dda3b0a410fbc33aa9b4c32806a89082a13527`

## Assurance summary

| Measure                                                              | Result |
| -------------------------------------------------------------------- | -----: |
| Required behavior/invariant mappings with named E0 test declarations |  18/18 |
| Effective Convex tables                                              |     99 |
| Application tables                                                   |     92 |
| Convex Auth tables                                                   |      7 |
| Indexes                                                              |    213 |
| Features / seeded plans                                              | 32 / 4 |
| Registered gaps                                                      |    144 |
| Resolved conflicts                                                   |     12 |

## Required behavior and invariants

These mappings are E0 evidence that an executable test is declared. Named passing results become E1 only in the current-SHA CI evidence artifact.

| Proof target             | Matching named E0 test declarations | Status  | Evidence                                                                              |
| ------------------------ | ----------------------------------: | ------- | ------------------------------------------------------------------------------------- |
| `approve`                |                                   2 | CURRENT | `evidence:ef4f86877df9db1e`, `evidence:ef859db9be2651b5`                              |
| `APR_MAX_32`             |                                   2 | CURRENT | `evidence:3930fd6e09e5c4f8`, `evidence:bf687f9844f63132`                              |
| `collect`                |                                   2 | CURRENT | `evidence:3b979bbdbd3b8a70`, `evidence:9e28ae7d157b6e35`                              |
| `disburse`               |                                   2 | CURRENT | `evidence:1b78f1bf90946a6d`, `evidence:2e5f6405e413af0a`                              |
| `FLAGS_DEFAULT_OFF`      |                                   1 | CURRENT | `evidence:7f2cf5dd249e12a2`                                                           |
| `KYC`                    |                                   2 | CURRENT | `evidence:605c9f8e6bab83c8`, `evidence:f4a9793a2e938774`                              |
| `KYC_REQUIRED`           |                                   2 | CURRENT | `evidence:b47d050f0e6f2e21`, `evidence:f4a9793a2e938774`                              |
| `LEDGER_COMPLETION_ONLY` |                                   1 | CURRENT | `evidence:ca6bf786b2c923bb`                                                           |
| `LEDGER_IDEMPOTENT`      |                                   1 | CURRENT | `evidence:5139b8288f51e5ff`                                                           |
| `LEDGER_REVERSAL`        |                                   1 | CURRENT | `evidence:0ad72d9195245902`                                                           |
| `notify`                 |                                   2 | CURRENT | `evidence:1185b226d7edfb10`, `evidence:4312cb1cd3883bb6`                              |
| `onboard`                |                                   2 | CURRENT | `evidence:949e372ec3aae5dc`, `evidence:cac42701f03aa87f`                              |
| `originate`              |                                   1 | CURRENT | `evidence:4413df42a14412f4`                                                           |
| `reconcile`              |                                   2 | CURRENT | `evidence:336f9bffd38d052b`, `evidence:43b19f30ded3bee4`                              |
| `repay`                  |                                   2 | CURRENT | `evidence:54e8bfaf4ecb509f`, `evidence:ca6bf786b2c923bb`                              |
| `ROLE_LANDING`           |                                   2 | CURRENT | `evidence:66e8a53d3b68acea`, `evidence:75399b434d8e1de6`                              |
| `settle`                 |                                   2 | CURRENT | `evidence:43b19f30ded3bee4`, `evidence:e293db492e213db7`                              |
| `TENANT_ISOLATION`       |                                   3 | CURRENT | `evidence:3e23033490dac1f6`, `evidence:9e28ae7d157b6e35`, `evidence:e7931f52a3a66d59` |

## Table connectivity

| Table                                 | Readers | Writers | Status / exception                                                |
| ------------------------------------- | ------: | ------: | ----------------------------------------------------------------- |
| `table:profiles`                      |       2 |       4 | connected                                                         |
| `table:userRoles`                     |       3 |       7 | connected                                                         |
| `table:kycDocuments`                  |       2 |       3 | connected                                                         |
| `table:documentAccessGrants`          |       0 |       4 | GAP-4D9749FB3614                                                  |
| `table:loans`                         |      43 |       9 | connected                                                         |
| `table:loanDocuments`                 |       2 |       2 | connected                                                         |
| `table:agreementTemplates`            |       2 |       3 | connected                                                         |
| `table:agreementSettings`             |       0 |       1 | GAP-14040B895A59                                                  |
| `table:loanAgreements`                |      12 |      11 | connected                                                         |
| `table:loanApprovals`                 |       2 |       3 | connected                                                         |
| `table:disbursements`                 |      11 |       7 | connected                                                         |
| `table:paymentTransactions`           |      11 |       7 | connected                                                         |
| `table:paymentSchedules`              |       1 |       7 | connected                                                         |
| `table:rescheduleRequests`            |       2 |       2 | connected                                                         |
| `table:communications`                |       2 |       2 | connected                                                         |
| `table:supportTickets`                |       3 |       4 | connected                                                         |
| `table:paymentAllocations`            |       0 |       4 | GAP-7D0721F9D61D                                                  |
| `table:approvalRequests`              |       7 |       5 | connected                                                         |
| `table:approvalHistory`               |       0 |       4 | GAP-24582697D5BF                                                  |
| `table:workflowDefinitions`           |       2 |       2 | connected                                                         |
| `table:workflowInstances`             |       0 |       0 | GAP-AA1015CAC102                                                  |
| `table:notifications`                 |       1 |       7 | connected                                                         |
| `table:notificationTemplates`         |       1 |       0 | GAP-63620DA82BF7                                                  |
| `table:notificationQueue`             |       2 |       2 | connected                                                         |
| `table:notificationPreferences`       |       0 |       1 | GAP-512E383B3BA8                                                  |
| `table:communicationLogs`             |       0 |       0 | GAP-4DE4D174E8E0                                                  |
| `table:ipsTransactions`               |       9 |       6 | connected                                                         |
| `table:vpaRegistry`                   |       0 |       1 | GAP-5513CC12071A                                                  |
| `table:ipsApiLogs`                    |       1 |       1 | connected                                                         |
| `table:ipsAlerts`                     |       2 |       6 | connected                                                         |
| `table:ippRiskEvents`                 |       3 |       3 | connected                                                         |
| `table:ippHandleListings`             |       3 |       4 | connected                                                         |
| `table:ipsOnboardingApplications`     |      17 |      17 | connected                                                         |
| `table:ipsDeviceBindings`             |       0 |       1 | GAP-73D98AC3584D                                                  |
| `table:ipsAliasDirectory`             |       5 |       7 | connected                                                         |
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
| `table:ippDisputeCases`               |       3 |       2 | connected                                                         |
| `table:ippTransactionReceipts`        |       2 |       1 | connected                                                         |
| `table:tigerBeetleOutbox`             |       3 |      14 | connected                                                         |
| `table:tigerBeetleAccounts`           |       0 |       1 | GAP-1592DE439864                                                  |
| `table:tigerBeetleTransfers`          |       0 |       2 | GAP-14A7F45E9A75                                                  |
| `table:tigerBeetleReconciliation`     |       0 |       1 | GAP-0153FC69A0F7                                                  |
| `table:loanProcessingFailures`        |       1 |       2 | connected                                                         |
| `table:auditLogs`                     |       0 |     160 | GAP-27E9E39237FD                                                  |
| `table:viewLogs`                      |       1 |       1 | connected                                                         |
| `table:stateTransitions`              |       1 |       1 | connected                                                         |
| `table:complianceReports`             |       1 |       1 | connected                                                         |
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
| `table:mandates`                      |      13 |       8 | connected                                                         |
| `table:mandateExecutions`             |       2 |       3 | connected                                                         |
| `table:consentRecords`                |       2 |       3 | connected                                                         |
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
