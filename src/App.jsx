import React, { useState, useEffect, useReducer, useMemo, useRef, useCallback } from 'react';
import * as XLSX from 'xlsx'; 
import { 
  LayoutDashboard, Wallet, CreditCard, Activity, Plus, Trash2, Edit2, 
  Bell, Upload, TrendingUp, RefreshCw, Briefcase, FileSpreadsheet, Heart, 
  ShieldCheck, AlertOctagon, ChevronDown, ChevronUp,
  Download, FileJson, Settings, Calendar, FileText, Percent, Hourglass,
  CheckCircle, Search, Type, List, Layout as LayoutIcon, 
  ArrowUpRight, ArrowDownLeft, RotateCcw, X, Brain, Sparkles, Sun, Moon, Eye, EyeOff, Clock, Lightbulb,
  PieChart, BarChart2
} from 'lucide-react';
import './App.css';

/* ============================================================================
   1. FINANCIAL MATH ENGINE (SHPITZER & INTEREST)
   ============================================================================ */

const LoanMath = {
  // חישוב תשלום חודשי (שפיצר)
  pmt: (rate, nper, pv) => {
    if (!pv || !nper) return 0;
    if (rate === 0) return pv / nper;
    const r = rate / 100 / 12;
    const pow = Math.pow(1 + r, nper);
    return (pv * r * pow) / (pow - 1);
  },

  // חישוב מספר תקופות (חודשים) נותרים לפי תשלום ויתרה
  nper: (rate, pmt, pv) => {
    if (rate === 0) return pv / pmt;
    const r = rate / 100 / 12;
    const num = Math.log(1 - (r * pv) / pmt);
    const den = Math.log(1 + r);
    return -num / den;
  },

  // חישוב ריבית שנצברה בין תאריכים (Daily Accrual)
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

  // יצירת לוח סילוקין עתידי
  generateSchedule: (balance, annualRate, monthlyPayment) => {
    let schedule = [];
    let currBalance = balance;
    const r = annualRate / 100 / 12;
    
    for (let i = 1; i <= 360; i++) {
        if (currBalance <= 0) break;
        const interest = currBalance * r;
        const principal = monthlyPayment - interest;
        currBalance -= principal;
        schedule.push({ month: i, balance: Math.max(0, currBalance), interest, principal });
    }
    return schedule;
  }
  ,

  // פתרון ריבית (שנתי) לפי: סכום, תקופה ותשלום חודשי (Newton-Raphson)
  rateFromPmt: (pmt, nper, pv) => {
    const P = Number(pmt) || 0;
    const N = Number(nper) || 0;
    const PV = Number(pv) || 0;
    if (P <= 0 || N <= 0 || PV <= 0) return 0;

    // guess monthly rate
    let r = 0.01; // ~12% annual
    for (let i = 0; i < 40; i++) {
      const pow = Math.pow(1 + r, N);
      const f = (PV * r * pow) / (pow - 1) - P;
      // derivative
      const df = (PV * pow * (pow - 1) - PV * r * pow * (N * Math.pow(1 + r, N - 1))) / Math.pow(pow - 1, 2);
      const step = f / (df || 1e-9);
      r = r - step;
      if (!Number.isFinite(r)) { r = 0.01; }
      if (Math.abs(step) < 1e-10) break;
      if (r <= -0.99) r = 0.000001;
    }
    const annual = r * 12 * 100;
    return Number.isFinite(annual) ? Math.max(0, annual) : 0;
  },

  // לוח סילוקין מתקדם (שפיצר/קרן שווה/בלון + פירעונות מוקדמים לפי תאריך)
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
    (Array.isArray(events) ? events : []).forEach(e => {
      const ym = String(e?.date || '').slice(0, 7);
      if (!ym) return;
      byYm[ym] = byYm[ym] || [];
      byYm[ym].push(e);
    });

    for (let i = 1; i <= N; i++) {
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
        // spitzer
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

/* ============================================================================
   2. UTILS & THEME
   ============================================================================ */

const safeLoad = (key, fallback) => {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch { return fallback; }
};

const createId = () => {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  } catch {}
  return `id_${Date.now()}_${Math.random().toString(16).slice(2)}`;
};

const formatCurrency = (num) => {
    if (num === undefined || num === null || isNaN(num)) {
        return new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', maximumFractionDigits: 0 }).format(0);
    }
    return new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', maximumFractionDigits: 0 }).format(num);
};

const formatDateTime = (d) => { 
    try { 
        if (!d) return '';
        const date = new Date(d); 
        if (isNaN(date.getTime())) return '';
        return `${String(date.getDate()).padStart(2,'0')}/${String(date.getMonth()+1).padStart(2,'0')} ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`; 
    } catch(e) { return ''; } 
};

const parseMoney = (val) => {
    if (val === undefined || val === null || val === '') return 0;
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    try {
        let str = String(val).trim().replace(/[₪,\s]/g, '');
        const isNegative = str.endsWith('-') || str.startsWith('-');
        str = str.replace(/[^0-9.]/g, ''); 
        let num = parseFloat(str);
        return isNaN(num) ? 0 : (isNegative ? -num : num);
    } catch (e) { return 0; }
};

const parseDate = (val) => {
    const defaultDate = { day: new Date().getDate(), fullDate: new Date() };
    if (!val) return defaultDate;
    try {
        if (typeof val === 'number') {
            if (val > 30000) {
                const dateObj = new Date(Math.round((val - 25569)*86400*1000));
                return { day: dateObj.getDate(), fullDate: dateObj, isValid: true };
            }
            if (val >= 1 && val <= 31) return { day: val, fullDate: new Date(), isValid: true }; 
        }
        const str = String(val).trim();
        const parts = str.split(/[\/\-\.]/);
        if (parts.length >= 2) {
            let d = parseInt(parts[0]), m = parseInt(parts[1]) - 1, y = parseInt(parts[2]);
            if (y < 100) y += 2000;
            if (parts[0].length === 4) { y = parseInt(parts[0]); m = parseInt(parts[1]) - 1; d = parseInt(parts[2]); }
            const dateObj = new Date(y, m, d);
            if (!isNaN(dateObj.getTime())) return { day: d, fullDate: dateObj, isValid: true };
        }
        const regDate = new Date(str);
        if (!isNaN(regDate.getTime())) return { day: regDate.getDate(), fullDate: regDate, isValid: true };
        return { ...defaultDate, isValid: false };
    } catch (e) { return { ...defaultDate, isValid: false }; }
};

/* Toasts (small, premium, no external libs) */
const ToastHost = ({ toasts = [] }) => {
  if (!toasts || !toasts.length) return null;
  return (
    <div className="toast-host" aria-live="polite" aria-relevant="additions">
      {toasts.map(t => (
        <div key={t.id} className={`toast toast-${t.type || 'info'}`}>
          <span className="toast-dot" />
          <span className="toast-text">{t.message}</span>
        </div>
      ))}
    </div>
  );
};

/* ============================================================================
   2. UI COMPONENTS & CHARTS
   ============================================================================ */

const FontStyles = () => (
  <style>{`
    .action-sub{display:block;font-size:13px;font-weight:800;margin-top:6px;}
    .action-sub.muted{font-size:12px;font-weight:600;opacity:.65;margin-top:2px;}
    .modal-content.large{width:min(1100px,96vw);max-height:90vh;overflow:auto;}
    .studio-modal{height:75vh;}
    @media (max-width: 700px){ .studio-modal{height:80vh;} }
  
    .cols-2{display:grid;grid-template-columns:1fr 1fr;gap:20px;align-items:start;direction:rtl;}
    @media (max-width: 900px){.cols-2{grid-template-columns:1fr;}}
    .table-wrap{width:100%;overflow:auto;}
    
    .edit-row-grid { display: grid; grid-template-columns: 2fr 1fr 1fr 0.8fr 0.8fr 1fr 1fr 0.6fr auto; gap: 8px; align-items: center; width: 100%; }
    @media (max-width: 1100px) { .edit-row-grid { grid-template-columns: 1fr 1fr; padding: 10px; } }
    
    .input-compact { width: 100%; padding: 6px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; background: #f8fafc; }
    .input-compact:focus { outline: none; border-color: var(--primary); box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.2); background: #fff; }
    .label-mini { font-size: 10px; color: #64748b; margin-bottom: 2px; display: block; font-weight: 600; }
    
    .loan-expanded-panel { background: #f8fafc; padding: 20px; border-radius: 16px; margin: 10px 0 20px 0; box-shadow: inset 0 2px 6px rgba(0,0,0,0.03); display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
    @media (max-width: 768px) { .loan-expanded-panel { grid-template-columns: 1fr; } }
    
    .loan-stat-pill { background: white; padding: 10px; border-radius: 10px; border: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .loan-progress-bar { height: 8px; background: #e2e8f0; border-radius: 4px; overflow: hidden; margin-top: 5px; }
    .loan-progress-fill { height: 100%; background: var(--primary); border-radius: 4px; }
`}</style>
);

const Card = ({ title, subtitle, icon: Icon, action, children, className = '', style }) => (
  <div className={`card ${className}`} style={style}>
    {(title || Icon) && (
      <div className="card-header">
        <div className="card-title-group">
          {Icon && <div className="icon-box"><Icon size={20} className="text-primary" /></div>}
          <div>
            {title && <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>{title}</h3>}
            {subtitle && <div style={{ fontSize: '13px', color: 'var(--text-sub)' }}>{subtitle}</div>}
          </div>
        </div>
        {action && <div>{action}</div>}
      </div>
    )}
    <div style={{ flex: 1 }}>{children}</div>
  </div>
);

const Button = ({ children, variant = 'primary', icon: Icon, onClick, className = '', style }) => {
  const btnClass = `btn btn-${variant} ${className}`;
  return (
    <button className={btnClass} onClick={onClick} style={style}>
      {Icon && <Icon size={16} />}
      {children}
    </button>
  );
};

const Modal = ({ isOpen, onClose, title, children, className = '' }) => {
  if (!isOpen) return null;
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className={`modal-content ${className}`} onClick={e => e.stopPropagation()}>
        {(title || className.includes('large')) && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: title ? '24px' : '0' }}>
            {title && <h2 style={{ fontSize: '20px', fontWeight: 'bold', margin: 0 }}>{title}</h2>}
            {title && <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={24} color="#94a3b8" /></button>}
            </div>
        )}
        {children}
      </div>
    </div>
  );
};

const clamp01 = (n) => Math.max(0, Math.min(1, n));

const Sparkline = ({ data = [], height = 44, strokeWidth = 2.5, className = '' }) => {
  const safe = (data || []).map(v => Number(v) || 0);
  const w = 160;
  const h = height;
  const max = Math.max(1, ...safe);
  const min = Math.min(0, ...safe);
  const range = Math.max(1, max - min);
  const pad = 6;

  const pts = safe.map((v, i) => {
    const x = pad + (i * (w - pad * 2)) / Math.max(1, safe.length - 1);
    const y = pad + (h - pad * 2) * (1 - ((v - min) / range));
    return [x, y];
  });

  const d = pts.length
    ? `M ${pts.map(p => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' L ')}`
    : '';

  return (
    <svg className={`sparkline ${className}`} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="spark-grad" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--view-accent)" stopOpacity="0.40" />
          <stop offset="100%" stopColor="var(--view-accent)" stopOpacity="0.00" />
        </linearGradient>
      </defs>
      {pts.length > 1 && (
        <path d={`${d} L ${pts[pts.length - 1][0].toFixed(2)} ${(h - 2).toFixed(2)} L ${pts[0][0].toFixed(2)} ${(h - 2).toFixed(2)} Z`} fill="url(#spark-grad)" />
      )}
      <path d={d} fill="none" stroke="var(--view-accent)" strokeWidth={strokeWidth} strokeLinecap="round" />
      {pts.slice(-1).map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r="3.5" fill="var(--view-accent)" />
      ))}
    </svg>
  );
};

const MiniBars = ({ data = [], height = 44, className = '' }) => {
  const safe = (data || []).map(v => Math.max(0, Number(v) || 0));
  const max = Math.max(1, ...safe);
  return (
    <div className={`minibars ${className}`} style={{ height }}>
      {safe.map((v, i) => (
        <div key={i} className="minibar">
          <div className="minibar-fill" style={{ height: `${Math.round(clamp01(v / max) * 100)}%` }} />
        </div>
      ))}
    </div>
  );
};


const CompareBars = ({ income = 0, expense = 0, standing = 0, loanMonthly = 0, height = 12, className = '' }) => {
  const inc = Number(income) || 0;
  const out = (Number(expense) || 0) + (Number(standing) || 0) + (Number(loanMonthly) || 0);
  const max = Math.max(1, inc, out);
  const incPct = clamp01(inc / max);
  const outPct = clamp01(out / max);
  const net = inc - out;
  return (
    <div className={`comparebars ${className}`}>
      <div className="comparebars-row">
        <div className="comparebars-label">הכנסות</div>
        <div className="comparebars-track" style={{ height }}>
          <div className="comparebars-bar comparebars-bar-income" style={{ width: `${incPct * 100}%` }} />
        </div>
        <div className="comparebars-val">{formatCurrency(inc)}</div>
      </div>
      <div className="comparebars-row">
        <div className="comparebars-label">התחייבויות</div>
        <div className="comparebars-track" style={{ height }}>
          <div className="comparebars-bar comparebars-bar-expense" style={{ width: `${outPct * 100}%` }} />
        </div>
        <div className="comparebars-val">{formatCurrency(out)}</div>
      </div>
      <div className="comparebars-net">
        נטו חודשי משוער: <span className={net >= 0 ? "net-pos" : "net-neg"}>{formatCurrency(net)}</span>
      </div>
      <div className="comparebars-sub">התחייבויות = הוצאות + הוראות קבע + החזרי הלוואות חודשיים</div>
    </div>
  );
};

const TopDaysBars = ({ items = [], top = 6, className = '' }) => {
  const map = new Map();
  (items || []).forEach(it => {
    const day = Number(it?.date) || Number(it?.dayOfMonth) || 1;
    const amt = Number(it?.amount) || Number(it?.monthlyPayment) || 0;
    map.set(day, (map.get(day) || 0) + amt);
  });
  const rows = Array.from(map.entries()).map(([day, amount]) => ({ day, amount })).sort((a,b) => b.amount - a.amount);
  const topRows = rows.slice(0, top);
  const max = Math.max(1, ...topRows.map(r => r.amount));
  return (
    <div className={`topdays ${className}`}>
      {topRows.length === 0 ? (
        <div style={{ color: 'var(--text-sub)', fontWeight: 600 }}>אין נתונים להצגה</div>
      ) : (
        topRows.map(r => (
          <div key={r.day} className="topdays-row">
            <div className="topdays-day">{r.day}</div>
            <div className="topdays-track">
              <div className="topdays-bar" style={{ width: `${clamp01(r.amount / max) * 100}%` }} />
            </div>
            <div className="topdays-val">{formatCurrency(r.amount)}</div>
          </div>
        ))
      )}
      <div className="topdays-sub">הימים עם סך חיובים הגבוה ביותר בחודש</div>
    </div>
  );
};


const Donut = ({ value = 0, total = 1, label = '', sublabel = '', className = '' }) => {
  const pct = total ? clamp01(value / total) : 0;
  const r = 18;
  const c = 2 * Math.PI * r;
  const dash = `${(c * pct).toFixed(2)} ${(c * (1 - pct)).toFixed(2)}`;

  return (
    <div className={`donut ${className}`}>
      <svg viewBox="0 0 44 44" className="donut-svg" aria-hidden="true">
        <circle cx="22" cy="22" r={r} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="7" />
        <circle cx="22" cy="22" r={r} fill="none" stroke="var(--view-accent)" strokeWidth="7" strokeLinecap="round" strokeDasharray={dash} transform="rotate(-90 22 22)" />
      </svg>
      <div className="donut-meta">
        <div className="donut-label">{label}</div>
        <div className="donut-value">{Math.round(pct * 100)}%</div>
        {sublabel && <div className="donut-sub">{sublabel}</div>}
      </div>
    </div>
  );
};

const ViewHero = ({ title, subtitle, icon: Icon, right, children, className = '' }) => (
  <div className={`view-hero ${className}`}>
    <div className="view-hero-head">
      <div className="view-hero-title">
        {Icon && <div className="view-hero-icon"><Icon size={18} /></div>}
        <div>
          <div className="view-hero-h">{title}</div>
          {subtitle && <div className="view-hero-sub">{subtitle}</div>}
        </div>
      </div>
      {right && <div className="view-hero-right">{right}</div>}
    </div>
    <div className="view-hero-body">{children}</div>
  </div>
);

const EditableRow = ({ item, type, onSave, onCancel }) => {
  const [editData, setEditData] = useState({ ...item });
  const [balanceManual, setBalanceManual] = useState(false);

  const _round2 = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.round(n * 100) / 100;
  };

  // Auto-calc monthly payment + remaining balance (יתרה לסילוק) for old loans
  useEffect(() => {
    if (type !== 'loan') return;

    const P0 = Number(editData.originalAmount) || 0;
    const rate = Number(editData.interestRate) || 0;

    const monthsPaid = Number(editData.monthsPaid) || 0;
    const monthsRemaining = Number(editData.monthsRemaining) || 0;
    const n = Number(editData.totalMonths) || (monthsPaid + monthsRemaining) || 0;

    if (P0 > 0 && n > 0) {
      const computedPmt = LoanMath.pmt(rate, n, P0);
      if (Number.isFinite(computedPmt)) {
        const cur = Number(editData.monthlyPayment) || 0;
        // Keep existing behavior: only update if there's a real gap
        if (!cur || Math.abs(computedPmt - cur) > 1) {
          setEditData(prev => ({ ...prev, monthlyPayment: Math.round(computedPmt) }));
        }
      }
    }

    // Remaining balance auto-update (unless user overrides manually)
    if (balanceManual) return;
    if (!(P0 > 0 && n > 0 && monthsPaid >= 0)) return;

    const pmt = Number(editData.monthlyPayment) || (P0 > 0 && n > 0 ? LoanMath.pmt(rate, n, P0) : 0);
    const r = (Number(rate) || 0) / 100 / 12;
    const k = Math.max(0, Math.min(n, Math.round(monthsPaid)));

    let rem = P0;
    if (r === 0) {
      rem = Math.max(0, P0 - pmt * k);
    } else {
      const pow = Math.pow(1 + r, k);
      rem = (P0 * pow) - (pmt * (pow - 1) / r);
      rem = Math.max(0, rem);
    }

    const rem2 = _round2(rem);
    const curBal = Number(editData.totalBalance ?? editData.balance ?? NaN);
    // Update only if it's meaningfully different (avoid loops)
    if (!Number.isFinite(curBal) || Math.abs(curBal - rem2) > 1) {
      setEditData(prev => ({ ...prev, totalBalance: rem2, balance: rem2 }));
    }
  }, [type, balanceManual, editData.originalAmount, editData.interestRate, editData.monthsPaid, editData.monthsRemaining, editData.totalMonths, editData.monthlyPayment]);



  const getDateValue = () => type === 'loan' ? editData.dayOfMonth : editData.date;
  const getAmountValue = () => {
      if(type === 'loan') return editData.monthlyPayment;
      if(type === 'investment') return editData.currentValue;
      return editData.amount;
  }

  if (type === 'loan') {
      return (
        <div className="edit-row-grid" style={{ background: '#fff', borderRadius: 8, boxShadow: '0 4px 15px rgba(0,0,0,0.1)', padding: 10 }}>
            <div><label className="label-mini">שם</label><input autoFocus value={editData.name || ''} onChange={(e) => setEditData({ ...editData, name: e.target.value })} className="input-compact" /></div>
            <div><label className="label-mini">בנק</label><select value={editData.bank || 'discount'} onChange={(e) => setEditData({ ...editData, bank: e.target.value })} className="input-compact"><option value="discount">דיסקונט</option><option value="leumi">לאומי</option><option value="yahav">יהב</option><option value="pagi">פאגי</option><option value="other">אחר</option></select></div>
            <div><label className="label-mini">סכום מקורי</label><input type="number" value={editData.originalAmount || ''} onChange={(e) => setEditData({ ...editData, originalAmount: Number(e.target.value) })} className="input-compact" /></div>
            <div><label className="label-mini">ריבית %</label><input type="number" step="0.1" value={editData.interestRate || ''} onChange={(e) => setEditData({ ...editData, interestRate: Number(e.target.value) })} className="input-compact" /></div>
            <div><label className="label-mini">חודשים שולמו</label><input type="number" value={editData.monthsPaid ?? ''} onChange={(e) => { const v = Number(e.target.value); setEditData(prev => ({ ...prev, monthsPaid: v, totalMonths: (Number(prev.monthsRemaining)||0) + v })); }} className="input-compact" /></div>
            <div><label className="label-mini">חודשים נשארו</label><input type="number" value={editData.monthsRemaining ?? ''} onChange={(e) => { const v = Number(e.target.value); setEditData(prev => ({ ...prev, monthsRemaining: v, totalMonths: (Number(prev.monthsPaid)||0) + v })); }} className="input-compact" /></div>
            <div><label className="label-mini">תאריך לקיחת ההלוואה</label><input type="date" value={String(editData.startDate || '').slice(0,10)} onChange={(e) => { const v = String(e.target.value||'').slice(0,10); setEditData(prev => ({ ...prev, startDate: v })); setBalanceManual(false); }} className="input-compact" /></div>

            <div><label className="label-mini">יתרה לסילוק</label><input type="number" value={editData.balance ?? editData.totalBalance ?? ''} onChange={(e) => { const raw = e.target.value; if (raw === '' || raw === null) { setBalanceManual(false); setEditData(prev => ({ ...prev, totalBalance: '', balance: '' })); return; } const v = Number(raw); setBalanceManual(true); setEditData({ ...editData, totalBalance: v, balance: v }); }} className="input-compact" style={{ fontWeight: 'bold' }} /></div>
            <div><label className="label-mini">החזר (מחושב)</label><input type="number" value={editData.monthlyPayment || 0} onChange={(e) => { const val = Number(e.target.value); setEditData(prev => ({ ...prev, monthlyPayment: val })); }} className="input-compact" style={{ fontWeight: 'bold', color: 'var(--primary)' }} /></div>
            <div><label className="label-mini">יום חיוב</label><input type="number" min="1" max="31" value={editData.dayOfMonth || ''} onChange={(e) => setEditData({ ...editData, dayOfMonth: Number(e.target.value) })} className="input-compact" style={{ textAlign: 'center' }} /></div>
            <div style={{ display: 'flex', gap: 5, alignItems: 'flex-end' }}><Button variant="success" className="btn-icon" onClick={() => onSave(editData)} icon={CheckCircle} /><Button variant="ghost" className="btn-icon" onClick={onCancel} icon={X} /></div>
        </div>
      );
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 10, background: '#fff', borderRadius: 8, boxShadow: '0 4px 15px rgba(0,0,0,0.1)', flexWrap: 'wrap' }}>
      <div style={{ flex: 2, minWidth: '120px' }}>
        <label className="label-mini">שם / תיאור</label>
        <input autoFocus value={editData.name || editData.source || editData.target || editData.description || ''} onChange={(e) => { const val = e.target.value; if(editData.name !== undefined) setEditData({ ...editData, name: val }); else if(editData.source !== undefined) setEditData({ ...editData, source: val }); else if(editData.target !== undefined) setEditData({ ...editData, target: val }); }} className="input-compact" style={{ fontSize: '14px' }} />
      </div>
      {type === 'investment' && (
        <div style={{ flex: 1, minWidth: '90px' }}><label className="label-mini">עלות מקורית</label><input type="number" value={editData.originalAmount || 0} onChange={(e) => setEditData({ ...editData, originalAmount: Number(e.target.value) })} className="input-compact" /></div>
      )}
      {type !== 'investment' && (
        <div style={{ width: '60px' }}><label className="label-mini">יום בחודש</label><input type="number" min="1" max="31" value={getDateValue() || ''} onChange={(e) => { const val = Number(e.target.value); if(type === 'loan') setEditData({ ...editData, dayOfMonth: val }); else setEditData({ ...editData, date: val }); }} className="input-compact" style={{ textAlign: 'center' }} /></div>
      )}
      <div style={{ width: '100px' }}><label className="label-mini">{type === 'investment' ? 'שווי נוכחי' : 'סכום'}</label><input type="number" value={getAmountValue() || 0} onChange={(e) => { const val = Number(e.target.value); if(type === 'investment') setEditData({ ...editData, currentValue: val }); else setEditData({ ...editData, amount: val }); }} className="input-compact" style={{ fontWeight: 'bold' }} /></div>
      <div style={{ display: 'flex', gap: 5, alignItems: 'flex-end', paddingBottom: 2 }}><Button variant="success" className="btn-icon" onClick={() => onSave(editData)} icon={CheckCircle} /><Button variant="ghost" className="btn-icon" onClick={onCancel} icon={X} /></div>
    </div>
  );
};

/* ============================================================================
   3. EXCEL LOGIC (INTERNAL & LOAN PARSER)
   ============================================================================ */

const processBankFile = (event, selectedBankName, callbacks) => {
  const { setInvestments, setLoans, setStandingOrders, setExpenses, setIncomes, setFilesHistory, toggleModal } = callbacks;
  const files = Array.from(event.target.files);
  if (!files.length) return;

  files.forEach(file => {
    const reader = new FileReader();
    reader.readAsArrayBuffer(file);
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        let rawData = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: false });

        if (!rawData || rawData.length === 0) { alert('הקובץ ריק'); return; }

        const batchId = Date.now().toString();
        const importTime = new Date().toISOString();
        let newInvestments = [], newLoans = [], newStandingOrders = [], newExpenses = [], newIncomes = [], detectedType = 'לא זוהה';

        const findHeader = (terms) => {
          for(let i = 0; i < Math.min(20, rawData.length); i++) {
            const rowStr = (rawData[i] || []).join(' ');
            if(terms.some(term => rowStr.includes(term))) {
              const matchCount = terms.filter(t => rowStr.includes(t)).length;
              if (matchCount >= Math.max(1, terms.length - 1)) return i;
            }
          }
          return -1;
        };

        let headerRow = -1;
        if ((headerRow = findHeader(['שם נייר', 'שווי', 'מספר נייר'])) !== -1) {
            detectedType = 'שוק ההון';
            const rows = rawData.slice(headerRow + 1);
            const headers = rawData[headerRow];
            const nameIdx = headers.findIndex(h => String(h).includes('שם נייר'));
            const valIdx = headers.findIndex(h => String(h).includes('שווי'));
            rows.forEach(row => {
                const name = row[nameIdx]; const val = parseMoney(row[valIdx]);
                if (name && val > 0 && String(name) !== 'סה"כ') newInvestments.push({ id: createId(), batchId, name, currentValue: val, originalAmount: val, lastUpdated: importTime }); 
            });
            if (newInvestments.length > 0) setInvestments(prev => { const map = new Map(prev.map(i => [i.name, i])); newInvestments.forEach(inv => map.set(inv.name, inv)); return Array.from(map.values()); }); 
        }
        else if ((headerRow = findHeader(['שם הלוואה', 'יתרת חוב'])) !== -1) {
            detectedType = 'הלוואות';
            const rows = rawData.slice(headerRow + 1);
            const headers = rawData[headerRow];
            const nameIdx = headers.findIndex(h => String(h).includes('שם הלוואה'));
            const balanceIdx = headers.findIndex(h => String(h).includes('יתרת חוב') || String(h).includes('יתרה לסילוק'));
            const monthlyIdx = headers.findIndex(h => String(h).includes('סכום תשלום קרוב') || String(h).includes('החזר'));
            const dateIdx = headers.findIndex(h => String(h).includes('מועד') || String(h).includes('תאריך פירעון'));
            rows.forEach(row => {
                const name = row[nameIdx]; const balance = parseMoney(row[balanceIdx]); const monthly = parseMoney(row[monthlyIdx]);
                let dayOfMonth = 10; if (dateIdx > -1 && row[dateIdx]) { const d = parseDate(row[dateIdx]); if(d.day) dayOfMonth = d.day; }
                if (name && balance > 0) newLoans.push({ id: createId(), batchId, name, bank: selectedBankName, totalBalance: balance, balance: balance, monthlyPayment: monthly, dayOfMonth, status: 'pending', lastUpdated: importTime }); 
            });
            if (newLoans.length) setLoans(prev => { const map = new Map(prev.map(i => [i.name, i])); newLoans.forEach(l => map.set(l.name, l)); return Array.from(map.values()); }); 
        }
        else if ((headerRow = findHeader(['שם המוטב', 'סכום'])) !== -1) {
            detectedType = 'הוראות קבע';
            const rows = rawData.slice(headerRow + 1);
            const headers = rawData[headerRow];
            const targetIdx = headers.findIndex(h => String(h).includes('שם המוטב'));
            const amountIdx = headers.findIndex(h => String(h).includes('סכום'));
            const dateIdx = headers.findIndex(h => String(h).includes('ההעברה הבאה'));
            rows.forEach(row => {
                const target = row[targetIdx]; const amount = parseMoney(row[amountIdx]);
                let day = 1; if (dateIdx > -1 && row[dateIdx]) { const d = parseDate(row[dateIdx]); if(d.day) day = d.day; }
                if (target && amount > 0) newStandingOrders.push({ id: createId(), batchId, target, amount, category: 'הו"ק', type: 'other', date: day, lastUpdated: importTime }); 
            });
            if (newStandingOrders.length) setStandingOrders(prev => { const map = new Map(prev.map(i => [i.target, i])); newStandingOrders.forEach(s => map.set(s.target, s)); return Array.from(map.values()); }); 
        }
        else if ((headerRow = findHeader(['בית עסק', 'סכום העסקה'])) !== -1 || (headerRow = findHeader(['שם בית עסק', 'סכום חיוב'])) !== -1) {
            detectedType = 'כרטיסי אשראי';
            const rows = rawData.slice(headerRow + 1);
            const headers = rawData[headerRow];
            const descIdx = headers.findIndex(h => String(h).includes('בית עסק') || String(h).includes('שם בית עסק'));
            const amountIdx = headers.findIndex(h => String(h).includes('סכום העסקה') || String(h).includes('סכום מקורי') || String(h).includes('סכום חיוב'));
            const dateIdx = headers.findIndex(h => String(h).includes('תאריך עסקה') || String(h).includes('תאריך רכישה'));
            rows.forEach(row => {
                const desc = row[descIdx]; const amount = parseMoney(row[amountIdx]);
                if (desc && amount > 0) {
                    let day = 2; let fullDate = null;
                    if(dateIdx > -1 && row[dateIdx]) { const d = parseDate(row[dateIdx]); if(d.day) day = d.day; if(d.fullDate) fullDate = d.fullDate.toISOString(); }
                    newExpenses.push({ id: createId(), batchId, target: desc, amount: amount, category: 'אשראי', isFixed: false, paid: true, date: day, transactionDate: fullDate, lastUpdated: importTime });
                }
            });
            if (newExpenses.length) setExpenses(prev => [...prev, ...newExpenses]);
        }
        else if ((headerRow = findHeader(['זכות', 'חובה'])) !== -1 || (headerRow = findHeader(['תיאור', 'יתרה'])) !== -1 || (headerRow = findHeader(['זכות/חובה'])) !== -1) {
            detectedType = 'עובר ושב';
            const rows = rawData.slice(headerRow + 1);
            const headers = rawData[headerRow];
            const descIdx = headers.findIndex(h => String(h).includes('תיאור') || String(h).includes('פרטים') || String(h).includes('פעולה'));
            let creditIdx = headers.findIndex(h => String(h).includes('זכות'));
            let debitIdx = headers.findIndex(h => String(h).includes('חובה'));
            const dateIdx = headers.findIndex(h => String(h).includes('תאריך'));
            if (creditIdx === -1 && debitIdx === -1) {
                const combinedIdx = headers.findIndex(h => String(h).includes('זכות/חובה') || String(h).includes('סכום'));
                if (combinedIdx > -1) { creditIdx = combinedIdx; debitIdx = combinedIdx; }
            }
            rows.forEach(row => {
                const desc = row[descIdx]; if (!desc) return;
                const { day, fullDate } = parseDate(row[dateIdx]);
                const isoDate = fullDate ? fullDate.toISOString() : null;
                let creditAmount = 0; let debitAmount = 0;
                if (creditIdx === debitIdx && creditIdx > -1) {
                    const val = parseMoney(row[creditIdx]);
                    if (val > 0) creditAmount = val; else debitAmount = Math.abs(val);
                } else {
                    if (creditIdx > -1) creditAmount = parseMoney(row[creditIdx]);
                    if (debitIdx > -1) debitAmount = parseMoney(row[debitIdx]);
                }
                if (creditAmount > 0) newIncomes.push({ id: createId(), batchId, source: desc, amount: creditAmount, category: 'עו"ש', received: true, date: day, transactionDate: isoDate, lastUpdated: importTime });
                if (debitAmount > 0) newExpenses.push({ id: createId(), batchId, target: desc, amount: debitAmount, category: 'עו"ש', paid: true, date: day, transactionDate: isoDate, lastUpdated: importTime });
            });
            if (newIncomes.length) setIncomes(prev => [...prev, ...newIncomes]);
            if (newExpenses.length) setExpenses(prev => [...prev, ...newExpenses]);
        }
        else if (findHeader(['סוג הכנסה', 'ממוצע']) !== -1 || findHeader(['סוג הוצאה', 'ממוצע']) !== -1) {
                detectedType = 'דוח סיכום (התעלם)';
                alert(`הקובץ "${file.name}" הוא דוח סיכום.`); return;
        }

        const totalItems = newInvestments.length + newLoans.length + newStandingOrders.length + newExpenses.length + newIncomes.length;
        if (totalItems > 0) {
            setFilesHistory(prev => [...prev, { id: batchId, name: file.name, date: new Date().toLocaleDateString(), count: totalItems, bank: detectedType }]);
            alert(`הקובץ "${file.name}" זוהה כ-${detectedType} ונקלט בהצלחה!`);
        } else if (detectedType === 'לא זוהה') {
            alert(`לא הצלחנו לזהות את מבנה הקובץ "${file.name}".`);
        }
        
        toggleModal('import', false);

      } catch (err) {
        console.error(err);
        alert('שגיאה בקריאת הקובץ: ' + err.message);
      }
    };
  });
};

/* ============================================================================
   4. DATA LOGIC & REDUCER
   ============================================================================ */

export const DEFAULT_TEXTS = {
  app_title: "פמילי אופיס", 
  app_subtitle: "ניהול חכם", 
  greeting_morning: "בוקר טוב", 
  greeting_noon: "צהריים טובים", 
  greeting_evening: "ערב טוב", 
  user_family: "משפחה", 
  user_business: "עסקי",
  nav_dashboard: "לוח הבקרה", 
  nav_loans: "הלוואות", 
  nav_finance: "הוצאות והכנסות", 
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
  card_maaserot: "קרן צדקה", 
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

const DEFAULT_BANK_LABELS = {
  discount: 'דיסקונט',
  leumi: 'לאומי',
  yahav: 'יהב',
  pagi: 'פאגי',
  other: 'אחר'
};


export const TEXT_LABELS = {
  app_title: "כותרת אפליקציה",
  app_subtitle: "תת־כותרת",
  greeting_morning: "ברכת בוקר",
  greeting_noon: "ברכת צהריים",
  greeting_evening: "ברכת ערב",
  user_family: "כפתור: משפחה",
  user_business: "כפתור: עסקי",
  nav_dashboard: "תפריט: לוח בקרה",
  nav_loans: "תפריט: הלוואות",
  nav_finance: "תפריט: הוצאות והכנסות",
  nav_standing: "תפריט: הוראות קבע",
  nav_control: "תפריט: בקרת תשלומים",
  nav_capital: "תפריט: שוק ההון",
  nav_files: "תפריט: קבצים וייבוא",
  nav_settings: "תפריט: ניהול מערכת",
  btn_import_side: "כפתור צד: ייבוא קובץ בנק",
  title_alerts: "כותרת: התראות חשובות",
  no_alerts: "טקסט: אין התראות",
  btn_handled: "כפתור: סמן כטופל",
  btn_add_new: "כפתור: הוסף תנועה",
  btn_add_loan: "כפתור: הלוואה חדשה",
  btn_add_investment: "כפתור: השקעה חדשה",
  btn_add_standing: "כפתור: הוראה חדשה",
  btn_save: "כפתור: שמור",
  btn_cancel: "כפתור: ביטול",
  btn_delete: "כפתור: מחק",
  btn_edit: "כפתור: ערוך",
  btn_reset_all: "כפתור: איפוס מלא",
  msg_not_defined: "טקסט: לא מוגדר",
};

const getInitialState = (storageKey) => {
  let loadedBanks = safeLoad(`${storageKey}_bankBalances`, null);
  if (!loadedBanks || typeof loadedBanks !== 'object') {
      loadedBanks = { discount: { amount: 0 }, leumi: { amount: 0 }, yahav: { amount: 0 }, pagi: { amount: 0 } };
  }
  
    let loadedBankLabels = safeLoad(`${storageKey}_bankLabels`, null);
  if (!loadedBankLabels || typeof loadedBankLabels !== 'object') {
    loadedBankLabels = { ...DEFAULT_BANK_LABELS };
  } else {
    loadedBankLabels = { ...DEFAULT_BANK_LABELS, ...loadedBankLabels };
  }

const loadedTexts = safeLoad(`${storageKey}_texts`, null);
  const mergedTexts = { ...DEFAULT_TEXTS, ...(loadedTexts && typeof loadedTexts === 'object' ? loadedTexts : {}) };

  const defaultLoans = [
    { id: 1, name: 'הלוואה לדוגמה A', bank: 'discount', totalBalance: 120000, originalAmount: 120000, interestRate: 4.5, totalMonths: 84, monthlyPayment: 1700, dayOfMonth: 2, lastUpdated: new Date().toISOString() },
    { id: 2, name: 'הלוואה לדוגמה B', bank: 'leumi', totalBalance: 45000, originalAmount: 60000, interestRate: 5.2, totalMonths: 60, monthlyPayment: 980, dayOfMonth: 15, lastUpdated: new Date().toISOString() },
];

  const defaultIncomes = [
      { id: 101, source: 'משכורת (דוגמה)', amount: 12000, date: 10, isFixed: true, received: true, category: 'כללי', transactionDate: new Date().toISOString(), lastUpdated: new Date().toISOString() },
      { id: 102, source: 'הכנסה נוספת (דוגמה)', amount: 2500, date: 25, isFixed: false, received: false, category: 'כללי', transactionDate: new Date().toISOString(), lastUpdated: new Date().toISOString() },
];

  const defaultExpenses = [
      { id: 201, target: 'שכר דירה (דוגמה)', amount: 4200, date: 1, isFixed: true, paid: true, category: 'דיור', transactionDate: new Date().toISOString(), lastUpdated: new Date().toISOString() },
      { id: 202, target: 'קניות/סופר (דוגמה)', amount: 1100, date: 12, isFixed: false, paid: false, category: 'משק בית', transactionDate: new Date().toISOString(), lastUpdated: new Date().toISOString() },
];

  const defaultStandingOrders = [
      { id: 301, target: 'תרומה (דוגמה)', amount: 180, date: 5, type: 'donation', lastUpdated: new Date().toISOString() },
      { id: 302, target: 'שירות חודשי (דוגמה)', amount: 59, date: 18, type: 'other', lastUpdated: new Date().toISOString() },
];

  const defaultInvestments = [
    { id: 401, name: 'תיק השקעות (דוגמה)', category: 'מדד', institution: 'בית השקעות', originalAmount: 50000, currentValue: 56000, lastUpdated: new Date().toISOString() },
    { id: 402, name: 'קרן כספית (דוגמה)', category: 'סולידי', institution: 'בנק', originalAmount: 20000, currentValue: 20250, lastUpdated: new Date().toISOString() },
];

  const normalizeIncomes = (arr) => (Array.isArray(arr) ? arr : []).map((x) => ({
    id: x?.id ?? createId(),
    source: x?.source ?? '',
    amount: Number(x?.amount) || 0,
    date: Number(x?.date) || 1,
    isFixed: Boolean(x?.isFixed),
    category: x?.category,
    received: Boolean(x?.received),
    transactionDate: x?.transactionDate ?? null,
    lastUpdated: x?.lastUpdated ?? new Date().toISOString(),
  }));

  const normalizeExpenses = (arr) => (Array.isArray(arr) ? arr : []).map((x) => ({
    id: x?.id ?? createId(),
    target: x?.target ?? '',
    amount: Number(x?.amount) || 0,
    date: Number(x?.date) || 1,
    isFixed: Boolean(x?.isFixed),
    category: x?.category,
    paid: Boolean(x?.paid),
    transactionDate: x?.transactionDate ?? null,
    lastUpdated: x?.lastUpdated ?? new Date().toISOString(),
  }));

  const normalizeStandingOrders = (arr) => (Array.isArray(arr) ? arr : []).map((x) => ({
    id: x?.id ?? createId(),
    target: x?.target ?? '',
    amount: Number(x?.amount) || 0,
    date: Number(x?.date) || 1,
    type: x?.type ?? 'other',
    category: x?.category,
    lastUpdated: x?.lastUpdated ?? new Date().toISOString(),
  }));

  const normalizeLoans = (arr) => (Array.isArray(arr) ? arr : []).map((x) => ({
    id: x?.id ?? createId(),
    name: x?.name ?? '',
    bank: x?.bank ?? 'discount',
    totalBalance: Number(x?.totalBalance ?? x?.balance) || 0,
    originalAmount: Number(x?.originalAmount) || Number(x?.totalBalance ?? x?.balance) || 0,
    interestRate: Number(x?.interestRate) || 0,
    totalMonths: Number(x?.totalMonths) || 0,
    monthlyPayment: Number(x?.monthlyPayment) || 0,
    dayOfMonth: Number(x?.dayOfMonth) || Number(x?.date) || 1,
    status: x?.status ?? 'pending',
    lastUpdated: x?.lastUpdated ?? new Date().toISOString(),
  }));

  const normalizeInvestments = (arr) => (Array.isArray(arr) ? arr : []).map((x) => ({
    id: x?.id ?? createId(),
    name: x?.name ?? '',
    institution: x?.institution,
    category: x?.category,
    currentValue: Number(x?.currentValue) || 0,
    originalAmount: Number(x?.originalAmount) || 0,
    lastUpdated: x?.lastUpdated ?? new Date().toISOString(),
  }));

  return {
    incomes: normalizeIncomes(safeLoad(`${storageKey}_incomes`, defaultIncomes) || defaultIncomes),
    expenses: normalizeExpenses(safeLoad(`${storageKey}_expenses`, defaultExpenses) || defaultExpenses),
    standingOrders: normalizeStandingOrders(safeLoad(`${storageKey}_standingOrders`, defaultStandingOrders) || defaultStandingOrders),
    loans: normalizeLoans(safeLoad(`${storageKey}_loans`, defaultLoans) || defaultLoans), 
    investments: normalizeInvestments(safeLoad(`${storageKey}_investments`, defaultInvestments) || defaultInvestments),
    bankBalances: loadedBanks,
    bankLabels: loadedBankLabels,
    maaserotBalance: Number(safeLoad(`${storageKey}_maaserot`, 0)) || 0,
    filesHistory: safeLoad(`${storageKey}_filesHistory`, []) || [],
    creditScore: Number(safeLoad(`${storageKey}_creditScore`, 850)) || 850,
    creditLimit: Number(safeLoad(`${storageKey}_creditLimit`, 40000)) || 40000,
    dismissedAlerts: safeLoad(`${storageKey}_dismissedAlerts`, []) || [],
    texts: mergedTexts,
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
    case 'RESET_ALL': return { ...state, incomes: [], expenses: [], standingOrders: [], loans: [], investments: [], filesHistory: [], bankBalances: { discount: { amount: 0 }, leumi: { amount: 0 }, yahav: { amount: 0 }, pagi: { amount: 0 }, other: { amount: 0 } },
    bankLabels: { ...DEFAULT_BANK_LABELS }, maaserotBalance: 0, creditScore: 850, creditLimit: 40000, dismissedAlerts: [], texts: DEFAULT_TEXTS };
    default: return state;
  }
};

const useFinanceData = (currentUser) => {
  const fileInputRef = useRef(null);
  const saveTimerRef = useRef(null);
  const storageKey = `finoffice_${currentUser}_v39_SMART_DATA`; 

  const [state, dispatch] = useReducer(financeReducer, null, () => getInitialState(storageKey));

  useEffect(() => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      ['incomes', 'expenses', 'standingOrders', 'loans', 'investments', 'bankBalances', 'bankLabels', 'maaserot', 'filesHistory', 'creditScore', 'creditLimit', 'dismissedAlerts', 'texts'].forEach(key => {
          const stateKey = key === 'maaserot' ? 'maaserotBalance' : key;
          if (state[stateKey] !== undefined) localStorage.setItem(`${storageKey}_${key}`, JSON.stringify(state[stateKey]));
      });
    }, 450);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [state, storageKey]);

  useEffect(() => { const newState = getInitialState(storageKey); Object.keys(newState).forEach(key => { dispatch({ type: 'SET_DATA', key, payload: newState[key] }); }); }, [currentUser, storageKey]);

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

        let insights = [];
        const disposableIncome = totalIncome - (monthlyCommitments + totalExpenses);
        const savingsRate = totalIncome > 0 ? (disposableIncome / totalIncome) * 100 : 0;
        if (disposableIncome < 0) insights.push(`⚠️ התראה דחופה: תזרים שלילי של ${formatCurrency(Math.abs(disposableIncome))}.`);
        else if (savingsRate < 10) insights.push(`📉 יחס חיסכון נמוך (${Math.round(savingsRate)}%).`);
        else if (savingsRate > 25) insights.push(`⭐ שיעור חיסכון מצוין (${Math.round(savingsRate)}%).`);
        
        const debtToIncomeRatio = totalIncome > 0 ? (totalLoansMonthly / totalIncome) * 100 : 0;
        if (debtToIncomeRatio > 35) insights.push(`🚨 עומס מלוות כבד: ${Math.round(debtToIncomeRatio)}% מההכנסה.`);
        
        if (insights.length === 0) insights.push("🏆 המצב הפיננסי נראה יציב.");

        const today = new Date().getDate();
        const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth()+1, 0).getDate();
        const daysUntil = (day) => {
            const d = Number(day) || 1;
            if (d >= today) return d - today;
            return (daysInMonth - today) + d;
        };
        let alerts = [];

        safeLoans.forEach(l => { 
            const payDay = Number(l.dayOfMonth || 10);
            const du = daysUntil(payDay);
            if (payDay < today && l.status !== 'paid') {
                alerts.push({ text: `פיגור: ${l.name}`, type: 'critical' }); 
                return;
            }
            if (du >= 0 && du <= 5 && l.status !== 'paid') {
                const when = du === 0 ? 'היום' : du === 1 ? 'מחר' : `בעוד ${du} ימים`;
                alerts.push({ text: `הלוואה קרובה (${when}): ${l.name}`, type: du <= 1 ? 'urgent' : 'info' });
            }
        });

        safeStanding.forEach(s => {
            const chargeDay = Number(s.date || 1);
            const du = daysUntil(chargeDay);
            if (du >= 0 && du <= 5) {
                const when = du === 0 ? 'היום' : du === 1 ? 'מחר' : `בעוד ${du} ימים`;
                alerts.push({ text: `חיוב קרוב (${when}): ${s.target}`, type: du <= 1 ? 'urgent' : 'info' });
            }
        });

        if (totalBankBalance < 0) alerts.push({ text: `חשבון במינוס!`, type: 'critical' });
        alerts = alerts.filter(a => !(state.dismissedAlerts || []).includes(a.text));
        
        return { income: totalIncome, expense: totalExpenses + totalStandingOrders, loansTotal: totalLoansTotal, loansMonthly: totalLoansMonthly, investments: totalInvestments, freeCash, alerts, creditUsage, creditUtilization, totalBankBalance, monthlyCommitments, smartInsight: insights, healthScore, statsPie, totalForPie };
    } catch (e) {
        console.error("Dashboard calculation error", e);
        return { income: 0, expense: 0, loansTotal: 0, loansMonthly: 0, investments: 0, freeCash: 0, alerts: [], creditUsage: 0, creditUtilization: 0, totalBankBalance: 0, monthlyCommitments: 0, smartInsight: [], healthScore: 0, statsPie: [], totalForPie: 1 };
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
    storageKey,
    bankBalances: state.bankBalances || { discount: { amount: 0 }, leumi: { amount: 0 }, yahav: { amount: 0 }, pagi: { amount: 0 }, other: { amount: 0 } },
    bankLabels: state.bankLabels || { ...DEFAULT_BANK_LABELS },
    texts: state.texts || DEFAULT_TEXTS,
    setMaaserotBalance: createSetter('maaserotBalance'),
    setBankLabels: createSetter('bankLabels'), setCreditScore: createSetter('creditScore'), setCreditLimit: createSetter('creditLimit'), setFilesHistory: createSetter('filesHistory'), setIncomes: createSetter('incomes'), setExpenses: createSetter('expenses'), setLoans: createSetter('loans'), setStandingOrders: createSetter('standingOrders'), setInvestments: createSetter('investments'), updateBankBalance, dismissAlert, updateText, resetTexts, dashboardData, addTransaction, updateItem, deleteItem, resetAll, fileInputRef
  };
};
/* ============================================================================
   5. VIEWS COMPONENTS
   ============================================================================ */

const DashboardView = ({ 
  currentUser, greeting, isPrivacyMode, setIsPrivacyMode, texts, dashboardData, bankBalances, toggleModal, aiAnalysis, handledAlerts, handleSmartDismiss, onBankClick,
  maaserotBalance, setActiveTab, standingOrders
}) => {
  const safeData = dashboardData || {};
  const safeBalances = bankBalances || {};
  const safeStanding = Array.isArray(standingOrders) ? standingOrders : [];
  const totalStandingOrders = safeStanding.reduce((acc, s) => acc + (Number(s?.amount) || 0), 0);
  const standingDays = Array.from(new Set(safeStanding.map(s => Number(s?.date || s?.dayOfMonth || 1)).filter(d => d>=1 && d<=31))).sort((a,b)=>a-b);
  const standingChargeDaysLabel = standingDays.length ? standingDays.map(d=>`${d} בחודש`).join(' / ') : 'לא הוגדר';
  
  const bankNames = { discount: 'דיסקונט', leumi: 'לאומי', yahav: 'יהב', pagi: 'פאגי' };
  const displayMoney = (amount) => isPrivacyMode ? '••••••' : formatCurrency(amount);
  const isDay = new Date().getHours() > 6 && new Date().getHours() < 18;
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="dashboard-container">
      <div className="mb-8 animate-in dash-hero" style={{ background: 'linear-gradient(135deg, #1e293b 0%, #334155 100%)', color: 'white', padding: '30px', borderRadius: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', boxShadow: '0 10px 30px -10px rgba(0,0,0,0.2)' }}>
        <div className="dash-hero-overlay" aria-hidden="true"></div>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}><span style={{background: 'rgba(255,255,255,0.1)', padding:'4px 12px', borderRadius:20, fontSize:13}}>{texts.nav_dashboard}</span></div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><h1 className="text-4xl font-extrabold" style={{margin:0, letterSpacing:'-1px'}}>{greeting}, {currentUser}</h1>{isDay ? <Sun size={32} color="#fbbf24" /> : <Moon size={32} color="#818cf8" />}</div>
          <p style={{ opacity: 0.7, marginTop: 8, fontWeight: 300 }}>המשרד המשפחתי שלך מעודכן ומסונכרן.</p>
        </div>
        <div style={{textAlign:'left', display:'flex', flexDirection:'column', alignItems:'flex-end', gap: 15}}>
            <div style={{display:'flex', gap: 20, alignItems:'center', opacity: 0.8}}>
                <div style={{display:'flex', gap:6, alignItems:'center', fontSize:14}}><Calendar size={16}/> {currentTime.toLocaleDateString('he-IL')}</div>
                <div style={{display:'flex', gap:6, alignItems:'center', fontSize:14}}><Clock size={16}/> {currentTime.toLocaleTimeString('he-IL', {hour: '2-digit', minute:'2-digit'})}</div>
            </div>
            <Button variant="ghost" onClick={() => setIsPrivacyMode(!isPrivacyMode)} style={{ background: 'rgba(255,255,255,0.1)', borderRadius: 20, border: '1px solid rgba(255,255,255,0.2)', color: 'white' }}>{isPrivacyMode ? <EyeOff size={18} /> : <Eye size={18} />}<span style={{ marginRight: 8, fontSize: 14 }}>{isPrivacyMode ? 'מצב מוסתר' : 'תצוגה רגילה'}</span></Button>
        </div>
      </div>

      <div className="bento-grid">
        <div className="premium-card hero-wallet span-2 animate-in">
          <div className="hero-bg-graph"></div>
          <div style={{ position: 'relative', zIndex: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ opacity: 0.9, fontSize: 15, fontWeight: 500 }}>{texts.card_balance_title}</div>
               <div style={{ marginTop: 10 }}><Button variant="ghost" className="bank-edit-link" onClick={() => toggleModal('banks', true)}><Type size={14}/> עריכת שמות בנקים</Button></div>
              <div style={{ fontSize: 48, fontWeight: 800, margin: '15px 0', letterSpacing: '-1.5px', textShadow: '0 4px 10px rgba(0,0,0,0.2)' }}>{displayMoney(safeData.totalBankBalance)}</div>
              <div style={{ display: 'flex', gap: 10 }}><span style={{ background: 'rgba(255,255,255,0.2)', padding: '4px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>+12.5% החודש</span></div>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.25)', padding: 10, borderRadius: 16, backdropFilter: 'blur(4px)' }}><Wallet size={28} color="white" /></div>
          </div>
          <div style={{ position: 'relative', zIndex: 2, marginTop: 'auto', display: 'flex', gap: 12, overflowX: 'auto', paddingTop: 20 }}>
            {Object.keys(safeBalances).map(key => (
              <div key={key} onClick={() => onBankClick && onBankClick(key)} title="לחץ לעריכת יתרה" style={{ background: 'rgba(0,0,0,0.25)', padding: '10px 14px', borderRadius: 14, minWidth: 90, border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', transition: 'background 0.2s' }} onMouseOver={(e) => e.currentTarget.style.background = 'rgba(0,0,0,0.4)'} onMouseOut={(e) => e.currentTarget.style.background = 'rgba(0,0,0,0.25)'}>
                <div style={{ fontSize: 11, opacity: 0.8, marginBottom: 2 }}>{bankNames[key]}</div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{displayMoney(safeBalances[key].amount)}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="premium-card smart-bubble smart-bubble-ai span-2 animate-in delay-1" onClick={() => toggleModal('ai')} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 20 }}>
          <div className="ai-orb" aria-hidden="true"><div className="ai-orb-glow"></div><Brain size={30} className={`ai-brain ${!aiAnalysis ? "pulse-icon" : ""}`} /><Sparkles size={18} className="ai-sparkles" /><div className="ai-orb-badge"></div></div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 6, color: '#451a03' }}>ניתוח פיננסי חכם</div>
            <div style={{ fontSize: 15, lineHeight: 1.5, color: '#78350f' }}>{(safeData.smartInsight && safeData.smartInsight.length > 0) ? safeData.smartInsight[0] : "המערכת סורקת את התזרים שלך..."}</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', marginTop: 8, display: 'flex', alignItems: 'center', gap: 5 }}>לחץ לקבלת {safeData.smartInsight?.length || 0} תובנות נוספות <ArrowUpRight size={14} /></div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              {(() => {
                const income = Number(safeData.income) || 0;
                const loansMonthly = Number(safeData.loansMonthly) || 0;
                const expensePlusStanding = Number(safeData.expense) || 0;
                const disposable = income - (expensePlusStanding + loansMonthly);
                const dti = income > 0 ? (loansMonthly / income) * 100 : 0;
                const util = Number(safeData.creditUtilization) || 0;
                const free = Number(safeData.freeCash) || 0;
                const chips = [
                  { label: `תזרים פנוי`, value: `${formatCurrency(disposable)}` },
                  { label: `עומס הלוואות`, value: `${Math.round(dti)}%` },
                  { label: `ניצול מסגרת`, value: `${Math.round(util)}%` },
                  { label: `מזומן פנוי`, value: `${formatCurrency(free)}` },
                ];
                return chips.map((c) => (
                  <span
                    key={c.label}
                    style={{
                      background: 'rgba(255,255,255,0.65)',
                      border: '1px solid rgba(0,0,0,0.06)',
                      padding: '6px 10px',
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 800,
                      color: '#111827',
                      display: 'inline-flex',
                      gap: 6,
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ opacity: 0.75, fontWeight: 900 }}>{c.label}:</span>
                    <span>{c.value}</span>
                  </span>
                ));
              })()}
            </div>
          </div>
        </div>

        <div className="span-4 animate-in delay-2">
          <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 15, color: 'var(--text-sub)' }}>פעולות מהירות</h3>
          <div className="quick-actions-row">
            <div className="action-card action-loans" onClick={() => setActiveTab && setActiveTab('loans')} title="פתח הלוואות"><div className="action-icon" style={{ background: '#fee2e2', color: '#ef4444' }}><Activity /></div><span className="action-label">סה״כ הלוואות</span><span className="action-sub">{displayMoney(safeData.loansTotal || 0)}</span><span className="action-sub muted">החזר חודשי: {displayMoney(safeData.loansMonthly || 0)}</span></div>
            <div className="action-card action-standing" onClick={() => setActiveTab && setActiveTab('standing')} title="פתח הוראות קבע"><div className="action-icon" style={{ background: '#ede9fe', color: '#7c3aed' }}><RefreshCw /></div><span className="action-label">סה״כ הו״ק</span><span className="action-sub">{displayMoney(totalStandingOrders || 0)}</span><span className="action-sub muted">חיוב: {standingChargeDaysLabel}</span></div>
            <div className="action-card action-capital" onClick={() => setActiveTab && setActiveTab('capital')} title="פתח שוק ההון"><div className="action-icon" style={{ background: '#dcfce7', color: '#16a34a' }}><TrendingUp /></div><span className="action-label">סה״כ השקעות</span><span className="action-sub">{displayMoney(safeData.investments || 0)}</span><span className="action-sub muted">כל התיק</span></div>
            <div className="action-card action-maaserot" onClick={() => toggleModal('maaserot')} title="עריכת חוב צדקה"><div className="action-icon" style={{ background: '#f3e8ff', color: '#8b5cf6' }}><Heart /></div><span className="action-label">צדקה</span><span className="action-sub">{displayMoney(maaserotBalance || 0)}</span><span className="action-sub muted">לחץ לעריכה</span></div>
          </div>
        </div>

        <div className="premium-card span-1 row-2 animate-in delay-3" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ position: 'relative', width: 140, height: 140 }}>
            <svg viewBox="0 0 36 36" style={{ transform: 'rotate(180deg)' }}><path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#f1f5f9" strokeWidth="2.5" /><path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="url(#gradientScore)" strokeWidth="2.5" strokeDasharray={`${safeData.healthScore}, 100`} strokeLinecap="round" /><defs><linearGradient id="gradientScore" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stopColor="#ef4444" /><stop offset="50%" stopColor="#f59e0b" /><stop offset="100%" stopColor="#10b981" /></linearGradient></defs></svg>
            <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}><div style={{ fontSize: 32, fontWeight: 800, color: 'var(--text-main)' }}>{safeData.healthScore}</div><div style={{ fontSize: 11, opacity: 0.6, fontWeight: 600 }}>דירוג בריאות</div></div>
          </div>
        </div>

        <div className="premium-card span-2 animate-in delay-3" style={{ minHeight: 220 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
            <div style={{ fontWeight: 700, fontSize: 16, display: 'flex', alignItems: 'center', gap: 10 }}><div style={{ background: '#fef3c7', padding: 6, borderRadius: 8 }}><Bell size={18} color="#d97706" /></div>{texts.title_alerts}</div>
            <span style={{ background: '#f3f4f6', color: '#64748b', fontSize: 12, padding: '4px 10px', borderRadius: 20, fontWeight: 600 }}>{(safeData.alerts || []).length} ממתינים</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 180, overflowY: 'auto', paddingRight: 5 }}>
            {(safeData.alerts || []).length === 0 ? (
              <div style={{ textAlign: 'center', padding: 30, opacity: 0.5 }}><CheckCircle size={40} style={{ margin: '0 auto 15px', color: '#10b981' }} /><div style={{ fontWeight: 600 }}>הכל נקי! המצב מצוין</div></div>
            ) : (
              safeData.alerts.map((alert, i) => {
                const isHandled = handledAlerts.includes(alert.text);
                return (
                  <div key={i} className={`alert-item ${alert.type === 'critical' ? 'alert-critical' : (alert.type === 'urgent' || /הלוואה קרובה/.test(alert.text || '')) ? 'alert-urgent' : alert.type === 'info' ? 'alert-info' : 'alert-neutral'}`} style={{ opacity: isHandled ? 0.5 : 1, transition: 'all 0.3s', display:'flex', justifyContent:'space-between', alignItems:'center', padding:'10px 14px', borderRadius:12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><AlertOctagon size={18} /><span style={{fontWeight:500}}>{isHandled ? 'טופל! מעלים...' : alert.text}</span></div>
                    {!isHandled && <button onClick={() => handleSmartDismiss(alert.text)} style={{ height: 32, padding: '0 12px', fontSize: 12, background: 'white', border:'1px solid rgba(0,0,0,0.1)', borderRadius:8, cursor:'pointer', fontWeight:600, color:'black' }}>טופל</button>}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="span-1 animate-in delay-3" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="premium-card" style={{ flex: 1, padding: 20, display: 'flex', alignItems: 'center', gap: 15, position: 'relative' }}>
            <div style={{ background: '#dcfce7', width: 50, height: 50, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><ArrowDownLeft size={24} color="#16a34a" /></div>
            <div><div style={{ fontSize: 13, color: 'var(--text-sub)', fontWeight: 600 }}>הכנסות</div><div style={{ fontWeight: 800, fontSize: 20, color: '#16a34a' }}>{displayMoney(safeData.income)}</div></div>
          </div>
          <div className="premium-card" style={{ flex: 1, padding: 20, display: 'flex', alignItems: 'center', gap: 15 }}>
            <div style={{ background: '#fee2e2', width: 50, height: 50, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><ArrowUpRight size={24} color="#dc2626" /></div>
            <div><div style={{ fontSize: 13, color: 'var(--text-sub)', fontWeight: 600 }}>הוצאות</div><div style={{ fontWeight: 800, fontSize: 20, color: '#dc2626' }}>{displayMoney(safeData.expense)}</div></div>
          </div>
        </div>
      </div>
    </div>
  );
}

const LoansView = ({ loans, texts, toggleModal, updateItem, onDeleteRequest, bankLabels }) => {
  const [editingId, setEditingId] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const safeLoans = Array.isArray(loans) ? loans : [];
  const totalBalance = safeLoans.reduce((acc, l) => acc + (Number(l.totalBalance) || Number(l.balance) || 0), 0);
  const totalMonthly = safeLoans.reduce((acc, l) => acc + (Number(l.monthlyPayment) || 0), 0);
  const weightedInterest = totalBalance > 0 ? safeLoans.reduce((acc, l) => acc + ((Number(l.interestRate)||0) * (Number(l.balance || l.totalBalance)||0)), 0) / totalBalance : 0;
  const totalProjectedInterest = safeLoans.reduce((acc, l) => {
      const balance = Number(l.balance || l.totalBalance) || 0; const rate = Number(l.interestRate) || 0; const pmt = Number(l.monthlyPayment) || 0;
      if (rate === 0 || pmt === 0) return acc;
      const n = LoanMath.nper(rate, pmt, balance); const totalPayments = n * pmt; return acc + (totalPayments - balance);
  }, 0);

  const bankColorMap = {
    discount: '#3b82f6',
    leumi: '#22c55e',
    yahav: '#a855f7',
    pagi: '#f59e0b',
    other: '#ef4444'
  };

  const LoanSmartGraph = ({ loan }) => {
      const balance = Number(loan.balance || loan.totalBalance) || 0; const rate = Number(loan.interestRate) || 0; const pmt = Number(loan.monthlyPayment) || 0; const original = Number(loan.originalAmount) || balance;
      const nextInterest = balance * (rate / 100 / 12); const nextPrincipal = pmt - nextInterest; const accrued = LoanMath.calcAccruedInterest(balance, rate, loan.dayOfMonth || 1); const effectiveBalance = balance + accrued;
      const schedule = LoanMath.generateSchedule(balance, rate, pmt); const paidPrincipal = original - balance; const progress = original > 0 ? (paidPrincipal / original) * 100 : 0;

      return (
          <div className="loan-expanded-panel animate-in">
              <div>
                  <h4 style={{margin:'0 0 15px 0', fontSize:16}}>ניתוח מצב נוכחי 📊</h4>
                  <div className="loan-stat-pill"><span>יתרה בבנק (רשמי)</span><strong>{formatCurrency(balance)}</strong></div>
                  <div className="loan-stat-pill" style={{background:'#fffbeb', borderColor:'#fcd34d'}}><span>יתרה כולל ריבית יומית (נכון להיום)</span><strong style={{color:'#b45309'}}>{formatCurrency(effectiveBalance)}</strong></div>
                  <div className="loan-stat-pill"><span>מתוך תשלום הבא ({formatCurrency(pmt)}):</span><div style={{textAlign:'left', fontSize:12}}><div style={{color:'var(--danger)'}}>ריבית: {formatCurrency(nextInterest)}</div><div style={{color:'var(--success)'}}>קרן: {formatCurrency(nextPrincipal)}</div></div></div>
                  <div style={{marginTop:20}}><div style={{display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:5}}><span>התקדמות הקרן</span><span>{Math.round(progress)}% שולם</span></div><div className="loan-progress-bar"><div className="loan-progress-fill" style={{width: `${progress}%`}}></div></div><div style={{fontSize:11, color:'var(--text-sub)', marginTop:4}}>שולמו {formatCurrency(paidPrincipal)} מתוך {formatCurrency(original)}</div></div>
              </div>
              <div style={{background:'var(--glass-bg)', padding:15, borderRadius:12, border:'1px solid #e2e8f0'}}>
                  <h4 style={{margin:'0 0 10px 0', fontSize:14}}>תחזית ירידת החוב (שנים קרובות)</h4>
                  <div style={{height:150, display:'flex', alignItems:'flex-end', gap:2}}>{schedule.slice(0, 48).filter((_, i) => i % 3 === 0).map((p, i) => (<div key={i} style={{flex:1, background: (bankColorMap[loan.bank] || 'var(--primary)'), opacity: 0.2 + (0.8 * (1 - i/16)), height: `${(p.balance / balance) * 100}%`, borderRadius:'2px 2px 0 0', position:'relative'}} title={`חודש ${p.month}: ${formatCurrency(p.balance)}`}></div>))}</div>
                  <div style={{display:'flex', justifyContent:'space-between', fontSize:10, marginTop:5, opacity:0.6}}><span>היום</span><span>עוד 4 שנים</span></div>
              </div>
          </div>
      );
  };

  // --- Payments (Real payment history) ---------------------------------------
  const normalizePayments = (loan) => {
    const arr = loan && Array.isArray(loan.payments) ? loan.payments : [];
    return arr
      .filter(p => p && (p.date || p.amount !== undefined))
      .map(p => ({
        id: p.id ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        date: p.date ? String(p.date) : '',
        amount: Number(p.amount) || 0,
        note: p.note ? String(p.note) : ''
      }))
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  };

  const loanPaymentStats = (loan) => {
    const payments = normalizePayments(loan);
    const paidSum = payments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    const ymSet = new Set();
    for (const p of payments) {
      if (!p.date) continue;
      const ym = String(p.date).slice(0, 7); // YYYY-MM
      if (ym && ym.length === 7) ymSet.add(ym);
    }
    const paidMonths = ymSet.size;
    const totalMonths = Number(loan.totalMonths || 0) || 0;
    const remainMonths = totalMonths > 0 ? Math.max(0, totalMonths - paidMonths) : 0;
    const lastPayment = payments.length ? payments[payments.length - 1] : null;
    return { payments, paidSum, paidMonths, totalMonths, remainMonths, lastPayment };
  };

  const LoanPaymentsPanel = ({ loan }) => {
    const { payments, paidSum, paidMonths, totalMonths, remainMonths, lastPayment } = loanPaymentStats(loan);
    const [isAdding, setIsAdding] = useState(false);
    const [editingPid, setEditingPid] = useState(null);
    const [form, setForm] = useState(() => ({ date: '', amount: '', note: '' }));

    const resetForm = () => setForm({ date: '', amount: '', note: '' });

    const startAdd = () => {
      setEditingPid(null);
      setIsAdding(true);
      const today = new Date();
      const iso = today.toISOString().slice(0, 10);
      setForm({ date: iso, amount: '', note: '' });
    };

    const startEdit = (p) => {
      setIsAdding(true);
      setEditingPid(p.id);
      setForm({ date: p.date || '', amount: String(Number(p.amount) || 0), note: p.note || '' });
    };

    const cancel = () => {
      setIsAdding(false);
      setEditingPid(null);
      resetForm();
    };

    const save = () => {
      const date = String(form.date || '').slice(0, 10);
      const amount = Number(form.amount);
      const note = String(form.note || '').trim();

      if (!date) return alert('נא לבחור תאריך לתשלום');
      if (!Number.isFinite(amount) || amount <= 0) return alert('נא להזין סכום תשלום חיובי');

      const updated = { ...loan };
      const list = normalizePayments(updated);

      if (editingPid) {
        const next = list.map(p => (p.id === editingPid ? { ...p, date, amount, note } : p));
        updated.payments = next;
      } else {
        const newPayment = { id: `${Date.now()}-${Math.random().toString(16).slice(2)}`, date, amount, note };
        updated.payments = [...list, newPayment].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      }

      updateItem('loan', updated);
      cancel();
    };

    const remove = (pid) => {
      if (!window.confirm('למחוק את התשלום הזה?')) return;
      const updated = { ...loan, payments: normalizePayments(loan).filter(p => p.id !== pid) };
      updateItem('loan', updated);
      if (editingPid === pid) cancel();
    };

    const hasAny = payments.length > 0;

    return (
      <div className="loan-payments-panel">
        <div className="loan-payments-head">
          <div>
            <div className="loan-payments-title">היסטוריית תשלומים</div>
            <div className="loan-payments-sub">כל תשלום נשמר ומוצג כאן לפי תאריך</div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Button variant="outline" icon={Plus} onClick={startAdd}>הוסף תשלום</Button>
          </div>
        </div>

        <div className="loan-payments-kpis">
          <div className="loan-payments-kpi">
            <div className="kpi-label">סה״כ שולם</div>
            <div className="kpi-value">{formatCurrency(paidSum)}</div>
          </div>
          <div className="loan-payments-kpi">
            <div className="kpi-label">חודשים ששולמו</div>
            <div className="kpi-value">{paidMonths}{totalMonths ? <span style={{ fontSize: 12, opacity: 0.7 }}> / {totalMonths}</span> : null}</div>
          </div>
          <div className="loan-payments-kpi">
            <div className="kpi-label">חודשים שנותרו</div>
            <div className="kpi-value">{totalMonths ? remainMonths : '—'}</div>
          </div>
          <div className="loan-payments-kpi">
            <div className="kpi-label">תשלום אחרון</div>
            <div className="kpi-value">{lastPayment ? `${lastPayment.date} · ${formatCurrency(lastPayment.amount)}` : '—'}</div>
          </div>
        </div>

        {isAdding && (
          <div className="loan-payments-form">
            <div className="loan-payments-form-row">
              <label>תאריך</label>
              <input className="input" type="date" value={form.date} onChange={(e) => setForm(f => ({ ...f, date: e.target.value }))} />
            </div>
            <div className="loan-payments-form-row">
              <label>סכום</label>
              <input className="input" type="number" inputMode="decimal" value={form.amount} onChange={(e) => setForm(f => ({ ...f, amount: e.target.value }))} placeholder="לדוגמה: 1200" />
            </div>
            <div className="loan-payments-form-row" style={{ gridColumn: '1 / -1' }}>
              <label>הערה (אופציונלי)</label>
              <input className="input" type="text" value={form.note} onChange={(e) => setForm(f => ({ ...f, note: e.target.value }))} placeholder="למשל: תשלום מוקדם" />
            </div>
            <div className="loan-payments-form-actions">
              <Button variant="primary" icon={CheckCircle} onClick={save}>{editingPid ? 'שמור שינוי' : 'שמור תשלום'}</Button>
              <Button variant="ghost" icon={X} onClick={cancel}>ביטול</Button>
            </div>
          </div>
        )}

        {!hasAny && (
          <div className="loan-payments-empty">
            עדיין אין תשלומים להלוואה הזאת. לחץ “הוסף תשלום” כדי להתחיל.
          </div>
        )}

        {hasAny && (
          <div className="loan-payments-table-wrap">
            <table className="table loan-payments-table">
              <thead>
                <tr>
                  <th style={{ width: 140 }}>תאריך</th>
                  <th style={{ width: 160 }}>סכום</th>
                  <th>הערה</th>
                  <th style={{ width: 120 }} />
                </tr>
              </thead>
              <tbody>
                {payments.slice().reverse().map(p => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 700 }}>{p.date || '—'}</td>
                    <td>{formatCurrency(p.amount)}</td>
                    <td style={{ opacity: 0.85 }}>{p.note || ''}</td>
                    <td style={{ textAlign: 'left' }}>
                      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                        <Button variant="info" className="btn-icon" icon={Edit2} onClick={() => startEdit(p)} />
                        <Button variant="danger" className="btn-icon" icon={Trash2} onClick={() => remove(p.id)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  // --- Smart Planner (Calculator + Events + Schedule) -----------------------
  const LoanPlannerPanel = ({ loan }) => {
    const [tab, setTab] = useState('calc');
    const [form, setForm] = useState(() => ({
      repaymentType: loan.repaymentType || loan.loanType || 'spitzer',
      smart: loan.smart !== false,
      createExpense: loan.createExpense !== false,
      lock: loan.lockMode || 'monthly', // monthly | months | rate
      balance: Number(loan.balance || loan.totalBalance) || 0,
      interestRate: Number(loan.interestRate) || 0,
      totalMonths: Number(loan.totalMonths) || 0,
      monthlyPayment: Number(loan.monthlyPayment) || 0,
      startDateISO: String(loan.startDateISO || loan.startDate || '').slice(0,10)
    }));

    useEffect(() => {
      setForm(f => ({
        ...f,
        repaymentType: loan.repaymentType || loan.loanType || f.repaymentType,
        smart: loan.smart !== false,
        createExpense: loan.createExpense !== false,
        lock: loan.lockMode || f.lock,
        balance: Number(loan.balance || loan.totalBalance) || f.balance,
        interestRate: Number(loan.interestRate) || f.interestRate,
        totalMonths: Number(loan.totalMonths) || f.totalMonths,
        monthlyPayment: Number(loan.monthlyPayment) || f.monthlyPayment,
        startDateISO: String(loan.startDateISO || loan.startDate || f.startDateISO || '').slice(0,10)
      }));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loan?.id]);

    const recompute = (next) => {
      const balance = Number(next.balance) || 0;
      const rate = Number(next.interestRate) || 0;
      const months = Math.max(0, Math.round(Number(next.totalMonths) || 0));
      const pmt = Number(next.monthlyPayment) || 0;
      const lock = next.lock;

      if (!balance) return next;

      if (lock === 'months') {
        // compute months from pmt
        if (pmt > 0) {
          const n = Math.ceil(LoanMath.nper(rate, pmt, balance));
          return { ...next, totalMonths: Number.isFinite(n) ? Math.max(1, n) : months };
        }
      } else if (lock === 'rate') {
        // compute rate from pmt + months
        if (months > 0 && pmt > 0) {
          const r = LoanMath.rateFromPmt(pmt, months, balance);
          return { ...next, interestRate: Number.isFinite(r) ? Number(r.toFixed(3)) : rate };
        }
      } else {
        // monthly payment (default)
        if (months > 0) {
          const mp = LoanMath.pmt(rate, months, balance);
          return { ...next, monthlyPayment: Number.isFinite(mp) ? Math.round(mp) : pmt };
        }
      }
      return next;
    };

    const saveSmart = () => {
      const next = recompute({ ...form });
      const updated = {
        ...loan,
        repaymentType: next.repaymentType,
        smart: !!next.smart,
        createExpense: !!next.createExpense,
        lockMode: next.lock,
        totalBalance: Number(next.balance) || 0,
        balance: Number(next.balance) || 0,
        interestRate: Number(next.interestRate) || 0,
        totalMonths: Math.max(0, Math.round(Number(next.totalMonths) || 0)),
        monthlyPayment: Math.max(0, Math.round(Number(next.monthlyPayment) || 0)),
        startDateISO: next.startDateISO || loan.startDateISO || ''
      };
      updateItem('loan', updated);
    };

    // Events (Prepayments)
    const events = Array.isArray(loan.events) ? loan.events : [];
    const [eventForm, setEventForm] = useState(() => ({ date: new Date().toISOString().slice(0,10), amount: '', note: '' }));
    const addEvent = () => {
      const date = String(eventForm.date || '').slice(0,10);
      const amount = Number(eventForm.amount);
      const note = String(eventForm.note || '').trim();
      if (!date) return alert('נא לבחור תאריך');
      if (!Number.isFinite(amount) || amount <= 0) return alert('נא להזין סכום חיובי');
      const nextEvents = [...events, { id: `${Date.now()}-${Math.random().toString(16).slice(2)}`, date, amount, note }]
        .sort((a,b) => String(a.date).localeCompare(String(b.date)));
      updateItem('loan', { ...loan, events: nextEvents });
      setEventForm({ date, amount: '', note: '' });
    };
    const removeEvent = (id) => {
      if (!confirm('למחוק פירעון מוקדם?')) return;
      updateItem('loan', { ...loan, events: events.filter(e => e?.id !== id) });
    };

    const schedule = useMemo(() => {
      const s = LoanMath.generateScheduleV2({
        balance: Number(form.balance) || Number(loan.balance || loan.totalBalance) || 0,
        annualRate: Number(form.interestRate) || Number(loan.interestRate) || 0,
        monthlyPayment: Number(form.monthlyPayment) || Number(loan.monthlyPayment) || 0,
        totalMonths: Number(form.totalMonths) || Number(loan.totalMonths) || 360,
        repaymentType: form.repaymentType,
        startDateISO: form.startDateISO || loan.startDateISO || '',
        events
      });
      return Array.isArray(s) ? s : [];
    }, [form.balance, form.interestRate, form.monthlyPayment, form.totalMonths, form.repaymentType, form.startDateISO, loan, events]);

    const kpi = useMemo(() => {
      const totalInterest = schedule.reduce((a,r)=>a+(Number(r.interest)||0),0);
      const totalPayment = schedule.reduce((a,r)=>a+(Number(r.payment)||0),0);
      const endDate = schedule.length ? schedule[schedule.length-1].dateISO : '';
      return { totalInterest, totalPayment, endDate };
    }, [schedule]);

    return (
      <div className="loan-planner">
        <div className="loan-planner-tabs">
          <button className={tab==='calc'?'active':''} onClick={() => setTab('calc')}>מחשבון חכם</button>
          <button className={tab==='events'?'active':''} onClick={() => setTab('events')}>פירעונות מוקדמים</button>
          <button className={tab==='schedule'?'active':''} onClick={() => setTab('schedule')}>לוח סילוקין</button>
        </div>

        {tab === 'calc' && (
          <div className="loan-planner-body">
            <div className="loan-planner-grid">
              <div className="loan-planner-field">
                <label>סוג החזר</label>
                <select className="input" value={form.repaymentType} onChange={(e)=>setForm(f=>recompute({ ...f, repaymentType: e.target.value }))}>
                  <option value="spitzer">שפיצר (תשלום קבוע)</option>
                  <option value="equal_principal">קרן שווה</option>
                  <option value="bullet">בלון/בולט</option>
                </select>
              </div>
              <div className="loan-planner-field">
                <label>נעילה (מה מחושב אוטומטית)</label>
                <select className="input" value={form.lock} onChange={(e)=>setForm(f=>recompute({ ...f, lock: e.target.value }))}>
                  <option value="monthly">חשב החזר חודשי</option>
                  <option value="months">חשב תקופה (חודשים)</option>
                  <option value="rate">חשב ריבית</option>
                </select>
              </div>

              <div className="loan-planner-field">
                <label>יתרה לסילוק (₪)</label>
                <input className="input" type="number" value={form.balance} onChange={(e)=>setForm(f=>recompute({ ...f, balance: e.target.value }))} />
              </div>
              <div className="loan-planner-field">
                <label>ריבית שנתית (%)</label>
                <input className="input" type="number" step="0.01" value={form.interestRate} onChange={(e)=>setForm(f=>recompute({ ...f, interestRate: e.target.value }))} disabled={form.lock==='rate'} />
              </div>
              <div className="loan-planner-field">
                <label>תקופה (חודשים)</label>
                <input className="input" type="number" value={form.totalMonths} onChange={(e)=>setForm(f=>recompute({ ...f, totalMonths: e.target.value }))} disabled={form.lock==='months'} />
              </div>
              <div className="loan-planner-field">
                <label>החזר חודשי (₪)</label>
                <input className="input" type="number" value={form.monthlyPayment} onChange={(e)=>setForm(f=>recompute({ ...f, monthlyPayment: e.target.value }))} disabled={form.lock==='monthly'} />
              </div>

              <div className="loan-planner-field" style={{gridColumn:'1 / -1'}}>
                <label>תאריך התחלה (אופציונלי)</label>
                <input className="input" type="date" value={form.startDateISO || ''} onChange={(e)=>setForm(f=>({ ...f, startDateISO: e.target.value }))} />
              </div>
            </div>

            <div className="loan-planner-toggles">
              <label className="toggle"><input type="checkbox" checked={!!form.smart} onChange={(e)=>setForm(f=>({ ...f, smart: e.target.checked }))} /> שגר ושכח: עדכון אוטומטי חודשי</label>
              <label className="toggle"><input type="checkbox" checked={!!form.createExpense} onChange={(e)=>setForm(f=>({ ...f, createExpense: e.target.checked }))} /> ליצור הוצאה אוטומטית בתזרים</label>
            </div>

            <div className="loan-planner-kpis">
              <div className="loan-planner-kpi"><div className="kpi-label">צפי ריבית כוללת</div><div className="kpi-value">{formatCurrency(kpi.totalInterest)}</div></div>
              <div className="loan-planner-kpi"><div className="kpi-label">סה״כ תשלומים</div><div className="kpi-value">{formatCurrency(kpi.totalPayment)}</div></div>
              <div className="loan-planner-kpi"><div className="kpi-label">תאריך סיום משוער</div><div className="kpi-value">{kpi.endDate || '—'}</div></div>
            </div>

            <div className="loan-planner-actions">
              <Button variant="primary" icon={CheckCircle} onClick={saveSmart}>שמור שדרוג חכם</Button>
              <div style={{ fontSize: 12, opacity: 0.7 }}>
                טיפ: אם תבחר “חשב תקופה” או “חשב ריבית” – תשאיר את השדה הנעול ריק/כמו שהוא, והמחשבון ישלים.
              </div>
            </div>
          </div>
        )}

        {tab === 'events' && (
          <div className="loan-planner-body">
            <div className="loan-events-form">
              <div className="loan-planner-field"><label>תאריך</label><input className="input" type="date" value={eventForm.date} onChange={(e)=>setEventForm(f=>({ ...f, date: e.target.value }))} /></div>
              <div className="loan-planner-field"><label>סכום</label><input className="input" type="number" value={eventForm.amount} onChange={(e)=>setEventForm(f=>({ ...f, amount: e.target.value }))} /></div>
              <div className="loan-planner-field" style={{gridColumn:'1 / -1'}}><label>הערה (אופציונלי)</label><input className="input" type="text" value={eventForm.note} onChange={(e)=>setEventForm(f=>({ ...f, note: e.target.value }))} /></div>
              <div style={{gridColumn:'1 / -1', display:'flex', gap:10}}>
                <Button variant="outline" icon={Plus} onClick={addEvent}>הוסף פירעון מוקדם</Button>
                <div style={{ fontSize: 12, opacity: 0.7 }}>פירעונות מוקדמים ישפיעו על לוח הסילוקין ויקטינו את הריבית העתידית.</div>
              </div>
            </div>

            {events.length === 0 ? (
              <div className="loan-payments-empty">אין פירעונות מוקדמים עדיין.</div>
            ) : (
              <div className="loan-payments-table-wrap">
                <table className="table loan-payments-table">
                  <thead><tr><th style={{width:140}}>תאריך</th><th style={{width:160}}>סכום</th><th>הערה</th><th style={{width:120}} /></tr></thead>
                  <tbody>
                    {events.slice().reverse().map(ev => (
                      <tr key={ev.id}>
                        <td style={{ fontWeight: 700 }}>{String(ev.date||'').slice(0,10)}</td>
                        <td>{formatCurrency(ev.amount)}</td>
                        <td style={{ opacity: 0.85 }}>{ev.note || ''}</td>
                        <td style={{ textAlign:'left' }}>
                          <Button variant="danger" className="btn-icon" icon={Trash2} onClick={() => removeEvent(ev.id)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'schedule' && (
          <div className="loan-planner-body">
            <div className="loan-payments-sub" style={{ marginBottom: 10 }}>מציג את 60 החודשים הראשונים (המשלים מחושב ברקע).</div>
            <div className="loan-payments-table-wrap">
              <table className="table loan-payments-table">
                <thead>
                  <tr>
                    <th style={{ width: 80 }}>#</th>
                    <th style={{ width: 110 }}>חודש</th>
                    <th style={{ width: 160 }}>תשלום</th>
                    <th style={{ width: 160 }}>ריבית</th>
                    <th style={{ width: 160 }}>קרן</th>
                    <th style={{ width: 160 }}>פירעון</th>
                    <th>יתרה</th>
                  </tr>
                </thead>
                <tbody>
                  {schedule.slice(0, 60).map(r => (
                    <tr key={r.month}>
                      <td style={{ fontWeight: 800 }}>{r.month}</td>
                      <td>{r.ym}</td>
                      <td>{formatCurrency(r.payment)}</td>
                      <td style={{ color: 'var(--danger)', fontWeight: 700 }}>{formatCurrency(r.interest)}</td>
                      <td style={{ color: 'var(--success)', fontWeight: 700 }}>{formatCurrency(r.principal)}</td>
                      <td>{r.extra ? formatCurrency(r.extra) : '—'}</td>
                      <td style={{ fontWeight: 800 }}>{formatCurrency(r.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  };


  return (
    <div className="view view-loans">
      <ViewHero title="ניהול חובות והלוואות" subtitle="מערכת חכמה לניהול לוח סילוקין, ריביות ותחזיות" icon={Activity} right={<Button icon={Plus} onClick={() => toggleModal('add', true, { type: 'loan' })}>{texts.btn_add_loan}</Button>} className="hero-loans">
        <div className="hero-grid hero-grid-4" style={{gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))'}}>
          <div className="hero-metric hero-metric-danger"><div className="hero-kpi-label">סה״כ יתרה לסילוק</div><div className="hero-kpi-value">{formatCurrency(totalBalance)}</div></div>
          <div className="hero-metric hero-metric-glass"><div className="hero-kpi-label">החזר חודשי כולל</div><div className="hero-kpi-value hero-kpi-accent">{formatCurrency(totalMonthly)}</div></div>
          <div className="hero-metric hero-metric-premium"><div className="hero-kpi-label">ריבית משוקללת</div><div className="hero-kpi-value">{weightedInterest.toFixed(2)}%</div><div className="hero-kpi-sub">על כל התיק</div></div>
          <div className="hero-metric hero-metric-glass"><div className="hero-kpi-label">צפי תשלומי ריבית</div><div className="hero-kpi-value" style={{color:'#f59e0b'}}>{formatCurrency(totalProjectedInterest)}</div><div className="hero-kpi-sub">עד גמר כל ההלוואות</div></div>
        </div>
      </ViewHero>
      <Card title={texts.page_loans} icon={Activity} action={<Button icon={Plus} onClick={() => toggleModal('add', true, { type: 'loan' })}>{texts.btn_add_loan}</Button>}>
        <table className="premium-table">
            <thead><tr><th>שם ההלוואה</th><th>בנק</th><th>סכום מקורי</th><th>ריבית</th><th>חודשים</th><th>יתרה</th><th>החזר חודשי</th><th>מידע נוסף</th><th>פעולות</th></tr></thead>
            <tbody>
            {safeLoans.map(loan => {
                if (!loan || !loan.id) return null;
                const isEditing = editingId === loan.id;
                if (isEditing) return (<tr key={loan.id}><td colSpan={10} style={{ padding: 0 }}><EditableRow item={loan} type="loan" onSave={d => { updateItem('loan', d); setEditingId(null); }} onCancel={() => setEditingId(null)} /></td></tr>);
                const day = new Date().getDate(); const payDay = loan.dayOfMonth || 10; const paidThisMonth = day > payDay;
                return (
                <React.Fragment key={loan.id}>
                <tr style={{borderBottom: expandedId === loan.id ? 'none' : ''}}>
                    <td><div style={{ fontWeight: 600 }}>{loan.name}</div></td>
                    <td><span className="badge badge-gray">{(bankLabels && bankLabels[loan.bank]) ? bankLabels[loan.bank] : loan.bank}</span></td>
                    <td>{formatCurrency(loan.originalAmount || 0)}</td>
                    <td>{loan.interestRate}%</td>
                    <td>
  {(() => {
    const balance = Number(loan.balance || loan.totalBalance) || 0;
    const rate = Number(loan.interestRate) || 0;
    const pmt = Number(loan.monthlyPayment) || 0;
    const estRemain = (rate > 0 && pmt > 0) ? Math.ceil(LoanMath.nper(rate, pmt, balance)) : Math.max(0, Number(loan.totalMonths || 0));
    const total = Number(loan.totalMonths || 0);
    const stats = loanPaymentStats(loan);
    const hasPayments = (stats.payments && stats.payments.length > 0);
    const hasManual = (loan.monthsPaid !== undefined && loan.monthsPaid !== null) || (loan.monthsRemaining !== undefined && loan.monthsRemaining !== null);
    const manualPaid = Number(loan.monthsPaid ?? 0) || 0;
    const manualRemain = Number(loan.monthsRemaining ?? 0) || 0;
    const computedPaid = total > 0 ? Math.max(0, Math.min(total, total - estRemain)) : 0;

    // מקור אמת:
    // 1) אם קיימים תשלומים – חודשים ששולמו נגזרים מתשלומים (ספירת חודשים ייחודיים לפי YYYY-MM)
    // 2) אחרת – אם יש ידני, משתמשים בידני
    // 3) אחרת – חישוב לפי תאריך התחלה/זמן (כמו שהיה)
    const paid = hasPayments ? stats.paidMonths : (hasManual ? manualPaid : computedPaid);
    const totalDisplay = total > 0 ? total : (hasManual ? (manualPaid + manualRemain) : 0);
    return (
      <div style={{ lineHeight: 1.2 }}>
        <div style={{ fontWeight: 800 }}>{paid}/{totalDisplay || '—'}</div>
        <div style={{ fontSize: 10, color: 'var(--text-sub)' }}>שולמו/סה״כ</div>
      </div>
    );
  })()}
</td>
                    <td style={{fontWeight:'bold'}}>{formatCurrency(loan.balance || loan.totalBalance)}{paidThisMonth && <div style={{fontSize:9, color:'green'}}>שולם החודש ✅</div>}</td>
                    <td style={{ fontWeight: 'bold' }}>{formatCurrency(loan.monthlyPayment)}</td>
                    <td><button onClick={() => setExpandedId(expandedId === loan.id ? null : loan.id)} className="loan-more-btn">{expandedId === loan.id ? 'סגור' : 'פרטים וגרף'} <ChevronDown size={12} className={expandedId === loan.id ? 'chev-icon chev-rot' : 'chev-icon'} /></button></td>
                    <td className="loan-actions"><Button variant="success" className="btn-icon loan-edit" icon={Edit2} onClick={() => setEditingId(loan.id)} /><Button variant="danger" className="btn-icon loan-del" icon={Trash2} onClick={() => onDeleteRequest(loan.id, 'loans')} /></td>
                </tr>
                {expandedId === loan.id && (
                  <tr key={`${loan.id}-expanded`}>
                    <td colSpan={10} style={{ padding: '0 15px 15px 15px', background: 'var(--glass-bg)' }}>
                      <div>
                        <LoanSmartGraph loan={loan} />
                        <LoanPlannerPanel loan={loan} />
                        <LoanPaymentsPanel loan={loan} />
                      </div>
                    </td>
                  </tr>
                )}
                </React.Fragment>
                );
            })}
            </tbody>
        </table>
      </Card>
    </div>
  );
}

const FinanceView = ({ incomes, expenses, texts, toggleModal, updateItem }) => {
  const [editingId, setEditingId] = useState(null);
  const [showAllTransactions, setShowAllTransactions] = useState(true);
  
  const safeIncomes = useMemo(() => Array.isArray(incomes) ? incomes : [], [incomes]);
  const safeExpenses = useMemo(() => Array.isArray(expenses) ? expenses : [], [expenses]);

  const displayedIncomes = useMemo(() => {
      return showAllTransactions ? safeIncomes : safeIncomes.filter(i => i.isFixed || i.amount > 1000 || i.category === 'ייבוא');
  }, [safeIncomes, showAllTransactions]);

  const displayedExpenses = useMemo(() => {
      return showAllTransactions ? safeExpenses : safeExpenses.filter(e => e.isFixed || e.amount > 1000 || e.category === 'ייבוא');
  }, [safeExpenses, showAllTransactions]);

  const renderTransactionRow = (item, type, color) => {
    if (!item || !item.id) return null;
    const collectionName = type === 'income' ? 'incomes' : 'expenses';
    return (
      <div key={item.id} className={`txn-row txn-row-${type}`} >
        <div style={{ flex: 1 }}>{editingId === item.id ? <EditableRow item={item} type={type} onSave={d => { updateItem(type, d); setEditingId(null); }} onCancel={() => setEditingId(null)} /> : <div><div style={{ fontWeight: 600 }}>{item.source || item.target}</div>{item.transactionDate && <div className="transaction-date"><Calendar size={12} /> {new Date(item.transactionDate).toLocaleDateString('he-IL')}</div>}</div>}</div>
        {editingId !== item.id && (<><div className="txn-amount" style={{ color: color }}>{formatCurrency(item.amount)}</div><div className="txn-pill">{item.date}<span> בחודש</span></div><div style={{display:'flex', gap:4}}><Button variant="ghost" className="btn-icon txn-edit" icon={Edit2} onClick={() => setEditingId(item.id)} /><Button variant="danger" className="btn-icon" icon={Trash2} onClick={() => toggleModal('delete', true, { id: item.id, collection: collectionName })} /></div></>)}
      </div>
    );
  };

  return (
    <div className="view view-finance cols-2" style={{ direction: "rtl" }}>
      <div style={{ gridColumn: '1 / -1' }}>
        <ViewHero title="הכנסות והוצאות" subtitle="מעקב שוטף אחרי התזרים החודשי" icon={CreditCard} className="hero-finance">
          <div className="hero-grid hero-grid-2">
            <div className="hero-metric hero-metric-premium">
              <div className="hero-kpi-label">סיכום חודשי ברור</div>
              <CompareBars
                income={safeIncomes.reduce((a,c)=>a+(Number(c?.amount)||0),0)}
                expense={safeExpenses.reduce((a,c)=>a+(Number(c?.amount)||0),0)}
                standing={0}
                loanMonthly={0}
              />
              <div className="hero-kpi-sub">הכנסות מול הוצאות (ברור ומיידי)</div>
            </div>
            <div className="hero-metric hero-metric-glass">
              <div className="hero-kpi-label">טרנדים אחרונים</div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap: 12, alignItems:'center' }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 6, color:'var(--success)' }}>הכנסות</div>
                  <Sparkline data={safeIncomes.slice(-12).map(x => Number(x?.amount) || 0)} height={52} />
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 6, color:'var(--danger)' }}>הוצאות</div>
                  <Sparkline data={safeExpenses.slice(-12).map(x => Number(x?.amount) || 0)} height={52} className="sparkline-danger" />
                </div>
              </div>
              <div className="hero-kpi-sub">הסיכום למעלה הוא המדד המרכזי</div>
            </div>
</div>
        </ViewHero>
      </div>
      <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>הכנסות והוצאות</h2>
        <Button variant="outline" onClick={() => setShowAllTransactions(!showAllTransactions)}>{showAllTransactions ? 'הסתר פירוט עסקאות קטנות' : 'הצג פירוט מלא'} <ChevronDown size={16} className={showAllTransactions ? 'chev-icon chev-rot' : 'chev-icon'} /></Button>
      </div>
      <Card title="הכנסות" icon={ArrowDownLeft} action={<Button icon={Plus} onClick={() => toggleModal('add', true, { type: 'income' })}>{texts.btn_add_new}</Button>}>
        {displayedIncomes.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-sub)' }}>אין הכנסות להצגה</div>}
        {displayedIncomes.map(i => renderTransactionRow(i, 'income', 'var(--success)'))}
      </Card>
      <Card title="הוצאות" icon={ArrowUpRight} action={<Button icon={Plus} onClick={() => toggleModal('add', true, { type: 'expense' })}>{texts.btn_add_new}</Button>}>
        {displayedExpenses.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-sub)' }}>אין הוצאות להצגה</div>}
        {displayedExpenses.map(e => renderTransactionRow(e, 'expense', 'var(--danger)'))}
      </Card>
    </div>
  );
}

const StandingOrdersView = ({ standingOrders, texts, toggleModal, updateItem, onDeleteRequest }) => {
  const [editingId, setEditingId] = useState(null);
  const donations = (standingOrders || []).filter(s => s && s.type === 'donation');
  const others = (standingOrders || []).filter(s => s && (s.type === 'other' || !s.type));
  const totalDonations = donations.reduce((acc, item) => acc + (Number(item.amount) || 0), 0);
  const totalOthers = others.reduce((acc, item) => acc + (Number(item.amount) || 0), 0);
  const grandTotal = totalDonations + totalOthers;

  const renderTable = (items) => (
    <table className="premium-table premium-table-standing premium-rows" style={{ marginBottom: 20 }}><thead><tr><th>{texts.table_beneficiary}</th><th>{texts.table_amount}</th><th>{texts.table_charge_day}</th><th>{texts.table_last_update}</th><th>{texts.table_actions}</th></tr></thead><tbody>{items.map(item => (<tr key={item.id} className="row-premium row-standing"><td>{editingId === item.id ? <EditableRow item={item} type="standingOrder" onSave={d => { updateItem('standingOrder', d); setEditingId(null); }} onCancel={() => setEditingId(null)} /> : <div style={{ fontWeight: 600 }}>{item.target}</div>}</td><td style={{ fontWeight: 'bold' }}>{editingId !== item.id && formatCurrency(item.amount)}</td><td>{editingId !== item.id && item.date} בחודש</td><td className="last-updated">{formatDateTime(item.lastUpdated)}</td><td style={{ display: 'flex', gap: 5 }}>{editingId !== item.id && (<><Button variant="ghost" className="btn-icon txn-edit" icon={Edit2} onClick={() => setEditingId(item.id)} /><Button variant="danger" className="btn-icon" icon={Trash2} onClick={() => onDeleteRequest(item.id, 'standingOrders')} /></>)}</td></tr>))}</tbody></table>
  );

  return (
    <div className="view view-standing dashboard-grid">
      <ViewHero title="הוראות קבע" subtitle="חלוקה חכמה בין תרומות לשאר הוראות קבע" icon={Heart} className="hero-standing">
        <div className="hero-grid hero-grid-2">
          <div className="hero-metric hero-metric-premium"><div className="hero-kpi-row"><div><div className="hero-kpi-label">סה״כ חודשי</div><div className="hero-kpi-value">{formatCurrency(grandTotal)}</div><div className="hero-kpi-sub">תרומות + שוטף</div></div><Donut value={totalDonations} total={Math.max(1, grandTotal)} label="תרומות" sublabel={formatCurrency(totalDonations)} /></div></div>
          <div className="hero-metric hero-metric-glass"><div className="hero-kpi-label">ימי חיוב “כבדים”</div><TopDaysBars items={(standingOrders || []).map(x => ({ date: x?.date, amount: x?.amount }))} /><div className="hero-kpi-sub">מראה איפה יש עומס חיובים בחודש</div></div>
        </div>
      </ViewHero>
      <Card className="card-gradient-purple" style={{ marginBottom: 20 }}><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><div><div className="stat-label" style={{ color: 'rgba(255,255,255,0.8)' }}>סה"כ הוראות קבע חודשיות</div><div className="stat-value" style={{ color: 'white' }}>{formatCurrency(grandTotal)}</div></div><RefreshCw size={32} style={{ opacity: 0.5 }} color="white" /></div></Card>
      <Card title={`תרומות וצדקה (סה"כ: ${formatCurrency(totalDonations)})`} icon={Heart} action={<Button icon={Plus} onClick={() => toggleModal('add', true, { type: 'standingOrder', standingOrderType: 'donation' })}>{texts.btn_add_standing}</Button>}>{renderTable(donations)}</Card>
      <Card title={`הוראות קבע שוטפות (סה"כ: ${formatCurrency(totalOthers)})`} icon={RefreshCw} action={<Button icon={Plus} onClick={() => toggleModal('add', true, { type: 'standingOrder', standingOrderType: 'other' })}>{texts.btn_add_standing}</Button>}>{renderTable(others)}</Card>
    </div>
  );
}

const LoanControlView = ({ loans, texts, updateItem }) => {
  const safeLoans = (loans || []).map(l => ({ ...l, monthlyPayment: Number(l.monthlyPayment) || 0, dayOfMonth: Number(l.dayOfMonth) || 10 })).sort((a, b) => a.dayOfMonth - b.dayOfMonth);
  const totalToPay = safeLoans.reduce((acc, l) => acc + l.monthlyPayment, 0);
  const paidAmount = safeLoans.filter(l => l.status === 'paid').reduce((acc, l) => acc + l.monthlyPayment, 0);
  const changeLoanStatus = (id, newStatus) => { const loan = safeLoans.find(l => l.id === id); if (loan && updateItem) updateItem('loan', { ...loan, status: newStatus }); };

  return (
    <div className="view view-control dashboard-grid">
      <ViewHero title="בקרת תשלומים" subtitle="התקדמות החודש + רשימת תשלומים מסודרת" icon={ShieldCheck} className="hero-control">
        <div className="hero-grid hero-grid-3">
          <div className="hero-metric hero-metric-premium"><div className="hero-kpi-label">שולם החודש</div><div className="hero-kpi-value">{formatCurrency(paidAmount)}</div><div className="hero-kpi-sub">מסומן כשולם</div></div>
          <div className="hero-metric hero-metric-glass"><div className="hero-kpi-label">נותר לשלם</div><div className="hero-kpi-value hero-kpi-accent">{formatCurrency(totalToPay - paidAmount)}</div><div className="hero-kpi-sub">עד סוף החודש</div></div>
          <div className="hero-metric hero-metric-danger"><div className="hero-kpi-row"><div><div className="hero-kpi-label">התקדמות</div><div className="hero-kpi-sub">אחוז שולם מתוך סה״כ</div></div><Donut value={paidAmount} total={Math.max(1, totalToPay)} label="שולם" sublabel={formatCurrency(totalToPay)} className="donut-on-dark" /></div></div>
        </div>
      </ViewHero>
      <div style={{ display: 'flex', gap: '20px' }}><Card style={{ flex: 1, backgroundColor: '#f0fdf4' }}><div className="stat-label" style={{ color: '#166534' }}>שולם החודש</div><div className="stat-value" style={{ color: '#166534' }}>{formatCurrency(paidAmount)}</div></Card><Card style={{ flex: 1 }}><div className="stat-label">נותר לשלם</div><div className="stat-value">{formatCurrency(totalToPay - paidAmount)}</div></Card></div>
      <Card title="בקרת תשלומים חודשית" icon={ShieldCheck}><table className="premium-table premium-table-files premium-rows"><thead><tr><th>{texts.table_charge_day}</th><th>{texts.table_loan_name}</th><th>{texts.table_amount}</th><th>{texts.table_status}</th><th>{texts.table_actions}</th></tr></thead><tbody>{safeLoans.map(loan => (<tr key={loan.id} style={{ background: loan.status === 'paid' ? '#f0fdf4' : 'transparent' }}><td style={{ fontWeight: 'bold' }}>{loan.dayOfMonth}/{new Date().getMonth() + 1}</td><td>{loan.name}</td><td>{formatCurrency(loan.monthlyPayment)}</td><td><span className={`badge ${loan.status === 'paid' ? 'badge-allowance' : 'badge-gray'}`}>{loan.status === 'paid' ? texts.status_paid : texts.status_pending}</span></td><td>{loan.status !== 'paid' ? <Button variant="success" onClick={() => changeLoanStatus(loan.id, 'paid')} style={{ fontSize: 12, padding: '6px 12px' }}>סמן כשולם</Button> : <Button variant="ghost" onClick={() => changeLoanStatus(loan.id, 'pending')} style={{ fontSize: 12, padding: '6px 12px' }}>בטל</Button>}</td></tr>))}</tbody></table></Card>
    </div>
  );
}

const CapitalView = ({ investments, texts, toggleModal, updateItem }) => {
  const [editingId, setEditingId] = useState(null);
  const safeInv = Array.isArray(investments) ? investments : [];
  const withDefaults = safeInv.map(inv => ({ ...inv, name: inv?.name || inv?.description || 'השקעה', category: inv?.category || 'כללי', institution: inv?.institution || '', currentValue: Number(inv?.currentValue ?? inv?.amount ?? 0) || 0, originalAmount: Number(inv?.originalAmount ?? inv?.cost ?? 0) || 0 }));
  const total = withDefaults.reduce((a, i) => a + i.currentValue, 0);
  const byCat = withDefaults.reduce((acc, i) => { const key = i.category || 'כללי'; acc[key] = acc[key] || { total: 0, items: [] }; acc[key].total += i.currentValue; acc[key].items.push(i); return acc; }, {});

  return (
    <div className="view view-capital dashboard-grid">
      <ViewHero title="שוק ההון" subtitle="חלוקת תיק והתקדמות בשווי – בלי להכביד" icon={TrendingUp} className="hero-capital">
        <div className="hero-grid hero-grid-2">
          <div className="hero-metric hero-metric-premium"><div className="hero-kpi-label">סכום תיק (סה״כ)</div><div className="hero-kpi-value">{formatCurrency(total)}</div><div className="hero-kpi-sub">לפי שווי נוכחי שהוזן</div></div>
          <div className="hero-metric hero-metric-glass"><div className="hero-kpi-label">טרנד עדכונים (אחרון)</div><Sparkline data={withDefaults.slice(-10).map(x => Number(x?.currentValue) || 0)} /><div className="hero-kpi-sub">סכומים לפי סדר הזנה</div></div>
        </div>
      </ViewHero>
      <Card className="card-gradient-green" style={{ marginBottom: 20 }}><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><div><div className="stat-label" style={{ color: 'rgba(255,255,255,0.85)' }}>סה״כ כל ההשקעות</div><div className="stat-value" style={{ color: 'white' }}>{formatCurrency(total)}</div></div><div style={{ background: 'rgba(255,255,255,0.25)', padding: 10, borderRadius: 16, backdropFilter: 'blur(4px)' }}><TrendingUp size={28} color="white" /></div></div></Card>
      {withDefaults.length === 0 && (<Card title="אין עדיין השקעות" icon={TrendingUp} action={<Button icon={Plus} onClick={() => toggleModal('add', true, { type: 'investment' })}>{texts.btn_add_investment}</Button>}><div style={{ padding: 22, textAlign: 'center', color: 'var(--text-sub)' }}>לא הוזנו השקעות עדיין. אפשר להתחיל בלחיצה על “הוסף השקעה”.</div></Card>)}
      {Object.entries(byCat).sort((a,b)=>b[1].total-a[1].total).map(([cat, info]) => (
        <Card key={cat} title={`${cat} (סה״כ: ${formatCurrency(info.total)})`} icon={Briefcase} action={<Button icon={Plus} onClick={() => toggleModal('add', true, { type: 'investment', category: cat })}>{texts.btn_add_investment}</Button>}>
          <div className="table-wrap"><table className="premium-table premium-table-capital premium-rows"><thead><tr><th>{texts.table_asset_name}</th><th>מוסד</th><th>{texts.table_current_value}</th><th>{texts.table_original_cost}</th><th>{texts.table_profit_loss}</th><th>{texts.table_last_update}</th><th>פעולות</th></tr></thead><tbody>{info.items.map(inv => {
                if (editingId === inv.id) return (<tr key={inv.id}><td colSpan={7}><EditableRow item={inv} type="investment" onSave={(d) => { updateItem('investment', d); setEditingId(null); }} onCancel={() => setEditingId(null)} /></td></tr>);
                const profit = (inv.currentValue || 0) - (inv.originalAmount || 0);
                return (<tr key={inv.id}><td style={{ fontWeight: 700 }}>{inv.name}</td><td style={{ opacity: 0.8 }}>{inv.institution || '—'}</td><td style={{ fontWeight: 'bold' }}>{formatCurrency(inv.currentValue)}</td><td>{formatCurrency(inv.originalAmount)}</td><td style={{ fontWeight: 'bold', color: profit >= 0 ? 'var(--success)' : 'var(--danger)' }}>{formatCurrency(profit)}</td><td className="last-updated">{formatDateTime(inv.lastUpdated)}</td><td><Button variant="info" className="btn-icon" icon={Edit2} onClick={() => setEditingId(inv.id)} /></td></tr>);
              })}</tbody></table></div>
        </Card>
      ))}
    </div>
  );
};

const FilesView = ({ filesHistory, texts, setFilesHistory }) => (
  <Card title={texts.nav_files} subtitle="ניהול קבצים שהועלו מהבנק" icon={FileSpreadsheet} action={(filesHistory || []).length > 0 && <Button variant="ghost" icon={RotateCcw} onClick={() => { if (confirm('לנקות את כל היסטוריית הקבצים?')) setFilesHistory([]); }}>נקה היסטוריה</Button>}>
    <table className="premium-table"><thead><tr><th>{texts.table_file_name}</th><th>{texts.table_file_type}</th><th>{texts.table_upload_date}</th><th>{texts.table_records_count}</th><th>{texts.table_actions}</th></tr></thead><tbody>{(filesHistory || []).map(f => { if (!f || !f.id) return null; return (<tr key={f.id}><td>{f.name}</td><td><span className="badge badge-gray">{f.bank}</span></td><td>{f.date}</td><td style={{ fontWeight: 'bold' }}>{f.count}</td><td><Button variant="danger" style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => { if (confirm('למחוק?')) setFilesHistory((filesHistory || []).filter(fh => fh.id !== f.id)); }}>{texts.btn_delete}</Button></td></tr>); })}</tbody></table>
  </Card>
);

const SettingsView = ({ texts, toggleModal, handleExportBackup, financeSnapshot, currentUser, setIncomes, setExpenses, setLoans, setStandingOrders, setInvestments, updateBankBalance, setMaaserotBalance }) => {
  const handleRestore = (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        try { localStorage.setItem('finoffice_last_restore_undo', JSON.stringify({ exportedAt: new Date().toISOString(), appLocalStorage: (() => { const snap = {}; try { Object.keys(localStorage).forEach(k => { if (String(k).startsWith('finoffice_')) snap[k] = localStorage.getItem(k); }); } catch {} return snap; })() })); } catch {}
        if (confirm('לשחזר מהגיבוי? פעולה זו תחליף נתונים קיימים.')) {
            if (parsed?.schemaVersion >= 2 && parsed?.data) {
                const d = parsed.data || {};
                if (d.incomes !== undefined) setIncomes?.(d.incomes); if (d.expenses !== undefined) setExpenses?.(d.expenses); if (d.loans !== undefined) setLoans?.(d.loans); if (d.standingOrders !== undefined) setStandingOrders?.(d.standingOrders); if (d.investments !== undefined) setInvestments?.(d.investments);
                if (d.bankBalances !== undefined) Object.keys(d.bankBalances).forEach(k => updateBankBalance?.(k, Number(d.bankBalances[k]?.amount ?? d.bankBalances[k] ?? 0)));
                if (d.maaserotBalance !== undefined) setMaaserotBalance?.(Number(d.maaserotBalance || 0));
                alert('הגיבוי נטען בהצלחה ✅');
            } else if (parsed && typeof parsed === 'object') {
                Object.entries(parsed).forEach(([k, v]) => { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch {} });
                alert(`הגיבוי שוחזר ✅ מרענן...`); window.location.reload();
            } else { alert('קובץ גיבוי לא מזוהה'); }
        }
      } catch (err) { console.error(err); alert('שגיאה בטעינת הקובץ'); } finally { try { e.target.value = ''; } catch {} }
    };
    reader.readAsText(file);
  };

  const handleUndoRestore = () => {
    try {
      const undo = JSON.parse(localStorage.getItem('finoffice_last_restore_undo') || 'null');
      if (!undo?.appLocalStorage) return alert('אין נקודת שחזור זמינה');
      if (!confirm('להחזיר את מצב הנתונים לפני השחזור האחרון?')) return;
      try { Object.keys(localStorage).forEach(k => { if (String(k).startsWith('finoffice_')) localStorage.removeItem(k); }); } catch {}
      Object.entries(undo.appLocalStorage).forEach(([k, v]) => { try { localStorage.setItem(k, v); } catch {} });
      alert(`שוחזר מצב קודם ✅ מרענן...`); window.location.reload();
    } catch (e) { console.error(e); alert('לא הצלחתי לבצע Undo'); }
  };

  const [settingsQuery, setSettingsQuery] = useState('');

  const restoreKey = `finoffice_${currentUser || 'default'}_restore_points_v1`;
  const [restorePoints, setRestorePoints] = useState(() => {
    try { return JSON.parse(localStorage.getItem(restoreKey) || '[]') || []; } catch { return []; }
  });

  const saveRestorePoints = (pts) => {
    try { localStorage.setItem(restoreKey, JSON.stringify(pts)); } catch {}
    setRestorePoints(pts);
  };

  const createRestorePoint = () => {
    try {
      const snap = (typeof financeSnapshot === 'function') ? financeSnapshot() : financeSnapshot;
      const now = new Date();
      const point = { id: `${now.getTime()}`, createdAt: now.toISOString(), label: `נקודת שחזור ${now.toLocaleString('he-IL')}`, snapshot: snap };
      const next = [point, ...(restorePoints || [])].slice(0, 12);
      saveRestorePoints(next);
      alert('נוצרה נקודת שחזור ✅');
    } catch (e) { console.error(e); alert('לא הצלחתי ליצור נקודת שחזור'); }
  };

  const applyRestorePoint = (point) => {
    if (!point?.snapshot) return;
    if (!confirm(`לשחזר ל: ${point.label}? פעולה זו תחליף נתונים קיימים.`)) return;
    try {
      // save undo
      try { localStorage.setItem('finoffice_last_restore_undo', JSON.stringify({ exportedAt: new Date().toISOString(), appLocalStorage: (() => { const snap = {}; try { Object.keys(localStorage).forEach(k => { if (String(k).startsWith('finoffice_')) snap[k] = localStorage.getItem(k); }); } catch {} return snap; })() })); } catch {}
      const d = point.snapshot?.data || point.snapshot || {};
      if (d.incomes !== undefined) setIncomes?.(d.incomes);
      if (d.expenses !== undefined) setExpenses?.(d.expenses);
      if (d.loans !== undefined) setLoans?.(d.loans);
      if (d.standingOrders !== undefined) setStandingOrders?.(d.standingOrders);
      if (d.investments !== undefined) setInvestments?.(d.investments);
      if (d.bankBalances !== undefined) Object.keys(d.bankBalances).forEach(k => updateBankBalance?.(k, Number(d.bankBalances[k]?.amount ?? d.bankBalances[k] ?? 0)));
      if (d.maaserotBalance !== undefined) setMaaserotBalance?.(Number(d.maaserotBalance || 0));
      alert('שוחזר ✅');
    } catch (e) { console.error(e); alert('שגיאה בשחזור'); }
  };

  const deleteRestorePoint = (id) => {
    if (!confirm('למחוק נקודת שחזור?')) return;
    saveRestorePoints((restorePoints || []).filter(p => p.id !== id));
  };



  const densityKey = `finoffice_ui_density_${currentUser || 'default'}`;
  const [uiDensity, setUiDensity] = useState(() => {
    try { return localStorage.getItem(densityKey) || 'default'; } catch { return 'default'; }
  });
  useEffect(() => {
    try { localStorage.setItem(densityKey, uiDensity); } catch {}
    try { document.documentElement.dataset.density = uiDensity; } catch {}
  }, [uiDensity, densityKey]);

  const privacyDefaultKey = `finoffice_privacy_default_${currentUser || 'default'}`;
  const [privacyDefault, setPrivacyDefault] = useState(() => {
    try { return localStorage.getItem(privacyDefaultKey) || 'off'; } catch { return 'off'; }
  });
  useEffect(() => { try { localStorage.setItem(privacyDefaultKey, privacyDefault); } catch {} }, [privacyDefault, privacyDefaultKey]);

  const copyDiagnostics = async () => {
    try {
      const snap = (typeof financeSnapshot === 'function') ? financeSnapshot() : financeSnapshot;
      const d = snap?.data || snap || {};
      const counts = {
        incomes: Array.isArray(d?.incomes) ? d.incomes.length : 0,
        expenses: Array.isArray(d?.expenses) ? d.expenses.length : 0,
        loans: Array.isArray(d?.loans) ? d.loans.length : 0,
        standingOrders: Array.isArray(d?.standingOrders) ? d.standingOrders.length : 0,
        investments: Array.isArray(d?.investments) ? d.investments.length : 0,
      };
      const payload = {
        app: 'family-office',
        schemaVersion: snap?.schemaVersion ?? 2,
        user: currentUser,
        createdAt: new Date().toISOString(),
        counts,
        storageKeys: (() => { try { return Object.keys(localStorage || {}).filter(k => String(k).startsWith('finoffice_')).slice(0, 120); } catch { return []; } })(),
      };
      const text = JSON.stringify(payload, null, 2);
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        alert('הדוח הועתק ללוח ✅');
      } else {
        // fallback
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        alert('הדוח הועתק ללוח ✅');
      }
    } catch (e) { console.error(e); alert('לא הצלחתי להעתיק דוח'); }
  };

  const settingsCards = [
    {
      key: 'lang',
      title: texts.settings_lang_title,
      desc: texts.settings_lang_desc,
      icon: Type,
      accent: 'rgba(99,102,241,0.14)',
      action: (
        <Button onClick={() => toggleModal('textEditor')} icon={Type} style={{ width: '100%' }}>
          פתח עורך שפה
        </Button>
      ),
    },
    {
      key: 'backup',
      title: texts.settings_backup_title,
      desc: texts.settings_backup_desc,
      icon: Download,
      accent: 'rgba(16,185,129,0.14)',
      action: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Button onClick={handleExportBackup} icon={Download} style={{ width: '100%' }}>
            שמור גיבוי למחשב
          </Button>
          <Button variant="outline" icon={RotateCcw} onClick={createRestorePoint} style={{ width: '100%' }}>
            צור נקודת שחזור (נשמר במערכת)
          </Button>
          {(restorePoints || []).length > 0 && (
            <div className="restorepoints">
              {restorePoints.slice(0, 6).map((p) => (
                <div key={p.id} className="restorepoint-row">
                  <div style={{ fontWeight: 900, fontSize: 12 }}>{p.label}</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button
                      variant="ghost"
                      className="btn-icon"
                      icon={RotateCcw}
                      onClick={() => applyRestorePoint(p)}
                    />
                    <Button
                      variant="ghost"
                      className="btn-icon"
                      icon={Trash2}
                      onClick={() => deleteRestorePoint(p.id)}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'restore',
      title: texts.settings_restore_title,
      desc: texts.settings_restore_desc,
      icon: FileJson,
      accent: 'rgba(245,158,11,0.16)',
      action: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label
            className="drop-zone"
            style={{
              padding: 10,
              display: 'flex',
              gap: 10,
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%',
            }}
          >
            <FileJson size={18} />
            בחר קובץ גיבוי
            <input type="file" style={{ display: 'none' }} onChange={handleRestore} />
          </label>
          <Button variant="ghost" icon={RotateCcw} onClick={handleUndoRestore} style={{ width: '100%' }}>
            Undo לשחזור האחרון
          </Button>
        </div>
      ),
    },
    {
      key: 'appearance',
      title: 'תצוגה ונגישות',
      desc: 'בחירת צפיפות תצוגה. ברירת המחדל לא משנה כלום עד שבוחרים.',
      icon: LayoutIcon,
      accent: 'rgba(59,130,246,0.14)',
      action: (
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button
              variant={uiDensity === 'default' ? undefined : 'ghost'}
              onClick={() => setUiDensity('default')}
            >
              ברירת מחדל
            </Button>
            <Button
              variant={uiDensity === 'comfortable' ? undefined : 'ghost'}
              onClick={() => setUiDensity('comfortable')}
            >
              נוח יותר
            </Button>
            <Button
              variant={uiDensity === 'compact' ? undefined : 'ghost'}
              onClick={() => setUiDensity('compact')}
            >
              קומפקטי
            </Button>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-sub)' }}>נשמר במערכת ונכנס לתוקף מיד.</div>
        </div>
      ),
    },
    {
      key: 'privacy',
      title: 'ברירת מחדל לפרטיות',
      desc: 'האם להפעיל מצב מוסתר כבר בטעינת לוח הבקרה. (חל אחרי רענון).',
      icon: EyeOff,
      accent: 'rgba(147,51,234,0.14)',
      action: (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button
            variant={privacyDefault === 'off' ? undefined : 'ghost'}
            onClick={() => setPrivacyDefault('off')}
          >
            כבוי
          </Button>
          <Button
            variant={privacyDefault === 'on' ? undefined : 'ghost'}
            onClick={() => setPrivacyDefault('on')}
          >
            פעיל
          </Button>
        </div>
      ),
    },
    {
      key: 'diagnostics',
      title: 'דיאגנוסטיקה מהירה',
      desc: 'העתק דוח קצר ללוח כדי לשלוח תמונת מצב כשיש תקלה.',
      icon: FileText,
      accent: 'rgba(2,132,199,0.14)',
      action: (
        <Button onClick={copyDiagnostics} icon={FileText} style={{ width: '100%' }}>
          העתק דוח מערכת
        </Button>
      ),
    },
    {
      key: 'danger',
      title: texts.settings_danger_title,
      desc: texts.settings_danger_desc,
      icon: Trash2,
      accent: 'rgba(239,68,68,0.14)',
      danger: true,
      action: (
        <Button
          onClick={() => toggleModal('reset')}
          variant="danger"
          icon={Trash2}
          style={{ width: '100%' }}
        >
          {texts.btn_reset_all}
        </Button>
      ),
    },
  ];

  return (
    <div className="settings-page" style={{ maxWidth: 980, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><div style={{ width: 44, height: 44, borderRadius: 14, background: 'rgba(99,102,241,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Settings size={22} color="var(--primary)" /></div><div><div style={{ fontWeight: 900, fontSize: 22, lineHeight: 1 }}>{texts.nav_settings}</div><div style={{ color: 'var(--text-sub)', fontSize: 13, marginTop: 4 }}>עריכת טקסטים וכותרות לממשק משתמש</div></div></div>
        <div className="settings-search" style={{ width: 360, maxWidth: '100%' }}><div style={{ position: 'relative' }}><input value={settingsQuery} onChange={(e) => setSettingsQuery(e.target.value)} placeholder="חיפוש מהיר..." style={{ width: '100%', padding: '11px 40px 11px 14px', borderRadius: 14, border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.9)', outline: 'none', fontWeight: 600 }} /><Search size={18} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', opacity: 0.55 }} /></div></div>
      </div>
      <div className="settings-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 18 }}>
        {settingsCards
          .filter((it) => !settingsQuery || (String(it.title).includes(settingsQuery) || String(it.desc).includes(settingsQuery)))
          .map((it) => {
            const Icon = it.icon;
            return (
              <div
                key={it.key}
                className="premium-card"
                style={{
                  padding: 18,
                  borderRadius: 18,
                  border: `1px solid ${it.danger ? 'rgba(239,68,68,0.35)' : 'rgba(148,163,184,0.35)'}`
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 16,
                        background: it.accent,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon size={20} color={it.danger ? 'var(--danger)' : 'var(--text-main)'} />
                    </div>
                    <div>
                      <div
                        style={{
                          fontWeight: 900,
                          fontSize: 16,
                          marginBottom: 4,
                          color: it.danger ? 'var(--danger)' : 'var(--text-main)',
                        }}
                      >
                        {it.title}
                      </div>
                      <div
                        style={{
                          color: it.danger ? 'rgba(239,68,68,0.9)' : 'var(--text-sub)',
                          fontSize: 13,
                          lineHeight: 1.35,
                        }}
                      >
                        {it.desc}
                      </div>
                    </div>
                  </div>
                </div>
                <div style={{ marginTop: 14 }}>{it.action}</div>
              </div>
            );
          })}
      </div>
    </div>
  );
}

const Layout = ({ children, texts, currentUser, setCurrentUser, activeTab, setActiveTab, toggleModal, theme, setTheme }) => {
  const menuItems = [{ id: 'dashboard', icon: LayoutDashboard, label: texts.nav_dashboard }, { id: 'loans', icon: Activity, label: texts.nav_loans }, { id: 'finance', icon: CreditCard, label: texts.nav_finance }, { id: 'standing', icon: Heart, label: texts.nav_standing }, { id: 'control', icon: ShieldCheck, label: texts.nav_control }, { id: 'capital', icon: TrendingUp, label: texts.nav_capital }, { id: 'files', icon: FileSpreadsheet, label: texts.nav_files }, { id: 'settings', icon: Settings, label: texts.nav_settings }];
  return (
    <div className="app-container" data-view={activeTab} data-theme={theme}>
      <FontStyles />
      <div className="sidebar">
        <div className="brand"><div className="brand-icon"><Wallet size={24} /></div><div><div style={{ fontWeight: 800, fontSize: 20 }}>{texts.app_title}</div><div style={{ fontSize: 12, opacity: 0.6 }}>{texts.app_subtitle}</div></div></div>
        <div className="user-toggle"><button onClick={() => setCurrentUser('משפחה')} className={`user-btn ${currentUser === 'משפחה' ? 'active' : ''}`}>{texts.user_family}</button><button onClick={() => setCurrentUser('נוסף')} className={`user-btn ${currentUser === 'נוסף' ? 'active' : ''}`}>{texts.user_business}</button></div>
        <div className="nav-menu">{menuItems.map(tab => (<div key={tab.id} onClick={() => setActiveTab(tab.id)} className={`nav-item ${activeTab === tab.id ? 'active' : ''}`}><tab.icon size={20} /> {tab.label}</div>))}</div>
        <div style={{ marginTop: 'auto', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 20 }}><button style={{ width: '100%', marginBottom: 10, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#cbd5e1', padding: 10, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }} onClick={() => toggleModal('import')}><Upload size={16} /> {texts.btn_import_side}</button></div>
      </div>
      <div className="main-content">
        <div className="top-header">
            <h1 className="page-title">{texts[`nav_${activeTab}`] || texts.nav_dashboard}</h1>
            <div className="header-actions">
                <button className="icon-pill" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
                    {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
                    <span style={{ fontSize: '13px', fontWeight: 600 }}>{theme === "dark" ? "מצב יום" : "מצב לילה"}</span>
                </button>
            </div>
        </div>
        <div className="scrollable-area">{children}</div>
      </div>
    </div>
  );
}

const GlobalModals = ({ modals, toggleModal, modalContext, formData, setFormData, handleCreateWrapper, handleDeleteWrapper, handleResetWrapper, fileInputRef, handleFileUpload, setSelectedBankName, tempBalance, setTempBalance, updateBankBalance, selectedBankKey, setMaaserotBalance, creditScore, setCreditScore, creditLimit, setCreditLimit, aiAnalysis, texts, textSearch, setTextSearch, activeEditorCategory, setActiveEditorCategory, editorGroups, updateText, currentUser, bankLabels, setBankLabels}) => {
  return (
    <>
      <Modal isOpen={modals.ai} onClose={() => toggleModal('ai', false)} title="עוזר פיננסי חכם 🤖">
        <div style={{ padding: 20 }}>
            {!aiAnalysis ? (
              <div className="animate-in" style={{textAlign:'center'}}>
                <Brain size={48} className="spin-slow" color="#6366f1" style={{ margin: '0 auto 20px' }} />
                <h3 style={{ margin: 0, fontWeight: 900 }}>העוזר החכם מנתח את הנתונים שלך...</h3>
                <p style={{ opacity: 0.75, marginTop: 10 }}>בודק תזרימים, התחייבויות וחוסן פיננסי</p>
              </div>
            ) : (
              <div className="animate-in">
                <div className="ai-kpis">
                  <div className="ai-kpi-card">
                    <div className="ai-kpi-title">מס׳ תובנות</div>
                    <div className="ai-kpi-value">{aiAnalysis.length}</div>
                    <div className="ai-kpi-sub">המלצות ממוקדות לפי הנתונים</div>
                  </div>
                  <div className="ai-kpi-card">
                    <div className="ai-kpi-title">מגבלת אשראי</div>
                    <div className="ai-kpi-value">{formatCurrency(Number(creditLimit || 0))}</div>
                    <div className="ai-kpi-sub">ניתן לעדכון בהגדרות</div>
                  </div>
                  <div className="ai-kpi-card">
                    <div className="ai-kpi-title">דגש השבוע</div>
                    <div className="ai-kpi-value" style={{ fontSize: 18 }}>{(aiAnalysis[0] || '').slice(0, 28)}{(aiAnalysis[0]||'').length>28?'…':''}</div>
                    <div className="ai-kpi-sub">טיפ מהתובנה הראשונה</div>
                  </div>
                </div>

                <div className="ai-panel">
                  <div className="ai-panel-title"><Sparkles size={18}/> תובנות והמלצות</div>
                  <ul className="ai-list">
                    {aiAnalysis.slice(0, 10).map((ins, idx) => (
                      <li key={idx} className="ai-list-item">
                        <span className="ai-bullet">{idx + 1}</span>
                        <span>{ins}</span>
                      </li>
                    ))}
                  </ul>
                  <div style={{ display:'flex', gap: 10, marginTop: 14, flexWrap:'wrap' }}>
                    <Button variant="outline" icon={Lightbulb} onClick={() => alert('טיפ: ודא שכל העסקאות מסומנות נכון (שולם/התקבל/קבוע) כדי לקבל תובנות מדויקות יותר.')}>טיפ לשיפור הדיוק</Button>
                    <Button variant="success" icon={CheckCircle} onClick={() => toggleModal('ai', false)}>סגור</Button>
                  </div>
                </div>
              </div>
            )}
</div>
      </Modal>
      <Modal isOpen={modals.textEditor} onClose={() => toggleModal('textEditor', false)} title="" className="large text-studio-modal">
        <div className="studio-modal">
          <div className="studio-header"><h2 style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>סטודיו שפה וממשק 🎨</h2><Button variant="ghost" onClick={() => toggleModal('textEditor', false)}><X size={24} /></Button></div>
          <div className="studio-body">
            <div className="studio-sidebar">{Object.entries(editorGroups || {}).map(([key, group]) => { const Icon = group?.icon || List; return (<div key={key} className={`studio-category ${activeEditorCategory === key ? 'active' : ''}`} onClick={() => { setActiveEditorCategory(key); setTextSearch(''); }} title="בחר קטגוריה"><Icon size={18} /> {group?.label || key}</div>); })}</div>
            <div className="studio-content">
              <div className="studio-search-bar"><Search size={20} color="var(--text-muted)" /><input placeholder="חפש/י טקסט, כפתור או כותרת..." style={{ border: 'none', outline: 'none', width: '100%', fontSize: 16, background: 'transparent' }} value={textSearch} onChange={e => setTextSearch(e.target.value)} /></div>
              <div className="studio-grid">{(textSearch ? Object.keys(texts) : (editorGroups[activeEditorCategory]?.keys || [])).filter(k => { if (!textSearch) return true; const q = String(textSearch || '').toLowerCase(); const cur = String(texts?.[k] ?? '').toLowerCase(); const def = String(DEFAULT_TEXTS?.[k] ?? '').toLowerCase(); return k.toLowerCase().includes(q) || cur.includes(q) || def.includes(q); }).map((key) => { const defaultValue = (typeof DEFAULT_TEXTS?.[key] === 'string') ? String(DEFAULT_TEXTS[key]) : ''; const humanKey = String(key || '').replace(/_/g, ' '); const label = (TEXT_LABELS && TEXT_LABELS[key]) ? TEXT_LABELS[key] : humanKey; return (<div key={key} className="studio-field-card"><label className="studio-label"><span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}><span style={{ fontWeight: 900 }}>{label}</span><span className="studio-key">{humanKey}</span></span><RotateCcw size={14} style={{ cursor: 'pointer', opacity: 0.55 }} onClick={() => updateText(key, DEFAULT_TEXTS?.[key] || '')} title="איפוס לברירת מחדל" /></label><input value={String((texts && Object.prototype.hasOwnProperty.call(texts, key) ? texts[key] : undefined) ?? (DEFAULT_TEXTS?.[key] ?? '') )} onChange={e => updateText(key, e.target.value)} className="studio-input" placeholder={(defaultValue && String(defaultValue).trim()) ? `ברירת מחדל: ${defaultValue}` : 'הזן/י טקסט...'} /></div>); })}</div>
            </div>
          </div>
        </div>
      </Modal>
      <Modal isOpen={modals.add} onClose={() => toggleModal('add', false)} title="הוספה חדשה">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <input placeholder="שם / תיאור" className="input-field" onChange={e => setFormData({ ...formData, description: e.target.value })} />
          <input type="number" placeholder="סכום בש״ח" className="input-field" onChange={e => setFormData({ ...formData, amount: e.target.value })} />
          {(modalContext.type === 'income' || modalContext.type === 'expense') && (<><div className="checkbox-wrapper"><input type="checkbox" onChange={e => setFormData({ ...formData, isFixed: e.target.checked })} id="isFixed" style={{ width: 18, height: 18 }} /><label htmlFor="isFixed" style={{ fontSize: 14 }}>האם זו פעולה קבועה?</label></div><input type="number" placeholder="יום בחודש" className="input-field" onChange={e => setFormData({ ...formData, dayOfMonth: e.target.value })} /></>)}
          {modalContext.type === 'standingOrder' && (<><select className="input-field" onChange={e => setFormData({ ...formData, standingOrderType: e.target.value })}><option value="other">הוראת קבע רגילה</option><option value="donation">תרומה / צדקה</option></select><input type="number" placeholder="יום חיוב בחודש" className="input-field" onChange={e => setFormData({ ...formData, dayOfMonth: e.target.value })} /></>)}
          {modalContext.type === 'loan' && (<><input type="number" placeholder="יתרה לסילוק (אם יש) / סכום" className="input-field" onChange={e => setFormData({ ...formData, totalBalance: e.target.value, amount: e.target.value })} /><input type="number" placeholder="סכום מקורי" className="input-field" onChange={e => setFormData({ ...formData, originalAmount: e.target.value })} /><input type="number" step="0.01" placeholder="ריבית שנתית (%) לדוגמה 7.9" className="input-field" onChange={e => setFormData({ ...formData, interestRate: e.target.value })} /><input type="number" placeholder="מספר חודשים" className="input-field" onChange={e => setFormData({ ...formData, totalMonths: e.target.value })} /><div className="grid-2" style={{display:"grid", gridTemplateColumns:"1fr 1fr", gap:12}}><input type="number" placeholder="חודשים שולמו (אופציונלי)" className="input-field" onChange={e => setFormData({ ...formData, monthsPaid: e.target.value })} /><input type="number" placeholder="חודשים נשארו (אופציונלי)" className="input-field" onChange={e => setFormData({ ...formData, monthsRemaining: e.target.value })} /></div><div style={{ padding: 12, border: '1px dashed var(--border-color)', borderRadius: 12, background: '#f8fafc' }}><div style={{ fontSize: 12, color: 'var(--text-sub)', marginBottom: 6 }}>החזר חודשי מחושב אוטומטית</div><div style={{ fontSize: 22, fontWeight: 900 }}>{formatCurrency(Math.round(LoanMath.pmt(Number(formData.interestRate ?? 0), Number(formData.totalMonths ?? 0), Number(formData.totalBalance ?? formData.amount ?? formData.originalAmount ?? 0))))}</div></div><input type="number" placeholder="יום חיוב בחודש" className="input-field" onChange={e => setFormData({ ...formData, dayOfMonth: e.target.value })} /></>)}
          {modalContext.type === 'investment' && (<><select className="input-field" onChange={e => setFormData({ ...formData, category: e.target.value })} defaultValue={modalContext.category || formData.category || 'כללי'}><option value="כללי">כללי</option><option value="שוק ההון">שוק ההון</option><option value="קרן השתלמות">קרן השתלמות</option><option value="קרן פנסיה">קרן פנסיה</option><option value="חיסכון לילדים">חיסכון לילדים</option><option value="ביטוח מנהלים">ביטוח מנהלים</option><option value="מכשיר אחר">מכשיר אחר</option></select><input placeholder="מוסד / בית השקעות (לדוגמה: מיטב / הפניקס / כלל)" className="input-field" onChange={e => setFormData({ ...formData, institution: e.target.value })} /><input type="number" placeholder="עלות / הפקדות עד היום (אופציונלי)" className="input-field" onChange={e => setFormData({ ...formData, originalAmount: e.target.value })} /><input type="number" placeholder="שווי נוכחי (במקום 'סכום')" className="input-field" onChange={e => setFormData({ ...formData, currentValue: e.target.value, amount: e.target.value })} /></>)}
          <Button onClick={handleCreateWrapper}>שמור ועדכן</Button>
        </div>
      </Modal>
      <Modal isOpen={modals.delete} onClose={() => toggleModal('delete', false)} title="מחיקה"><div style={{ textAlign: 'center' }}><p style={{ fontSize: 16, color: 'var(--text-sub)' }}>האם למחוק פריט זה לצמיתות?</p><div style={{ display: 'flex', gap: 10, marginTop: 25 }}><Button variant="ghost" style={{ flex: 1 }} onClick={() => toggleModal('delete', false)}>ביטול</Button><Button variant="danger" style={{ flex: 1 }} onClick={handleDeleteWrapper}>כן, מחק</Button></div></div></Modal>
      <Modal isOpen={modals.import} onClose={() => toggleModal('import', false)} title="ייבוא קבצי בנק"><div className="drop-zone" onClick={() => fileInputRef.current && fileInputRef.current.click()}><Upload size={40} color="#94a3b8" style={{ marginBottom: 10 }} /><div style={{ fontWeight: 500, fontSize: 16 }}>לחץ כאן לבחירת קבצי אקסל/CSV</div><select className="input-field" style={{ marginTop: 20 }} onClick={e => e.stopPropagation()} onChange={e => setSelectedBankName(e.target.value)}><option value="כללי">בחר שם בנק</option><option value="דיסקונט">דיסקונט</option><option value="לאומי">לאומי</option><option value="יהב">יהב</option></select></div><input type="file" multiple ref={fileInputRef} style={{ display: 'none' }} onChange={handleFileUpload} accept=".csv, .xlsx, .xls" /></Modal>
      <Modal isOpen={modals.reset} onClose={() => toggleModal('reset', false)} title="איפוס נתונים"><div style={{ textAlign: 'center' }}><AlertOctagon size={48} color="var(--danger)" style={{ margin: '0 auto 10px' }} /><p style={{ fontSize: 16 }}>פעולה זו תמחק את כל הנתונים בחשבון <strong>{currentUser}</strong> בלבד.</p><Button variant="danger" style={{ width: '100%', marginTop: 25 }} onClick={handleResetWrapper}>אפס חשבון זה</Button></div></Modal>
      <Modal isOpen={modals.balance} onClose={() => toggleModal('balance', false)} title="עדכון יתרה בבנק"><div style={{ fontSize: 14, marginBottom: 10, color: 'var(--text-sub)' }}>עדכון יתרה עבור: <strong>{selectedBankKey === 'discount' ? 'דיסקונט' : selectedBankKey === 'leumi' ? 'לאומי' : selectedBankKey === 'yahav' ? 'יהב' : 'פאגי'}</strong></div><input type="number" value={tempBalance} onChange={e => setTempBalance(e.target.value)} className="input-field" style={{ fontSize: 24, textAlign: 'center', fontWeight: 'bold' }} placeholder="0.00" /><Button style={{ marginTop: 20, width: '100%' }} onClick={() => { updateBankBalance(selectedBankKey, Number(tempBalance)); toggleModal('balance', false); }}>עדכון</Button></Modal>
      <Modal isOpen={modals.banks} onClose={() => toggleModal('banks', false)} title="עריכת שמות בנקים">
        <div style={{ padding: 10 }}>
          <div style={{ fontSize: 13, color: 'var(--text-sub)', marginBottom: 12 }}>
            כאן אפשר לשנות את *שמות התצוגה* של הבנקים. זה לא מוחק נתונים ולא משנה מפתחות פנימיים.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {Object.keys((bankLabels || DEFAULT_BANK_LABELS) || {}).map((key) => (
              <div key={key} style={{ background: 'var(--glass-bg)', border: '1px solid var(--border-color)', borderRadius: 12, padding: 12 }}>
                <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 6 }}>{key}</div>
                <input
                  className="input-field"
                  style={{ margin: 0 }}
                  value={String((bankLabels && bankLabels[key]) ?? DEFAULT_BANK_LABELS[key] ?? '')}
                  onChange={(e) => {
                    const val = e.target.value;
                    setBankLabels((prev) => ({ ...(prev || DEFAULT_BANK_LABELS), [key]: val }));
                  }}
                  placeholder="שם להצגה"
                />
              </div>
            ))}
          </div>
          <Button style={{ marginTop: 16, width: '100%' }} onClick={() => toggleModal('banks', false)}>
            שמור וסגור
          </Button>
        </div>
      </Modal>
      <Modal isOpen={modals.maaserot} onClose={() => toggleModal('maaserot', false)} title="עדכון חוב צדקה"><input type="number" value={tempBalance} onChange={e => setTempBalance(e.target.value)} className="input-field" style={{ fontSize: 24, textAlign: 'center', fontWeight: 'bold' }} placeholder="0.00" /><Button style={{ marginTop: 20, width: '100%' }} onClick={() => { setMaaserotBalance(Number(tempBalance)); toggleModal('maaserot', false); }}>עדכון</Button></Modal>
      <Modal isOpen={modals.credit} onClose={() => toggleModal('credit', false)} title="עדכון נתוני אשראי"><div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}><div><label style={{ fontSize: 14, fontWeight: 'bold' }}>דירוג אשראי נוכחי</label><input type="number" value={creditScore} onChange={e => setCreditScore(Number(e.target.value))} className="input-field" /></div><div><label style={{ fontSize: 14, fontWeight: 'bold' }}>מסגרת אשראי כוללת</label><input type="number" value={creditLimit} onChange={e => setCreditLimit(Number(e.target.value))} className="input-field" /></div><Button onClick={() => toggleModal('credit', false)}>שמור שינויים</Button></div></Modal>
    </>
  );
};

const App = () => {
  const [currentUser, setCurrentUser] = useState('משפחה');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isPrivacyMode, setIsPrivacyMode] = useState(false);
  useEffect(() => {
    try {
      const key = `finoffice_privacy_default_${currentUser || 'default'}`;
      const v = localStorage.getItem(key);
      if (v === 'on') setIsPrivacyMode(true);
      if (v === 'off') setIsPrivacyMode(false);
    } catch {}
  }, [currentUser]);
  const [theme, setTheme] = useState(() => safeLoad('finoffice_theme', 'light'));
  useEffect(() => { try { localStorage.setItem('finoffice_theme', JSON.stringify(theme)); } catch {} }, [theme]);
  const [toasts, setToasts] = useState([]);
  const pushToast = useCallback((message, type = 'info') => { const id = createId(); setToasts(prev => [...prev, { id, message, type }]); window.setTimeout(() => { setToasts(prev => prev.filter(t => t.id !== id)); }, 3200); }, []);
  const [modals, setModals] = useState({ ai: false, textEditor: false, add: false, delete: false, import: false, reset: false, balance: false, banks: false, maaserot: false, credit: false });
  const [modalContext, setModalContext] = useState({});
  const [formData, setFormData] = useState({});
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [textSearch, setTextSearch] = useState('');
  const [activeEditorCategory, setActiveEditorCategory] = useState('general');
  const [selectedBankKey, setSelectedBankName] = useState('discount'); 
  const [tempBalance, setTempBalance] = useState(''); 
  const finance = useFinanceData(currentUser);

  const editorGroups = useMemo(() => {
    const allKeys = Object.keys(finance.texts || {});
    const byPrefix = (prefix) => allKeys.filter(k => k.startsWith(prefix));
    const pick = (keys) => keys.filter(k => allKeys.includes(k));
    return {
      general: { label: 'כללי', icon: LayoutIcon, keys: pick(['app_title','app_subtitle','greeting_morning','greeting_noon','greeting_evening','user_family','user_business']) },
      nav: { label: 'תפריט', icon: List, keys: byPrefix('nav_') },
      pages: { label: 'כותרות מסכים', icon: FileText, keys: byPrefix('page_') },
      dashboard: { label: 'לוח בקרה', icon: LayoutDashboard, keys: allKeys.filter(k => k.startsWith('card_') || k.startsWith('label_') || k.startsWith('title_') || k.startsWith('no_')) },
      tables: { label: 'טבלאות', icon: FileSpreadsheet, keys: byPrefix('table_') },
      buttons: { label: 'כפתורים', icon: Plus, keys: byPrefix('btn_') },
      status: { label: 'סטטוסים', icon: CheckCircle, keys: allKeys.filter(k => k.startsWith('status_') || k.startsWith('msg_')) },
    };
  }, [finance.texts]);

  const toggleModal = (key, isOpen = true, context = {}) => {
    setModals(prev => ({ ...prev, [key]: isOpen }));
    if (isOpen) {
      setModalContext(context);
      setFormData({});
      setTempBalance(''); 
      if (key === 'ai') { setAiAnalysis(null); setTimeout(() => setAiAnalysis(finance.dashboardData.smartInsight), 1500); }
    }
  };

  const handleCreateWrapper = () => {
    const type = modalContext.type || formData.type;
    if (!type) { toggleModal('add', false); return; }
    if (type === 'investment') {
      const payload = { ...modalContext, id: modalContext.id, name: formData.description || formData.name || modalContext.name || modalContext.description || 'השקעה', category: formData.category || modalContext.category || 'כללי', institution: formData.institution || modalContext.institution || '', originalAmount: Number(formData.originalAmount ?? 0) || 0, currentValue: Number(formData.currentValue ?? formData.amount ?? 0) || 0 };
      finance.addTransaction('investment', payload);
    } else if (type === 'income') { finance.addTransaction('income', { ...modalContext, ...formData, source: formData.description || formData.source || modalContext.source, amount: Number(formData.amount || 0) });
    } else if (type === 'expense') { finance.addTransaction('expense', { ...modalContext, ...formData, target: formData.description || formData.target || modalContext.target, amount: Number(formData.amount || 0) });
    } else if (type === 'standingOrder') { finance.addTransaction('standingOrder', { ...modalContext, ...formData, target: formData.description || formData.target || modalContext.target, amount: Number(formData.amount || 0), date: Number(formData.dayOfMonth || formData.date || 1) });
    } else if (type === 'loan') {
      finance.addTransaction('loan', { 
        ...modalContext, 
        ...formData, 
        name: formData.description || formData.name || modalContext.name, 
        originalAmount: Number(formData.originalAmount || 0), 
        interestRate: Number(formData.interestRate || 0), 
        monthsPaid: formData.monthsPaid !== undefined ? Number(formData.monthsPaid || 0) : undefined,
        monthsRemaining: formData.monthsRemaining !== undefined ? Number(formData.monthsRemaining || 0) : undefined,
        totalMonths: Number(formData.totalMonths || 0) || ((Number(formData.monthsPaid || 0) + Number(formData.monthsRemaining || 0)) || 0), 
        totalBalance: Number(formData.totalBalance ?? formData.amount ?? 0) || 0, 
        balance: Number(formData.totalBalance ?? formData.amount ?? 0) || 0, 
        monthlyPayment: Math.round(LoanMath.pmt(Number(formData.interestRate ?? 0), Number(formData.totalMonths ?? ((Number(formData.monthsPaid || 0) + Number(formData.monthsRemaining || 0)) || 0) ?? 0), Number(formData.totalBalance ?? formData.amount ?? formData.originalAmount ?? 0))) || Number(formData.monthlyPayment || 0) || 0, 
        dayOfMonth: Number(formData.dayOfMonth || 1) 
      });
    } else { finance.addTransaction(type, { ...formData, ...modalContext }); }
    pushToast('נשמר בהצלחה ✅', 'success'); toggleModal('add', false);
  };

  const handleDeleteWrapper = () => { if (modalContext.id && modalContext.collection) { finance.deleteItem(modalContext.id, modalContext.collection); } pushToast('נמחק בהצלחה 🗑️', 'success'); toggleModal('delete', false); };
  const handleResetWrapper = () => { finance.resetAll(); pushToast('בוצע איפוס נתונים ✅', 'info'); toggleModal('reset', false); };
  const handleFileUpload = (e) => { processBankFile(e, selectedBankKey, { ...finance, toggleModal }); };

  const viewProps = { ...finance, toggleModal, currentUser, isPrivacyMode, setIsPrivacyMode, aiAnalysis, handledAlerts: finance.dismissedAlerts, handleSmartDismiss: finance.dismissAlert, onBankClick: (bank) => { setSelectedBankName(bank); toggleModal('balance', true); }, setActiveTab };

  const renderView = () => {
     switch(activeTab) {
        case 'dashboard': return <DashboardView greeting={finance.texts.greeting_morning} bankLabels={finance.bankLabels} {...viewProps} />;
        case 'loans': return <LoansView bankLabels={finance.bankLabels} onDeleteRequest={(id) => toggleModal('delete', true, { id, collection: 'loans' })} {...viewProps} />;
        case 'finance': return <FinanceView {...viewProps} />;
        case 'standing': return <StandingOrdersView onDeleteRequest={(id) => toggleModal('delete', true, { id, collection: 'standingOrders' })} {...viewProps} />;
        case 'control': return <LoanControlView {...viewProps} />;
        case 'capital': return <CapitalView {...viewProps} />;
        case 'files': return <FilesView {...viewProps} />;
        case 'settings': return <SettingsView currentUser={currentUser} financeSnapshot={() => ({ schemaVersion: 2, data: { incomes: finance.incomes || [], expenses: finance.expenses || [], standingOrders: finance.standingOrders || [], loans: finance.loans || [], investments: finance.investments || [], bankBalances: finance.bankBalances || {}, maaserotBalance: Number(finance.maaserotBalance || 0) } })} handleExportBackup={() => { try { const backup = { schemaVersion: 2, app: 'FamilyOffice', exportedAt: new Date().toISOString(), currentUser, storageKey: finance.storageKey, data: { incomes: finance.incomes || [], expenses: finance.expenses || [], standingOrders: finance.standingOrders || [], loans: finance.loans || [], investments: finance.investments || [], bankBalances: finance.bankBalances || {}, maaserotBalance: Number(finance.maaserotBalance || 0), filesHistory: finance.filesHistory || [], creditScore: Number(finance.creditScore || 0), creditLimit: Number(finance.creditLimit || 0), dismissedAlerts: finance.dismissedAlerts || [], texts: finance.texts || DEFAULT_TEXTS, }, appLocalStorage: (() => { const snap = {}; try { Object.keys(localStorage).forEach(k => { if (String(k).startsWith('finoffice_')) snap[k] = localStorage.getItem(k); }); } catch {} return snap; })() }; const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backup)); const downloadAnchorNode = document.createElement('a'); downloadAnchorNode.setAttribute("href", dataStr); downloadAnchorNode.setAttribute("download", `finance_backup_${currentUser}_${new Date().toISOString().slice(0,10)}.json`); document.body.appendChild(downloadAnchorNode); downloadAnchorNode.click(); downloadAnchorNode.remove(); alert('הגיבוי ירד למחשב בהצלחה ✅'); } catch (e) { console.error(e); alert('שגיאה ביצירת גיבוי'); } }} {...viewProps} />;
        default: return <div>Not Found</div>;
     }
  };

  return (
    <Layout texts={finance.texts} currentUser={currentUser} setCurrentUser={setCurrentUser} activeTab={activeTab} setActiveTab={setActiveTab} toggleModal={toggleModal} theme={theme} setTheme={setTheme}>
       {renderView()}
       <ToastHost toasts={toasts} />
       <GlobalModals modals={modals} toggleModal={toggleModal} modalContext={modalContext} formData={formData} setFormData={setFormData} handleCreateWrapper={handleCreateWrapper} handleDeleteWrapper={handleDeleteWrapper} handleResetWrapper={handleResetWrapper} fileInputRef={finance.fileInputRef} handleFileUpload={handleFileUpload} setSelectedBankName={setSelectedBankName} tempBalance={tempBalance} setTempBalance={setTempBalance} updateBankBalance={finance.updateBankBalance} selectedBankKey={selectedBankKey} bankLabels={finance.bankLabels} setBankLabels={finance.setBankLabels} setMaaserotBalance={finance.setMaaserotBalance} creditScore={finance.creditScore} setCreditScore={finance.setCreditScore} creditLimit={finance.creditLimit} setCreditLimit={finance.setCreditLimit} aiAnalysis={aiAnalysis} texts={finance.texts} textSearch={textSearch} setTextSearch={setTextSearch} activeEditorCategory={activeEditorCategory} setActiveEditorCategory={setActiveEditorCategory} editorGroups={editorGroups} updateText={finance.updateText} currentUser={currentUser} />
    </Layout>
  );
}

export default App;