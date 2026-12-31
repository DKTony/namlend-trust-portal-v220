# Ontology coverage report

Commit: `81b00dcdb80b69577c59fcba6541c1fc5643ae55`

## Assurance summary

| Measure | Result |
| --- | ---: |
| Required behavior/invariant mappings with named E0 test declarations | 18/18 |
| Effective Convex tables | 99 |
| Application tables | 92 |
| Convex Auth tables | 7 |
| Indexes | 213 |
| Features / seeded plans | 32 / 4 |
| Registered gaps | 146 |
| Resolved conflicts | 12 |

## Required behavior and invariants

These mappings are E0 evidence that an executable test is declared. Named passing results become E1 only in the current-SHA CI evidence artifact.

| Proof target | Matching named E0 test declarations | Status | Evidence |
| --- | ---: | --- | --- |
| `approve` | 2 | CURRENT | `evidence:d5e9d965d9e2e455`, `evidence:f37ab75371e957fb` |
| `APR_MAX_32` | 2 | CURRENT | `evidence:e5a252450744e162`, `evidence:e76ade0b3464ab74` |
| `collect` | 2 | CURRENT | `evidence:b7fe6d583bc6ba4b`, `evidence:bfe94a2ae952e0e5` |
| `disburse` | 2 | CURRENT | `evidence:12fafc076f03df72`, `evidence:92019f4805e049d8` |
| `FLAGS_DEFAULT_OFF` | 1 | CURRENT | `evidence:f13f454a63c88483` |
| `KYC` | 2 | CURRENT | `evidence:5af589d98a5c812f`, `evidence:9b16a8d88cb282f1` |
| `KYC_REQUIRED` | 2 | CURRENT | `evidence:4da156da4bfb45fe`, `evidence:5af589d98a5c812f` |
| `LEDGER_COMPLETION_ONLY` | 1 | CURRENT | `evidence:752aee4a43646d3d` |
| `LEDGER_IDEMPOTENT` | 1 | CURRENT | `evidence:4d13ecd8c6f10719` |
| `LEDGER_REVERSAL` | 1 | CURRENT | `evidence:ba34f1b58edd80e0` |
| `notify` | 2 | CURRENT | `evidence:ac718f76d4f372da`, `evidence:d612536c16e0ff17` |
| `onboard` | 2 | CURRENT | `evidence:d39092bf288a892e`, `evidence:d9683c9d9b5a5290` |
| `originate` | 1 | CURRENT | `evidence:0e2956a7614a1d9b` |
| `reconcile` | 2 | CURRENT | `evidence:0f0fc22236d52cf0`, `evidence:3e7c964f95960ee2` |
| `repay` | 2 | CURRENT | `evidence:64b1c01253251d4e`, `evidence:752aee4a43646d3d` |
| `ROLE_LANDING` | 2 | CURRENT | `evidence:03569ce9cc441587`, `evidence:d76f023942bec4a8` |
| `settle` | 2 | CURRENT | `evidence:3e7c964f95960ee2`, `evidence:9cce56054f572681` |
| `TENANT_ISOLATION` | 3 | CURRENT | `evidence:86bfcbccf17ab82c`, `evidence:bfe94a2ae952e0e5`, `evidence:fe767b4454485504` |

## Table connectivity

| Table | Readers | Writers | Status / exception |
| --- | ---: | ---: | --- |
| `table:profiles` | 2 | 4 | connected |
| `table:userRoles` | 3 | 7 | connected |
| `table:kycDocuments` | 2 | 3 | connected |
| `table:documentAccessGrants` | 0 | 4 | GAP-4D9749FB3614 |
| `table:loans` | 42 | 9 | connected |
| `table:loanDocuments` | 2 | 2 | connected |
| `table:agreementTemplates` | 2 | 3 | connected |
| `table:agreementSettings` | 0 | 1 | GAP-14040B895A59 |
| `table:loanAgreements` | 12 | 11 | connected |
| `table:loanApprovals` | 1 | 3 | connected |
| `table:disbursements` | 10 | 7 | connected |
| `table:paymentTransactions` | 10 | 7 | connected |
| `table:paymentSchedules` | 1 | 7 | connected |
| `table:rescheduleRequests` | 2 | 2 | connected |
| `table:communications` | 2 | 2 | connected |
| `table:supportTickets` | 3 | 4 | connected |
| `table:paymentAllocations` | 0 | 4 | GAP-7D0721F9D61D |
| `table:approvalRequests` | 6 | 5 | connected |
| `table:approvalHistory` | 0 | 4 | GAP-24582697D5BF |
| `table:workflowDefinitions` | 2 | 2 | connected |
| `table:workflowInstances` | 0 | 0 | GAP-AA1015CAC102 |
| `table:notifications` | 1 | 7 | connected |
| `table:notificationTemplates` | 1 | 0 | GAP-63620DA82BF7 |
| `table:notificationQueue` | 1 | 2 | connected |
| `table:notificationPreferences` | 0 | 1 | GAP-512E383B3BA8 |
| `table:communicationLogs` | 0 | 0 | GAP-4DE4D174E8E0 |
| `table:ipsTransactions` | 8 | 6 | connected |
| `table:vpaRegistry` | 0 | 1 | GAP-5513CC12071A |
| `table:ipsApiLogs` | 0 | 1 | GAP-2E899E24A27D |
| `table:ipsAlerts` | 0 | 6 | GAP-E8EA4EBF9E5B |
| `table:ippRiskEvents` | 1 | 3 | connected |
| `table:ippHandleListings` | 1 | 4 | connected |
| `table:ipsOnboardingApplications` | 16 | 17 | connected |
| `table:ipsDeviceBindings` | 0 | 1 | GAP-73D98AC3584D |
| `table:ipsAliasDirectory` | 4 | 7 | connected |
| `table:settlementParticipants` | 2 | 2 | connected |
| `table:settlementWindows` | 1 | 0 | GAP-509E5E4A37C1 |
| `table:settlementHolidays` | 1 | 0 | GAP-1964130F3CFA |
| `table:settlementFeeRules` | 1 | 0 | GAP-E78676534A3D |
| `table:settlementRuns` | 6 | 5 | connected |
| `table:settlementObligations` | 1 | 1 | connected |
| `table:settlementExposures` | 0 | 1 | GAP-1B00EC98F59D |
| `table:settlementNetInstructions` | 1 | 1 | connected |
| `table:settlementPacs009Batches` | 2 | 1 | connected |
| `table:settlementReports` | 1 | 2 | connected |
| `table:settlementAdjustments` | 4 | 4 | connected |
| `table:settlementTimeoutTransactions` | 3 | 2 | connected |
| `table:settlementAcknowledgements` | 2 | 3 | connected |
| `table:ippDisputeCases` | 1 | 2 | connected |
| `table:ippTransactionReceipts` | 1 | 1 | connected |
| `table:tigerBeetleOutbox` | 3 | 14 | connected |
| `table:tigerBeetleAccounts` | 0 | 1 | GAP-1592DE439864 |
| `table:tigerBeetleTransfers` | 0 | 2 | GAP-14A7F45E9A75 |
| `table:tigerBeetleReconciliation` | 0 | 1 | GAP-0153FC69A0F7 |
| `table:loanProcessingFailures` | 1 | 2 | connected |
| `table:auditLogs` | 0 | 160 | GAP-27E9E39237FD |
| `table:viewLogs` | 1 | 1 | connected |
| `table:stateTransitions` | 1 | 1 | connected |
| `table:complianceReports` | 0 | 1 | GAP-0EEB6CAF8B87 |
| `table:ippComplianceEvidence` | 0 | 7 | GAP-F565DE673FC4 |
| `table:reconciliationRuns` | 2 | 1 | connected |
| `table:bankTransactions` | 5 | 4 | connected |
| `table:collectionsInteractions` | 1 | 1 | connected |
| `table:overdueReminders` | 2 | 1 | connected |
| `table:promiseToPay` | 3 | 2 | connected |
| `table:sequenceCounters` | 0 | 8 | GAP-CA6D193417AB |
| `table:systemConfiguration` | 2 | 3 | connected |
| `table:eventJournal` | 1 | 167 | connected |
| `table:snapshots` | 0 | 1 | GAP-039C753A8E3B |
| `table:relationships` | 1 | 29 | connected |
| `table:mandates` | 13 | 8 | connected |
| `table:mandateExecutions` | 2 | 3 | connected |
| `table:consentRecords` | 1 | 3 | connected |
| `table:institutions` | 43 | 6 | connected |
| `table:institutionDocuments` | 1 | 1 | connected |
| `table:institutionConfig` | 0 | 4 | GAP-D1CF003240B8 |
| `table:platformAdmins` | 3 | 3 | connected |
| `table:plans` | 4 | 2 | connected |
| `table:tenantSubscriptions` | 0 | 3 | GAP-E4BAF2AD052C |
| `table:tenantEntitlements` | 3 | 1 | connected |
| `table:featuresCatalog` | 2 | 2 | connected |
| `table:platformGuardrails` | 0 | 1 | GAP-F87A7F4D9DAF |
| `table:supportAccessAudit` | 3 | 3 | connected |
| `table:paymentRails` | 4 | 4 | connected |
| `table:productDefinitions` | 6 | 4 | connected |
| `table:productVersions` | 1 | 2 | connected |
| `table:accounts` | 5 | 5 | connected |
| `table:portfolioMetrics` | 0 | 11 | GAP-7320B29C86FA |
| `table:businessRules` | 1 | 5 | connected |
| `table:budgetEntries` | 0 | 2 | GAP-ED6C6DBA601B |
| `table:savingsGoals` | 1 | 2 | connected |
| `table:budgetLimits` | 0 | 1 | GAP-FA5356EE9894 |
| `table:users` | 3 | 2 | Reads and writes are mediated by the @convex-dev/auth dependency. |
| `table:authSessions` | 0 | 0 | Reads and writes are mediated by the @convex-dev/auth dependency. |
| `table:authAccounts` | 0 | 2 | Reads and writes are mediated by the @convex-dev/auth dependency. |
| `table:authRefreshTokens` | 0 | 0 | Reads and writes are mediated by the @convex-dev/auth dependency. |
| `table:authVerificationCodes` | 0 | 0 | Reads and writes are mediated by the @convex-dev/auth dependency. |
| `table:authVerifiers` | 0 | 0 | Reads and writes are mediated by the @convex-dev/auth dependency. |
| `table:authRateLimits` | 0 | 0 | Reads and writes are mediated by the @convex-dev/auth dependency. |
