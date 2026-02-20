export const LoanMath = {
  pmt: (rate, nper, pv) => {
    if (!pv || !nper) return 0;
    if (rate === 0) return pv / nper;
    const r = rate / 100 / 12;
    const pow = Math.pow(1 + r, nper);
    return (pv * r * pow) / (pow - 1);
  },

  nper: (rate, pmt, pv) => {
    if (rate === 0) return pv / pmt;
    const r = rate / 100 / 12;
    const num = Math.log(1 - (r * pv) / pmt);
    const den = Math.log(1 + r);
    return -num / den;
  },

  calcAccruedInterest: (balance, annualRate, lastPaymentDay) => {
    const today = new Date();
    const currentDay = today.getDate();
    let daysPassed = 0;

    if (currentDay >= lastPaymentDay) {
      daysPassed = currentDay - lastPaymentDay;
    } else {
      const prevMonth = new Date(today.getFullYear(), today.getMonth(), 0);
      daysPassed = (prevMonth.getDate() - lastPaymentDay) + currentDay;
    }

    const dailyRate = (annualRate / 100) / 365;
    return balance * dailyRate * daysPassed;
  },

  generateSchedule: (balance, annualRate, monthlyPayment) => {
    const schedule = [];
    let currBalance = balance;
    const r = annualRate / 100 / 12;

    for (let i = 1; i <= 360; i += 1) {
      if (currBalance <= 0) break;
      const interest = currBalance * r;
      const principal = monthlyPayment - interest;
      currBalance -= principal;
      schedule.push({ month: i, balance: Math.max(0, currBalance), interest, principal });
    }
    return schedule;
  },

  rateFromPmt: (pmt, nper, pv) => {
    const P = Number(pmt) || 0;
    const N = Number(nper) || 0;
    const PV = Number(pv) || 0;
    if (P <= 0 || N <= 0 || PV <= 0) return 0;

    let r = 0.01;
    for (let i = 0; i < 40; i += 1) {
      const pow = Math.pow(1 + r, N);
      const f = (PV * r * pow) / (pow - 1) - P;
      const df = (PV * pow * (pow - 1) - PV * r * pow * (N * Math.pow(1 + r, N - 1))) / Math.pow(pow - 1, 2);
      const step = f / (df || 1e-9);
      r -= step;
      if (!Number.isFinite(r)) r = 0.01;
      if (Math.abs(step) < 1e-10) break;
      if (r <= -0.99) r = 0.000001;
    }
    const annual = r * 12 * 100;
    return Number.isFinite(annual) ? Math.max(0, annual) : 0;
  },

  generateScheduleV2: ({
    balance = 0,
    annualRate = 0,
    monthlyPayment = 0,
    totalMonths = 360,
    repaymentType = 'spitzer',
    startDateISO = '',
    events = []
  } = {}) => {
    const b0 = Number(balance) || 0;
    const rate = (Number(annualRate) || 0) / 100 / 12;
    const pmt = Number(monthlyPayment) || 0;
    const N = Math.min(600, Math.max(1, Number(totalMonths) || 360));
    const type = repaymentType || 'spitzer';
    const start = startDateISO ? new Date(startDateISO) : new Date();
    const schedule = [];
    let b = b0;

    const byYm = {};
    (Array.isArray(events) ? events : []).forEach((e) => {
      const ym = String(e?.date || '').slice(0, 7);
      if (!ym) return;
      byYm[ym] = byYm[ym] || [];
      byYm[ym].push(e);
    });

    for (let i = 1; i <= N; i += 1) {
      if (b <= 0) break;
      const dt = new Date(start.getFullYear(), start.getMonth() + (i - 1), 1);
      const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const extra = (byYm[ym] || []).reduce((acc, e) => acc + (Number(e?.amount) || 0), 0);
      const interest = b * rate;
      let principal = 0;
      let payment = 0;

      if (type === 'bullet') {
        const isFinal = i === N;
        principal = isFinal ? b : 0;
        payment = interest + principal;
      } else if (type === 'equal_principal') {
        principal = b0 > 0 ? (b0 / N) : Math.max(0, pmt - interest);
        principal = Math.min(b, Math.max(0, principal));
        payment = principal + interest;
      } else {
        payment = pmt > 0 ? pmt : LoanMath.pmt(annualRate, N, b0);
        principal = Math.max(0, payment - interest);
      }

      const principalWithExtra = Math.min(b, principal + extra);
      const newBalance = Math.max(0, b - principalWithExtra);
      const totalPayment = payment + Math.max(0, extra);

      schedule.push({
        month: i,
        ym,
        dateISO: dt.toISOString().slice(0, 10),
        payment: totalPayment,
        interest,
        principal: principalWithExtra,
        extra,
        balance: newBalance
      });

      b = newBalance;
    }
    return schedule;
  }
};
