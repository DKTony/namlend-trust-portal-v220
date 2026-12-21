/**
 * Budget Tracker Page
 *
 * Client-side budget management with CSV upload, spending tracking, and savings goals
 */

import DashboardLayout from '@/components/Layout/DashboardLayout';
import { ThemedButton } from '@/components/ui/ThemedButton';
import { ThemedCard } from '@/components/ui/ThemedCard';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { spendingPeriod } from '@/lib/budgetPeriod';
import { cn } from '@/lib/utils';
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
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useIsMobile } from '@/hooks/use-mobile';
import { toast } from '@/hooks/use-toast';
import { api } from '@/integrations/convex/api';
import type {
  BudgetLimit,
  SavingsGoal,
  TransactionCategory,
  UnifiedTransaction,
} from '@/types/finance';
import { formatNAD } from '@/utils/currency';
import { useMutation, useQuery } from 'convex/react';
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  Filter,
  Home,
  Laptop,
  Loader2,
  Plane,
  Plus,
  Target,
  TrendingUp,
  UploadCloud,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from 'recharts';

/** A transaction amount with its direction, in the app's NAD format (never truncated). */
const signedAmount = (tx: { type: string; amount: number }) =>
  `${tx.type === 'out' ? '-' : '+'}${formatNAD(tx.amount)}`;

const CATEGORY_COLORS: Record<string, string> = {
  Groceries: '#10b981',
  Transport: '#3b82f6',
  Utilities: '#8b5cf6',
  Entertainment: '#f59e0b',
  Loan: '#ef4444',
  Food: '#14b8a6',
  Shopping: '#f97316',
  Other: '#6b7280',
};

function categorizeTransaction(description: string): TransactionCategory {
  const desc = description.toLowerCase();
  if (
    desc.includes('pick n pay') ||
    desc.includes('checkers') ||
    desc.includes('shoprite') ||
    desc.includes('spar')
  )
    return 'Groceries';
  if (
    desc.includes('shell') ||
    desc.includes('engen') ||
    desc.includes('caltex') ||
    desc.includes('fuel')
  )
    return 'Transport';
  if (
    desc.includes('telecom') ||
    desc.includes('nampower') ||
    desc.includes('water') ||
    desc.includes('electric')
  )
    return 'Utilities';
  if (desc.includes('namlend') || desc.includes('loan') || desc.includes('credit')) return 'Loan';
  if (desc.includes('salary') || desc.includes('deposit') || desc.includes('transfer in'))
    return 'Income';
  if (
    desc.includes('restaurant') ||
    desc.includes('cafe') ||
    desc.includes('movie') ||
    desc.includes('entertainment')
  )
    return 'Entertainment';
  return 'Other';
}

export const BudgetTracker: React.FC = () => {
  const isMobile = useIsMobile();
  const { t } = useTranslation('budget');
  const navigate = useNavigate();
  const rawEntries = useQuery(api.budget.listMyBudgetEntries);
  const rawGoals = useQuery(api.budget.listMySavingsGoals);
  const rawLimits = useQuery(api.budget.listMyBudgetLimits);
  const importEntries = useMutation(api.budget.importBudgetEntries);
  const createGoal = useMutation(api.budget.createSavingsGoal);
  const addFunds = useMutation(api.budget.addFundsToGoal);

  const transactions: UnifiedTransaction[] = (rawEntries ?? []).map((row) => ({
    id: row._id,
    date: row.date,
    description: row.description,
    category: row.category as TransactionCategory,
    source: row.source,
    type: row.type,
    amount: row.amount,
  }));
  const spentByCategory = transactions.reduce<Record<string, number>>((acc, tx) => {
    if (tx.type === 'out') acc[tx.category] = (acc[tx.category] ?? 0) + tx.amount;
    return acc;
  }, {});
  const budgets: BudgetLimit[] = (rawLimits ?? []).map((row) => ({
    id: row._id,
    category: row.category,
    limit: row.limit,
    spent: spentByCategory[row.category] ?? 0,
    color: row.color ?? CATEGORY_COLORS[row.category] ?? '#6b7280',
  }));
  const savings: SavingsGoal[] = (rawGoals ?? []).map((row) => ({
    id: row._id,
    name: row.name,
    targetAmount: row.targetAmount,
    currentAmount: row.currentAmount,
    deadline: row.deadline ?? 'Ongoing',
    icon: row.icon ?? 'target',
  }));

  // Each region waits for its own data: an empty state is shown only once that data is known.
  const entriesLoading = rawEntries === undefined;
  const categoriesLoading = entriesLoading || rawLimits === undefined;
  const goalsLoading = rawGoals === undefined;
  const period = spendingPeriod(transactions);
  const periodLabel = entriesLoading
    ? null
    : period
      ? t('spending.period', period)
      : t('spending.noPeriod');

  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('budget');

  const handleTabChange = (tab: string) => {
    // Internal BudgetTracker tabs — stay on this page
    if (['budget', 'transactions', 'savings'].includes(tab)) {
      setActiveTab(tab);
      return;
    }
    // Documents tab routes to KYC page
    if (tab === 'documents') {
      navigate('/kyc');
      return;
    }
    // All other sidebar tabs live on /dashboard
    navigate('/dashboard', { state: { tab } });
  };

  // Add Funds dialog state
  const [addFundsGoalId, setAddFundsGoalId] = useState<string | null>(null);
  const [addFundsAmount, setAddFundsAmount] = useState('');
  const [addFundsLoading, setAddFundsLoading] = useState(false);

  // Create Goal dialog state
  const [showCreateGoalDialog, setShowCreateGoalDialog] = useState(false);
  const [newGoalName, setNewGoalName] = useState('');
  const [newGoalTarget, setNewGoalTarget] = useState('');
  const [newGoalDeadline, setNewGoalDeadline] = useState('');
  const [newGoalIcon, setNewGoalIcon] = useState('target');
  const [createGoalLoading, setCreateGoalLoading] = useState(false);

  // Filter state
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterType, setFilterType] = useState<'all' | 'in' | 'out'>('all');

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      await processFile(e.target.files[0]);
    }
  };

  const processFile = async (file: File) => {
    setLoading(true);
    try {
      await new Promise((r) => setTimeout(r, 100));
      const text = await file.text();
      const lines = text.split('\n').filter((line) => line.trim());
      if (lines.length >= 2) {
        const parsed: Array<{
          date: string;
          description: string;
          category: string;
          type: 'in' | 'out';
          amount: number;
          source: string;
        }> = [];
        let skipped = 0;
        for (let i = 1; i < lines.length; i++) {
          const cols = lines[i].split(',').map((c) => c.trim().replace(/"/g, ''));
          const amount = parseFloat(cols[2]);
          if (cols.length < 3 || !Number.isFinite(amount)) {
            skipped++;
            continue;
          }
          parsed.push({
            date: cols[0] || new Date().toISOString().split('T')[0],
            description: cols[1] || 'Unknown',
            category: categorizeTransaction(cols[1] || ''),
            source: 'Statement Upload',
            type: amount < 0 ? 'out' : 'in',
            amount: Math.abs(amount),
          });
        }
        const result = await importEntries({ entries: parsed });
        toast({
          title: `Imported ${result.imported} transaction${result.imported === 1 ? '' : 's'}`,
          description:
            skipped > 0
              ? `${skipped} row${skipped === 1 ? '' : 's'} skipped (invalid format).`
              : undefined,
          variant: result.imported === 0 ? 'destructive' : undefined,
        });
      } else {
        toast({
          title: 'Nothing to import',
          description: 'The file appears to be empty or missing a data row.',
          variant: 'destructive',
        });
      }
    } catch (err) {
      console.error('Error parsing CSV:', err);
      toast({
        title: 'Import failed',
        description: 'The file could not be read. Please check the format and try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const getIcon = (iconName: string) => {
    switch (iconName) {
      case 'plane':
        return <Plane size={18} />;
      case 'laptop':
        return <Laptop size={18} />;
      case 'home':
        return <Home size={18} />;
      default:
        return <Target size={18} />;
    }
  };

  // Filtered transactions
  const filteredTransactions = transactions.filter((tx) => {
    if (filterCategory !== 'all' && tx.category !== filterCategory) return false;
    if (filterType !== 'all' && tx.type !== filterType) return false;
    return true;
  });
  const uniqueCategories = Array.from(new Set(transactions.map((tx) => tx.category)));
  const hasActiveFilters = filterCategory !== 'all' || filterType !== 'all';

  const handleAddFunds = async () => {
    if (!addFundsGoalId || !addFundsAmount) return;

    const amount = parseFloat(addFundsAmount);
    if (isNaN(amount) || amount <= 0) {
      toast({
        title: t('toast.invalidAmountTitle'),
        description: t('toast.invalidAmountDescription'),
        variant: 'destructive',
      });
      return;
    }

    setAddFundsLoading(true);
    try {
      await addFunds({
        goalId: addFundsGoalId as Parameters<typeof addFunds>[0]['goalId'],
        amount,
      });
      toast({
        title: t('toast.fundsAddedTitle'),
        description: t('toast.fundsAddedDescription', { amount: formatNAD(amount) }),
      });
      setAddFundsGoalId(null);
      setAddFundsAmount('');
    } catch (error) {
      console.error('Error adding funds:', error);
      toast({
        title: t('toast.errorTitle'),
        description: t('toast.errorDescription'),
        variant: 'destructive',
      });
    } finally {
      setAddFundsLoading(false);
    }
  };

  const handleCreateGoal = async () => {
    if (!newGoalName || !newGoalTarget) {
      toast({
        title: t('toast.missingInfoTitle'),
        description: t('toast.missingInfoDescription'),
        variant: 'destructive',
      });
      return;
    }

    const targetAmount = parseFloat(newGoalTarget);
    if (isNaN(targetAmount) || targetAmount <= 0) {
      toast({
        title: t('toast.invalidAmountTitle'),
        description: t('toast.invalidAmountDescription'),
        variant: 'destructive',
      });
      return;
    }

    setCreateGoalLoading(true);
    try {
      await createGoal({
        name: newGoalName,
        targetAmount,
        deadline: newGoalDeadline || undefined,
        icon: newGoalIcon,
      });
      toast({
        title: t('toast.goalCreatedTitle'),
        description: t('toast.goalCreatedDescription', { name: newGoalName }),
      });
      setShowCreateGoalDialog(false);
      setNewGoalName('');
      setNewGoalTarget('');
      setNewGoalDeadline('');
      setNewGoalIcon('target');
    } catch (error) {
      console.error('Error creating goal:', error);
      toast({
        title: t('toast.errorTitle'),
        description: t('toast.errorDescription'),
        variant: 'destructive',
      });
    } finally {
      setCreateGoalLoading(false);
    }
  };

  const handleExportTransactions = () => {
    if (transactions.length === 0) {
      toast({
        title: t('toast.noDataTitle'),
        description: t('toast.noDataDescription'),
        variant: 'destructive',
      });
      return;
    }

    try {
      const headers = ['Date', 'Description', 'Category', 'Source', 'Amount'];
      const csvContent = [
        headers.join(','),
        ...transactions.map((tx) =>
          [
            tx.date,
            `"${tx.description.replace(/"/g, '""')}"`,
            tx.category,
            tx.source.includes('Upload') ? 'Statement' : 'System',
            tx.type === 'out' ? `-${tx.amount.toFixed(2)}` : tx.amount.toFixed(2),
          ].join(',')
        ),
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `og-financial-transactions-${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);

      toast({
        title: t('toast.exportCompleteTitle'),
        description: t('toast.exportCompleteDescription', { count: transactions.length }),
      });
    } catch (error) {
      console.error('Error exporting transactions:', error);
      toast({
        title: t('toast.exportFailedTitle'),
        description: t('toast.exportFailedDescription'),
        variant: 'destructive',
      });
    }
  };

  return (
    <DashboardLayout activeTab={activeTab} onTabChange={handleTabChange} title={t('title')}>
      <div
        className="flex flex-col gap-8 lg:p-4 motion-safe:animate-fade-in-up"
        data-testid="budget-tracker-page"
      >
        <div>
          <h2 className="text-3xl font-bold mb-2 text-foreground">{t('title')}</h2>
          <p className="text-muted-foreground">{t('subtitle')}</p>
        </div>

        {/* Top Grid: Upload & Savings */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* CSV Upload Area */}
          <div
            className={cn(
              'relative flex flex-col items-center justify-center rounded-3xl border-2 border-dashed p-8 text-center motion-safe:transition-colors',
              'focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2',
              dragActive ? 'border-primary bg-primary/10' : 'border-input bg-card/50'
            )}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            data-testid="csv-upload-zone"
          >
            <input
              type="file"
              accept=".csv"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              onChange={handleFileChange}
              aria-label={t('upload.ariaLabel')}
            />
            <div className="p-4 rounded-full mb-4 bg-muted" aria-hidden>
              {loading ? (
                <Loader2 className="w-8 h-8 motion-safe:animate-spin text-primary" />
              ) : (
                <UploadCloud size={32} className="text-foreground" />
              )}
            </div>
            <h3 className="font-semibold text-lg text-foreground" aria-live="polite">
              {loading ? t('upload.processing') : t('upload.title')}
            </h3>
            <p className="text-sm text-muted-foreground mt-2 max-w-xs">{t('upload.description')}</p>
          </div>

          {/* Savings Goals */}
          <div
            className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4"
            aria-busy={goalsLoading}
          >
            {goalsLoading && <LoadingBlocks count={2} className="h-40 rounded-2xl" />}
            {savings.map((goal, idx) => {
              const progress = (goal.currentAmount / goal.targetAmount) * 100;
              return (
                <ThemedCard className="p-0" key={idx} data-testid={`savings-goal-${idx}`}>
                  <CardContent className="pt-6">
                    <div className="flex justify-between items-start">
                      <div className="flex items-center gap-3">
                        <div className="rounded-xl bg-primary p-2 text-primary-foreground">
                          {getIcon(goal.icon)}
                        </div>
                        <div>
                          <h4 className="font-semibold text-foreground">{goal.name}</h4>
                          <p className="text-xs text-muted-foreground">
                            {t('savings.target', { deadline: goal.deadline })}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-700">
                        {Math.round(progress)}%
                      </span>
                    </div>

                    <div className="mt-6">
                      <div className="mb-2 flex flex-wrap justify-between gap-x-2 text-sm font-medium tabular-nums">
                        <span className="text-foreground">{formatNAD(goal.currentAmount)}</span>
                        <span className="text-muted-foreground">
                          {t('savings.of', { amount: formatNAD(goal.targetAmount) })}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full overflow-hidden bg-muted">
                        <div
                          className="h-full rounded-full bg-primary motion-safe:transition-[width] motion-safe:duration-700"
                          style={{ width: `${Math.min(Math.max(progress, 0), 100)}%` }}
                        />
                      </div>
                      <ThemedButton
                        variant="ghost"
                        className="w-full mt-2 text-xs h-8"
                        onClick={() => {
                          setAddFundsGoalId(goal.id);
                          setAddFundsAmount('');
                        }}
                        data-testid={`add-funds-btn-${idx}`}
                      >
                        {t('savings.addFunds')}
                      </ThemedButton>
                    </div>
                  </CardContent>
                </ThemedCard>
              );
            })}

            {/* Add Goal Button */}
            <button
              className="border-2 border-dashed rounded-3xl flex flex-col items-center justify-center gap-3 transition-all hover:opacity-80 border-border text-muted-foreground min-h-[200px]"
              data-testid="add-savings-goal"
              onClick={() => setShowCreateGoalDialog(true)}
            >
              <Plus size={32} />
              <span className="font-medium">{t('savings.newGoal')}</span>
            </button>
          </div>
        </div>

        {/* Middle Grid: Budget Chart & Progress */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Spending Distribution */}
          <ThemedCard className="p-0 min-h-[350px]">
            <CardHeader>
              <CardTitle>{t('spending.title')}</CardTitle>
              {periodLabel && (
                <p className="text-sm text-muted-foreground" data-testid="spending-period">
                  {periodLabel}
                </p>
              )}
            </CardHeader>
            <CardContent aria-busy={categoriesLoading}>
              <div className="h-[250px] w-full">
                {categoriesLoading ? (
                  <Skeleton className="mx-auto h-40 w-40 rounded-full" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart>
                      <Pie
                        data={budgets}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="spent"
                        nameKey="category"
                      >
                        {budgets.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} stroke="none" />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          borderRadius: '12px',
                          border: '1px solid hsl(var(--border))',
                          color: 'hsl(var(--foreground))',
                        }}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </CardContent>
          </ThemedCard>

          {/* Budget Categories */}
          <ThemedCard className="p-0 lg:col-span-2">
            <CardHeader>
              <CardTitle>{t('categories.title')}</CardTitle>
              {periodLabel && <p className="text-sm text-muted-foreground">{periodLabel}</p>}
            </CardHeader>
            <CardContent aria-busy={categoriesLoading}>
              <div className="space-y-6">
                {categoriesLoading && <LoadingBlocks count={2} className="h-10" />}
                {!categoriesLoading &&
                  budgets.map((budget, i) => {
                    const percent = Math.min((budget.spent / budget.limit) * 100, 100);
                    const isOver = budget.spent > budget.limit;
                    return (
                      <div key={i} data-testid={`budget-category-${i}`}>
                        <div className="mb-2 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
                          <div className="flex min-w-0 items-center gap-2">
                            <div
                              className="w-3 h-3 rounded-full"
                              style={{ backgroundColor: budget.color }}
                            />
                            <span className="font-medium text-foreground">{budget.category}</span>
                            {isOver && (
                              <AlertCircle
                                size={14}
                                className="text-destructive"
                                aria-label="Over budget"
                              />
                            )}
                          </div>
                          <div className="whitespace-nowrap text-sm tabular-nums text-foreground">
                            <span className={isOver ? 'text-destructive font-bold' : ''}>
                              {t('categories.spent', { spent: formatNAD(budget.spent) })}
                            </span>
                            <span className="text-muted-foreground">
                              {t('categories.limit', { limit: formatNAD(budget.limit) })}
                            </span>
                          </div>
                        </div>
                        <div className="w-full h-2 rounded-full overflow-hidden bg-muted">
                          <div
                            className="h-full rounded-full transition-all duration-1000"
                            style={{
                              width: `${percent}%`,
                              backgroundColor: isOver ? 'hsl(var(--destructive))' : budget.color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </CardContent>
          </ThemedCard>
        </div>

        {/* Unified Transaction List */}
        <ThemedCard className="p-0">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <CardTitle>{t('transactions.title')}</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <ThemedButton
                    variant="ghost"
                    className={`text-xs ${hasActiveFilters ? 'text-primary' : ''}`}
                    data-testid="filter-transactions-btn"
                  >
                    <Filter size={14} className="mr-1" />
                    {t('transactions.filter')}
                    {hasActiveFilters && (
                      <span className="ml-1 w-2 h-2 rounded-full bg-primary inline-block" />
                    )}
                  </ThemedButton>
                </PopoverTrigger>
                <PopoverContent className="w-72" align="end">
                  <div className="space-y-4">
                    <div className="font-medium text-sm">{t('transactions.filterTitle')}</div>
                    <div className="space-y-2">
                      <Label className="text-xs">{t('transactions.category')}</Label>
                      <Select value={filterCategory} onValueChange={setFilterCategory}>
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">{t('transactions.allCategories')}</SelectItem>
                          {uniqueCategories.map((cat) => (
                            <SelectItem key={cat} value={cat}>
                              {cat}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs">{t('transactions.type')}</Label>
                      <Select
                        value={filterType}
                        onValueChange={(v) => setFilterType(v as 'all' | 'in' | 'out')}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">{t('transactions.allTypes')}</SelectItem>
                          <SelectItem value="in">{t('transactions.income')}</SelectItem>
                          <SelectItem value="out">{t('transactions.expense')}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {hasActiveFilters && (
                      <ThemedButton
                        variant="ghost"
                        className="w-full text-xs h-8"
                        onClick={() => {
                          setFilterCategory('all');
                          setFilterType('all');
                        }}
                      >
                        <X size={14} className="mr-1" />
                        {t('transactions.clearFilters')}
                      </ThemedButton>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
              <ThemedButton
                variant="ghost"
                className="text-xs"
                onClick={handleExportTransactions}
                data-testid="export-transactions-btn"
              >
                <Download size={14} className="mr-1" />
                {t('transactions.export')}
              </ThemedButton>
            </div>
          </CardHeader>
          <CardContent>
            {isMobile ? (
              /* Mobile: Card-based transaction list */
              <div
                className="space-y-3"
                data-testid="transactions-table"
                aria-busy={entriesLoading}
              >
                {entriesLoading && <LoadingBlocks count={3} className="h-16 rounded-xl" />}
                {filteredTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-border p-3"
                  >
                    <div className="min-w-[8rem] flex-1">
                      <p className="text-sm font-medium text-foreground [overflow-wrap:anywhere]">
                        {tx.description}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-muted-foreground">{tx.date}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-muted text-foreground">
                          {tx.category}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`ml-auto whitespace-nowrap text-sm font-bold tabular-nums ${tx.type === 'in' ? 'text-emerald-700' : 'text-foreground'}`}
                    >
                      {signedAmount(tx)}
                    </span>
                  </div>
                ))}
                {!entriesLoading && filteredTransactions.length === 0 && (
                  <div className="p-8 text-center text-muted-foreground">
                    <p>
                      {hasActiveFilters
                        ? t('transactions.noMatchFilters')
                        : t('transactions.noTransactions')}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              /* Desktop: Full table view */
              <div className="overflow-x-auto" aria-busy={entriesLoading}>
                {entriesLoading && <LoadingBlocks count={3} className="mb-2 h-12" />}
                <table
                  className="w-full text-left border-collapse"
                  data-testid="transactions-table"
                >
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground uppercase tracking-wider">
                      <th className="p-4">{t('transactions.columns.date')}</th>
                      <th className="p-4">{t('transactions.columns.description')}</th>
                      <th className="p-4">{t('transactions.columns.category')}</th>
                      <th className="hidden p-4 lg:table-cell">
                        {t('transactions.columns.source')}
                      </th>
                      <th className="p-4 text-right">{t('transactions.columns.amount')}</th>
                    </tr>
                  </thead>
                  <tbody className="text-sm">
                    {filteredTransactions.map((tx) => (
                      <tr
                        key={tx.id}
                        className="border-b border-border hover:bg-muted/50 transition-colors"
                      >
                        <td className="p-4 text-muted-foreground">{tx.date}</td>
                        <td className="p-4 font-medium text-foreground">{tx.description}</td>
                        <td className="p-4">
                          <span className="px-2 py-1 rounded-lg text-xs font-medium bg-muted text-foreground">
                            {tx.category}
                          </span>
                        </td>
                        <td className="hidden p-4 lg:table-cell">
                          <div className="flex items-center gap-1 text-muted-foreground">
                            {tx.source.includes('Upload') ? (
                              <FileSpreadsheet size={14} />
                            ) : (
                              <TrendingUp size={14} />
                            )}
                            <span className="text-xs">
                              {tx.source.includes('Upload')
                                ? t('transactions.sourceStatement')
                                : t('transactions.sourceSystem')}
                            </span>
                          </div>
                        </td>
                        <td
                          className={`whitespace-nowrap p-4 text-right font-bold tabular-nums ${tx.type === 'in' ? 'text-emerald-700' : 'text-foreground'}`}
                        >
                          {signedAmount(tx)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!entriesLoading && filteredTransactions.length === 0 && (
                  <div className="p-8 text-center text-muted-foreground">
                    <p>
                      {hasActiveFilters
                        ? t('transactions.noMatchFilters')
                        : t('transactions.noTransactions')}
                    </p>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </ThemedCard>
      </div>

      {/* Add Funds Dialog */}
      <Dialog
        open={addFundsGoalId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setAddFundsGoalId(null);
            setAddFundsAmount('');
          }
        }}
      >
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>{t('addFundsDialog.title')}</DialogTitle>
            <DialogDescription>
              {t('addFundsDialog.description', {
                name: savings.find((s) => s.id === addFundsGoalId)?.name,
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="add-funds-amount">{t('addFundsDialog.amountLabel')}</Label>
              <Input
                id="add-funds-amount"
                type="number"
                min="0"
                step="0.01"
                placeholder={t('addFundsDialog.amountPlaceholder')}
                value={addFundsAmount}
                onChange={(e) => setAddFundsAmount(e.target.value)}
                data-testid="add-funds-amount-input"
              />
            </div>
          </div>
          <DialogFooter>
            <ThemedButton
              variant="outline"
              onClick={() => {
                setAddFundsGoalId(null);
                setAddFundsAmount('');
              }}
            >
              {t('addFundsDialog.cancel')}
            </ThemedButton>
            <ThemedButton
              onClick={handleAddFunds}
              disabled={addFundsLoading || !addFundsAmount || parseFloat(addFundsAmount) <= 0}
              data-testid="add-funds-confirm-btn"
            >
              {addFundsLoading ? t('addFundsDialog.adding') : t('addFundsDialog.confirm')}
            </ThemedButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Savings Goal Dialog */}
      <Dialog open={showCreateGoalDialog} onOpenChange={setShowCreateGoalDialog}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>{t('createGoalDialog.title')}</DialogTitle>
            <DialogDescription>{t('createGoalDialog.description')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="goal-name">{t('createGoalDialog.nameLabel')}</Label>
              <Input
                id="goal-name"
                placeholder={t('createGoalDialog.namePlaceholder')}
                value={newGoalName}
                onChange={(e) => setNewGoalName(e.target.value)}
                data-testid="new-goal-name-input"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="goal-target">{t('createGoalDialog.targetLabel')}</Label>
              <Input
                id="goal-target"
                type="number"
                min="0"
                step="0.01"
                placeholder={t('createGoalDialog.targetPlaceholder')}
                value={newGoalTarget}
                onChange={(e) => setNewGoalTarget(e.target.value)}
                data-testid="new-goal-target-input"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="goal-deadline">{t('createGoalDialog.deadlineLabel')}</Label>
              <Input
                id="goal-deadline"
                placeholder={t('createGoalDialog.deadlinePlaceholder')}
                value={newGoalDeadline}
                onChange={(e) => setNewGoalDeadline(e.target.value)}
                data-testid="new-goal-deadline-input"
              />
            </div>
            <div className="space-y-2">
              <Label>{t('createGoalDialog.iconLabel')}</Label>
              <div className="flex gap-2">
                {[
                  {
                    value: 'plane',
                    icon: <Plane size={18} />,
                    label: t('createGoalDialog.icons.travel'),
                  },
                  {
                    value: 'laptop',
                    icon: <Laptop size={18} />,
                    label: t('createGoalDialog.icons.tech'),
                  },
                  {
                    value: 'home',
                    icon: <Home size={18} />,
                    label: t('createGoalDialog.icons.home'),
                  },
                  {
                    value: 'target',
                    icon: <Target size={18} />,
                    label: t('createGoalDialog.icons.general'),
                  },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`flex flex-col items-center gap-1 p-3 rounded-xl border transition-all ${
                      newGoalIcon === opt.value
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:border-primary/50'
                    }`}
                    onClick={() => setNewGoalIcon(opt.value)}
                    data-testid={`goal-icon-${opt.value}`}
                  >
                    {opt.icon}
                    <span className="text-xs">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <ThemedButton variant="outline" onClick={() => setShowCreateGoalDialog(false)}>
              {t('createGoalDialog.cancel')}
            </ThemedButton>
            <ThemedButton
              onClick={handleCreateGoal}
              disabled={createGoalLoading || !newGoalName || !newGoalTarget}
              data-testid="create-goal-confirm-btn"
            >
              {createGoalLoading ? t('createGoalDialog.creating') : t('createGoalDialog.confirm')}
            </ThemedButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
};

function LoadingBlocks({ count, className }: { count: number; className?: string }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className={className} />
      ))}
    </>
  );
}

export default BudgetTracker;
