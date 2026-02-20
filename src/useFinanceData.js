import { useEffect, useReducer, useMemo, useRef, useCallback } from 'react';
import { safeLoad, createId } from './utils';

// התיקון כאן: הוספנו את המילה export בהתחלה
export const DEFAULT_TEXTS = {
  app_title: "Family Office", 
  app_subtitle: "ניהול חכם", 
  greeting_morning: "בוקר טוב", 
  greeting_noon: "צהריים טובים", 
  greeting_evening: "ערב טוב", 
  user_family: "משפחה", 
  user_business: "עסקי",
  nav_dashboard: "מבט על", 
  nav_loans: "הלוואות", 
  nav_finance: "תזרים שוטף", 
  nav_standing: "הוראות קבע", 
  nav_control: "בקרת תשלומים", 
  nav_capital: "שוק ההון", 
  nav_files: "קבצים וייבוא", 
  nav_settings: "ניהול מערכת", 
  btn_import_side: "ייבוא קובץ בנק",
  card_balance_title: "שווי נזיל כולל", 
  label_total_liquid: "סה\"כ עובר ושב", 
  card_credit_score: "דירוג אשראי", 
  btn_update_data: "עדכון", 
  card_maaserot: "חוב מעשרות", 
  btn_update_debt: "עדכון", 
  card_standing_monthly: "התחייבויות קבועות", 
  label_standing_desc: "הו\"ק + החזרי הלוואות", 
  card_credit_usage: "מסגרות אשראי", 
  label_used: "נוצל", 
  label_from: "מתוך", 
  title_alerts: "התראות חשובות", 
  no_alerts: "המצב מצוין! אין התראות דחופות ✨", 
  btn_handled: "סמן כטופל",
  table_loan_name: "שם ההלוואה", 
  table_total_balance: "יתרה לסילוק", 
  table_monthly_payment: "החזר חודשי", 
  table_charge_day: "יום חיוב", 
  table_last_update: "עודכן ב-", 
  table_status: "סטטוס", 
  table_actions: "פעולות",
  table_file_name: "שם הקובץ", 
  table_file_type: "סוג", 
  table_upload_date: "תאריך", 
  table_records_count: "רשומות",
  table_beneficiary: "מוטב", 
  table_amount: "סכום",
  table_asset_name: "נייר ערך", 
  table_current_value: "שווי", 
  table_original_cost: "עלות", 
  table_profit_loss: "רווח/הפסד",
  btn_add_new: "הוסף תנועה", 
  btn_add_loan: "הלוואה חדשה", 
  btn_add_investment: "השקעה חדשה", 
  btn_add_standing: "הוראה חדשה", 
  btn_save: "שמור", 
  btn_cancel: "ביטול", 
  btn_delete: "מחק", 
  btn_edit: "ערוך", 
  status_paid: "שולם", 
  status_pending: "טרם שולם", 
  msg_not_defined: "---",
  page_dashboard: "לוח בקרה ראשי", 
  page_loans: "תיק הלוואות", 
  page_finance: "תזרים והוצאות", 
  page_standing: "הוראות קבע", 
  page_control: "בקרת הלוואות", 
  page_capital: "תיק השקעות", 
  page_files: "ניהול קבצים", 
  page_settings: "הגדרות",
  settings_lang_title: "עריכת טקסטים", 
  settings_lang_desc: "התאמה אישית של שמות השדות", 
  settings_backup_title: "גיבוי ושחזור", 
  settings_backup_desc: "ניהול גיבויים מקומיים", 
  settings_restore_title: "טעינת גיבוי", 
  settings_restore_desc: "שחזור מקובץ", 
  settings_danger_title: "אזור מסוכן", 
  settings_danger_desc: "איפוס נתונים", 
  btn_reset_all: "איפוס מלא"
};

const getInitialState = (storageKey) => {
  let loadedBanks = safeLoad(`${storageKey}_bankBalances`, null);
  if (!loadedBanks || typeof loadedBanks !== 'object') {
      loadedBanks = { discount: { amount: 0 }, leumi: { amount: 0 }, yahav: { amount: 0 }, pagi: { amount: 0 } };
  }
  return {
    incomes: safeLoad(`${storageKey}_incomes`, []) || [],
    expenses: safeLoad(`${storageKey}_expenses`, []) || [],
    standingOrders: safeLoad(`${storageKey}_standingOrders`, []) || [],
    loans: safeLoad(`${storageKey}_loans`, []) || [],
    investments: safeLoad(`${storageKey}_investments`, []) || [],
    bankBalances: loadedBanks,
    maaserotBalance: Number(safeLoad(`${storageKey}_maaserot`, 0)) || 0,
    filesHistory: safeLoad(`${storageKey}_filesHistory`, []) || [],
    creditScore: Number(safeLoad(`${storageKey}_creditScore`, 850)) || 850,
    creditLimit: Number(safeLoad(`${storageKey}_creditLimit`, 40000)) || 40000,
    dismissedAlerts: safeLoad(`${storageKey}_dismissedAlerts`, []) || [],
    texts: safeLoad(`${storageKey}_texts`, DEFAULT_TEXTS) || DEFAULT_TEXTS, 
  };
};

const financeReducer = (state, action) => {
  switch (action.type) {
    case 'SET_DATA': {
        const newValue = typeof action.payload === 'function' 
            ? action.payload(state[action.key]) 
            : action.payload;
        return { ...state, [action.key]: newValue };
    }
    case 'UPDATE_BANK_BALANCE': return { ...state, bankBalances: { ...state.bankBalances, [action.bank]: { amount: action.amount, lastUpdated: new Date().toISOString() } } };
    case 'DISMISS_ALERT': return { ...state, dismissedAlerts: [...state.dismissedAlerts, action.alertText] };
    case 'UPDATE_TEXT': return { ...state, texts: { ...state.texts, [action.key]: action.value } };
    case 'RESET_TEXTS': return { ...state, texts: DEFAULT_TEXTS };
    case 'ADD_ITEM': {
        const targetKey = { income: 'incomes', expense: 'expenses', standingOrder: 'standingOrders', loan: 'loans', investment: 'investments' }[action.itemType]; 
        if (!targetKey) return state; 
        return { ...state, [targetKey]: [...(state[targetKey] || []), action.payload] };
    }
    case 'UPDATE_ITEM': {
        const listKey = { income: 'incomes', expense: 'expenses', standingOrder: 'standingOrders', loan: 'loans', investment: 'investments' }[action.itemType]; 
        if (!listKey) return state; 
        return { ...state, [listKey]: state[listKey].map(item => (item && item.id === action.payload.id) ? { ...action.payload, lastUpdated: new Date().toISOString() } : item) };
    }
    case 'DELETE_ITEM': return { ...state, [action.collection]: state[action.collection].filter(item => item && item.id !== action.id) };
    case 'RESET_ALL': return { ...state, incomes: [], expenses: [], standingOrders: [], loans: [], filesHistory: [], bankBalances: { discount: { amount: 0 }, leumi: { amount: 0 }, yahav: { amount: 0 }, pagi: { amount: 0 } }, maaserotBalance: 0, dismissedAlerts: [] };
    default: return state;
  }
};

export const useFinanceData = (currentUser) => {
  const fileInputRef = useRef(null);
  const storageKey = `finoffice_${currentUser}_v32_PRO_MAX`; 

  const [state, dispatch] = useReducer(financeReducer, null, () => getInitialState(storageKey));

  useEffect(() => {
    ['incomes', 'expenses', 'standingOrders', 'loans', 'investments', 'bankBalances', 'maaserot', 'filesHistory', 'creditScore', 'creditLimit', 'dismissedAlerts', 'texts'].forEach(key => {
        const stateKey = key === 'maaserot' ? 'maaserotBalance' : key;
        if (state[stateKey] !== undefined) localStorage.setItem(`${storageKey}_${key}`, JSON.stringify(state[stateKey]));
    });
  }, [state, storageKey]);

  useEffect(() => { const newState = getInitialState(storageKey); Object.keys(newState).forEach(key => { dispatch({ type: 'SET_DATA', key, payload: newState[key] }); }); }, [currentUser, storageKey]);

  /* ========================================================================
     LOANS: SMART AUTO-UPDATE ENGINE ("שגר ושכח")
     - Advances loans automatically once per month after the charge day
     - Updates balance/interest, sets monthly status, and logs payment history
     - Optionally creates a matching expense transaction (so it flows to Cashflow)
     ======================================================================== */

  const _ymKey = (d) => {
    try {
      const dt = d instanceof Date ? d : new Date(d);
      if (isNaN(dt.getTime())) return '';
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    } catch { return ''; }
  };

  const _isoDate = (d) => {
    try {
      const dt = d instanceof Date ? d : new Date(d);
      if (isNaN(dt.getTime())) return '';
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const day = String(dt.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    } catch { return ''; }
  };

  const _normalizeLoan = (l) => {
    if (!l || typeof l !== 'object') return null;
    const totalBalance = Number(l.totalBalance ?? l.balance ?? 0) || 0;
    const originalAmount = Number(l.originalAmount ?? totalBalance) || 0;
    const interestRate = Number(l.interestRate ?? 0) || 0;
    const monthlyPayment = Number(l.monthlyPayment ?? 0) || 0;
    const totalMonths = Number(l.totalMonths ?? 0) || 0;
    const dayOfMonth = Math.min(28, Math.max(1, Number(l.dayOfMonth ?? 10) || 10));
    const repaymentType = (l.repaymentType || l.loanType || 'spitzer'); // spitzer | equal_principal | bullet
    const smart = l.smart !== false; // default true
    const createExpense = l.createExpense !== false; // default true
    const statusMonth = String(l.statusMonth || '');
    const lastAutoYm = String(l.lastAutoYm || '');
    const lastPaidYm = String(l.lastPaidYm || '');
    const payments = Array.isArray(l.payments) ? l.payments : [];
    const events = Array.isArray(l.events) ? l.events : [];
    return { ...l, totalBalance, originalAmount, interestRate, monthlyPayment, totalMonths, dayOfMonth, repaymentType, smart, createExpense, statusMonth, lastAutoYm, lastPaidYm, payments, events };
  };

  const _calcNextInstallment = ({ balance, annualRate, monthlyPayment, repaymentType, totalMonths, paidMonths, eventsForYm }) => {
    const b = Number(balance) || 0;
    const r = (Number(annualRate) || 0) / 100 / 12;
    const pmt = Number(monthlyPayment) || 0;
    const type = repaymentType || 'spitzer';

    const extraPrepay = (eventsForYm || []).reduce((acc, e) => acc + (Number(e?.amount) || 0), 0);

    let interest = b * r;
    let principal = 0;

    if (type === 'bullet') {
      // Interest-only until final month, then pay the remaining balance.
      const isFinal = totalMonths > 0 ? (paidMonths + 1) >= totalMonths : false;
      principal = isFinal ? b : 0;
    } else if (type === 'equal_principal') {
      const remain = totalMonths > 0 ? Math.max(1, totalMonths - paidMonths) : 0;
      principal = remain > 0 ? (b / remain) : Math.max(0, pmt - interest);
    } else {
      // spitzer (default)
      principal = Math.max(0, pmt - interest);
    }

    const basePayment = type === 'equal_principal' ? (principal + interest) : (type === 'bullet' ? (interest + principal) : pmt);

    const principalWithPrepay = Math.min(b, principal + extraPrepay);
    const newBalance = Math.max(0, b - principalWithPrepay);

    return {
      payment: Math.max(0, basePayment) + Math.max(0, extraPrepay),
      interest: Math.max(0, interest),
      principal: Math.max(0, principalWithPrepay),
      newBalance,
      extraPrepay
    };
  };

  const _ensureMonthlyReset = (loan, now) => {
    const ym = _ymKey(now);
    if (!ym) return loan;
    if (loan.statusMonth !== ym) {
      return { ...loan, statusMonth: ym, status: 'pending' };
    }
    return loan;
  };

  
  const _findActualLoanExpense = (expenses, loan, ym) => {
    const list = Array.isArray(expenses) ? expenses : [];
    const loanName = String(loan?.name || '').trim();
    const loanId = String(loan?.id || '');

    const matches = [];
    for (const e of list) {
      if (!e) continue;
      const eYm = String(e?.transactionDate || '').slice(0, 7);
      if (eYm !== ym) continue;

      const autoKey = String(e?.autoLoanKey || '');
      if (autoKey === `loan:${loanId}:${ym}`) continue; // already auto-generated

      const linked = String(e?.linkedLoanId || '') === loanId;
      const catOk = String(e?.category || '') === 'הלוואות';
      const tgt = String(e?.target || '');
      const nameOk = loanName && tgt.includes(loanName);

      if (linked || (catOk && nameOk)) matches.push(e);
    }

    if (!matches.length) return null;
    matches.sort((a, b) => String(a?.transactionDate || '').localeCompare(String(b?.transactionDate || '')));
    return matches[matches.length - 1];
  };

const _runAutoForToday = (loans, expenses) => {
    const now = new Date();
    const ym = _ymKey(now);
    if (!ym) return { loans, expenses, changed: false };
    const todayDay = now.getDate();
    const safeExpenses = Array.isArray(expenses) ? expenses : [];

    const _expToDate = (e) => {
      const t = e?.transactionDate;
      if (t) {
        const dt = new Date(t);
        if (!isNaN(dt.getTime())) return dt;
      }
      // fallback: month-only field `date` (1-12). Assume current year.
      const m = Math.min(12, Math.max(1, Number(e?.date) || (now.getMonth() + 1)));
      return new Date(now.getFullYear(), m - 1, 1);
    };

    const _expYm = (e) => _ymKey(_expToDate(e));

    const _stringHas = (a, b) => {
      const A = String(a || '').toLowerCase();
      const B = String(b || '').toLowerCase();
      return A && B && A.includes(B);
    };

    const _findActualExpenseForLoan = (loan, ymKey, expected, payDay) => {
      const name = String(loan?.name || '').trim();
      const expectedAmt = Number(expected) || 0;
      const toleranceAbs = 80; // ₪
      const tolerancePct = 0.08; // 8%
      const best = { score: -Infinity, exp: null };

      for (const e of safeExpenses) {
        if (!e || _expYm(e) !== ymKey) continue;

        const linked = String(e?.linkedLoanId || '') === String(loan?.id || '');
        const catOk = _stringHas(e?.category, 'הלווא');
        const targetOk = name ? _stringHas(e?.target, name) || _stringHas(e?.source, name) : false;
        if (!(linked || catOk || targetOk)) continue;

        const amt = Math.abs(Number(e?.amount) || 0);
        if (!amt) continue;

        // amount closeness
        let amtScore = 0;
        if (expectedAmt > 0) {
          const diff = Math.abs(amt - expectedAmt);
          const ok = diff <= Math.max(toleranceAbs, expectedAmt * tolerancePct);
          amtScore = ok ? 30 : Math.max(-20, 10 - (diff / Math.max(1, expectedAmt)) * 60);
        }

        // date closeness to payDay (if we have a real date)
        const dt = _expToDate(e);
        const day = dt.getDate();
        const dayDiff = Math.abs(day - (Number(payDay) || 10));
        const dayScore = Math.max(0, 15 - dayDiff);

        // string/link strength
        const linkScore = linked ? 80 : (targetOk ? 40 : (catOk ? 10 : 0));

        const score = linkScore + amtScore + dayScore;
        if (score > best.score) best.score = score, best.exp = e;
      }

      // require a minimal confidence
      if (best.exp && best.score >= 35) return best.exp;
      return null;
    };


    let changed = false;
    let nextLoans = (Array.isArray(loans) ? loans : []).map(raw => {
      const loan0 = _normalizeLoan(raw);
      if (!loan0) return raw;

      // always reset status at new month
      let loan = _ensureMonthlyReset(loan0, now);
      if (loan.statusMonth !== loan0.statusMonth) changed = true;

      // if not smart, keep as-is
      if (!loan.smart) return loan;

      const payDay = loan.dayOfMonth || 10;
      if (todayDay < payDay) return loan;

      // already handled this month
      if (loan.lastAutoYm === ym || loan.lastPaidYm === ym) return loan;

      // if already marked paid for this month, do not double-apply
      if (loan.status === 'paid' && loan.statusMonth === ym) {
        return { ...loan, lastPaidYm: ym };
      }


      // If there is an actual bank expense for this loan in this month, treat it as "paid" (Plan vs Actual)
      const actualExp = _findActualLoanExpense(expenses, loan, ym);
      if (actualExp) {
        const actualAmount = Number(actualExp?.amount || 0) || 0;
        if (actualAmount > 0) {
          const payDay2 = loan.dayOfMonth || 10;
          const payDate2 = actualExp?.transactionDate ? new Date(actualExp.transactionDate) : new Date(now.getFullYear(), now.getMonth(), payDay2);
          const payIso2 = _isoDate(payDate2);

          // paid months from history (unique YYYY-MM)
          const ymSetX = new Set();
          for (const p0 of (loan.payments || [])) {
            if (!p0?.date) continue;
            const ymx = String(p0.date).slice(0, 7);
            if (ymx && ymx.length === 7) ymSetX.add(ymx);
          }
          const paidMonthsX = ymSetX.size;

          const instX = _calcNextInstallment({
            balance: Number(loan.totalBalance ?? loan.balance ?? 0) || 0,
            annualRate: loan.interestRate,
            monthlyPayment: actualAmount,
            repaymentType: loan.repaymentType,
            totalMonths: loan.totalMonths,
            paidMonths: paidMonthsX,
            eventsForYm: (loan.events || []).filter(e => String(e?.date || '').slice(0, 7) === ym)
          });

          const paymentRecordX = {
            id: createId(),
            date: payIso2,
            amount: Number(actualAmount) || 0,
            note: 'ביצוע (תשלום בפועל)',
            source: 'actual'
          };

          const nextPaymentsX = [...(loan.payments || []), paymentRecordX].sort((a,b)=>String(a?.date||'').localeCompare(String(b?.date||'')));

          changed = true;
          return {
            ...loan,
            totalBalance: instX.newBalance,
            balance: instX.newBalance,
            status: 'paid',
            statusMonth: ym,
            lastPaidYm: ym,
            payments: nextPaymentsX,
            lastUpdated: new Date().toISOString()
          };
        }
      }

      const balance = Number(loan.totalBalance ?? loan.balance ?? 0) || 0;
      if (balance <= 0) {
        return { ...loan, totalBalance: 0, balance: 0, status: 'paid', statusMonth: ym, lastAutoYm: ym, lastPaidYm: ym };
      }

      // paid months from payment history (unique YYYY-MM)
      const ymSet = new Set();
      for (const p of loan.payments || []) {
        const d = String(p?.date || '').slice(0, 7);
        if (d && d.length === 7) ymSet.add(d);
      }
      const paidMonths = ymSet.size;

      // prepayment events for this month
      const eventsForYm = (loan.events || []).filter(e => String(e?.date || '').slice(0, 7) === ym);

      // BANK-LEVEL: try to match an actual expense payment for this loan (Plan vs Actual)
      const expectedPmt = Number(loan.monthlyPayment) || 0;
      const matchedExp = _findActualExpenseForLoan(loan, ym, expectedPmt, payDay);

      if (matchedExp) {
        const actualAmt = Math.abs(Number(matchedExp.amount) || 0);
        const payDate = matchedExp?.transactionDate ? new Date(matchedExp.transactionDate) : new Date(now.getFullYear(), now.getMonth(), payDay);
        const payIso = _isoDate(payDate);

        const r = (Number(loan.interestRate) || 0) / 100 / 12;
        const interest = Math.max(0, balance * r);
        let principal = Math.max(0, actualAmt - interest);

        const extraPrepay = (eventsForYm || []).reduce((acc, e) => acc + (Number(e?.amount) || 0), 0);
        principal = Math.min(balance, principal + Math.max(0, extraPrepay));
        const newBalance = Math.max(0, balance - principal);

        const noteParts = ['ביצוע בפועל'];
        if (extraPrepay > 0) noteParts.push(`+ פירעון מוקדם (${extraPrepay})`);
        const paymentRecord = {
          id: createId(),
          date: payIso,
          amount: actualAmt + Math.max(0, extraPrepay),
          note: noteParts.join(' '),
          source: 'actual',
          expenseId: matchedExp.id
        };

        const variance = expectedPmt > 0 ? (actualAmt - expectedPmt) : 0;
        const warn = [];
        if (expectedPmt > 0 && Math.abs(variance) > Math.max(80, expectedPmt * 0.08)) {
          warn.push(`חריגה בתשלום החודשי (${Math.round(variance)}₪)`);
        }
        if (actualAmt <= interest + 0.01) {
          warn.push('תשלום נמוך מהריבית – היתרה לא תרד כראוי');
        }

        // Mark expense as linked & paid (without changing existing UI behavior)
        matchedExp.paid = true;
        matchedExp.linkedLoanId = loan.id;
        matchedExp.matchedLoanKey = `loan:${loan.id}:${ym}`;
        matchedExp.lastUpdated = new Date().toISOString();

        changed = true;
        return {
          ...loan,
          totalBalance: newBalance,
          balance: newBalance,
          status: 'paid',
          lastAutoYm: ym,
          lastAutoSource: 'actual',
          autoWarnings: warn.length ? [...(loan.autoWarnings || []), ...warn.map(w => `${ym}: ${w}`)] : (loan.autoWarnings || []),
          payments: [...(loan.payments || []), paymentRecord],
          lastUpdated: new Date().toISOString()
        };
      }

      const inst = _calcNextInstallment({
        balance,
        annualRate: loan.interestRate,
        monthlyPayment: loan.monthlyPayment,
        repaymentType: loan.repaymentType,
        totalMonths: loan.totalMonths,
        paidMonths,
        eventsForYm
      });

      const payDate = new Date(now.getFullYear(), now.getMonth(), payDay);
      const payIso = _isoDate(payDate);

      const paymentRecord = {
        id: createId(),
        date: payIso,
        amount: Number(inst.payment) || 0,
        note: inst.extraPrepay > 0 ? `אוטומטי + פירעון מוקדם (${inst.extraPrepay})` : 'אוטומטי',
        source: 'auto'
      };

      const nextPayments = [...(loan.payments || []), paymentRecord];

      changed = true;
      const autoWarn = [];
      // if we are auto-paying but no matching actual payment was found, add a soft warning (for review)
      if (todayDay >= (payDay + 2)) autoWarn.push(`${ym}: לא נמצא תשלום בפועל – נרשם אוטומטי`);
      return {
        ...loan,
        totalBalance: inst.newBalance,
        balance: inst.newBalance,
        status: 'paid',
        lastAutoYm: ym,
        lastPaidYm: ym,
        lastAutoSource: 'auto',
        autoWarnings: autoWarn.length ? [...(loan.autoWarnings || []), ...autoWarn] : (loan.autoWarnings || []),
        payments: nextPayments,
        lastUpdated: new Date().toISOString()
      };
    });

    let nextExpenses = Array.isArray(expenses) ? expenses : [];

    // Create matching expenses for newly auto-paid loans
    // We dedupe by a stable marker: loanId + ym
    const expenseKeySet = new Set(nextExpenses.map(e => String(e?.autoLoanKey || '')));
    for (const l of nextLoans) {
      const loan = _normalizeLoan(l);
      if (!loan || !loan.smart || !loan.createExpense) continue;
      if (loan.lastAutoYm !== ym) continue;
      if (loan.lastAutoSource === 'actual') continue;
      const key = `loan:${loan.id}:${ym}`;
      if (expenseKeySet.has(key)) continue;
      // If an actual expense already exists for this loan+month, do not create a duplicate auto expense
      const actualExists = !!_findActualLoanExpense(nextExpenses, loan, ym);
      if (actualExists) continue;
      // find the payment record for this ym (latest)
      const p = (loan.payments || []).slice().reverse().find(pp => String(pp?.date || '').slice(0, 7) === ym);
      const amount = Number(p?.amount ?? loan.monthlyPayment ?? 0) || 0;
      if (amount <= 0) continue;

      const payDay = loan.dayOfMonth || 10;
      const payDate = new Date(now.getFullYear(), now.getMonth(), payDay);
      const exp = {
        id: createId(),
        target: `הלוואה: ${loan.name}`,
        category: 'הלוואות',
        amount,
        date: String(now.getMonth() + 1),
        paid: true,
        isFixed: true,
        transactionDate: payDate.toISOString(),
        autoLoanKey: key,
        linkedLoanId: loan.id,
        matchedLoanKey: key,
        lastUpdated: new Date().toISOString()
      };
      expenseKeySet.add(key);
      nextExpenses = [...nextExpenses, exp];
      changed = true;
    }

    return { loans: nextLoans, expenses: nextExpenses, changed };
  };

  // Run on load and then periodically (every 30 minutes) while the app is open.
  useEffect(() => {
    try {
      const run = () => {
        const res = _runAutoForToday(state.loans, state.expenses);
        if (res.changed) {
          dispatch({ type: 'SET_DATA', key: 'loans', payload: res.loans });
          dispatch({ type: 'SET_DATA', key: 'expenses', payload: res.expenses });
        }
      };
      run();
      const t = setInterval(run, 30 * 60 * 1000);
      return () => clearInterval(t);
    } catch {
      return undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.loans, state.expenses]);

  const dashboardData = useMemo(() => {
    try {
        const safeIncomes = Array.isArray(state.incomes) ? state.incomes : [];
        const safeExpenses = Array.isArray(state.expenses) ? state.expenses : [];
        const safeStanding = Array.isArray(state.standingOrders) ? state.standingOrders : [];
        const safeLoans = Array.isArray(state.loans) ? state.loans : [];
        const safeInvestments = Array.isArray(state.investments) ? state.investments : [];
        const safeBankBalances = state.bankBalances || { discount: { amount: 0 } };

        const totalBankBalance = Object.values(safeBankBalances).reduce((acc, curr) => acc + (Number(curr?.amount) || 0), 0);
        const totalIncome = safeIncomes.reduce((acc, c) => acc + (Number(c?.amount) || 0), 0);
        const totalExpenses = safeExpenses.reduce((acc, c) => acc + (Number(c?.amount) || 0), 0);
        const totalStandingOrders = safeStanding.reduce((acc, c) => acc + (Number(c?.amount) || 0), 0);
        const totalLoansTotal = safeLoans.reduce((acc, c) => acc + (Number(c?.totalBalance) || 0), 0);
        const totalLoansMonthly = safeLoans.reduce((acc, c) => acc + (Number(c?.monthlyPayment) || 0), 0);
        const totalInvestments = safeInvestments.reduce((acc, c) => acc + (Number(c?.currentValue) || 0), 0);
        
        const pendingInc = safeIncomes.filter(i => !i.received).reduce((a,c) => a + (Number(c?.amount) || 0), 0);
        const pendingExp = safeExpenses.filter(e => !e.paid).reduce((a,c) => a + (Number(c?.amount) || 0), 0);
        const pendingLoans = safeLoans.filter(l => l.status !== 'paid').reduce((a,c) => a + (Number(c?.monthlyPayment) || 0), 0);
        
        const freeCash = totalBankBalance + pendingInc - pendingExp - pendingLoans - totalStandingOrders;
        const monthlyCommitments = totalStandingOrders + totalLoansMonthly;
        
        const creditUsage = safeExpenses.filter(e => {
            const cat = (e.category || '').toString();
            const target = (e.target || '').toString();
            return cat.includes('אשראי') || cat.includes('מחיה') || target.includes('ויזה') || target.includes('כאל');
        }).reduce((acc, c) => acc + (Number(c?.amount) || 0), 0); 
        
        const creditUtilization = (state.creditLimit > 0) ? (creditUsage / state.creditLimit) * 100 : 0;

        let healthScore = 60; 
        if (totalBankBalance > 0) healthScore += 10;
        if (totalBankBalance > 20000) healthScore += 5;
        if (state.creditScore > 750) healthScore += 10;
        if (creditUtilization > 80) healthScore -= 15;
        if (totalBankBalance < 0) healthScore -= 10;
        if (totalInvestments > 0) healthScore += 10;
        healthScore = Math.min(100, Math.max(0, healthScore));

        const statsPie = [
            { label: 'הלוואות', value: totalLoansMonthly, color: '#ef4444' },
            { label: 'הו"ק', value: totalStandingOrders, color: '#8b5cf6' },
            { label: 'אשראי', value: creditUsage, color: '#f59e0b' },
            { label: 'אחר', value: Math.max(0, totalExpenses - creditUsage), color: '#3b82f6' }
        ];
        const totalForPie = statsPie.reduce((a,b) => a + b.value, 0) || 1;

        let smartInsight = "המצב יציב.";
        if (freeCash < 0) smartInsight = "שים לב: צפי לחריגה בחשבון החודש.";
        else if (freeCash > 5000) smartInsight = "תזרים חיובי חזק. שקול לחסוך.";
        else if (totalIncome > totalExpenses) smartInsight = "ההכנסות מכסות את ההוצאות.";

        // --- לוגיקת התראות משופרת ---
        const today = new Date().getDate();
        let alerts = [];

        // 1. התראות על הלוואות
        safeLoans.forEach(l => { 
            const payDay = l.dayOfMonth || 10;
            // אם עבר התאריך ועדיין לא שולם (פיגור)
            if (payDay < today && l.status !== 'paid') {
                alerts.push({ text: `פיגור: ${l.name}`, type: 'critical' }); 
            }
            // אם התאריך הוא היום או מחר (תזכורת)
            else if ((payDay === today || payDay === today + 1) && l.status !== 'paid') {
                alerts.push({ text: `לפירעון קרוב: ${l.name}`, type: 'urgent' });
            }
        })
        // 1b. התראות חכמות (ביצוע בפועל / חריגות)
        const ymNow = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
        safeLoans.forEach(l => {
          const warns = Array.isArray(l?.autoWarnings) ? l.autoWarnings : [];
          const recent = warns.filter(w => String(w).startsWith(ymNow + ':'));
          recent.slice(0, 3).forEach(w => alerts.push({ text: w.replace(ymNow + ': ', '' ).includes('חריגה') ? `חריגה: ${l.name}` : `בדיקה: ${l.name}`, type: 'urgent' }));
        });
;

        // 2. התראות על הוראות קבע
        safeStanding.forEach(s => {
            const chargeDay = s.date || 1;
             if (chargeDay === today || chargeDay === today + 1) {
                alerts.push({ text: `חיוב קרוב: ${s.target}`, type: 'urgent' });
            }
        });

        // 3. התראה על יתרה שלילית
        if (totalBankBalance < 0) alerts.push({ text: `חשבון במינוס!`, type: 'critical' });
        
        // סינון התראות שטופלו
        alerts = alerts.filter(a => !(state.dismissedAlerts || []).includes(a.text));
        
        return { income: totalIncome, expense: totalExpenses + totalStandingOrders, loansTotal: totalLoansTotal, loansMonthly: totalLoansMonthly, investments: totalInvestments, freeCash, alerts, creditUsage, creditUtilization, totalBankBalance, monthlyCommitments, smartInsight, healthScore, statsPie, totalForPie };
    } catch (e) {
        console.error("Dashboard calculation error", e);
        return { income: 0, expense: 0, loansTotal: 0, loansMonthly: 0, investments: 0, freeCash: 0, alerts: [], creditUsage: 0, creditUtilization: 0, totalBankBalance: 0, monthlyCommitments: 0, smartInsight: "טוען...", healthScore: 0, statsPie: [], totalForPie: 1 };
    }
  }, [state]);

  const createSetter = useCallback((key) => (payload) => { dispatch({ type: 'SET_DATA', key, payload }); }, []);
  const updateBankBalance = useCallback((bank, amount) => { dispatch({ type: 'UPDATE_BANK_BALANCE', bank, amount }); }, []);
  const dismissAlert = useCallback((alertText) => { dispatch({ type: 'DISMISS_ALERT', alertText }); }, []);
  const updateText = useCallback((key, value) => { dispatch({ type: 'UPDATE_TEXT', key, value }); }, []);
  const resetTexts = useCallback(() => { dispatch({ type: 'RESET_TEXTS' }); }, []);
  const addTransaction = useCallback((type, data) => { dispatch({ type: 'ADD_ITEM', itemType: type, payload: { ...data, id: createId(), lastUpdated: new Date().toISOString() } }); }, []);
  const updateItem = useCallback((type, item) => { dispatch({ type: 'UPDATE_ITEM', itemType: type, payload: item }); }, []);
  const deleteItem = useCallback((id, col) => { dispatch({ type: 'DELETE_ITEM', collection: col, id }); }, []);
  const resetAll = useCallback(() => { dispatch({ type: 'RESET_ALL' }); }, []);

  return {
    ...state,
    bankBalances: state.bankBalances || { discount: { amount: 0 }, leumi: { amount: 0 }, yahav: { amount: 0 }, pagi: { amount: 0 } },
    texts: state.texts || DEFAULT_TEXTS,
    setMaaserotBalance: createSetter('maaserotBalance'), setCreditScore: createSetter('creditScore'), setCreditLimit: createSetter('creditLimit'), setFilesHistory: createSetter('filesHistory'), setIncomes: createSetter('incomes'), setExpenses: createSetter('expenses'), setLoans: createSetter('loans'), setStandingOrders: createSetter('standingOrders'), setInvestments: createSetter('investments'), updateBankBalance, dismissAlert, updateText, resetTexts, dashboardData, addTransaction, updateItem, deleteItem, resetAll, fileInputRef
  };
};
