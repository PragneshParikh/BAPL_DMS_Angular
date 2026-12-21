export interface DealerLedgerEntry {
  voucherNo: string | null;
  voucherDate: string | null;
  particulars: string | null;
  drAmt: number | null;
  crAmt: number | null;
  closingAmt: number | null;
  branchName: string | null;
  productGroupName: string | null;
  dealerCode?: string;
  dealerName?: string;
  isOpeningBalance?: boolean;
}

export interface DealerLedgerDealer {
  dealerCode: string;
  dealerName: string;
  erpPartyCode: string | null;
}

export function buildDealerLedgerStatement(
  entries: DealerLedgerEntry[],
  fromDate: string,
  toDate: string,
  dealer: DealerLedgerDealer
): DealerLedgerEntry[] {
  const openingEntry = entries.find(entry =>
    (entry.particulars ?? '').trim().toLowerCase().startsWith('opening')
  );
  let runningBalance = openingEntry?.closingAmt ?? 0;
  const transactions = entries
    .filter(entry =>
      !(entry.particulars ?? '').trim().toLowerCase().startsWith('opening') &&
      !!entry.voucherDate
    )
    .map(entry => ({
      entry,
      date: entry.voucherDate!.slice(0, 10)
    }))
    .filter(item => item.date <= toDate)
    .sort((left, right) => left.date.localeCompare(right.date));

  const statement: DealerLedgerEntry[] = [];
  let transactionIndex = 0;
  let month = new Date(`${fromDate.slice(0, 7)}-01T00:00:00`);
  const lastMonth = new Date(`${toDate.slice(0, 7)}-01T00:00:00`);

  while (month <= lastMonth) {
    const monthStart = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-01`;
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    const monthEnd = new Date(nextMonth.getTime() - 86400000);
    const monthEndDate = [
      monthEnd.getFullYear(),
      String(monthEnd.getMonth() + 1).padStart(2, '0'),
      String(monthEnd.getDate()).padStart(2, '0')
    ].join('-');
    const visibleStart = monthStart < fromDate ? fromDate : monthStart;

    while (transactionIndex < transactions.length &&
      transactions[transactionIndex].date < visibleStart) {
      const entry = transactions[transactionIndex].entry;
      runningBalance += (entry.drAmt ?? 0) - (entry.crAmt ?? 0);
      transactionIndex++;
    }

    const previousDay = new Date(`${visibleStart}T00:00:00`);
    previousDay.setDate(previousDay.getDate() - 1);
    const previousDayText = [
      previousDay.getFullYear(),
      String(previousDay.getMonth() + 1).padStart(2, '0'),
      String(previousDay.getDate()).padStart(2, '0')
    ].join('-');

    statement.push({
      voucherNo: null,
      voucherDate: visibleStart,
      particulars: `Opening balance (through ${previousDayText})`,
      drAmt: null,
      crAmt: null,
      closingAmt: runningBalance,
      branchName: null,
      productGroupName: null,
      dealerCode: dealer.dealerCode,
      dealerName: dealer.dealerName,
      isOpeningBalance: true
    });

    while (transactionIndex < transactions.length &&
      transactions[transactionIndex].date <= monthEndDate &&
      transactions[transactionIndex].date <= toDate) {
      const entry = transactions[transactionIndex].entry;
      runningBalance += (entry.drAmt ?? 0) - (entry.crAmt ?? 0);
      statement.push({
        ...entry,
        closingAmt: runningBalance,
        dealerCode: dealer.dealerCode,
        dealerName: dealer.dealerName
      });
      transactionIndex++;
    }

    month = nextMonth;
  }

  return statement;
}
