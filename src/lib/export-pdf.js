"use client";

import { jsPDF } from "jspdf";
import { formatMoney } from "./money";
import { formatDateRange } from "./utils";

/**
 * Generate and download a structured itinerary PDF document.
 */
export function downloadItineraryPdf(trip, days) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = 48;

  const ensureSpace = (needed = 40) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(4, 120, 87);
  doc.text("TripCraft AI — Travel Itinerary", 40, y);
  y += 24;

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(trip.title || "Trip Plan", 40, y);
  y += 18;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${trip.originName} -> ${trip.destinationName}  |  ${formatDateRange(trip.startDate, trip.endDate)}`,
    40,
    y
  );
  y += 14;
  doc.text(
    `Budget: ${formatMoney(trip.totalBudget, trip.currency)}  |  Estimated Activities: ${formatMoney(trip.estimatedTotalCost, trip.currency)}`,
    40,
    y
  );
  y += 22;

  for (const day of days) {
    ensureSpace(64);
    doc.setFillColor(241, 245, 249);
    doc.rect(40, y - 12, pageWidth - 80, 24, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Day ${day.dayNumber}: ${day.title} (${new Date(day.date).toLocaleDateString()})`,
      48,
      y + 4
    );
    y += 24;

    for (const act of day.activities || []) {
      ensureSpace(44);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      const timeLabel = act.startTime ? `${act.startTime} - ${act.endTime || ""}` : "Flexible";
      doc.text(`${timeLabel}  |  ${act.title}`, 48, y);

      doc.setFont("helvetica", "normal");
      doc.setTextColor(4, 120, 87);
      doc.text(
        formatMoney(act.estimatedCost || 0, act.currency || trip.currency),
        pageWidth - 48,
        y,
        { align: "right" }
      );
      y += 13;

      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      const locLine = doc.splitTextToSize(
        `${act.locationName}${act.notes ? ` — Note: ${act.notes}` : ""}`,
        pageWidth - 96
      );
      doc.text(locLine, 56, y);
      y += locLine.length * 11 + 8;
    }
    y += 10;
  }

  doc.save(`${(trip.title || "tripcraft-itinerary").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`);
}

/**
 * Generate and download an expense statement PDF.
 */
export function downloadExpensesPdf(trip, expenses, settlements = []) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = 48;

  const ensureSpace = (needed = 36) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(4, 120, 87);
  doc.text(`Expense Statement — ${trip.title}`, 40, y);
  y += 22;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`Currency: ${trip.currency}  |  Generated: ${new Date().toLocaleDateString()}`, 40, y);
  y += 24;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text("Recorded Expenses", 40, y);
  y += 16;

  for (const exp of expenses) {
    ensureSpace(30);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    const dateStr = new Date(exp.expenseDate).toLocaleDateString();
    doc.text(`${dateStr}  |  ${exp.title} (${exp.category}) — Paid by ${exp.paidBy?.name || "Member"}`, 40, y);
    doc.text(formatMoney(exp.convertedAmount, trip.currency), pageWidth - 40, y, {
      align: "right",
    });
    y += 16;
  }

  if (settlements.length > 0) {
    y += 14;
    ensureSpace(40);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Suggested Settlements", 40, y);
    y += 16;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    for (const s of settlements) {
      ensureSpace(22);
      doc.text(
        `${s.fromName} owes ${s.toName}: ${formatMoney(s.amount, trip.currency)}`,
        40,
        y
      );
      y += 14;
    }
  }

  doc.save(`expenses-${trip.id}.pdf`);
}
