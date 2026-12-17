import { describe, expect, it } from "vitest";
import { calculateLoanEMI } from "./loanCalculations";
import type { PartPayment } from "@/components/PartPaymentSection";

const payment = (day: number): PartPayment => ({
  id: `payment-${day}`,
  month: 1,
  year: 2024,
  day,
  amount: 20_000,
  frequency: "one-time",
  strategy: "reduce-tenure",
});

describe("reducing balance methods", () => {
  it("keeps existing monthly calculations unchanged and as the default", () => {
    const defaultResult = calculateLoanEMI(100_000, 12, 1, 1, 2025);
    const monthlyResult = calculateLoanEMI(100_000, 12, 1, 1, 2025, [], "monthly");

    expect(defaultResult).toEqual(monthlyResult);
    expect(defaultResult.emi).toBeCloseTo(8_884.8788678, 5);
    expect(defaultResult.totalInterest).toBeCloseTo(6_618.546414, 5);
  });

  it("uses the leap-year daily interest denominator for a January billing period", () => {
    const result = calculateLoanEMI(100_000, 12, 1, 1, 2024, [], "daily");
    expect(result.schedule[0].interestAmount).toBeCloseTo(100_000 * 0.12 * 31 / 366, 8);
  });

  it("reduces daily interest according to the exact part-payment date", () => {
    const early = calculateLoanEMI(100_000, 12, 1, 1, 2024, [payment(2)], "daily");
    const later = calculateLoanEMI(100_000, 12, 1, 1, 2024, [payment(20)], "daily");

    expect(early.schedule[0].partPayment).toBe(20_000);
    expect(later.schedule[0].partPayment).toBe(20_000);
    expect(later.schedule[0].interestAmount - early.schedule[0].interestAmount)
      .toBeCloseTo(18 * 20_000 * 0.12 / 366, 8);
  });

  it("keeps the existing monthly result independent of the selected payment day", () => {
    const dayTwo = calculateLoanEMI(100_000, 12, 1, 1, 2024, [payment(2)], "monthly");
    const dayTwenty = calculateLoanEMI(100_000, 12, 1, 1, 2024, [payment(20)], "monthly");
    expect(dayTwo).toEqual(dayTwenty);
  });
});