import Decimal from "decimal.js";
import { allocateEqually, toDecimal } from "./money";

/**
 * Compute exact decimal-safe participant owed amounts for EQUAL, EXACT, PERCENTAGE, or SHARES splits.
 * Guarantees that the sum of returned `owedAmount` values equals `totalAmount` exactly to the cent.
 */
export function calculateExpenseSplits({ totalAmount, splitMethod, participants }) {
  const total = toDecimal(totalAmount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  if (total.lte(0)) {
    throw new Error("Expense amount must be greater than zero.");
  }
  if (!Array.isArray(participants) || participants.length === 0) {
    throw new Error("At least one participant is required.");
  }

  if (splitMethod === "EQUAL") {
    const shares = allocateEqually(total.toNumber(), participants.length);
    return participants.map((p, idx) => ({
      userId: p.userId,
      owedAmount: shares[idx],
      shareValue: 1,
    }));
  }

  if (splitMethod === "EXACT") {
    const computed = participants.map((p) => ({
      userId: p.userId,
      owedAmount: toDecimal(p.value || 0).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
      shareValue: toDecimal(p.value || 0).toDecimalPlaces(2).toNumber(),
    }));
    const sum = computed.reduce((acc, c) => acc.plus(c.owedAmount), new Decimal(0));
    if (sum.minus(total).abs().gt(0.01)) {
      throw new Error(
        `Exact split amounts (${sum.toFixed(2)}) must add up to the expense total (${total.toFixed(2)}).`
      );
    }
    return computed;
  }

  if (splitMethod === "PERCENTAGE") {
    const pctSum = participants.reduce((acc, p) => acc.plus(toDecimal(p.value || 0)), new Decimal(0));
    if (pctSum.minus(100).abs().gt(0.01)) {
      throw new Error(`Percentages (${pctSum.toFixed(2)}%) must add up to 100%.`);
    }

    const totalCents = total.times(100).round().toNumber();
    let allocatedCents = 0;
    const rows = participants.map((p, idx) => {
      const pct = toDecimal(p.value || 0);
      const cents =
        idx === participants.length - 1
          ? totalCents - allocatedCents
          : Math.round((totalCents * pct.toNumber()) / 100);
      allocatedCents += cents;
      return {
        userId: p.userId,
        owedAmount: new Decimal(cents).dividedBy(100).toDecimalPlaces(2).toNumber(),
        shareValue: pct.toDecimalPlaces(4).toNumber(),
      };
    });
    return rows;
  }

  if (splitMethod === "SHARES") {
    const totalShares = participants.reduce(
      (acc, p) => acc.plus(toDecimal(p.value || 0)),
      new Decimal(0)
    );
    if (totalShares.lte(0)) {
      throw new Error("Total shares must be greater than zero.");
    }

    const totalCents = total.times(100).round().toNumber();
    let allocatedCents = 0;
    return participants.map((p, idx) => {
      const share = toDecimal(p.value || 0);
      const cents =
        idx === participants.length - 1
          ? totalCents - allocatedCents
          : Math.round((totalCents * share.toNumber()) / totalShares.toNumber());
      allocatedCents += cents;
      return {
        userId: p.userId,
        owedAmount: new Decimal(cents).dividedBy(100).toDecimalPlaces(2).toNumber(),
        shareValue: share.toDecimalPlaces(4).toNumber(),
      };
    });
  }

  throw new Error(`Unsupported split method: ${splitMethod}`);
}

/**
 * Compute each member's net balance:
 * Net balance = Total paid - Total share owed + Confirmed settlements paid - Confirmed settlements received.
 */
export function computeMemberBalances({ members, expenses, settlements = [] }) {
  const map = new Map();

  for (const m of members) {
    const uid = m.userId || m.id;
    map.set(uid, {
      userId: uid,
      name: m.user?.name || m.name || "Member",
      image: m.user?.image || m.image || null,
      totalPaid: new Decimal(0),
      totalOwed: new Decimal(0),
      netBalance: 0,
    });
  }

  for (const exp of expenses) {
    if (exp.isShared === false) continue;

    if (!map.has(exp.paidById)) {
      map.set(exp.paidById, {
        userId: exp.paidById,
        name: exp.paidBy?.name || "Member",
        image: exp.paidBy?.image || null,
        totalPaid: new Decimal(0),
        totalOwed: new Decimal(0),
        netBalance: 0,
      });
    }
    map.get(exp.paidById).totalPaid = map
      .get(exp.paidById)
      .totalPaid.plus(toDecimal(exp.convertedAmount));

    for (const split of exp.splits || []) {
      if (!map.has(split.userId)) {
        map.set(split.userId, {
          userId: split.userId,
          name: split.user?.name || "Member",
          image: split.user?.image || null,
          totalPaid: new Decimal(0),
          totalOwed: new Decimal(0),
          netBalance: 0,
        });
      }
      map.get(split.userId).totalOwed = map
        .get(split.userId)
        .totalOwed.plus(toDecimal(split.owedAmount));
    }
  }

  const settlementAdj = new Map();
  for (const st of settlements) {
    if (st.status !== "CONFIRMED") continue;
    const amt = toDecimal(st.amount);
    settlementAdj.set(st.fromUserId, (settlementAdj.get(st.fromUserId) || new Decimal(0)).plus(amt));
    settlementAdj.set(st.toUserId, (settlementAdj.get(st.toUserId) || new Decimal(0)).minus(amt));
  }

  return Array.from(map.values()).map((row) => {
    const adj = settlementAdj.get(row.userId) || new Decimal(0);
    const net = row.totalPaid.minus(row.totalOwed).plus(adj).toDecimalPlaces(2);
    return {
      userId: row.userId,
      name: row.name,
      image: row.image,
      totalPaid: row.totalPaid.toDecimalPlaces(2).toNumber(),
      totalOwed: row.totalOwed.toDecimalPlaces(2).toNumber(),
      netBalance: net.toNumber(),
    };
  });
}

/**
 * Greedy settlement matching algorithm: pairs largest debtor with largest creditor
 * to produce minimal suggested reimbursement transactions.
 */
export function computeGreedySettlements(balances) {
  const creditors = [];
  const debtors = [];

  for (const b of balances) {
    const net = toDecimal(b.netBalance).toDecimalPlaces(2);
    if (net.gt(0.01)) {
      creditors.push({ userId: b.userId, name: b.name, amount: net });
    } else if (net.lt(-0.01)) {
      debtors.push({ userId: b.userId, name: b.name, amount: net.abs() });
    }
  }

  creditors.sort((a, b) => b.amount.minus(a.amount).toNumber());
  debtors.sort((a, b) => b.amount.minus(a.amount).toNumber());

  const suggestions = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const transfer = Decimal.min(debtor.amount, creditor.amount).toDecimalPlaces(2);

    if (transfer.gt(0.01)) {
      suggestions.push({
        fromUserId: debtor.userId,
        fromName: debtor.name,
        toUserId: creditor.userId,
        toName: creditor.name,
        amount: transfer.toNumber(),
      });
    }

    debtor.amount = debtor.amount.minus(transfer).toDecimalPlaces(2);
    creditor.amount = creditor.amount.minus(transfer).toDecimalPlaces(2);

    if (debtor.amount.lte(0.01)) i += 1;
    if (creditor.amount.lte(0.01)) j += 1;
  }

  return suggestions;
}
