import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Plus, ChevronUp, CalendarDays, PartyPopper, Calculator, CalendarRange, Scale, Wallet, FileText, Circle, Undo2, Menu, X, Moon, Sun } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import calculatorIcon from "@/assets/calculator.png";
import { UserMenu } from "@/components/UserMenu";
import { AuthModal } from "@/components/AuthModal";
import { LoanInputSection } from "@/components/LoanInputSection";
import { PartPaymentSection, PartPayment } from "@/components/PartPaymentSection";
import { LoanSummary } from "@/components/LoanSummary";
import { LoanSummaryCards } from "@/components/LoanSummaryCards";
import { LoanBreakdownChart } from "@/components/LoanBreakdownChart";
import { HowItWorks } from "@/components/HowItWorks";
import { LoanComparisonSection } from "@/components/LoanComparisonSection";
import { LoanAffordabilityCalculator } from "@/components/LoanAffordabilityCalculator";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Footer } from "@/components/Footer";
import { FeedbackSection } from "@/components/FeedbackSection";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

import { useTheme } from "next-themes";
import { useAuth } from "@/hooks/useAuth";
import { setCurrency, type CurrencyCode, CURRENCIES } from "@/lib/currency";
import { supabase } from "@/integrations/supabase/client";
import { useCurrency } from "@/hooks/useCurrency";
import {
  LOCAL_STORAGE_KEYS,
  SESSION_STORAGE_KEYS,
  DEFAULT_SCORING_WEIGHTS,
  LOAN_DEFAULTS,
  getDefaultStartMonth,
  getDefaultStartYear,
} from "@/config";
import { calculateLoanEMI } from "@/utils/loanCalculations";
import { z } from "zod";

// Helper to format month/year as readable date
const formatDebtFreeDate = (month: number, year: number): string => {
  const date = new Date(year, month - 1);
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
};

// Debt-free note component
interface DebtFreeNoteProps {
  calculation: any;
  calculationWithoutPartPayments: any;
  hasPartPayments: boolean;
  timeSavings: number;
}

const DebtFreeNote = ({ calculation, calculationWithoutPartPayments, hasPartPayments, timeSavings }: DebtFreeNoteProps) => {
  if (!hasPartPayments || !calculation?.schedule?.length) return null;

  const lastEntry = calculation.schedule[calculation.schedule.length - 1];
  const debtFreeDate = formatDebtFreeDate(lastEntry.month, lastEntry.year);

  const originalLastEntry = calculationWithoutPartPayments?.schedule?.length 
    ? calculationWithoutPartPayments.schedule[calculationWithoutPartPayments.schedule.length - 1]
    : null;
  const originalDate = originalLastEntry 
    ? formatDebtFreeDate(originalLastEntry.month, originalLastEntry.year) 
    : null;

  return (
    <div className="text-center text-sm text-muted-foreground bg-financial-success/10 rounded-lg py-3 px-4 border border-financial-success/30">
      <div className="flex items-center justify-center gap-2 text-financial-success font-medium">
        <PartyPopper className="w-4 h-4" />
        <span>
          You will be debt-free by <strong>{debtFreeDate}</strong>
        </span>
      </div>
      {timeSavings > 0 && originalDate && (
        <span className="block text-xs mt-1 opacity-80">
          ({timeSavings} month{timeSavings > 1 ? 's' : ''} earlier than the original {originalDate})
        </span>
      )}
    </div>
  );
};

// Schema for validating URL parameters
const PartPaymentSchema = z.object({
  id: z.string(),
  month: z.number().min(1).max(12),
  year: z.number().min(2000).max(2100),
  amount: z.number().positive(),
  day: z.number().min(1).max(31).optional(),
  frequency: z.enum(['one-time', 'monthly', 'quarterly', 'half-yearly', 'yearly']),
  strategy: z.enum(['reduce-tenure', 'reduce-emi']),
  notes: z.string().optional()
});

const PartPaymentsArraySchema = z.array(PartPaymentSchema);

const Index = () => {
  // Default values (sourced from config)
  const [loanAmount, setLoanAmount] = useState(LOAN_DEFAULTS.LOAN_AMOUNT);
  const [interestRate, setInterestRate] = useState(LOAN_DEFAULTS.INTEREST_RATE);
  const [loanTenure, setLoanTenure] = useState(LOAN_DEFAULTS.TENURE_YEARS);
  const [reducingMethod, setReducingMethod] = useState<"monthly" | "daily">(LOAN_DEFAULTS.REDUCING_METHOD);
  const [startMonth, setStartMonth] = useState<number>(getDefaultStartMonth());
  const [startYear, setStartYear] = useState<number>(getDefaultStartYear());
  const [partPayments, setPartPayments] = useState<PartPayment[]>([]);
  const [calculation, setCalculation] = useState<any>(null);
  const [calculationWithoutPartPayments, setCalculationWithoutPartPayments] = useState<any>(null);
  const [interestSavings, setInterestSavings] = useState<number>(0);
  const [timeSavings, setTimeSavings] = useState<number>(0);
  const [showSchedule, setShowSchedule] = useState(false);
  const [activeTab, setActiveTab] = useState("loan-details");
  const [showPartPayments, setShowPartPayments] = useState(false);
  const [currentLoanId, setCurrentLoanId] = useState<string | null>(null);
  const [currentLoanName, setCurrentLoanName] = useState<string | null>(null);
  const [loadedSnapshot, setLoadedSnapshot] = useState<string | null>(null);
  const openLoadOnLoginRef = useRef<boolean>(false);
  const { user, loading: authLoading } = useAuth();
  const { symbol: currencySymbol, format: formatCurrency } = useCurrency();
  const { theme, setTheme } = useTheme();
  const isDark = theme === "dark";
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);

  // Lock body scroll while mobile drawer is open, close on Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobileMenuOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [mobileMenuOpen]);

  // Load preferred currency from profile on sign-in.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("preferred_currency")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      const code = (data as any)?.preferred_currency as CurrencyCode | undefined;
      if (code && CURRENCIES.some((c) => c.code === code)) {
        setCurrency(code);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Restore / clear active loan session based on auth state
  const sessionRestoredRef = useRef(false);
  useEffect(() => {
    if (authLoading) return;
    if (sessionRestoredRef.current) {
      // On subsequent auth changes, clear loaded-loan metadata on logout
      if (!user) {
        setCurrentLoanId(null);
        setCurrentLoanName(null);
        setLoadedSnapshot(null);
      }
      return;
    }
    sessionRestoredRef.current = true;
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEYS.ACTIVE_LOAN);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s.loanAmount != null) setLoanAmount(s.loanAmount);
      if (s.interestRate != null) setInterestRate(s.interestRate);
      if (s.loanTenure != null) setLoanTenure(s.loanTenure);
      if (s.reducingMethod === "monthly" || s.reducingMethod === "daily") setReducingMethod(s.reducingMethod);
      if (s.startMonth != null) setStartMonth(s.startMonth);
      if (s.startYear != null) setStartYear(s.startYear);
      if (Array.isArray(s.partPayments)) setPartPayments(s.partPayments);
      // Only restore loaded-loan metadata when the user is still logged in
      if (user) {
        if (s.currentLoanId) setCurrentLoanId(s.currentLoanId);
        if (s.currentLoanName) setCurrentLoanName(s.currentLoanName);
        if (s.loadedSnapshot) setLoadedSnapshot(s.loadedSnapshot);
      }
    } catch {}
  }, [user, authLoading]);

  // Persist all loan input fields to sessionStorage so they survive a refresh
  useEffect(() => {
    if (!sessionRestoredRef.current) return;
    try {
      sessionStorage.setItem(
        SESSION_STORAGE_KEYS.ACTIVE_LOAN,
        JSON.stringify({
          currentLoanId,
          currentLoanName,
          loadedSnapshot,
          loanAmount,
          interestRate,
          loanTenure,
          reducingMethod,
          startMonth,
          startYear,
          partPayments,
        })
      );
    } catch {}
  }, [user, currentLoanId, currentLoanName, loadedSnapshot, loanAmount, interestRate, loanTenure, reducingMethod, startMonth, startYear, partPayments]);

  // Get current data for saving
  const getCurrentData = useCallback(() => {
    // Read comparison scenarios from localStorage
    const savedScenarios = localStorage.getItem(LOCAL_STORAGE_KEYS.COMPARISON_SCENARIOS);
    let comparisonScenarios: any[] = [];
    try {
      if (savedScenarios) comparisonScenarios = JSON.parse(savedScenarios);
    } catch {}

    // Read affordability inputs from localStorage
    const savedAffordability = localStorage.getItem(LOCAL_STORAGE_KEYS.AFFORDABILITY_VALUES);
    let affordabilityInputs = {};
    try {
      if (savedAffordability) affordabilityInputs = JSON.parse(savedAffordability);
    } catch {}

    return {
      loanAmount,
      interestRate,
      loanTenure,
      reducingMethod,
      startMonth,
      startYear,
      partPayments,
      comparisonScenarios,
      scoringWeights: { ...DEFAULT_SCORING_WEIGHTS }, // default, will be overridden by component state
      affordabilityInputs,
    };
  }, [loanAmount, interestRate, loanTenure, reducingMethod, startMonth, startYear, partPayments]);

  // Load saved calculation
  const handleLoadCalculation = useCallback((data: any) => {
    setLoanAmount(data.loanAmount);
    setInterestRate(data.interestRate);
    setLoanTenure(data.loanTenure);
    setReducingMethod(data.reducingMethod === "daily" ? "daily" : "monthly");
    setStartMonth(data.startMonth);
    setStartYear(data.startYear);
    setPartPayments(data.partPayments || []);

    // Save comparison scenarios to localStorage for the component to pick up
    if (data.comparisonScenarios && Array.isArray(data.comparisonScenarios)) {
      localStorage.setItem(LOCAL_STORAGE_KEYS.COMPARISON_SCENARIOS, JSON.stringify(data.comparisonScenarios));
    }

    // Save affordability inputs to localStorage
    if (data.affordabilityInputs && typeof data.affordabilityInputs === 'object' && Object.keys(data.affordabilityInputs).length > 0) {
      localStorage.setItem(LOCAL_STORAGE_KEYS.AFFORDABILITY_VALUES, JSON.stringify(data.affordabilityInputs));
    }

    if (data.id && data.name) {
      setCurrentLoanId(data.id);
      setCurrentLoanName(data.name);
    }

    setLoadedSnapshot(JSON.stringify({
      loanAmount: data.loanAmount,
      interestRate: data.interestRate,
      loanTenure: data.loanTenure,
      reducingMethod: data.reducingMethod === "daily" ? "daily" : "monthly",
      startMonth: data.startMonth,
      startYear: data.startYear,
      partPayments: data.partPayments || [],
    }));

    setActiveTab("loan-details");
  }, []);

  const handleSavedAs = useCallback((id: string, name: string) => {
    setCurrentLoanId(id);
    setCurrentLoanName(name);
  }, []);

  // Start a fresh loan session with default values
  const handleNewLoan = useCallback(() => {
    setLoanAmount(LOAN_DEFAULTS.LOAN_AMOUNT);
    setInterestRate(LOAN_DEFAULTS.INTEREST_RATE);
    setLoanTenure(LOAN_DEFAULTS.TENURE_YEARS);
    setReducingMethod(LOAN_DEFAULTS.REDUCING_METHOD);
    setStartMonth(getDefaultStartMonth());
    setStartYear(getDefaultStartYear());
    setPartPayments([]);
    setCurrentLoanId(null);
    setCurrentLoanName(null);
    setLoadedSnapshot(null);
    setActiveTab("loan-details");
  }, []);

  // Build snapshot of currently observable persisted values
  const currentSnapshot = JSON.stringify({
    loanAmount,
    interestRate,
    loanTenure,
    reducingMethod,
    startMonth,
    startYear,
    partPayments,
  });

  const isDirty = loadedSnapshot !== null && loadedSnapshot !== currentSnapshot;

  // Compute a human-readable list of changed fields vs the loaded snapshot
  const changedFields: string[] = (() => {
    if (!isDirty || !loadedSnapshot) return [];
    try {
      const prev = JSON.parse(loadedSnapshot);
      const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
      const diffs: string[] = [];
      if (prev.loanAmount !== loanAmount) diffs.push(`Loan amount: ${formatCurrency(prev.loanAmount)} → ${formatCurrency(loanAmount)}`);
      if (prev.interestRate !== interestRate) diffs.push(`Interest rate: ${prev.interestRate}% → ${interestRate}%`);
      if (prev.loanTenure !== loanTenure) diffs.push(`Tenure: ${prev.loanTenure} yrs → ${loanTenure} yrs`);
      if ((prev.reducingMethod || "monthly") !== reducingMethod) {
        diffs.push(`Interest method: ${(prev.reducingMethod || "monthly") === "daily" ? "Daily" : "Monthly"} → ${reducingMethod === "daily" ? "Daily" : "Monthly"}`);
      }
      if (prev.startMonth !== startMonth || prev.startYear !== startYear) {
        diffs.push(`Start date: ${months[prev.startMonth-1]} ${prev.startYear} → ${months[startMonth-1]} ${startYear}`);
      }
      if (JSON.stringify(prev.partPayments) !== JSON.stringify(partPayments)) {
        const before = (prev.partPayments || []).length;
        const after = partPayments.length;
        diffs.push(before === after ? `Part payments edited (${after})` : `Part payments: ${before} → ${after}`);
      }
      return diffs;
    } catch {
      return [];
    }
  })();

  const handleDiscardChanges = useCallback(() => {
    if (!loadedSnapshot) return;
    try {
      const prev = JSON.parse(loadedSnapshot);
      setLoanAmount(prev.loanAmount);
      setInterestRate(prev.interestRate);
      setLoanTenure(prev.loanTenure);
      setReducingMethod(prev.reducingMethod === "daily" ? "daily" : "monthly");
      setStartMonth(prev.startMonth);
      setStartYear(prev.startYear);
      setPartPayments(prev.partPayments || []);
    } catch {}
  }, [loadedSnapshot]);

  const handleSavedCurrent = useCallback(() => {
    setLoadedSnapshot(JSON.stringify({
      loanAmount,
      interestRate,
      loanTenure,
      reducingMethod,
      startMonth,
      startYear,
      partPayments,
    }));
  }, [loanAmount, interestRate, loanTenure, reducingMethod, startMonth, startYear, partPayments]);

  // Warn before leaving the page if there are unsaved changes to a loaded loan
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);


  // Load data from URL parameters on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const amount = params.get('amount');
    const rate = params.get('rate');
    const tenure = params.get('tenure');
    const month = params.get('startMonth');
    const year = params.get('startYear');
    const payments = params.get('partPayments');
    const method = params.get('reducingMethod');
    const view = params.get('view');

    if (amount) setLoanAmount(Number(amount));
    if (rate) setInterestRate(Number(rate));
    if (tenure) setLoanTenure(Number(tenure));
    if (method === "monthly" || method === "daily") setReducingMethod(method);
    if (month) setStartMonth(Number(month));
    if (year) setStartYear(Number(year));
    if (payments) {
      try {
        const parsed = JSON.parse(payments);
        const validated = PartPaymentsArraySchema.parse(parsed);
        setPartPayments(validated as PartPayment[]);
      } catch (e) {
        // Invalid part payments data in URL - silently ignore and use defaults
        if (import.meta.env.DEV) {
          console.error('Error parsing or validating part payments:', e);
        }
      }
    }
    if (view === 'schedule') {
      setShowSchedule(true);
      setActiveTab("emi-schedule");
    }
  }, []);

  // Auto-calculate whenever loan details or part payments change
  useEffect(() => {
    // Calculate with part payments
    const resultWithPartPayments = calculateLoanEMI(
      loanAmount,
      interestRate,
      loanTenure,
      startMonth,
      startYear,
      partPayments,
      reducingMethod
    );
    setCalculation(resultWithPartPayments);

    // Calculate without part payments (baseline)
    const resultWithoutPartPayments = calculateLoanEMI(
      loanAmount,
      interestRate,
      loanTenure,
      startMonth,
      startYear,
      [],
      reducingMethod
    );
    setCalculationWithoutPartPayments(resultWithoutPartPayments);

    // Calculate savings only if there are part payments
    if (partPayments.length > 0) {
      const savedInterest = resultWithoutPartPayments.totalInterest - resultWithPartPayments.totalInterest;
      const savedMonths = resultWithoutPartPayments.schedule.length - resultWithPartPayments.schedule.length;
      setInterestSavings(savedInterest);
      setTimeSavings(savedMonths);
    } else {
      setInterestSavings(0);
      setTimeSavings(0);
    }
  }, [loanAmount, interestRate, loanTenure, startMonth, startYear, partPayments, reducingMethod]);

  const isScheduleView = new URLSearchParams(window.location.search).get('view') === 'schedule';

  return (
    <div className="min-h-screen glass-background flex flex-col overflow-x-hidden">
      {/* Header */}
      <header className="bg-transparent">
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-0 py-4">
          <div className="page-width min-h-16 rounded-2xl border border-border/70 bg-card/70 px-4 sm:px-5 shadow-sm backdrop-blur-xl flex items-center justify-between gap-2">
            <div className="flex items-center justify-start gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden h-9 w-9 flex items-center justify-center rounded-full bg-muted/80 border border-border flex-shrink-0"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="p-1.5 sm:p-2 bg-gradient-to-r from-financial-primary to-financial-success rounded-lg flex-shrink-0">
                <img src={calculatorIcon} alt="Calculator" className="w-8 h-8 sm:w-10 sm:h-10" />
              </div>
              <div className="text-left min-w-0">
                <h1 className="text-base sm:text-2xl font-bold text-foreground truncate">
                  {isScheduleView ? 'Shared EMI Schedule' : 'Loan Forecast Calculator'}
                </h1>
              </div>
            </div>
            <div className="hidden md:flex flex-col sm:flex-row items-center gap-1 sm:gap-3 flex-shrink-0">
              {currentLoanName && (
                <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-financial-primary/10 border border-financial-primary/30 max-w-[180px]">
                  <FileText className="w-3.5 h-3.5 text-financial-primary flex-shrink-0" />
                  <span className="text-xs font-medium text-foreground truncate" title={currentLoanName}>
                    {currentLoanName}
                  </span>
                  {isDirty && (
                    <>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400 cursor-help">
                            <Circle className="w-2 h-2 fill-current" />
                            Unsaved
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" className="max-w-xs">
                          <p className="font-medium mb-1 text-xs">Unsaved changes:</p>
                          <ul className="text-xs space-y-0.5 list-disc pl-4">
                            {changedFields.map((c, i) => <li key={i}>{c}</li>)}
                          </ul>
                        </TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            onClick={handleDiscardChanges}
                            className="text-muted-foreground hover:text-destructive transition-colors flex-shrink-0"
                            aria-label="Discard changes"
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom">Discard changes</TooltipContent>
                      </Tooltip>
                    </>
                  )}
                </div>
              )}
              <DropdownMenu open={headerMenuOpen} onOpenChange={setHeaderMenuOpen}>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full" aria-label="Open menu">
                    <Menu className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="z-[100] w-56 border border-border bg-background p-2 shadow-xl backdrop-blur-xl">
                  <UserMenu
                    variant="menu"
                    onLoadCalculation={handleLoadCalculation}
                    getCurrentData={getCurrentData}
                    currentLoanId={currentLoanId}
                    currentLoanName={currentLoanName}
                    onSavedAs={handleSavedAs}
                    isDirty={isDirty}
                    onSavedCurrent={handleSavedCurrent}
                    onNewLoan={handleNewLoan}
                    openLoadOnLoginRef={openLoadOnLoginRef}
                    onRequestLogin={() => setShowAuthModal(true)}
                    onCloseDrawer={() => setHeaderMenuOpen(false)}
                  />
                  <DropdownMenuSeparator />
                  <div className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-muted/50">
                    <div className="flex items-center gap-3">
                      {isDark ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
                      <span className="text-sm font-medium">Theme</span>
                    </div>
                    <ThemeToggle variant="slider" />
                  </div>
                  <HowItWorks variant="drawer" onCloseDrawer={() => setHeaderMenuOpen(false)} />
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Drawer - rendered persistently so child modals survive closing */}
      <div className={"md:hidden fixed inset-0 z-[80] transition-all duration-300 " + (mobileMenuOpen ? "pointer-events-auto" : "pointer-events-none")}>
        <div
          className={"absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-300 " + (mobileMenuOpen ? "opacity-100" : "opacity-0")}
          onClick={() => setMobileMenuOpen(false)}
        />
        <aside className={"absolute left-0 top-0 h-full w-72 max-w-[80vw] bg-card shadow-2xl border-r border-border flex flex-col transition-transform duration-300 ease-in-out " + (mobileMenuOpen ? "translate-x-0" : "-translate-x-full")}>
          <div className="flex items-center justify-between px-4 py-4 border-b border-border">
            <h2 className="text-base font-semibold">Menu</h2>
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="h-8 w-8 flex items-center justify-center rounded-full hover:bg-muted"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex flex-col gap-1 p-4">
            {currentLoanName && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-financial-primary/10 border border-financial-primary/30">
                <FileText className="w-3.5 h-3.5 text-financial-primary flex-shrink-0" />
                <span className="text-xs font-medium text-foreground truncate" title={currentLoanName}>
                  {currentLoanName}
                </span>
              </div>
            )}
            <UserMenu
              variant="drawer"
              onLoadCalculation={handleLoadCalculation}
              getCurrentData={getCurrentData}
              currentLoanId={currentLoanId}
              currentLoanName={currentLoanName}
              onSavedAs={handleSavedAs}
              isDirty={isDirty}
              onSavedCurrent={handleSavedCurrent}
              onNewLoan={handleNewLoan}
              openLoadOnLoginRef={openLoadOnLoginRef}
              onRequestLogin={() => setShowAuthModal(true)}
              onCloseDrawer={() => setMobileMenuOpen(false)}
            />
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                setMobileMenuOpen(false);
                setTheme(isDark ? "light" : "dark");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setMobileMenuOpen(false);
                  setTheme(isDark ? "light" : "dark");
                }
              }}
              className="flex items-center justify-between w-full px-3 py-3 rounded-lg hover:bg-muted/50 cursor-pointer"
            >
              <div className="flex items-center gap-3">
                {isDark ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
                <span className="text-sm font-medium">Theme</span>
              </div>
              <div className="pointer-events-none">
                <ThemeToggle variant="slider" />
              </div>
            </div>
            <HowItWorks variant="drawer" onCloseDrawer={() => setMobileMenuOpen(false)} />
          </div>
        </aside>
      </div>

      <AuthModal isOpen={showAuthModal} onClose={() => setShowAuthModal(false)} />

      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-0 py-8 pb-24 md:pb-8">
        {isScheduleView ? (
          /* Schedule-only view for shared links */
          <>
            <div className="mb-8">
              <LoanSummaryCards 
                calculation={calculation} 
                interestSavings={interestSavings}
                timeSavings={timeSavings}
              />
              <DebtFreeNote 
                calculation={calculation}
                calculationWithoutPartPayments={calculationWithoutPartPayments}
                hasPartPayments={partPayments.length > 0}
                timeSavings={timeSavings}
              />
            </div>
            <LoanSummary 
              calculation={calculation}
              partPayments={partPayments}
              setPartPayments={setPartPayments}
              startMonth={startMonth}
              startYear={startYear}
              loanTenure={loanTenure}
              reducingMethod={reducingMethod}
              showSchedule={showSchedule}
              setShowSchedule={setShowSchedule}
              loanAmount={loanAmount}
              interestRate={interestRate}
                reducingMethod={reducingMethod}
              hideActionButtons={true}
            />
          </>
        ) : (
          /* Full calculator view with tabs */
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            {/* Desktop Tab Navigation - Hidden on mobile */}
            <TabsList className="hidden md:grid w-full page-width grid-cols-4 mb-8">
              <TabsTrigger value="loan-details" className="flex flex-row items-center gap-2 py-3">
                <Calculator className="w-5 h-5" />
                <span className="text-sm">Loan Details</span>
              </TabsTrigger>
              <TabsTrigger value="emi-schedule" className="flex flex-row items-center gap-2 py-3">
                <CalendarRange className="w-5 h-5" />
                <span className="text-sm">EMI Schedule</span>
              </TabsTrigger>
              <TabsTrigger value="compare-scenarios" className="flex flex-row items-center gap-2 py-3">
                <Scale className="w-5 h-5 shrink-0" strokeWidth={2.25} />
                <span className="text-sm">Compare Scenarios</span>
              </TabsTrigger>
              <TabsTrigger value="loan-affordability" className="flex flex-row items-center gap-2 py-3">
                <Wallet className="w-5 h-5" />
                <span className="text-sm">Loan Affordability</span>
              </TabsTrigger>
            </TabsList>

            {/* Mobile Bottom Tab Navigation - Fixed at bottom */}
            <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-card/95 backdrop-blur-sm border-t border-border shadow-lg">
              <TabsList className="grid w-full grid-cols-4 h-auto p-0 bg-transparent">
                <TabsTrigger value="loan-details" className="flex flex-col items-center gap-1 py-2 px-1 rounded-none border-0 text-[10px] data-[state=active]:bg-primary/10 data-[state=active]:shadow-none">
                  <Calculator className="w-5 h-5" />
                  <span className="leading-tight text-center">Loan<br/>Details</span>
                </TabsTrigger>
                <TabsTrigger value="emi-schedule" className="flex flex-col items-center gap-1 py-2 px-1 rounded-none border-0 text-[10px] data-[state=active]:bg-primary/10 data-[state=active]:shadow-none">
                  <CalendarRange className="w-5 h-5" />
                  <span className="leading-tight text-center">EMI<br/>Schedule</span>
                </TabsTrigger>
                <TabsTrigger value="compare-scenarios" className="flex flex-col items-center gap-1 py-2 px-1 rounded-none border-0 text-[10px] data-[state=active]:bg-primary/10 data-[state=active]:shadow-none">
                  <Scale className="w-5 h-5" />
                  <span className="leading-tight text-center">Compare<br/>Scenarios</span>
                </TabsTrigger>
                <TabsTrigger value="loan-affordability" className="flex flex-col items-center gap-1 py-2 px-1 rounded-none border-0 text-[10px] data-[state=active]:bg-primary/10 data-[state=active]:shadow-none">
                  <Wallet className="w-5 h-5" />
                  <span className="leading-tight text-center">Loan<br/>Affordability</span>
                </TabsTrigger>
              </TabsList>
            </div>

            {/* Tab 1: Loan Details */}
            <TabsContent value="loan-details" className="w-full page-width space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Left Section - Loan Inputs */}
                <LoanInputSection
                  loanAmount={loanAmount}
                  setLoanAmount={setLoanAmount}
                  interestRate={interestRate}
                  setInterestRate={setInterestRate}
                  loanTenure={loanTenure}
                  setLoanTenure={setLoanTenure}
                  startMonth={startMonth}
                  setStartMonth={setStartMonth}
                  startYear={startYear}
                  setStartYear={setStartYear}
                  reducingMethod={reducingMethod}
                  setReducingMethod={setReducingMethod}
                />

                {/* Right Section - Loan Breakdown Chart */}
                <LoanBreakdownChart calculation={calculation} showSchedule={showSchedule} />
              </div>

              {/* Loan Summary Cards */}
              <LoanSummaryCards 
                calculation={calculation} 
                interestSavings={interestSavings} 
                timeSavings={timeSavings}
              />
              <DebtFreeNote 
                calculation={calculation}
                calculationWithoutPartPayments={calculationWithoutPartPayments}
                hasPartPayments={partPayments.length > 0}
                timeSavings={timeSavings}
              />

              {/* Action Buttons */}
              <div className="flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4">
                <Button
                  onClick={() => setShowPartPayments(!showPartPayments)}
                  variant="outline"
                  className="gap-2 border-financial-primary text-financial-primary hover:bg-financial-primary hover:text-white transition-all duration-300 relative"
                >
                  {showPartPayments ? (
                    <>
                      <ChevronUp className="w-4 h-4" />
                      Hide Part Payments
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      Add Part Payments
                    </>
                  )}
                  {partPayments.length > 0 && (
                    <span className="absolute -top-2 -right-2 bg-financial-primary text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center">
                      {partPayments.length}
                    </span>
                  )}
                </Button>
                <Button
                  onClick={() => {
                    setActiveTab("emi-schedule");
                    setTimeout(() => {
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }, 50);
                  }}
                  variant="outline"
                  className="gap-2 border-financial-success text-financial-success hover:bg-financial-success hover:text-white transition-all duration-300"
                >
                  <CalendarDays className="w-4 h-4" />
                  Show EMI Schedule
                </Button>
              </div>

              {/* Part Payments Section - Conditional */}
              {showPartPayments && (
                <div className="animate-in fade-in slide-in-from-top-4 duration-300">
                  <PartPaymentSection
                    partPayments={partPayments}
                    setPartPayments={setPartPayments}
                    startMonth={startMonth}
                    startYear={startYear}
                    loanTenure={loanTenure}
                    loanSchedule={calculation?.schedule || []}
                  />
                </div>
              )}
            </TabsContent>

            {/* Tab 2: EMI Schedule */}
            <TabsContent value="emi-schedule" className="w-full page-width space-y-8 animate-fade-in">
              <DebtFreeNote 
                calculation={calculation}
                calculationWithoutPartPayments={calculationWithoutPartPayments}
                hasPartPayments={partPayments.length > 0}
                timeSavings={timeSavings}
              />

              {/* EMI Schedule */}
              <LoanSummary 
                calculation={calculation}
                partPayments={partPayments}
                setPartPayments={setPartPayments}
                startMonth={startMonth}
                startYear={startYear}
                loanTenure={loanTenure}
                showSchedule={true}
                setShowSchedule={setShowSchedule}
                loanAmount={loanAmount}
                interestRate={interestRate}
                reducingMethod={reducingMethod}
                hideActionButtons={true}
              />
            </TabsContent>

            {/* Tab 3: Compare Loan Scenarios */}
            <TabsContent value="compare-scenarios" className="w-full page-width space-y-8 animate-fade-in">
              <LoanComparisonSection
                baseAmount={loanAmount}
                baseRate={interestRate}
                baseTenure={loanTenure}
                basePartPayments={partPayments}
                startMonth={startMonth}
                startYear={startYear}
                reducingMethod={reducingMethod}
              />
            </TabsContent>

            {/* Tab 4: Loan Affordability */}
            <TabsContent value="loan-affordability" className="w-full page-width space-y-8 animate-fade-in">
              <LoanAffordabilityCalculator />
            </TabsContent>
          </Tabs>
        )}

        {/* Feedback Section */}
        <FeedbackSection />
      </div>

      {/* Footer */}
      <Footer />
    </div>
  );
};

export default Index;
