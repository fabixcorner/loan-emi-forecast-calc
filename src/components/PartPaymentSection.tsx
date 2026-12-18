import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Plus, Clock, TrendingDown, Edit2, X, MessageSquare, Trash } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { cn } from "@/lib/utils";
import { useCurrency } from "@/hooks/useCurrency";

const FieldLabel = ({
  label,
  align = "center"
}: {
  label: string;
  align?: "center" | "top";
}) => (
  <Label className={cn(
    "text-sm text-muted-foreground w-20 shrink-0 flex gap-1",
    align === "top" ? "items-start pt-2" : "items-center"
  )}>
    <span className="leading-tight">{label}</span>
  </Label>
);


export interface PartPayment {
  id: string;
  month: number;
  year: number;
  day?: number;
  amount: number;
  frequency: 'one-time' | 'monthly' | 'quarterly' | 'half-yearly' | 'yearly';
  strategy: 'reduce-tenure' | 'reduce-emi';
  notes?: string;
}

interface PartPaymentSectionProps {
  partPayments: PartPayment[];
  setPartPayments: (payments: PartPayment[]) => void;
  startMonth: number;
  startYear: number;
  loanTenure: number;
  loanSchedule: {
    month: number;
    year: number;
    remainingBalance: number;
  }[];
}

export const PartPaymentSection = ({
  partPayments,
  setPartPayments,
  startMonth,
  startYear,
  loanTenure,
  loanSchedule,
}: PartPaymentSectionProps) => {
  const [newPayment, setNewPayment] = useState<Omit<PartPayment, 'id'>>({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    day: new Date().getDate(),
    amount: 100000,
    frequency: 'one-time',
    strategy: 'reduce-tenure',
    notes: '',
  });
  const [editingId, setEditingId] = useState<string | null>(null);

  // Check if current month/year would create a duplicate (excluding the one being edited)
  const isDuplicate = partPayments.some(
    (payment) => payment.id !== editingId && payment.month === newPayment.month && payment.year === newPayment.year
  );

  const addPartPayment = () => {
    // Early duplicate guard
    if (isDuplicate) {
      return;
    }
    if (newPayment.amount > 0) {
      // Get actual end date from loan schedule (accounts for existing part payments)
      const lastScheduleEntry = loanSchedule[loanSchedule.length - 1];
      const endMonth = lastScheduleEntry?.month || startMonth;
      const endYear = lastScheduleEntry?.year || startYear;
      
      // Convert dates to comparable values (year * 12 + month)
      const paymentDate = newPayment.year * 12 + newPayment.month;
      const startDate = startYear * 12 + startMonth;
      const endDate = endYear * 12 + endMonth;
      
      // Validate if payment date is within actual remaining loan schedule
      if (paymentDate < startDate || paymentDate > endDate) {
        toast.error("Invalid Part Payment Date", {
          description: `Part payments are accepted only between ${getMonthName(startMonth)} ${startYear} and ${getMonthName(endMonth)} ${endYear}. Loan ends at ${getMonthName(endMonth)} ${endYear} with current part payments.`,
        });
        return;
      }
      
      // Check for duplicate date with other existing payments (excluding current payment if editing)
      const conflictingPayment = partPayments.find(
        payment => payment.id !== editingId && 
                   payment.month === newPayment.month && 
                   payment.year === newPayment.year
      );
      
      if (conflictingPayment) {
        toast.error("Duplicate Part Payment Date", {
          description: `A part payment already exists for ${getMonthName(newPayment.month)} ${newPayment.year}. Please choose a different date or edit the existing payment.`,
        });
        return;
      }
      
      // Find the remaining balance for the specified month and year
      const scheduleEntry = loanSchedule.find(
        (entry) => entry.month === newPayment.month && entry.year === newPayment.year
      );
      
      if (!scheduleEntry) {
        toast.error("Invalid Part Payment Date", {
          description: `No remaining balance for ${getMonthName(newPayment.month)} ${newPayment.year}. Loan ends at ${getMonthName(endMonth)} ${endYear} with current part payments.`,
        });
        return;
      }
      
      // Calculate total existing payment amount for this month (excluding current payment if editing)
      const existingPaymentAmount = partPayments
        .filter(p => p.id !== editingId && p.month === newPayment.month && p.year === newPayment.year)
        .reduce((sum, p) => sum + p.amount, 0);
      
      // Check if new amount plus existing payments exceed remaining balance
      if (newPayment.amount + existingPaymentAmount >= scheduleEntry.remainingBalance) {
        toast.error("Invalid Part Payment Amount", {
          description: `Amount ${existingPaymentAmount > 0 ? `(including existing payment of ${formatAmount(existingPaymentAmount)}) ` : ''}exceeds remaining loan amount of ${formatAmount(scheduleEntry.remainingBalance)} for ${getMonthName(newPayment.month)} ${newPayment.year}`,
        });
        return;
      }
      
      if (editingId) {
        // Update existing payment
        const updatedPayments = partPayments.map(payment => 
          payment.id === editingId ? { ...newPayment, id: editingId } : payment
        ).sort((a, b) => {
          if (a.year !== b.year) {
            return a.year - b.year;
          }
          return a.month - b.month;
        });
        setPartPayments(updatedPayments);
        toast.success("Part Payment Updated", {
          description: `Updated payment for ${getMonthName(newPayment.month)} ${newPayment.year}`,
        });
      } else {
        // Add new payment
        const id = Date.now().toString();
        const updatedPayments = [...partPayments, { ...newPayment, id }].sort((a, b) => {
          if (a.year !== b.year) {
            return a.year - b.year;
          }
          return a.month - b.month;
        });
        setPartPayments(updatedPayments);
      }
      
      // Reset form
      setNewPayment({
      ...resetNewPaymentDate(),
        amount: 100000,
        frequency: 'one-time',
        strategy: 'reduce-tenure',
        notes: '',
      });
      setEditingId(null);
    }
  };

  const editPartPayment = (payment: PartPayment) => {
    setNewPayment({
      month: payment.month,
      year: payment.year,
      day: payment.day ?? 1,
      amount: payment.amount,
      frequency: payment.frequency,
      strategy: payment.strategy,
      notes: payment.notes || '',
    });
    setEditingId(payment.id);
  };

  const cancelEdit = () => {
    setNewPayment({
        ...resetNewPaymentDate(),
      amount: 100000,
      frequency: 'one-time',
      strategy: 'reduce-tenure',
      notes: '',
    });
    setEditingId(null);
  };

  const removePartPayment = (id: string) => {
    setPartPayments(partPayments.filter(payment => payment.id !== id));
  };

  const clearAllPartPayments = () => {
    if (partPayments.length === 0) return;
    const confirmed = window.confirm(
      `Remove all ${partPayments.length} scheduled part payment${partPayments.length > 1 ? 's' : ''}? This cannot be undone.`
    );
    if (!confirmed) return;
    setPartPayments([]);
    cancelEdit();
    toast.success("Part Payments Cleared", {
      description: "All scheduled part payments have been removed.",
    });
  };

  const getYearOptions = () => {
    // Get actual end date from loan schedule (accounts for existing part payments)
    const lastScheduleEntry = loanSchedule[loanSchedule.length - 1];
    const endYear = lastScheduleEntry?.year || startYear;
    
    const years = [];
    for (let year = startYear; year <= endYear; year++) {
      years.push(year);
    }
    return years;
  };

  const getMonthOptions = () => {
    // Get actual end date from loan schedule (accounts for existing part payments)
    const lastScheduleEntry = loanSchedule[loanSchedule.length - 1];
    const endMonth = lastScheduleEntry?.month || startMonth;
    const endYear = lastScheduleEntry?.year || startYear;
    
    const months = [];
    
    for (let i = 1; i <= 12; i++) {
      // If selected year is start year, only show months from startMonth onwards
      if (newPayment.year === startYear && i < startMonth) {
        continue;
      }
      // If selected year is end year, only show months up to endMonth
      if (newPayment.year === endYear && i > endMonth) {
        continue;
      }
      months.push(i);
    }
    
    return months;
  };

  const getDayOptions = () => {
    const daysInMonth = new Date(newPayment.year, newPayment.month, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, index) => index + 1);
  };

  const setPaymentMonth = (month: number) => {
    const maxDay = new Date(newPayment.year, month, 0).getDate();
    setNewPayment((prev) => ({ ...prev, month, day: Math.min(prev.day ?? 1, maxDay) }));
  };

  const setPaymentYear = (year: number) => {
    const maxDay = new Date(year, newPayment.month, 0).getDate();
    setNewPayment((prev) => ({ ...prev, year, day: Math.min(prev.day ?? 1, maxDay) }));
  };

  const resetNewPaymentDate = () => ({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    day: new Date().getDate(),
  });

  const getMonthName = (month: number) => {
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return months[month - 1];
  };

  const { formatCompact: formatAmount, symbol: currencySymbol } = useCurrency();

  return (
    <Card className="h-fit bg-card shadow-card border border-border">
      <CardHeader className="bg-gradient-to-r from-financial-success to-financial-primary text-primary-foreground rounded-t-lg py-3">
        <CardTitle className="text-xl font-semibold">Part Payment Adjustments</CardTitle>
      </CardHeader>
      <CardContent className="p-6">
        <div className="grid grid-cols-2 gap-6">
          {/* Add New Part Payment */}
          <div className="space-y-4 p-4 bg-muted/50 rounded-lg">
            {editingId && (
              <div className="flex items-center justify-between">
                <h4 className="font-medium text-foreground">Edit Part Payment</h4>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={cancelEdit}
                  className="h-8 text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4 mr-1" />
                  Cancel
                </Button>
              </div>
            )}
            
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <FieldLabel label="Date" align="top" />
                <div className="flex-1 space-y-1">
                  <div className="grid grid-cols-2 gap-3">
                    <Select 
                      value={newPayment.month.toString()} 
                      onValueChange={(value) => setPaymentMonth(parseInt(value))}
                    >
                      <SelectTrigger className={`h-9 ${isDuplicate ? 'border-destructive ring-1 ring-destructive' : ''}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {getMonthOptions().map((month) => (
                          <SelectItem key={month} value={month.toString()}>
                            {getMonthName(month)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    
                    <Select 
                      value={newPayment.year.toString()} 
                      onValueChange={(value) => setPaymentYear(parseInt(value))}
                    >
                      <SelectTrigger className={`h-9 ${isDuplicate ? 'border-destructive ring-1 ring-destructive' : ''}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {getYearOptions().map((year) => (
                          <SelectItem key={year} value={year.toString()}>
                            {year}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground w-16 shrink-0">Day of month</span>
                    <Select
                      value={(newPayment.day ?? 1).toString()}
                      onValueChange={(value) => setNewPayment((prev) => ({ ...prev, day: parseInt(value) }))}
                    >
                      <SelectTrigger className="h-9" aria-label="Part payment day">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {getDayOptions().map((day) => (
                          <SelectItem key={day} value={day.toString()}>{day}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {isDuplicate && (
                    <p className="text-xs text-destructive font-medium">
                      A part payment already exists for {getMonthName(newPayment.month)} {newPayment.year}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <FieldLabel label="Amount" />
                <Input
                  type="number"
                  value={newPayment.amount}
                  onChange={(e) => setNewPayment(prev => ({ ...prev, amount: Number(e.target.value) }))}
                  className="h-9"
                  min={50000}
                  step={10000}
                  placeholder={currencySymbol}
                />
              </div>

              <div className="flex items-center gap-3">
                <FieldLabel label="Frequency" />
                <Select
                  value={newPayment.frequency} 
                  onValueChange={(value: 'one-time' | 'monthly' | 'quarterly' | 'half-yearly' | 'yearly') => setNewPayment(prev => ({ ...prev, frequency: value }))}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="one-time">One-time</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="quarterly">Quarterly</SelectItem>
                    <SelectItem value="half-yearly">Half-Yearly</SelectItem>
                    <SelectItem value="yearly">Yearly</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-3">
                <FieldLabel label="Strategy" />
                <div className="flex gap-2 flex-1">
                  <Button
                    type="button"
                    variant={newPayment.strategy === 'reduce-tenure' ? 'default' : 'outline'}
                    onClick={() => setNewPayment({ ...newPayment, strategy: 'reduce-tenure' })}
                    className="flex-1"
                    size="sm"
                  >
                    <Clock className="w-4 h-4 mr-1" />
                    Tenure
                  </Button>
                  <Button
                    type="button"
                    variant={newPayment.strategy === 'reduce-emi' ? 'default' : 'outline'}
                    onClick={() => setNewPayment({ ...newPayment, strategy: 'reduce-emi' })}
                    className="flex-1"
                    size="sm"
                  >
                    <TrendingDown className="w-4 h-4 mr-1" />
                    EMI
                  </Button>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <FieldLabel label="Notes" align="top" />
                <Textarea
                  value={newPayment.notes || ''}
                  onChange={(e) => setNewPayment(prev => ({ ...prev, notes: e.target.value }))}
                  className="min-h-[60px] text-sm"
                  placeholder="Add a note (e.g., Bonus, Tax refund, etc.)"
                />
              </div>
            </div>
            
            <Button 
              onClick={addPartPayment} 
              disabled={isDuplicate || newPayment.amount <= 0}
              className="w-full h-9 bg-financial-success hover:bg-financial-success/90 disabled:opacity-50 disabled:cursor-not-allowed"
              size="sm"
            >
              {editingId ? (
                <>
                  <Edit2 className="w-4 h-4 mr-2" />
                  Update Payment
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 mr-2" />
                  Add Payment
                </>
              )}
            </Button>
          </div>

          {/* Existing Part Payments */}
          <div className="space-y-3 p-4 bg-muted/50 rounded-lg">
            <div className="flex items-center justify-between">
              <h4 className="font-medium text-foreground">Scheduled Part Payments</h4>
              {partPayments.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearAllPartPayments}
                  className="h-7 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  <Trash className="w-3.5 h-3.5 mr-1" />
                  Clear all
                </Button>
              )}
            </div>
            {partPayments.length > 0 ? (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {partPayments.map((payment) => (
                  <div 
                    key={payment.id}
                    className="flex items-center justify-between p-3 bg-financial-card border border-financial-border rounded-lg animate-fade-in"
                  >
                     <div className="flex-1">
                      <div className="text-sm font-medium text-foreground">
                        {getMonthName(payment.month)} {payment.day ?? 1}, {payment.year}
                      </div>
                      <div className="text-xs text-muted-foreground flex items-center gap-2">
                        <span>{formatAmount(payment.amount)} • {payment.frequency === 'one-time' ? 'One-time' : payment.frequency === 'half-yearly' ? 'Half-Yearly' : payment.frequency.charAt(0).toUpperCase() + payment.frequency.slice(1)}</span>
                        <span className="flex items-center gap-1">
                          {payment.strategy === 'reduce-tenure' ? (
                            <>
                              <Clock className="w-3 h-3" />
                              <span>Tenure</span>
                            </>
                          ) : (
                            <>
                              <TrendingDown className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              <span>EMI</span>
                            </>
                          )}
                        </span>
                      </div>
                      {payment.notes && (
                        <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                          <MessageSquare className="w-3 h-3" />
                          <span className="truncate max-w-[180px]">{payment.notes}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => editPartPayment(payment)}
                        className="h-8 w-8 p-0 text-primary hover:text-primary"
                      >
                        <Edit2 className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removePartPayment(payment.id)}
                        className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center justify-center py-8 text-muted-foreground text-sm">
                No part payments scheduled yet
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
