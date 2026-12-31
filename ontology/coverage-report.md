# Ontology coverage report

Commit: `e69748b51b244f332ec5189b6c4eeffdd5a2a9d2`

## Assurance summary

| Measure | Result |
| --- | ---: |
| Required behavior/invariant mappings with named E0 test declarations | 18/18 |
| Effective Convex tables | 99 |
| Application tables | 92 |
| Convex Auth tables | 7 |
| Indexes | 213 |
| Features / seeded plans | 32 / 4 |
| Registered gaps | 143 |
| Resolved conflicts | 12 |

## Required behavior and invariants

These mappings are E0 evidence that an executable test is declared. Named passing results become E1 only in the current-SHA CI evidence artifact.

| Proof target | Matching named E0 test declarations | Status | Evidence |
| --- | ---: | --- | --- |
| `approve` | 2 | CURRENT | `evidence:72fab89a72d4fd9f`, `evidence:a64359ff86efcab6` |
| `APR_MAX_32` | 2 | CURRENT | `evidence:9a84fdc6ce78610e`, `evidence:a138a58bd08e3fb4` |
| `collect` | 2 | CURRENT | `evidence:0fa5ab2cecf104ce`, `evidence:f9c94027b016b3e4` |
| `disburse` | 2 | CURRENT | `evidence:3f4b7fcc1d896a32`, `evidence:d248ba4054bff8f7` |
| `FLAGS_DEFAULT_OFF` | 1 | CURRENT | `evidence:b7f45062c99d3938` |
| `KYC` | 2 | CURRENT | `evidence:35dcbc2e8e707bd1`, `evidence:d73d91135eba1886` |
| `KYC_REQUIRED` | 2 | CURRENT | `evidence:35dcbc2e8e707bd1`, `evidence:dfa6d25e99723985` |
| `LEDGER_COMPLETION_ONLY` | 1 | CURRENT | `evidence:3efff33079d23a0b` |
| `LEDGER_IDEMPOTENT` | 1 | CURRENT | `evidence:bf9ab796001d97b1` |
| `LEDGER_REVERSAL` | 1 | CURRENT | `evidence:3b7fba0d50c414a9` |
| `notify` | 2 | CURRENT | `evidence:280f17ea04b41eb6`, `evidence:fa63bf5c21122a03` |
| `onboard` | 2 | CURRENT | `evidence:32965c4bc0b1b8ca`, `evidence:a7b647941c02e56b` |
| `originate` | 1 | CURRENT | `evidence:13803c350f934f3f` |
| `reconcile` | 2 | CURRENT | `evidence:3caa80a4f7f0c154`, `evidence:5cd4aaaa9967766d` |
| `repay` | 2 | CURRENT | `evidence:3efff33079d23a0b`, `evidence:ea2984cf3ff77af5` |
| `ROLE_LANDING` | 2 | CURRENT | `evidence:75a421367b61a5fd`, `evidence:7a04fdb86938945e` |
| `settle` | 2 | CURRENT | `evidence:5cd4aaaa9967766d`, `evidence:a28653729aa988f5` |
| `TENANT_ISOLATION` | 3 | CURRENT | `evidence:bbc4dc934b32b969`, `evidence:cfb4119e43d8e9dc`, `evidence:f9c94027b016b3e4` |

## Table connectivity

| Table | Readers | Writers | Status / exception |
| --- | ---: | ---: | --- |
| `table:profiles` | 2 | 4 | connected |
| `table:userRoles` | 3 | 7 | connected |
| `table:kycDocuments` | 2 | 3 | connected |
| `table:documentAccessGrants` | 0 | 4 | GAP-4D9749FB3614 |
| `table:loans` | 43 | 9 | connected |
| `table:loanDocuments` | 2 | 2 | connected |
| `table:agreementTemplates` | 2 | 3 | connected |
| `table:agreementSettings` | 0 | 1 | GAP-14040B895A59 |
| `table:loanAgreements` | 12 | 11 | connected |
| `table:loanApprovals` | 2 | 3 | connected |
| `table:disbursements` | 11 | 7 | connected |
| `table:paymentTransactions` | 11 | 7 | connected |
| `table:paymentSchedules` | 1 | 7 | connected |
| `table:rescheduleRequests` | 2 | 2 | connected |
| `table:communications` | 2 | 2 | connected |
| `table:supportTickets` | 3 | 4 | connected |
| `table:paymentAllocations` | 0 | 4 | GAP-7D0721F9D61D |
| `table:approvalRequests` | 7 | 5 | connected |
| `table:approvalHistory` | 0 | 4 | GAP-24582697D5BF |
| `table:workflowDefinitions` | 2 | 2 | connected |
| `table:workflowInstances` | 0 | 0 | GAP-AA1015CAC102 |
| `table:notifications` | 1 | 7 | connected |
| `table:notificationTemplates` | 1 | 0 | GAP-63620DA82BF7 |
| `table:notificationQueue` | 2 | 2 | connected |
| `table:notificationPreferences` | 0 | 1 | GAP-512E383B3BA8 |
| `table:communicationLogs` | 0 | 0 | GAP-4DE4D174E8E0 |
| `table:ipsTransactions` | 9 | 6 | connected |
| `table:vpaRegistry` | 0 | 1 | GAP-5513CC12071A |
| `table:ipsApiLogs` | 1 | 1 | connected |
| `table:ipsAlerts` | 2 | 6 | connected |
| `table:ippRiskEvents` | 3 | 3 | connected |
| `table:ippHandleListings` | 3 | 4 | connected |
| `table:ipsOnboardingApplications` | 17 | 17 | connected |
| `table:ipsDeviceBindings` | 0 | 1 | GAP-73D98AC3584D |
| `table:ipsAliasDirectory` | 5 | 7 | connected |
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
| `table:ippDisputeCases` | 3 | 2 | connected |
| `table:ippTransactionReceipts` | 2 | 1 | connected |
| `table:tigerBeetleOutbox` | 3 | 14 | connected |
| `table:tigerBeetleAccounts` | 0 | 1 | GAP-1592DE439864 |
| `table:tigerBeetleTransfers` | 0 | 2 | GAP-14A7F45E9A75 |
| `table:tigerBeetleReconciliation` | 0 | 1 | GAP-0153FC69A0F7 |
| `table:loanProcessingFailures` | 1 | 2 | connected |
| `table:auditLogs` | 0 | 160 | GAP-27E9E39237FD |
| `table:viewLogs` | 1 | 1 | connected |
| `table:stateTransitions` | 1 | 1 | connected |
| `table:complianceReports` | 1 | 1 | connected |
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
| `table:consentRecords` | 2 | 3 | connected |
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
