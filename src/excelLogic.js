import * as XLSX from 'xlsx';
import { parseMoney, parseDate, createId, createDeterministicImportId } from './utils';

const findHeaderRow = (rawData, terms) => {
  for (let i = 0; i < Math.min(20, rawData.length); i += 1) {
    const rowStr = (rawData[i] || []).join(' ');
    if (terms.some((term) => rowStr.includes(term))) {
      const matchCount = terms.filter((term) => rowStr.includes(term)).length;
      if (matchCount >= Math.max(1, terms.length - 1)) return i;
    }
  }
  return -1;
};

export const processBankFile = async (event, selectedBankName) => {
  const files = Array.from(event?.target?.files || []);
  if (!files.length) return [];

  const results = [];

  for (const file of files) {
    const result = {
      fileName: file.name,
      detectedType: 'לא זוהה',
      newItems: {
        investments: [],
        loans: [],
        standingOrders: [],
        expenses: [],
        incomes: []
      },
      historyEntry: null,
      errors: []
    };

    try {
      const data = new Uint8Array(await file.arrayBuffer());
      const workbook = XLSX.read(data, { type: 'array' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawData = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: false });

      if (!rawData.length) {
        result.errors.push('הקובץ ריק');
        results.push(result);
        continue;
      }

      const batchId = createId();
      const importTime = new Date().toISOString();
      let headerRow = -1;

      if ((headerRow = findHeaderRow(rawData, ['שם נייר', 'שווי', 'מספר נייר'])) !== -1) {
        result.detectedType = 'שוק ההון';
        const rows = rawData.slice(headerRow + 1);
        const headers = rawData[headerRow];
        const nameIdx = headers.findIndex((h) => String(h).includes('שם נייר'));
        const valIdx = headers.findIndex((h) => String(h).includes('שווי'));

        rows.forEach((row) => {
          const name = row[nameIdx];
          const val = parseMoney(row[valIdx]);
          if (name && val > 0 && String(name) !== 'סה"כ') {
            result.newItems.investments.push({
              id: createDeterministicImportId('investment', file.name, name, val),
              batchId,
              name,
              currentValue: val,
              originalAmount: val,
              lastUpdated: importTime
            });
          }
        });
      } else if ((headerRow = findHeaderRow(rawData, ['שם הלוואה', 'יתרת חוב'])) !== -1) {
        result.detectedType = 'הלוואות';
        const rows = rawData.slice(headerRow + 1);
        const headers = rawData[headerRow];
        const nameIdx = headers.findIndex((h) => String(h).includes('שם הלוואה'));
        const balanceIdx = headers.findIndex((h) => String(h).includes('יתרת חוב') || String(h).includes('יתרה לסילוק'));
        const monthlyIdx = headers.findIndex((h) => String(h).includes('סכום תשלום קרוב') || String(h).includes('החזר'));
        const dateIdx = headers.findIndex((h) => String(h).includes('מועד') || String(h).includes('תאריך פירעון'));

        rows.forEach((row) => {
          const name = row[nameIdx];
          const balance = parseMoney(row[balanceIdx]);
          const monthly = parseMoney(row[monthlyIdx]);
          let dayOfMonth = 10;
          if (dateIdx > -1 && row[dateIdx]) {
            const d = parseDate(row[dateIdx]);
            if (d.day) dayOfMonth = d.day;
          }
          if (name && balance > 0) {
            result.newItems.loans.push({
              id: createDeterministicImportId('loan', file.name, name, balance, monthly, dayOfMonth),
              batchId,
              name,
              bank: selectedBankName,
              totalBalance: balance,
              balance,
              monthlyPayment: monthly,
              dayOfMonth,
              status: 'pending',
              lastUpdated: importTime
            });
          }
        });
      } else if ((headerRow = findHeaderRow(rawData, ['שם המוטב', 'סכום'])) !== -1) {
        result.detectedType = 'הוראות קבע';
        const rows = rawData.slice(headerRow + 1);
        const headers = rawData[headerRow];
        const targetIdx = headers.findIndex((h) => String(h).includes('שם המוטב'));
        const amountIdx = headers.findIndex((h) => String(h).includes('סכום'));
        const dateIdx = headers.findIndex((h) => String(h).includes('ההעברה הבאה'));

        rows.forEach((row) => {
          const target = row[targetIdx];
          const amount = parseMoney(row[amountIdx]);
          let day = 1;
          if (dateIdx > -1 && row[dateIdx]) {
            const d = parseDate(row[dateIdx]);
            if (d.day) day = d.day;
          }
          if (target && amount > 0) {
            result.newItems.standingOrders.push({
              id: createDeterministicImportId('standing', file.name, target, amount, day),
              batchId,
              target,
              amount,
              category: 'הו"ק',
              type: 'other',
              date: day,
              lastUpdated: importTime
            });
          }
        });
      } else if (
        (headerRow = findHeaderRow(rawData, ['בית עסק', 'סכום העסקה'])) !== -1 ||
        (headerRow = findHeaderRow(rawData, ['שם בית עסק', 'סכום חיוב'])) !== -1
      ) {
        result.detectedType = 'כרטיסי אשראי';
        const rows = rawData.slice(headerRow + 1);
        const headers = rawData[headerRow];
        const descIdx = headers.findIndex((h) => String(h).includes('בית עסק') || String(h).includes('שם בית עסק'));
        const amountIdx = headers.findIndex((h) => String(h).includes('סכום העסקה') || String(h).includes('סכום מקורי') || String(h).includes('סכום חיוב'));
        const dateIdx = headers.findIndex((h) => String(h).includes('תאריך עסקה') || String(h).includes('תאריך רכישה'));

        rows.forEach((row) => {
          const desc = row[descIdx];
          const amount = parseMoney(row[amountIdx]);
          if (desc && amount > 0) {
            let day = 2;
            let fullDate = null;
            if (dateIdx > -1 && row[dateIdx]) {
              const d = parseDate(row[dateIdx]);
              if (d.day) day = d.day;
              if (d.fullDate) fullDate = d.fullDate.toISOString();
            }
            result.newItems.expenses.push({
              id: createDeterministicImportId('credit-expense', file.name, desc, amount, fullDate || day),
              batchId,
              target: desc,
              amount,
              category: 'אשראי',
              isFixed: false,
              paid: true,
              date: day,
              transactionDate: fullDate,
              lastUpdated: importTime
            });
          }
        });
      } else if (
        (headerRow = findHeaderRow(rawData, ['זכות', 'חובה'])) !== -1 ||
        (headerRow = findHeaderRow(rawData, ['תיאור', 'יתרה'])) !== -1 ||
        (headerRow = findHeaderRow(rawData, ['זכות/חובה'])) !== -1
      ) {
        result.detectedType = 'עובר ושב';
        const rows = rawData.slice(headerRow + 1);
        const headers = rawData[headerRow];
        const descIdx = headers.findIndex((h) => String(h).includes('תיאור') || String(h).includes('פרטים') || String(h).includes('פעולה'));
        let creditIdx = headers.findIndex((h) => String(h).includes('זכות'));
        let debitIdx = headers.findIndex((h) => String(h).includes('חובה'));
        const dateIdx = headers.findIndex((h) => String(h).includes('תאריך'));
        if (creditIdx === -1 && debitIdx === -1) {
          const combinedIdx = headers.findIndex((h) => String(h).includes('זכות/חובה') || String(h).includes('סכום'));
          if (combinedIdx > -1) {
            creditIdx = combinedIdx;
            debitIdx = combinedIdx;
          }
        }

        rows.forEach((row) => {
          const desc = row[descIdx];
          if (!desc) return;
          const { day, fullDate } = parseDate(row[dateIdx]);
          const isoDate = fullDate ? fullDate.toISOString() : null;
          let creditAmount = 0;
          let debitAmount = 0;
          if (creditIdx === debitIdx && creditIdx > -1) {
            const val = parseMoney(row[creditIdx]);
            if (val > 0) creditAmount = val;
            else debitAmount = Math.abs(val);
          } else {
            if (creditIdx > -1) creditAmount = parseMoney(row[creditIdx]);
            if (debitIdx > -1) debitAmount = parseMoney(row[debitIdx]);
          }
          if (creditAmount > 0) {
            result.newItems.incomes.push({
              id: createDeterministicImportId('bank-income', file.name, desc, creditAmount, isoDate || day),
              batchId,
              source: desc,
              amount: creditAmount,
              category: 'עו"ש',
              received: true,
              date: day,
              transactionDate: isoDate,
              lastUpdated: importTime
            });
          }
          if (debitAmount > 0) {
            result.newItems.expenses.push({
              id: createDeterministicImportId('bank-expense', file.name, desc, debitAmount, isoDate || day),
              batchId,
              target: desc,
              amount: debitAmount,
              category: 'עו"ש',
              paid: true,
              date: day,
              transactionDate: isoDate,
              lastUpdated: importTime
            });
          }
        });
      } else if (
        findHeaderRow(rawData, ['סוג הכנסה', 'ממוצע']) !== -1 ||
        findHeaderRow(rawData, ['סוג הוצאה', 'ממוצע']) !== -1
      ) {
        result.detectedType = 'דוח סיכום (התעלם)';
      }

      const totalItems = Object.values(result.newItems).reduce((acc, arr) => acc + arr.length, 0);
      if (totalItems > 0) {
        result.historyEntry = {
          id: batchId,
          name: file.name,
          date: new Date().toLocaleDateString(),
          count: totalItems,
          bank: result.detectedType
        };
      }
    } catch (error) {
      result.errors.push(`שגיאה בקריאת הקובץ: ${error?.message || 'שגיאה לא ידועה'}`);
    }

    results.push(result);
  }

  return results;
};
