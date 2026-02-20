import React, { useState, useEffect, useReducer, useMemo, useRef, useCallback, useId } from 'react';
import { 
  LayoutDashboard, Wallet, CreditCard, Activity, Plus, Trash2, Edit2, 
  Bell, Upload, TrendingUp, RefreshCw, Briefcase, FileSpreadsheet, Heart, 
  ShieldCheck, AlertOctagon, ChevronDown, ChevronUp,
  Download, FileJson, Settings, Calendar, FileText, Percent, Hourglass,
  CheckCircle, Search, Type, List, Layout as LayoutIcon, 
  ArrowUpRight, ArrowDownLeft, RotateCcw, X, Brain, Sparkles, Sun, Moon, Eye, EyeOff, Clock, Lightbulb, Mail,
  PieChart, BarChart2
} from 'lucide-react';
import { LoanMath } from './finance/loanMath';
import { createId, formatCurrency } from './utils';
import { processBankFile } from './excelLogic';
import './App.css';
import './styles/actions.css';
import './styles/typography.css';
import './styles/layout.css';

/* ============================================================================
   2. UTILS & THEME
   ============================================================================ */

const safeLoad = (key, fallback) => {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch { return fallback; }
};

const formatDateTime = (d) => { 
    try { 
        if (!d) return '';
        const date = new Date(d); 
        if (isNaN(date.getTime())) return '';
        return `${String(date.getDate()).padStart(2,'0')}/${String(date.getMonth()+1).padStart(2,'0')} ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`; 
    } catch { return ''; } 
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
    .studio-reset-icon-btn { background: transparent; border: 0; padding: 0; margin: 0; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
`}</style>
);

const Card = ({ title, subtitle, icon: Icon, action, children, className = '', style }) => (
  <div className={`card ${className}`} style={style}>
    {(title || Icon) && (
      <div className="card-header">
        <div className="card-title-group">
          {Icon && <div className="icon-box"><Icon size={20} className="text-primary" /></div>}
          <div>
            {title && <h3 className="card-title">{title}</h3>}
            {subtitle && <div className="card-subtitle">{subtitle}</div>}
          </div>
        </div>
        {action && <div>{action}</div>}
      </div>
    )}
    <div className="card-body">{children}</div>
  </div>
);

const Button = ({ children, variant = 'primary', icon: Icon, onClick, className = '', style, ariaLabel, title, ...rest }) => {
  const btnClass = `btn btn-${variant} ${className}`;
  const hasTextChild = typeof children === 'string' || typeof children === 'number';
  const computedAriaLabel = ariaLabel || title || (!hasTextChild && Icon ? 'כפתור פעולה' : undefined);
  return (
    <button type="button" className={btnClass} onClick={onClick} style={style} aria-label={computedAriaLabel} title={title || computedAriaLabel} {...rest}>
      {Icon && <Icon size={16} />}
      {children}
    </button>
  );
};

const Modal = ({ isOpen, onClose, title, children, className = '' }) => {
  const titleId = useId();
  const modalRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const modalEl = modalRef.current;
    if (!modalEl) return undefined;
    const previousActiveElement = document.activeElement;
    const focusableSelector = [
      'button:not([disabled])',
      '[href]',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])'
    ].join(',');

    const getFocusable = () => (
      Array.from(modalEl.querySelectorAll(focusableSelector))
        .filter((el) => {
          if (!(el instanceof HTMLElement)) return false;
          if (el.getAttribute('aria-hidden') === 'true') return false;
          return el.offsetParent !== null;
        })
    );

    const focusables = getFocusable();
    const initialTarget = focusables[0] || modalEl;
    if (initialTarget instanceof HTMLElement) initialTarget.focus();

    const onTrapTab = (e) => {
      if (e.key !== 'Tab') return;
      const currentFocusable = getFocusable();
      if (currentFocusable.length === 0) {
        e.preventDefault();
        modalEl.focus();
        return;
      }
      const first = currentFocusable[0];
      const last = currentFocusable[currentFocusable.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };

    modalEl.addEventListener('keydown', onTrapTab);
    return () => {
      modalEl.removeEventListener('keydown', onTrapTab);
      if (previousActiveElement instanceof HTMLElement) previousActiveElement.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className={`modal-content ${className}`} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined} tabIndex={-1} ref={modalRef}>
        {(title || className.includes('large')) && (
            <div className={`modal-head ${title ? 'has-title' : ''}`}>
            {title && <h2 className="modal-title" id={titleId}>{title}</h2>}
            {title && <button type="button" onClick={onClose} aria-label="סגירת חלון" className="modal-close-btn"><X size={24} color="#94a3b8" /></button>}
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
        <div className="topdays-empty">אין נתונים להצגה</div>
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
          // eslint-disable-next-line react-hooks/set-state-in-effect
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
  }, [type, balanceManual, editData.originalAmount, editData.interestRate, editData.monthsPaid, editData.monthsRemaining, editData.totalMonths, editData.monthlyPayment, editData.totalBalance, editData.balance]);



  const getDateValue = () => type === 'loan' ? editData.dayOfMonth : editData.date;
  const getAmountValue = () => {
      if(type === 'loan') return editData.monthlyPayment;
      if(type === 'investment') return editData.currentValue;
      return editData.amount;
  }

  if (type === 'loan') {
      return (
        <div className="edit-row-grid edit-row-shell">
            <div><label className="label-mini">שם</label><input autoFocus value={editData.name || ''} onChange={(e) => setEditData({ ...editData, name: e.target.value })} className="input-compact" /></div>
            <div><label className="label-mini">בנק</label><select value={editData.bank || 'discount'} onChange={(e) => setEditData({ ...editData, bank: e.target.value })} className="input-compact"><option value="discount">דיסקונט</option><option value="leumi">לאומי</option><option value="yahav">יהב</option><option value="pagi">פאגי</option><option value="other">אחר</option></select></div>
            <div><label className="label-mini">סכום מקורי</label><input type="number" value={editData.originalAmount || ''} onChange={(e) => setEditData({ ...editData, originalAmount: Number(e.target.value) })} className="input-compact" /></div>
            <div><label className="label-mini">ריבית %</label><input type="number" step="0.1" value={editData.interestRate || ''} onChange={(e) => setEditData({ ...editData, interestRate: Number(e.target.value) })} className="input-compact" /></div>
            <div><label className="label-mini">חודשים שולמו</label><input type="number" value={editData.monthsPaid ?? ''} onChange={(e) => { const v = Number(e.target.value); setEditData(prev => ({ ...prev, monthsPaid: v, totalMonths: (Number(prev.monthsRemaining)||0) + v })); }} className="input-compact" /></div>
            <div><label className="label-mini">חודשים נשארו</label><input type="number" value={editData.monthsRemaining ?? ''} onChange={(e) => { const v = Number(e.target.value); setEditData(prev => ({ ...prev, monthsRemaining: v, totalMonths: (Number(prev.monthsPaid)||0) + v })); }} className="input-compact" /></div>
            <div><label className="label-mini">תאריך לקיחת ההלוואה</label><input type="date" value={String(editData.startDate || '').slice(0,10)} onChange={(e) => { const v = String(e.target.value||'').slice(0,10); setEditData(prev => ({ ...prev, startDate: v })); setBalanceManual(false); }} className="input-compact" /></div>

            <div><label className="label-mini">יתרה לסילוק</label><input type="number" value={editData.balance ?? editData.totalBalance ?? ''} onChange={(e) => { const raw = e.target.value; if (raw === '' || raw === null) { setBalanceManual(false); setEditData(prev => ({ ...prev, totalBalance: '', balance: '' })); return; } const v = Number(raw); setBalanceManual(true); setEditData({ ...editData, totalBalance: v, balance: v }); }} className="input-compact input-compact-bold" /></div>
            <div><label className="label-mini">החזר (מחושב)</label><input type="number" value={editData.monthlyPayment || 0} onChange={(e) => { const val = Number(e.target.value); setEditData(prev => ({ ...prev, monthlyPayment: val })); }} className="input-compact input-compact-bold input-compact-primary" /></div>
            <div><label className="label-mini">יום חיוב</label><input type="number" min="1" max="31" value={editData.dayOfMonth || ''} onChange={(e) => setEditData({ ...editData, dayOfMonth: Number(e.target.value) })} className="input-compact input-compact-center" /></div>
            <div className="edit-row-actions"><Button variant="success" className="btn-icon" onClick={() => onSave(editData)} icon={CheckCircle} /><Button variant="ghost" className="btn-icon" onClick={onCancel} icon={X} /></div>
        </div>
      );
  }

  return (
    <div className="edit-row-inline-shell">
      <div className="edit-row-inline-main">
        <label className="label-mini">שם / תיאור</label>
        <input autoFocus value={editData.name || editData.source || editData.target || editData.description || ''} onChange={(e) => { const val = e.target.value; if(editData.name !== undefined) setEditData({ ...editData, name: val }); else if(editData.source !== undefined) setEditData({ ...editData, source: val }); else if(editData.target !== undefined) setEditData({ ...editData, target: val }); }} className="input-compact input-compact-md" />
      </div>
      {type === 'investment' && (
        <div className="edit-row-inline-col"><label className="label-mini">עלות מקורית</label><input type="number" value={editData.originalAmount || 0} onChange={(e) => setEditData({ ...editData, originalAmount: Number(e.target.value) })} className="input-compact" /></div>
      )}
      {type !== 'investment' && (
        <div className="edit-row-inline-day"><label className="label-mini">יום בחודש</label><input type="number" min="1" max="31" value={getDateValue() || ''} onChange={(e) => { const val = Number(e.target.value); if(type === 'loan') setEditData({ ...editData, dayOfMonth: val }); else setEditData({ ...editData, date: val }); }} className="input-compact input-compact-center" /></div>
      )}
      <div className="edit-row-inline-amount"><label className="label-mini">{type === 'investment' ? 'שווי נוכחי' : 'סכום'}</label><input type="number" value={getAmountValue() || 0} onChange={(e) => { const val = Number(e.target.value); if(type === 'investment') setEditData({ ...editData, currentValue: val }); else setEditData({ ...editData, amount: val }); }} className="input-compact input-compact-bold" /></div>
      <div className="edit-row-actions edit-row-actions-inline"><Button variant="success" className="btn-icon" onClick={() => onSave(editData)} icon={CheckCircle} /><Button variant="ghost" className="btn-icon" onClick={onCancel} icon={X} /></div>
    </div>
  );
};

/* ============================================================================
   3. DATA LOGIC & REDUCER
   ============================================================================ */

const DEFAULT_TEXTS = {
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


const TEXT_LABELS = {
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

  const defaultLoans = [];

  const defaultIncomes = [];

  const defaultExpenses = [];

  const defaultStandingOrders = [];

  const defaultInvestments = [];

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
        const median = (arr) => {
          const vals = (Array.isArray(arr) ? arr : []).map(v => Number(v) || 0).filter(v => v > 0).sort((a, b) => a - b);
          if (!vals.length) return 0;
          const mid = Math.floor(vals.length / 2);
          return vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
        };
        const daysBetween = (a, b) => {
          const d1 = new Date(a); const d2 = new Date(b);
          if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return 9999;
          d1.setHours(0, 0, 0, 0); d2.setHours(0, 0, 0, 0);
          return Math.abs(Math.round((d1 - d2) / (1000 * 60 * 60 * 24)));
        };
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

        const norm = (v) => String(v || '').trim().toLowerCase();
        const isLoanLikeExpense = (e) => {
          const text = `${norm(e?.category)} ${norm(e?.target)} ${norm(e?.note)} ${norm(e?.name)}`;
          return text.includes('הלווא') || text.includes('משכנת') || text.includes('מימון') || text.includes('ליסינג');
        };
        const loanLikeExpensesTotal = safeExpenses
          .filter(isLoanLikeExpense)
          .reduce((acc, c) => acc + (Number(c?.amount) || 0), 0);
        const loanExpenseOverlap = Math.min(totalLoansMonthly, loanLikeExpensesTotal);
        const loansMonthlyNet = Math.max(0, totalLoansMonthly - loanExpenseOverlap);
        const loanSyncRatio = totalLoansMonthly > 0 ? Math.max(0, Math.min(1, loansMonthlyNet / totalLoansMonthly)) : 0;
        
        const pendingInc = safeIncomes.filter(i => !i.received).reduce((a,c) => a + (Number(c?.amount) || 0), 0);
        const pendingExp = safeExpenses.filter(e => !e.paid).reduce((a,c) => a + (Number(c?.amount) || 0), 0);
        const pendingLoans = safeLoans.filter(l => l.status !== 'paid').reduce((a,c) => a + (Number(c?.monthlyPayment) || 0), 0);
        const pendingLoanLikeExpenses = safeExpenses
          .filter(e => !e?.paid && isLoanLikeExpense(e))
          .reduce((a,c) => a + (Number(c?.amount) || 0), 0);
        const pendingLoanOverlap = Math.min(pendingLoans, pendingLoanLikeExpenses);
        const pendingLoansNet = Math.max(0, pendingLoans - pendingLoanOverlap);
        
        const freeCash = totalBankBalance + pendingInc - pendingExp - pendingLoansNet - totalStandingOrders;
        const monthlyCommitments = totalStandingOrders + loansMonthlyNet;
        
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
            { label: 'הלוואות', value: loansMonthlyNet, color: '#ef4444' },
            { label: 'הו"ק', value: totalStandingOrders, color: '#8b5cf6' },
            { label: 'אשראי', value: creditUsage, color: '#f59e0b' },
            { label: 'אחר', value: Math.max(0, totalExpenses - creditUsage), color: '#3b82f6' }
        ];
        const totalForPie = statsPie.reduce((a,b) => a + b.value, 0) || 1;

        // 30/60/90-day cashflow forecast (based on recurring + future dated items)
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        const end90 = new Date(now);
        end90.setDate(end90.getDate() + 90);
        const dailyDelta = new Map();
        let inflows90 = 0;
        let outflows90 = 0;

        const addDelta = (dateObj, amount) => {
          if (!(dateObj instanceof Date) || isNaN(dateObj.getTime())) return;
          if (dateObj < now || dateObj > end90) return;
          const amt = Number(amount) || 0;
          if (!amt) return;
          const key = dateObj.toISOString().slice(0, 10);
          dailyDelta.set(key, (dailyDelta.get(key) || 0) + amt);
          if (amt > 0) inflows90 += amt;
          if (amt < 0) outflows90 += Math.abs(amt);
        };

        const parseIsoDate = (value) => {
          if (!value) return null;
          const d = new Date(value);
          if (isNaN(d.getTime())) return null;
          d.setHours(0, 0, 0, 0);
          return d;
        };

        const monthDatesForDay = (day) => {
          const d = Math.max(1, Math.min(31, Number(day) || 1));
          const out = [];
          for (let mo = 0; mo <= 4; mo++) {
            const base = new Date(now.getFullYear(), now.getMonth() + mo, 1);
            const y = base.getFullYear();
            const m = base.getMonth();
            const monthDays = new Date(y, m + 1, 0).getDate();
            const dd = Math.min(d, monthDays);
            const dateObj = new Date(y, m, dd);
            dateObj.setHours(0, 0, 0, 0);
            out.push(dateObj);
          }
          return out;
        };

        const recurringIncome = safeIncomes.filter(i => (Number(i?.amount) || 0) > 0 && (i?.isFixed || i?.received === false));
        const recurringExpense = safeExpenses.filter(e => (Number(e?.amount) || 0) > 0 && (e?.isFixed || e?.paid === false));

        recurringIncome.forEach(i => {
          const day = Number(i?.dayOfMonth ?? i?.date ?? 1) || 1;
          monthDatesForDay(day).forEach(dt => addDelta(dt, Number(i?.amount) || 0));
        });

        recurringExpense.forEach(e => {
          const day = Number(e?.dayOfMonth ?? e?.date ?? 1) || 1;
          monthDatesForDay(day).forEach(dt => addDelta(dt, -(Number(e?.amount) || 0)));
        });

        safeStanding.forEach(s => {
          const day = Number(s?.dayOfMonth ?? s?.date ?? 1) || 1;
          monthDatesForDay(day).forEach(dt => addDelta(dt, -(Number(s?.amount) || 0)));
        });

        safeLoans.forEach(l => {
          const day = Number(l?.dayOfMonth ?? 10) || 10;
          const syncedLoanPayment = (Number(l?.monthlyPayment) || 0) * loanSyncRatio;
          monthDatesForDay(day).forEach(dt => addDelta(dt, -syncedLoanPayment));
        });

        // Future one-off movements with explicit date (not already marked as settled)
        safeIncomes.forEach(i => {
          if (i?.isFixed || i?.received === true) return;
          const dt = parseIsoDate(i?.transactionDate);
          if (dt) addDelta(dt, Number(i?.amount) || 0);
        });
        safeExpenses.forEach(e => {
          if (e?.isFixed || e?.paid === true) return;
          const dt = parseIsoDate(e?.transactionDate);
          if (dt) addDelta(dt, -(Number(e?.amount) || 0));
        });

        let running = Number(totalBankBalance) || 0;
        let balance30 = running;
        let balance60 = running;
        let balance90 = running;
        for (let d = 1; d <= 90; d++) {
          const dt = new Date(now);
          dt.setDate(dt.getDate() + d);
          const key = dt.toISOString().slice(0, 10);
          running += Number(dailyDelta.get(key) || 0);
          if (d === 30) balance30 = running;
          if (d === 60) balance60 = running;
          if (d === 90) balance90 = running;
        }

        const forecast = {
          startBalance: totalBankBalance,
          d30: balance30,
          d60: balance60,
          d90: balance90,
          inflows90,
          outflows90,
          net90: balance90 - totalBankBalance
        };

        // Automatic anomalies: high spends, likely duplicates, and overdue obligations
        const anomalies = [];
        const expenseAmounts = safeExpenses.map(e => Number(e?.amount) || 0).filter(v => v > 0);
        const medExpense = median(expenseAmounts);
        const highSpendThreshold = Math.max(400, medExpense * 2.5);
        safeExpenses.forEach(e => {
          const amt = Number(e?.amount) || 0;
          const name = String(e?.target || 'עסקה');
          if (amt >= highSpendThreshold && (!e?.isFixed)) {
            anomalies.push({ type: 'high_spend', severity: 'urgent', text: `עסקה חריגה בגובה ${formatCurrency(amt)} אצל "${name}"`, impact: amt });
          }
        });

        const byKey = new Map();
        safeExpenses.forEach(e => {
          const amt = Math.round(Number(e?.amount) || 0);
          if (amt <= 0) return;
          const targetKey = String(e?.target || '').trim().toLowerCase();
          if (!targetKey) return;
          const dateKey = String(e?.transactionDate || '');
          const key = `${targetKey}|${amt}`;
          const list = byKey.get(key) || [];
          list.push({ ...e, __date: dateKey || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(Number(e?.date || 1)).padStart(2, '0')}` });
          byKey.set(key, list);
        });
        byKey.forEach((list) => {
          if (list.length < 2) return;
          const sorted = list.slice().sort((a, b) => String(a.__date).localeCompare(String(b.__date)));
          for (let i = 1; i < sorted.length; i++) {
            const prev = sorted[i - 1];
            const cur = sorted[i];
            if (daysBetween(prev.__date, cur.__date) <= 2) {
              anomalies.push({
                type: 'duplicate',
                severity: 'info',
                text: `כפילות אפשרית: "${cur.target}" בסכום ${formatCurrency(cur.amount)} פעמיים בהפרש קצר`,
                impact: Number(cur.amount) || 0
              });
              break;
            }
          }
        });

        let insights = [];
        const disposableIncome = totalIncome - (monthlyCommitments + totalExpenses);
        const savingsRate = totalIncome > 0 ? (disposableIncome / totalIncome) * 100 : 0;
        if (disposableIncome < 0) insights.push(`⚠️ התראה דחופה: תזרים שלילי של ${formatCurrency(Math.abs(disposableIncome))}.`);
        else if (savingsRate < 10) insights.push(`📉 יחס חיסכון נמוך (${Math.round(savingsRate)}%).`);
        else if (savingsRate > 25) insights.push(`⭐ שיעור חיסכון מצוין (${Math.round(savingsRate)}%).`);
        
        const debtToIncomeRatio = totalIncome > 0 ? (totalLoansMonthly / totalIncome) * 100 : 0;
        if (debtToIncomeRatio > 35) insights.push(`🚨 עומס מלוות כבד: ${Math.round(debtToIncomeRatio)}% מההכנסה.`);
        if ((Number(forecast.d30) || 0) < 0) insights.push(`⏳ תחזית 30 יום: יתרה שלילית צפויה (${formatCurrency(forecast.d30)}).`);
        if ((Number(forecast.net90) || 0) > 0) insights.push(`📈 תחזית 90 יום: שיפור צפוי של ${formatCurrency(forecast.net90)}.`);
        
        if (insights.length === 0) insights.push("🏆 המצב הפיננסי נראה יציב.");
        if (loanExpenseOverlap > 0) {
          insights.push(`🔁 סנכרון כפילות פעיל: נוטרל חישוב כפול של ${formatCurrency(loanExpenseOverlap)} בין הוצאות להלוואות.`);
        }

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
                anomalies.push({ type: 'loan_overdue', severity: 'critical', text: `פיגור בהלוואה: ${l.name}`, impact: Number(l?.monthlyPayment) || 0 });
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

        // What-if scenarios (quick simulation)
        const variableMonthlyExpense = safeExpenses.filter(e => !e?.isFixed).reduce((acc, e) => acc + (Number(e?.amount) || 0), 0);
        const whatIf = [
          {
            key: 'cut_variable_10',
            title: 'קיצוץ 10% בהוצאות משתנות',
            delta90: Math.round(variableMonthlyExpense * 0.10 * 3),
            note: 'השפעה משוערת ל-90 יום'
          },
          {
            key: 'raise_income_5',
            title: 'הגדלת הכנסה ב-5%',
            delta90: Math.round((totalIncome * 0.05) * 3),
            note: 'השפעה משוערת ל-90 יום'
          },
          {
            key: 'pause_small_subs',
            title: 'עצירת חיובים קטנים חוזרים',
            delta90: Math.round(Math.min(1200, variableMonthlyExpense * 0.2)),
            note: 'הערכה שמרנית ל-90 יום'
          }
        ].map(s => ({ ...s, projected90: Number(forecast.d90 || 0) + Number(s.delta90 || 0) }));

        // Weekly action plan (top 3 with estimated impact)
        const weeklyPlanRaw = [];
        if ((Number(forecast.d30) || 0) < 0) {
          weeklyPlanRaw.push({
            title: 'לסגור פער תזרים של 30 יום',
            impact: Math.abs(Math.round(Number(forecast.d30) || 0)),
            reason: 'תחזית 30 יום שלילית'
          });
        }
        if (creditUtilization > 75) {
          const targetPay = Math.round(((creditUtilization - 70) / 100) * (Number(state.creditLimit) || 0));
          weeklyPlanRaw.push({
            title: 'להקטין ניצול מסגרת אשראי',
            impact: Math.max(0, targetPay),
            reason: `ניצול מסגרת גבוה (${Math.round(creditUtilization)}%)`
          });
        }
        const dupImpact = anomalies.filter(a => a.type === 'duplicate').reduce((acc, a) => acc + (Number(a.impact) || 0), 0);
        if (dupImpact > 0) {
          weeklyPlanRaw.push({
            title: 'לאמת חיובים כפולים אפשריים',
            impact: Math.round(dupImpact),
            reason: 'זוהו כפילויות אפשריות בעו"ש/אשראי'
          });
        }
        if (variableMonthlyExpense > 0) {
          weeklyPlanRaw.push({
            title: 'קיצוץ מהיר של 5% בהוצאות משתנות',
            impact: Math.round(variableMonthlyExpense * 0.05),
            reason: 'מייצר מרווח נשימה מיידי'
          });
        }
        const weeklyPlan = weeklyPlanRaw
          .sort((a, b) => Number(b.impact || 0) - Number(a.impact || 0))
          .slice(0, 3);
        
        return { income: totalIncome, expense: totalExpenses + totalStandingOrders, loansTotal: totalLoansTotal, loansMonthly: totalLoansMonthly, loansMonthlyNet, loanExpenseOverlap, pendingLoansNet, investments: totalInvestments, freeCash, alerts, creditUsage, creditUtilization, totalBankBalance, monthlyCommitments, smartInsight: insights, healthScore, statsPie, totalForPie, forecast, anomalies: anomalies.slice(0, 12), whatIf, weeklyPlan, variableMonthlyExpense };
    } catch (e) {
        console.error("Dashboard calculation error", e);
        return { income: 0, expense: 0, loansTotal: 0, loansMonthly: 0, loansMonthlyNet: 0, loanExpenseOverlap: 0, pendingLoansNet: 0, investments: 0, freeCash: 0, alerts: [], creditUsage: 0, creditUtilization: 0, totalBankBalance: 0, monthlyCommitments: 0, smartInsight: [], healthScore: 0, statsPie: [], totalForPie: 1, forecast: { startBalance: 0, d30: 0, d60: 0, d90: 0, inflows90: 0, outflows90: 0, net90: 0 }, anomalies: [], whatIf: [], weeklyPlan: [], variableMonthlyExpense: 0 };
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
  const [whatIfInput, setWhatIfInput] = useState({ cutPct: 10, incomePct: 5, deferAmount: 500 });
  const advancedUserKey = currentUser || 'default';
  const [advancedPrefs, setAdvancedPrefs] = useState(() => {
    try {
      const raw = window.localStorage.getItem('dashboard_advanced_prefs');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });
  const showAdvanced = !!advancedPrefs[advancedUserKey];

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem('dashboard_advanced_prefs', JSON.stringify(advancedPrefs));
    } catch {
      // ignore storage failures
    }
  }, [advancedPrefs]);

  const toggleAdvanced = useCallback(() => {
    setAdvancedPrefs((prev) => ({ ...prev, [advancedUserKey]: !prev[advancedUserKey] }));
  }, [advancedUserKey]);

  const interactiveWhatIf = useMemo(() => {
    const data = dashboardData || {};
    const base90 = Number(data?.forecast?.d90 || 0);
    const variableExpense = Number(data?.variableMonthlyExpense || 0);
    const income = Number(data?.income || 0);
    const cutPct = Math.max(0, Math.min(30, Number(whatIfInput.cutPct) || 0));
    const incomePct = Math.max(0, Math.min(20, Number(whatIfInput.incomePct) || 0));
    const deferAmount = Math.max(0, Math.min(5000, Number(whatIfInput.deferAmount) || 0));

    const cutDelta90 = Math.round(variableExpense * (cutPct / 100) * 3);
    const incomeDelta90 = Math.round(income * (incomePct / 100) * 3);
    const deferDelta90 = Math.round(deferAmount * 3);
    const totalDelta90 = cutDelta90 + incomeDelta90 + deferDelta90;
    const projected90 = base90 + totalDelta90;

    return { base90, cutPct, incomePct, deferAmount, cutDelta90, incomeDelta90, deferDelta90, totalDelta90, projected90 };
  }, [dashboardData, whatIfInput]);

  const toneByAmount = useCallback((value) => {
    const n = Number(value) || 0;
    if (n > 0) return 'hero-metric-state-positive';
    if (n < 0) return 'hero-metric-state-negative';
    return 'hero-metric-state-neutral';
  }, []);

  return (
    <div className="dashboard-container">
      <div className="mb-8 animate-in dash-hero dash-hero-card">
        <div className="dash-hero-overlay" aria-hidden="true"></div>
        <div>
          <div className="dash-hero-pill-wrap"><span className="dash-hero-pill">{texts.nav_dashboard}</span></div>
          <div className="dash-hero-title-row"><h1 className="text-4xl font-extrabold dash-hero-greeting">{greeting}, {currentUser}</h1>{isDay ? <Sun size={32} color="#fbbf24" /> : <Moon size={32} color="#818cf8" />}</div>
          <p className="dash-hero-note">המשרד המשפחתי שלך מעודכן ומסונכרן.</p>
        </div>
        <div className="dash-hero-meta">
            <div className="dash-hero-meta-row">
                <div className="dash-hero-meta-item"><Calendar size={16}/> {currentTime.toLocaleDateString('he-IL')}</div>
                <div className="dash-hero-meta-item"><Clock size={16}/> {currentTime.toLocaleTimeString('he-IL', {hour: '2-digit', minute:'2-digit'})}</div>
            </div>
            <Button variant="ghost" className="dash-privacy-btn" ariaLabel={isPrivacyMode ? "ביטול מצב מוסתר" : "הפעלת מצב מוסתר"} aria-pressed={isPrivacyMode} onClick={() => setIsPrivacyMode(!isPrivacyMode)}>{isPrivacyMode ? <EyeOff size={18} /> : <Eye size={18} />}<span className="dash-privacy-label">{isPrivacyMode ? 'מצב מוסתר' : 'תצוגה רגילה'}</span></Button>
        </div>
      </div>

      <div className="bento-grid">
        <div className="premium-card hero-wallet span-2 animate-in">
          <div className="hero-bg-graph"></div>
          <div className="hero-wallet-head">
            <div>
              <div className="hero-wallet-title">{texts.card_balance_title}</div>
               <div className="hero-wallet-edit"><Button variant="ghost" className="bank-edit-link" onClick={() => toggleModal('banks', true)}><Type size={14}/> עריכת שמות בנקים</Button></div>
              <div className="hero-wallet-balance">{displayMoney(safeData.totalBankBalance)}</div>
              <div className="hero-wallet-trend-row"><span className="hero-wallet-trend">+12.5% החודש</span></div>
            </div>
            <div className="hero-wallet-icon-box"><Wallet size={28} color="white" /></div>
          </div>
          <div className="hero-wallet-chips">
            {Object.keys(safeBalances).map(key => (
              <button type="button" key={key} onClick={() => onBankClick && onBankClick(key)} title="לחץ לעריכת יתרה" className="bank-balance-chip" aria-label={`עריכת יתרה ${bankNames[key] || key}`}>
                <div className="bank-chip-name">{bankNames[key]}</div>
                <div className="bank-chip-amount">{displayMoney(safeBalances[key].amount)}</div>
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          className="premium-card smart-bubble smart-bubble-ai span-2 animate-in delay-1 smart-bubble-clickable"
          onClick={() => toggleModal('ai')}
          aria-label={`פתיחת ניתוח פיננסי חכם. קיימות ${safeData.smartInsight?.length || 0} תובנות נוספות`}
        >
          <div className="ai-orb" aria-hidden="true"><div className="ai-orb-glow"></div><Brain size={30} className={`ai-brain ${!aiAnalysis ? "pulse-icon" : ""}`} /><Sparkles size={18} className="ai-sparkles" /><div className="ai-orb-badge"></div></div>
          <div>
            <div className="smart-ai-title">ניתוח פיננסי חכם</div>
            <div className="smart-ai-sub">{(safeData.smartInsight && safeData.smartInsight.length > 0) ? safeData.smartInsight[0] : "המערכת סורקת את התזרים שלך..."}</div>
            <div className="smart-ai-link">לחץ לקבלת {safeData.smartInsight?.length || 0} תובנות נוספות <ArrowUpRight size={14} /></div>
            <div className="smart-ai-chips">
              {(() => {
                const income = Number(safeData.income) || 0;
                const loansMonthly = Number(safeData.loansMonthly) || 0;
                const loansMonthlyNet = Number(safeData.loansMonthlyNet ?? loansMonthly) || 0;
                const expensePlusStanding = Number(safeData.expense) || 0;
                const disposable = income - (expensePlusStanding + loansMonthlyNet);
                const dti = income > 0 ? (loansMonthly / income) * 100 : 0;
                const util = Number(safeData.creditUtilization) || 0;
                const free = Number(safeData.freeCash) || 0;
                const chips = [
                  { label: `תזרים פנוי`, value: `${formatCurrency(disposable)}` },
                  { label: `עומס הלוואות`, value: `${Math.round(dti)}%` },
                  { label: `ניצול מסגרת`, value: `${Math.round(util)}%` },
                  { label: `מזומן פנוי`, value: `${formatCurrency(free)}` },
                ];
                return chips.map((c, idx) => (
                  <span key={c.label} className={`smart-ai-chip smart-ai-chip-${idx + 1}`}>
                    <span className="smart-ai-chip-label">{c.label}:</span>
                    <span>{c.value}</span>
                  </span>
                ));
              })()}
            </div>
          </div>
        </button>

        <div className="span-4 animate-in delay-2">
          <h3 className="quick-actions-title">פעולות מהירות</h3>
          <div className="quick-actions-row">
            <button type="button" className="action-card action-card-btn action-loans" onClick={() => setActiveTab && setActiveTab('loans')} title="פתח הלוואות" aria-label="מעבר למסך הלוואות"><div className="action-icon action-icon-loans"><Activity /></div><span className="action-label">סה״כ הלוואות</span><span className="action-sub">{displayMoney(safeData.loansTotal || 0)}</span><span className="action-sub muted">החזר חודשי: {displayMoney(safeData.loansMonthly || 0)}</span></button>
            <button type="button" className="action-card action-card-btn action-standing" onClick={() => setActiveTab && setActiveTab('standing')} title="פתח הוראות קבע" aria-label="מעבר למסך הוראות קבע"><div className="action-icon action-icon-standing"><RefreshCw /></div><span className="action-label">סה״כ הו״ק</span><span className="action-sub">{displayMoney(totalStandingOrders || 0)}</span><span className="action-sub muted">חיוב: {standingChargeDaysLabel}</span></button>
            <button type="button" className="action-card action-card-btn action-capital" onClick={() => setActiveTab && setActiveTab('capital')} title="פתח שוק ההון" aria-label="מעבר למסך שוק ההון"><div className="action-icon action-icon-capital"><TrendingUp /></div><span className="action-label">סה״כ השקעות</span><span className="action-sub">{displayMoney(safeData.investments || 0)}</span><span className="action-sub muted">כל התיק</span></button>
            <button type="button" className="action-card action-card-btn action-maaserot" onClick={() => toggleModal('maaserot')} title="עריכת חוב צדקה" aria-label="עדכון חוב צדקה"><div className="action-icon action-icon-maaserot"><Heart /></div><span className="action-label">צדקה</span><span className="action-sub">{displayMoney(maaserotBalance || 0)}</span><span className="action-sub muted">לחץ לעריכה</span></button>
          </div>
        </div>

        <div className="premium-card span-4 animate-in delay-2">
          <div className="finance-header-row">
            <h3 className="finance-header-title">תחזית תזרים 30/60/90</h3>
            <span className="settings-note">מבוסס הכנסות/הוצאות, הו״ק והלוואות עתידיות</span>
          </div>
          <div className="hero-grid hero-grid-3">
            <div className="hero-metric hero-metric-premium">
              <div className="hero-kpi-label">יתרה חזויה בעוד 30 יום</div>
              <div className="hero-kpi-value">{displayMoney(safeData?.forecast?.d30 || 0)}</div>
            </div>
            <div className="hero-metric hero-metric-glass">
              <div className="hero-kpi-label">יתרה חזויה בעוד 60 יום</div>
              <div className="hero-kpi-value">{displayMoney(safeData?.forecast?.d60 || 0)}</div>
            </div>
            <div className={`hero-metric ${toneByAmount(safeData?.forecast?.d90 || 0)}`}>
              <div className="hero-kpi-label">יתרה חזויה בעוד 90 יום</div>
              <div className="hero-kpi-value">{displayMoney(safeData?.forecast?.d90 || 0)}</div>
              <div className="hero-kpi-sub">נטו 90 יום: {displayMoney(safeData?.forecast?.net90 || 0)}</div>
            </div>
          </div>
        </div>

        <div className="span-4 animate-in delay-3">
          <button
            type="button"
            className="dashboard-advanced-toggle"
            onClick={toggleAdvanced}
            aria-expanded={showAdvanced}
            aria-controls="dashboard-advanced-panel"
          >
            <span>{showAdvanced ? 'הסתר ניתוח מתקדם' : 'הצג ניתוח מתקדם'}</span>
            {showAdvanced ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
        </div>

        {showAdvanced ? (
          <div id="dashboard-advanced-panel">
            <div className="premium-card span-2 animate-in delay-3">
              <div className="finance-header-row">
                <h3 className="finance-header-title">חריגות אוטומטיות</h3>
                <span className="settings-note">{(safeData.anomalies || []).length} זוהו</span>
              </div>
              <div className="dashboard-alerts-list">
                {(safeData.anomalies || []).length === 0 ? (
                  <div className="dashboard-alerts-empty">לא זוהו חריגות משמעותיות</div>
                ) : (
                  (safeData.anomalies || []).slice(0, 5).map((a, i) => (
                    <div key={`${a.type}-${i}`} className={`alert-item ${a.severity === 'critical' ? 'alert-critical' : a.severity === 'urgent' ? 'alert-urgent' : 'alert-info'}`}>
                      <div className="dashboard-alert-item-main">
                        <AlertOctagon size={16} />
                        <span className="badge badge-gray">
                          {a.severity === 'critical' ? 'קריטי' : a.severity === 'urgent' ? 'דחוף' : 'מידע'}
                        </span>
                        <span className="dashboard-alert-item-text">{a.text}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="premium-card span-2 animate-in delay-3">
              <div className="finance-header-row">
                <h3 className="finance-header-title">תוכנית פעולה שבועית</h3>
                <span className="settings-note">3 צעדים מומלצים</span>
              </div>
              <div className="settings-grid-stack">
                {(safeData.weeklyPlan || []).length === 0 ? (
                  <div className="settings-note">אין כרגע פעולות דחופות לביצוע.</div>
                ) : (
                  (safeData.weeklyPlan || []).map((p, idx) => (
                    <div key={`${p.title}-${idx}`} className="restorepoint-row">
                      <div className="restorepoint-label">{idx + 1}. {p.title}<div className="settings-note">{p.reason}</div></div>
                      <div className="files-count">{displayMoney(p.impact || 0)}</div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="premium-card span-4 animate-in delay-3">
              <div className="finance-header-row">
                <h3 className="finance-header-title">What-if אינטראקטיבי</h3>
                <span className="settings-note">שנה פרמטרים וראה תחזית 90 יום בזמן אמת</span>
              </div>
              <div className="whatif-controls">
                <div className="whatif-control">
                  <label className="hero-kpi-label" htmlFor="whatif-cut">קיצוץ הוצאות משתנות (%)</label>
                  <input id="whatif-cut" type="range" min="0" max="30" value={interactiveWhatIf.cutPct} onChange={(e) => setWhatIfInput(prev => ({ ...prev, cutPct: Number(e.target.value) || 0 }))} />
                  <div className="whatif-value">{interactiveWhatIf.cutPct}% ({displayMoney(interactiveWhatIf.cutDelta90)})</div>
                </div>
                <div className="whatif-control">
                  <label className="hero-kpi-label" htmlFor="whatif-income">הגדלת הכנסה (%)</label>
                  <input id="whatif-income" type="range" min="0" max="20" value={interactiveWhatIf.incomePct} onChange={(e) => setWhatIfInput(prev => ({ ...prev, incomePct: Number(e.target.value) || 0 }))} />
                  <div className="whatif-value">{interactiveWhatIf.incomePct}% ({displayMoney(interactiveWhatIf.incomeDelta90)})</div>
                </div>
                <div className="whatif-control">
                  <label className="hero-kpi-label" htmlFor="whatif-defer">דחיית הוצאות לא חיוניות (₪/חודש)</label>
                  <input id="whatif-defer" type="range" min="0" max="5000" step="100" value={interactiveWhatIf.deferAmount} onChange={(e) => setWhatIfInput(prev => ({ ...prev, deferAmount: Number(e.target.value) || 0 }))} />
                  <div className="whatif-value">{displayMoney(interactiveWhatIf.deferAmount)} ({displayMoney(interactiveWhatIf.deferDelta90)})</div>
                </div>
              </div>
              <div className="hero-grid hero-grid-3">
                <div className="hero-metric hero-metric-glass">
                  <div className="hero-kpi-label">תחזית 90 נוכחית</div>
                  <div className="hero-kpi-value">{displayMoney(interactiveWhatIf.base90)}</div>
                </div>
                <div className="hero-metric hero-metric-premium">
                  <div className="hero-kpi-label">השפעת שינויים כוללת</div>
                  <div className="hero-kpi-value">{displayMoney(interactiveWhatIf.totalDelta90)}</div>
                </div>
                <div className={`hero-metric ${toneByAmount(interactiveWhatIf.projected90)}`}>
                  <div className="hero-kpi-label">תחזית 90 אחרי השינוי</div>
                  <div className="hero-kpi-value">{displayMoney(interactiveWhatIf.projected90)}</div>
                </div>
              </div>
            </div>

            <div className="premium-card span-1 row-2 animate-in delay-3 dashboard-score-card">
              <div className="dashboard-score-gauge">
                <svg viewBox="0 0 36 36" className="dashboard-score-svg"><path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#f1f5f9" strokeWidth="2.5" /><path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="url(#gradientScore)" strokeWidth="2.5" strokeDasharray={`${safeData.healthScore}, 100`} strokeLinecap="round" /><defs><linearGradient id="gradientScore" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stopColor="#ef4444" /><stop offset="50%" stopColor="#f59e0b" /><stop offset="100%" stopColor="#10b981" /></linearGradient></defs></svg>
                <div className="dashboard-score-center"><div className="dashboard-score-value">{safeData.healthScore}</div><div className="dashboard-score-label">דירוג בריאות</div></div>
              </div>
            </div>

            <div className="span-1 animate-in delay-3 dashboard-mini-kpis">
              <div className="premium-card dashboard-mini-kpi">
                <div className="dashboard-mini-kpi-icon is-income"><ArrowDownLeft size={24} color="#16a34a" /></div>
                <div><div className="dashboard-mini-kpi-label">הכנסות</div><div className="dashboard-mini-kpi-value is-income">{displayMoney(safeData.income)}</div></div>
              </div>
              <div className="premium-card dashboard-mini-kpi">
                <div className="dashboard-mini-kpi-icon is-expense"><ArrowUpRight size={24} color="#dc2626" /></div>
                <div><div className="dashboard-mini-kpi-label">הוצאות</div><div className="dashboard-mini-kpi-value is-expense">{displayMoney(safeData.expense)}</div></div>
              </div>
            </div>
          </div>
        ) : null}

        <div className="premium-card span-2 animate-in delay-3 dashboard-alerts-card">
          <div className="dashboard-alerts-head">
            <div className="dashboard-alerts-title"><div className="dashboard-alerts-icon"><Bell size={18} color="#d97706" /></div>{texts.title_alerts}</div>
            <span className="dashboard-alerts-count">{(safeData.alerts || []).length} ממתינים</span>
          </div>
          <div className="dashboard-alerts-list">
            {(safeData.alerts || []).length === 0 ? (
              <div className="dashboard-alerts-empty"><CheckCircle size={40} className="dashboard-alerts-empty-icon" /><div className="dashboard-alerts-empty-text">הכל נקי! המצב מצוין</div></div>
            ) : (
              safeData.alerts.map((alert, i) => {
                const isHandled = handledAlerts.includes(alert.text);
                const severityLabel = alert.type === 'critical' ? 'קריטי' : alert.type === 'urgent' ? 'דחוף' : alert.type === 'info' ? 'מידע' : 'רגיל';
                return (
                  <div key={i} className={`alert-item dashboard-alert-item ${alert.type === 'critical' ? 'alert-critical' : (alert.type === 'urgent' || /הלוואה קרובה/.test(alert.text || '')) ? 'alert-urgent' : alert.type === 'info' ? 'alert-info' : 'alert-neutral'} ${isHandled ? 'is-handled' : ''}`}>
                    <div className="dashboard-alert-item-main"><AlertOctagon size={18} /><span className="badge badge-gray">{severityLabel}</span><span className="dashboard-alert-item-text">{isHandled ? 'טופל! מעלים...' : alert.text}</span></div>
                    {!isHandled && <button type="button" onClick={() => handleSmartDismiss(alert.text)} className="dashboard-alert-item-btn">טופל</button>}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const LoansView = ({ loans, texts, toggleModal, updateItem, onDeleteRequest, bankLabels, notify, requestConfirm }) => {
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
  const askConfirm = useCallback(async (message) => {
    if (typeof requestConfirm === 'function') return requestConfirm({ title: 'אישור פעולה', message, confirmLabel: 'אישור', confirmVariant: 'danger' });
    return false;
  }, [requestConfirm]);

  const LoanSmartGraph = ({ loan }) => {
      const balance = Number(loan.balance || loan.totalBalance) || 0; const rate = Number(loan.interestRate) || 0; const pmt = Number(loan.monthlyPayment) || 0; const original = Number(loan.originalAmount) || balance;
      const nextInterest = balance * (rate / 100 / 12); const nextPrincipal = pmt - nextInterest; const accrued = LoanMath.calcAccruedInterest(balance, rate, loan.dayOfMonth || 1); const effectiveBalance = balance + accrued;
      const schedule = LoanMath.generateSchedule(balance, rate, pmt); const paidPrincipal = original - balance; const progress = original > 0 ? (paidPrincipal / original) * 100 : 0;

      return (
          <div className="loan-expanded-panel animate-in">
              <div>
                  <h4 className="loan-panel-title">ניתוח מצב נוכחי 📊</h4>
                  <div className="loan-stat-pill"><span>יתרה בבנק (רשמי)</span><strong>{formatCurrency(balance)}</strong></div>
                  <div className="loan-stat-pill loan-stat-pill-warn"><span>יתרה כולל ריבית יומית (נכון להיום)</span><strong className="loan-stat-warn">{formatCurrency(effectiveBalance)}</strong></div>
                  <div className="loan-stat-pill"><span>מתוך תשלום הבא ({formatCurrency(pmt)}):</span><div className="loan-next-breakdown"><div className="loan-next-interest">ריבית: {formatCurrency(nextInterest)}</div><div className="loan-next-principal">קרן: {formatCurrency(nextPrincipal)}</div></div></div>
                  <div className="loan-progress-wrap"><div className="loan-progress-head"><span>התקדמות הקרן</span><span>{Math.round(progress)}% שולם</span></div><div className="loan-progress-bar"><div className="loan-progress-fill" style={{width: `${progress}%`}}></div></div><div className="loan-progress-sub">שולמו {formatCurrency(paidPrincipal)} מתוך {formatCurrency(original)}</div></div>
              </div>
              <div className="loan-forecast-box">
                  <h4 className="loan-forecast-title">תחזית ירידת החוב (שנים קרובות)</h4>
                  <div className="loan-forecast-bars">{schedule.slice(0, 48).filter((_, i) => i % 3 === 0).map((p, i) => (<div key={i} className="loan-forecast-bar" style={{background: (bankColorMap[loan.bank] || 'var(--primary)'), opacity: 0.2 + (0.8 * (1 - i/16)), height: `${(p.balance / balance) * 100}%`}} title={`חודש ${p.month}: ${formatCurrency(p.balance)}`}></div>))}</div>
                  <div className="loan-forecast-range"><span>היום</span><span>עוד 4 שנים</span></div>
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
        id: p.id ?? createId(),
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

      if (!date) { if (typeof notify === 'function') notify('נא לבחור תאריך לתשלום', 'warning'); else console.info('נא לבחור תאריך לתשלום'); return; }
      if (!Number.isFinite(amount) || amount <= 0) { if (typeof notify === 'function') notify('נא להזין סכום תשלום חיובי', 'warning'); else console.info('נא להזין סכום תשלום חיובי'); return; }

      const updated = { ...loan };
      const list = normalizePayments(updated);

      if (editingPid) {
        const next = list.map(p => (p.id === editingPid ? { ...p, date, amount, note } : p));
        updated.payments = next;
      } else {
        const newPayment = { id: createId(), date, amount, note };
        updated.payments = [...list, newPayment].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      }

      updateItem('loan', updated);
      cancel();
    };

    const remove = async (pid) => {
      if (!(await askConfirm('למחוק את התשלום הזה?'))) return;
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
          <div className="loan-payments-head-actions">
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
            <div className="kpi-value">{paidMonths}{totalMonths ? <span className="loan-kpi-subcount"> / {totalMonths}</span> : null}</div>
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
            <div className="loan-payments-form-row loan-form-span-all">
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
                  <th className="loan-col-date">תאריך</th>
                  <th className="loan-col-amount">סכום</th>
                  <th>הערה</th>
                  <th className="loan-col-actions" />
                </tr>
              </thead>
              <tbody>
                {payments.slice().reverse().map(p => (
                  <tr key={p.id}>
                    <td className="loan-cell-strong">{p.date || '—'}</td>
                    <td>{formatCurrency(p.amount)}</td>
                    <td className="loan-cell-note">{p.note || ''}</td>
                    <td className="loan-cell-actions-wrap">
                      <div className="loan-cell-actions">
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
    const tabsBaseId = useId();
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
    const events = useMemo(() => (Array.isArray(loan.events) ? loan.events : []), [loan.events]);
    const [eventForm, setEventForm] = useState(() => ({ date: new Date().toISOString().slice(0,10), amount: '', note: '' }));
    const addEvent = () => {
      const date = String(eventForm.date || '').slice(0,10);
      const amount = Number(eventForm.amount);
      const note = String(eventForm.note || '').trim();
      if (!date) { if (typeof notify === 'function') notify('נא לבחור תאריך', 'warning'); else console.info('נא לבחור תאריך'); return; }
      if (!Number.isFinite(amount) || amount <= 0) { if (typeof notify === 'function') notify('נא להזין סכום חיובי', 'warning'); else console.info('נא להזין סכום חיובי'); return; }
      const nextEvents = [...events, { id: createId(), date, amount, note }]
        .sort((a,b) => String(a.date).localeCompare(String(b.date)));
      updateItem('loan', { ...loan, events: nextEvents });
      setEventForm({ date, amount: '', note: '' });
    };
    const removeEvent = async (id) => {
      if (!(await askConfirm('למחוק פירעון מוקדם?'))) return;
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

    const tabDefs = [
      { key: 'calc', label: 'מחשבון חכם' },
      { key: 'events', label: 'פירעונות מוקדמים' },
      { key: 'schedule', label: 'לוח סילוקין' }
    ];
    const onTabKeyDown = (e, currentKey) => {
      const idx = tabDefs.findIndex((t) => t.key === currentKey);
      if (idx < 0) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextIdx = e.key === 'ArrowRight'
          ? (idx + 1) % tabDefs.length
          : (idx - 1 + tabDefs.length) % tabDefs.length;
        setTab(tabDefs[nextIdx].key);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setTab(tabDefs[0].key);
      } else if (e.key === 'End') {
        e.preventDefault();
        setTab(tabDefs[tabDefs.length - 1].key);
      }
    };

    return (
      <div className="loan-planner">
        <div className="loan-planner-tabs" role="tablist" aria-label="לשוניות תכנון הלוואה">
          {tabDefs.map((t) => {
            const selected = tab === t.key;
            return (
              <button
                key={t.key}
                id={`${tabsBaseId}-${t.key}-tab`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${tabsBaseId}-${t.key}-panel`}
                tabIndex={selected ? 0 : -1}
                className={selected ? 'active' : ''}
                onClick={() => setTab(t.key)}
                onKeyDown={(e) => onTabKeyDown(e, t.key)}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {tab === 'calc' && (
          <div className="loan-planner-body" role="tabpanel" id={`${tabsBaseId}-calc-panel`} aria-labelledby={`${tabsBaseId}-calc-tab`}>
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

              <div className="loan-planner-field loan-form-span-all">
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
              <div className="loan-planner-tip">
                טיפ: אם תבחר “חשב תקופה” או “חשב ריבית” – תשאיר את השדה הנעול ריק/כמו שהוא, והמחשבון ישלים.
              </div>
            </div>
          </div>
        )}

        {tab === 'events' && (
          <div className="loan-planner-body" role="tabpanel" id={`${tabsBaseId}-events-panel`} aria-labelledby={`${tabsBaseId}-events-tab`}>
            <div className="loan-events-form">
              <div className="loan-planner-field"><label>תאריך</label><input className="input" type="date" value={eventForm.date} onChange={(e)=>setEventForm(f=>({ ...f, date: e.target.value }))} /></div>
              <div className="loan-planner-field"><label>סכום</label><input className="input" type="number" value={eventForm.amount} onChange={(e)=>setEventForm(f=>({ ...f, amount: e.target.value }))} /></div>
              <div className="loan-planner-field loan-form-span-all"><label>הערה (אופציונלי)</label><input className="input" type="text" value={eventForm.note} onChange={(e)=>setEventForm(f=>({ ...f, note: e.target.value }))} /></div>
              <div className="loan-events-actions">
                <Button variant="outline" icon={Plus} onClick={addEvent}>הוסף פירעון מוקדם</Button>
                <div className="loan-planner-tip">פירעונות מוקדמים ישפיעו על לוח הסילוקין ויקטינו את הריבית העתידית.</div>
              </div>
            </div>

            {events.length === 0 ? (
              <div className="loan-payments-empty">אין פירעונות מוקדמים עדיין.</div>
            ) : (
              <div className="loan-payments-table-wrap">
                <table className="table loan-payments-table">
                  <thead><tr><th className="loan-col-date">תאריך</th><th className="loan-col-amount">סכום</th><th>הערה</th><th className="loan-col-actions" /></tr></thead>
                  <tbody>
                    {events.slice().reverse().map(ev => (
                      <tr key={ev.id}>
                        <td className="loan-cell-strong">{String(ev.date||'').slice(0,10)}</td>
                        <td>{formatCurrency(ev.amount)}</td>
                        <td className="loan-cell-note">{ev.note || ''}</td>
                        <td className="loan-cell-actions-wrap">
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
          <div className="loan-planner-body" role="tabpanel" id={`${tabsBaseId}-schedule-panel`} aria-labelledby={`${tabsBaseId}-schedule-tab`}>
            <div className="loan-payments-sub loan-payments-sub-gap">מציג את 60 החודשים הראשונים (המשלים מחושב ברקע).</div>
            <div className="loan-payments-table-wrap">
              <table className="table loan-payments-table">
                <thead>
                  <tr>
                    <th className="loan-col-num">#</th>
                    <th className="loan-col-month">חודש</th>
                    <th className="loan-col-amount">תשלום</th>
                    <th className="loan-col-amount">ריבית</th>
                    <th className="loan-col-amount">קרן</th>
                    <th className="loan-col-amount">פירעון</th>
                    <th>יתרה</th>
                  </tr>
                </thead>
                <tbody>
                  {schedule.slice(0, 60).map(r => (
                    <tr key={r.month}>
                      <td className="loan-cell-stronger">{r.month}</td>
                      <td>{r.ym}</td>
                      <td>{formatCurrency(r.payment)}</td>
                      <td className="loan-interest-val">{formatCurrency(r.interest)}</td>
                      <td className="loan-principal-val">{formatCurrency(r.principal)}</td>
                      <td>{r.extra ? formatCurrency(r.extra) : '—'}</td>
                      <td className="loan-cell-stronger">{formatCurrency(r.balance)}</td>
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
        <div className="hero-grid hero-grid-4 hero-grid-loans">
          <div className="hero-metric hero-metric-danger"><div className="hero-kpi-label">סה״כ יתרה לסילוק</div><div className="hero-kpi-value">{formatCurrency(totalBalance)}</div></div>
          <div className="hero-metric hero-metric-glass"><div className="hero-kpi-label">החזר חודשי כולל</div><div className="hero-kpi-value hero-kpi-accent">{formatCurrency(totalMonthly)}</div></div>
          <div className="hero-metric hero-metric-premium"><div className="hero-kpi-label">ריבית משוקללת</div><div className="hero-kpi-value">{weightedInterest.toFixed(2)}%</div><div className="hero-kpi-sub">על כל התיק</div></div>
          <div className="hero-metric hero-metric-glass"><div className="hero-kpi-label">צפי תשלומי ריבית</div><div className="hero-kpi-value hero-kpi-warn">{formatCurrency(totalProjectedInterest)}</div><div className="hero-kpi-sub">עד גמר כל ההלוואות</div></div>
        </div>
      </ViewHero>
      <Card title={texts.page_loans} icon={Activity} action={<Button icon={Plus} onClick={() => toggleModal('add', true, { type: 'loan' })}>{texts.btn_add_loan}</Button>}>
        <table className="premium-table">
            <thead><tr><th>שם ההלוואה</th><th>בנק</th><th>סכום מקורי</th><th>ריבית</th><th>חודשים</th><th>יתרה</th><th>החזר חודשי</th><th>מידע נוסף</th><th>פעולות</th></tr></thead>
            <tbody>
            {safeLoans.map(loan => {
                if (!loan || !loan.id) return null;
                const isEditing = editingId === loan.id;
                if (isEditing) return (<tr key={loan.id}><td colSpan={10} className="loan-edit-cell"><EditableRow item={loan} type="loan" onSave={d => { updateItem('loan', d); setEditingId(null); }} onCancel={() => setEditingId(null)} /></td></tr>);
                const day = new Date().getDate(); const payDay = loan.dayOfMonth || 10; const paidThisMonth = day > payDay;
                return (
                <React.Fragment key={loan.id}>
                <tr className={expandedId === loan.id ? 'loan-row-expanded' : ''}>
                    <td><div className="loan-name">{loan.name}</div></td>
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
      <div className="loan-months-cell">
        <div className="loan-months-main">{paid}/{totalDisplay || '—'}</div>
        <div className="loan-months-sub">שולמו/סה״כ</div>
      </div>
    );
  })()}
</td>
                    <td className="loan-balance-cell">{formatCurrency(loan.balance || loan.totalBalance)}{paidThisMonth && <div className="loan-paid-badge">שולם החודש ✅</div>}</td>
                    <td className="loan-monthly-cell">{formatCurrency(loan.monthlyPayment)}</td>
                    <td><button type="button" onClick={() => setExpandedId(expandedId === loan.id ? null : loan.id)} className="loan-more-btn">{expandedId === loan.id ? 'סגור' : 'פרטים וגרף'} <ChevronDown size={12} className={expandedId === loan.id ? 'chev-icon chev-rot' : 'chev-icon'} /></button></td>
                    <td className="loan-actions"><Button variant="success" className="btn-icon loan-edit" icon={Edit2} onClick={() => setEditingId(loan.id)} /><Button variant="danger" className="btn-icon loan-del" icon={Trash2} onClick={() => onDeleteRequest(loan.id, 'loans')} /></td>
                </tr>
                {expandedId === loan.id && (
                  <tr key={`${loan.id}-expanded`}>
                    <td colSpan={10} className="loan-expanded-cell">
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

  const renderTransactionRow = (item, type) => {
    if (!item || !item.id) return null;
    const collectionName = type === 'income' ? 'incomes' : 'expenses';
    return (
      <div key={item.id} className={`txn-row txn-row-${type}`} >
        <div className="finance-row-main">{editingId === item.id ? <EditableRow item={item} type={type} onSave={d => { updateItem(type, d); setEditingId(null); }} onCancel={() => setEditingId(null)} /> : <div><div className="finance-row-title">{item.source || item.target}</div>{item.transactionDate && <div className="transaction-date"><Calendar size={12} /> {new Date(item.transactionDate).toLocaleDateString('he-IL')}</div>}</div>}</div>
        {editingId !== item.id && (<><div className={`txn-amount txn-amount-${type}`}>{formatCurrency(item.amount)}</div><div className="txn-pill">{item.date}<span> בחודש</span></div><div className="finance-row-actions"><Button variant="ghost" className="btn-icon txn-edit" icon={Edit2} onClick={() => setEditingId(item.id)} ariaLabel="עריכת תנועה" /><Button variant="danger" className="btn-icon" icon={Trash2} onClick={() => toggleModal('delete', true, { id: item.id, collection: collectionName })} ariaLabel="מחיקת תנועה" /></div></>)}
      </div>
    );
  };

  return (
    <div className="view view-finance cols-2 finance-view">
      <div className="finance-full">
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
              <div className="finance-trends-grid">
                <div>
                  <div className="finance-trend-title income">הכנסות</div>
                  <Sparkline data={safeIncomes.slice(-12).map(x => Number(x?.amount) || 0)} height={52} />
                </div>
                <div>
                  <div className="finance-trend-title expense">הוצאות</div>
                  <Sparkline data={safeExpenses.slice(-12).map(x => Number(x?.amount) || 0)} height={52} className="sparkline-danger" />
                </div>
              </div>
              <div className="hero-kpi-sub">הסיכום למעלה הוא המדד המרכזי</div>
            </div>
</div>
        </ViewHero>
      </div>
      <div className="finance-full finance-header-row">
        <h2 className="finance-header-title">הכנסות והוצאות</h2>
        <Button variant="outline" onClick={() => setShowAllTransactions(!showAllTransactions)}>{showAllTransactions ? 'הסתר פירוט עסקאות קטנות' : 'הצג פירוט מלא'} <ChevronDown size={16} className={showAllTransactions ? 'chev-icon chev-rot' : 'chev-icon'} /></Button>
      </div>
      <Card title="הכנסות" icon={ArrowDownLeft} action={<Button icon={Plus} onClick={() => toggleModal('add', true, { type: 'income' })}>{texts.btn_add_new}</Button>}>
        {displayedIncomes.length === 0 && <div className="finance-empty">אין הכנסות להצגה</div>}
        {displayedIncomes.map(i => renderTransactionRow(i, 'income'))}
      </Card>
      <Card title="הוצאות" icon={ArrowUpRight} action={<Button icon={Plus} onClick={() => toggleModal('add', true, { type: 'expense' })}>{texts.btn_add_new}</Button>}>
        {displayedExpenses.length === 0 && <div className="finance-empty">אין הוצאות להצגה</div>}
        {displayedExpenses.map(e => renderTransactionRow(e, 'expense'))}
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
    <div className="table-wrap standing-table-wrap">
      <table className="premium-table premium-table-standing premium-rows">
        <thead><tr><th>{texts.table_beneficiary}</th><th>{texts.table_amount}</th><th>{texts.table_charge_day}</th><th>{texts.table_last_update}</th><th>{texts.table_actions}</th></tr></thead>
        <tbody>{items.map(item => (<tr key={item.id} className="row-premium row-standing"><td>{editingId === item.id ? <EditableRow item={item} type="standingOrder" onSave={d => { updateItem('standingOrder', d); setEditingId(null); }} onCancel={() => setEditingId(null)} /> : <div className="standing-target">{item.target}</div>}</td><td className="standing-amount">{editingId !== item.id && formatCurrency(item.amount)}</td><td>{editingId !== item.id && item.date} בחודש</td><td className="last-updated">{formatDateTime(item.lastUpdated)}</td><td className="standing-actions">{editingId !== item.id && (<><Button variant="ghost" className="btn-icon txn-edit" icon={Edit2} onClick={() => setEditingId(item.id)} ariaLabel="עריכת הוראת קבע" /><Button variant="danger" className="btn-icon" icon={Trash2} onClick={() => onDeleteRequest(item.id, 'standingOrders')} ariaLabel="מחיקת הוראת קבע" /></>)}</td></tr>))}</tbody>
      </table>
    </div>
  );

  return (
    <div className="view view-standing dashboard-grid">
      <ViewHero title="הוראות קבע" subtitle="חלוקה חכמה בין תרומות לשאר הוראות קבע" icon={Heart} className="hero-standing">
        <div className="hero-grid hero-grid-2">
          <div className="hero-metric hero-metric-premium"><div className="hero-kpi-row"><div><div className="hero-kpi-label">סה״כ חודשי</div><div className="hero-kpi-value">{formatCurrency(grandTotal)}</div><div className="hero-kpi-sub">תרומות + שוטף</div></div><Donut value={totalDonations} total={Math.max(1, grandTotal)} label="תרומות" sublabel={formatCurrency(totalDonations)} /></div></div>
          <div className="hero-metric hero-metric-glass"><div className="hero-kpi-label">ימי חיוב “כבדים”</div><TopDaysBars items={(standingOrders || []).map(x => ({ date: x?.date, amount: x?.amount }))} /><div className="hero-kpi-sub">מראה איפה יש עומס חיובים בחודש</div></div>
        </div>
      </ViewHero>
      <Card className="card-gradient-purple standing-summary-card"><div className="standing-summary-row"><div><div className="stat-label standing-summary-label">סה"כ הוראות קבע חודשיות</div><div className="stat-value standing-summary-value">{formatCurrency(grandTotal)}</div></div><RefreshCw size={32} className="standing-summary-icon" color="white" /></div></Card>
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
      <div className="loancontrol-kpis">
        <Card className="loancontrol-kpi loancontrol-kpi-paid"><div className="stat-label loancontrol-kpi-label-paid">שולם החודש</div><div className="stat-value loancontrol-kpi-value-paid">{formatCurrency(paidAmount)}</div></Card>
        <Card className="loancontrol-kpi"><div className="stat-label">נותר לשלם</div><div className="stat-value">{formatCurrency(totalToPay - paidAmount)}</div></Card>
      </div>
      <Card title="בקרת תשלומים חודשית" icon={ShieldCheck}>
        <div className="table-wrap">
          <table className="premium-table premium-table-files premium-rows">
            <thead><tr><th>{texts.table_charge_day}</th><th>{texts.table_loan_name}</th><th>{texts.table_amount}</th><th>{texts.table_status}</th><th>{texts.table_actions}</th></tr></thead>
            <tbody>{safeLoans.map(loan => (<tr key={loan.id} className={loan.status === 'paid' ? 'loancontrol-row-paid' : ''}><td className="loancontrol-day">{loan.dayOfMonth}/{new Date().getMonth() + 1}</td><td>{loan.name}</td><td>{formatCurrency(loan.monthlyPayment)}</td><td><span className={`badge ${loan.status === 'paid' ? 'badge-allowance' : 'badge-gray'}`}>{loan.status === 'paid' ? texts.status_paid : texts.status_pending}</span></td><td>{loan.status !== 'paid' ? <Button variant="success" className="loancontrol-action-btn" onClick={() => changeLoanStatus(loan.id, 'paid')}>סמן כשולם</Button> : <Button variant="ghost" className="loancontrol-action-btn" onClick={() => changeLoanStatus(loan.id, 'pending')}>בטל</Button>}</td></tr>))}</tbody>
          </table>
        </div>
      </Card>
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
      <Card className="card-gradient-green capital-summary-card"><div className="capital-summary-row"><div><div className="stat-label capital-summary-label">סה״כ כל ההשקעות</div><div className="stat-value capital-summary-value">{formatCurrency(total)}</div></div><div className="capital-summary-icon"><TrendingUp size={28} color="white" /></div></div></Card>
      {withDefaults.length === 0 && (<Card title="אין עדיין השקעות" icon={TrendingUp} action={<Button icon={Plus} onClick={() => toggleModal('add', true, { type: 'investment' })}>{texts.btn_add_investment}</Button>}><div className="capital-empty">לא הוזנו השקעות עדיין. אפשר להתחיל בלחיצה על “הוסף השקעה”.</div></Card>)}
      {Object.entries(byCat).sort((a,b)=>b[1].total-a[1].total).map(([cat, info]) => (
        <Card key={cat} title={`${cat} (סה״כ: ${formatCurrency(info.total)})`} icon={Briefcase} action={<Button icon={Plus} onClick={() => toggleModal('add', true, { type: 'investment', category: cat })}>{texts.btn_add_investment}</Button>}>
          <div className="table-wrap"><table className="premium-table premium-table-capital premium-rows"><thead><tr><th>{texts.table_asset_name}</th><th>מוסד</th><th>{texts.table_current_value}</th><th>{texts.table_original_cost}</th><th>{texts.table_profit_loss}</th><th>{texts.table_last_update}</th><th>פעולות</th></tr></thead><tbody>{info.items.map(inv => {
                if (editingId === inv.id) return (<tr key={inv.id}><td colSpan={7}><EditableRow item={inv} type="investment" onSave={(d) => { updateItem('investment', d); setEditingId(null); }} onCancel={() => setEditingId(null)} /></td></tr>);
                const profit = (inv.currentValue || 0) - (inv.originalAmount || 0);
                return (<tr key={inv.id}><td className="capital-name">{inv.name}</td><td className="capital-inst">{inv.institution || '—'}</td><td className="capital-value">{formatCurrency(inv.currentValue)}</td><td>{formatCurrency(inv.originalAmount)}</td><td className={`capital-profit ${profit >= 0 ? 'is-pos' : 'is-neg'}`}>{formatCurrency(profit)}</td><td className="last-updated">{formatDateTime(inv.lastUpdated)}</td><td><Button variant="info" className="btn-icon" icon={Edit2} onClick={() => setEditingId(inv.id)} ariaLabel="עריכת השקעה" /></td></tr>);
              })}</tbody></table></div>
        </Card>
      ))}
    </div>
  );
};

const FilesView = ({ filesHistory, texts, setFilesHistory, notify, requestConfirm }) => {
  const [qualityDetailsFile, setQualityDetailsFile] = useState(null);
  const [qualityFilter, setQualityFilter] = useState('all');
  const [sortMode, setSortMode] = useState('latest');
  const askConfirm = useCallback(async (message) => {
    if (typeof requestConfirm === 'function') return requestConfirm({ title: 'אישור פעולה', message, confirmLabel: 'אישור', confirmVariant: 'danger' });
    return false;
  }, [requestConfirm]);
  const formatQuality = useCallback((q) => {
    const scanned = Number(q?.scannedRows || 0);
    const rejected = Number(q?.rejectedRows || 0);
    const accepted = Math.max(0, scanned - rejected);
    const reasons = Object.entries(q?.reasons || {})
      .sort((a, b) => Number(b[1] || 0) - Number(a[1] || 0))
      .slice(0, 2)
      .map(([reason, count]) => `${reason}: ${count}`)
      .join(' | ');
    if (!scanned && !rejected && !reasons) return '—';
    return `${accepted}/${scanned || accepted} נקלטו${rejected > 0 ? `, נדחו ${rejected}` : ''}${reasons ? ` (${reasons})` : ''}`;
  }, []);
  const qualityScore = useCallback((q) => {
    const scanned = Number(q?.scannedRows || 0);
    const rejected = Number(q?.rejectedRows || 0);
    if (scanned <= 0) return 100;
    const accepted = Math.max(0, scanned - rejected);
    return Math.max(0, Math.min(100, Math.round((accepted / scanned) * 100)));
  }, []);
  const qualityClass = useCallback((score) => {
    if (score >= 90) return 'quality-good';
    if (score >= 70) return 'quality-mid';
    return 'quality-low';
  }, []);
  const qualityLabel = useCallback((score) => {
    if (score >= 90) return 'טוב';
    if (score >= 70) return 'בינוני';
    return 'נמוך';
  }, []);
  const filesForDisplay = useMemo(() => {
    const rows = (filesHistory || [])
      .filter(Boolean)
      .map((f) => ({
        ...f,
        __score: qualityScore(f.quality),
        __rejected: Number(f?.quality?.rejectedRows || 0),
        __scanned: Number(f?.quality?.scannedRows || 0),
        __ts: Number(f?.id || 0) || 0
      }));

    const filtered = rows.filter((f) => {
      if (qualityFilter === 'good') return f.__score >= 90;
      if (qualityFilter === 'mid') return f.__score >= 70 && f.__score < 90;
      if (qualityFilter === 'low') return f.__score < 70;
      if (qualityFilter === 'rejected') return f.__rejected > 0;
      return true;
    });

    const sorted = filtered.slice().sort((a, b) => {
      if (sortMode === 'score_desc') return b.__score - a.__score;
      if (sortMode === 'score_asc') return a.__score - b.__score;
      if (sortMode === 'rejected_desc') return b.__rejected - a.__rejected;
      return b.__ts - a.__ts;
    });

    return sorted;
  }, [filesHistory, qualityFilter, qualityScore, sortMode]);
  const qualityReasons = useMemo(() => (
    Object.entries(qualityDetailsFile?.quality?.reasons || {})
      .sort((a, b) => Number(b[1] || 0) - Number(a[1] || 0))
  ), [qualityDetailsFile]);

  return (
    <>
      <Card title={texts.nav_files} subtitle="ניהול קבצים שהועלו מהבנק" icon={FileSpreadsheet} action={(filesHistory || []).length > 0 && <Button variant="ghost" icon={RotateCcw} onClick={async () => { if (await askConfirm('לנקות את כל היסטוריית הקבצים?')) { setFilesHistory([]); if (typeof notify === 'function') notify('היסטוריית הקבצים נוקתה', 'info'); } }}>נקה היסטוריה</Button>}>
        <div className="settings-inline-actions">
          <select className="input-field" value={qualityFilter} onChange={(e) => setQualityFilter(e.target.value)}>
            <option value="all">כל האיכויות</option>
            <option value="good">טוב (90+)</option>
            <option value="mid">בינוני (70-89)</option>
            <option value="low">נמוך (&lt;70)</option>
            <option value="rejected">עם דחיות</option>
          </select>
          <select className="input-field" value={sortMode} onChange={(e) => setSortMode(e.target.value)}>
            <option value="latest">מיון: אחרונים</option>
            <option value="score_desc">מיון: ציון גבוה לנמוך</option>
            <option value="score_asc">מיון: ציון נמוך לגבוה</option>
            <option value="rejected_desc">מיון: הכי הרבה דחיות</option>
          </select>
          <div className="settings-note">מציג {filesForDisplay.length} מתוך {(filesHistory || []).length} קבצים</div>
        </div>
        <div className="table-wrap">
          <table className="premium-table">
            <thead>
              <tr>
                <th>{texts.table_file_name}</th>
                <th>{texts.table_file_type}</th>
                <th>{texts.table_upload_date}</th>
                <th>{texts.table_records_count}</th>
                <th>איכות קליטה</th>
                <th>{texts.table_actions}</th>
              </tr>
            </thead>
            <tbody>
              {filesForDisplay.map(f => {
                if (!f || !f.id) return null;
                const score = Number(f.__score ?? qualityScore(f.quality));
                const scoreClass = qualityClass(score);
                const scoreLabel = qualityLabel(score);
                return (
                  <tr key={f.id}>
                    <td>{f.name}</td>
                    <td><span className="badge badge-gray">{f.bank}</span></td>
                  <td>{f.date}</td>
                  <td className="files-count">{f.count}</td>
                  <td className="last-updated">
                    <span className={`quality-badge ${scoreClass}`} aria-label={`איכות ${scoreLabel}`}>
                      <span className="quality-badge-state">{scoreLabel}</span>
                      <span>ציון {score}</span>
                    </span>
                    <div>{formatQuality(f.quality)}</div>
                  </td>
                  <td>
                      <div className="restorepoint-actions">
                        <Button variant="ghost" className="files-delete-btn" onClick={() => setQualityDetailsFile(f)}>פירוט</Button>
                        <Button
                          variant="danger"
                          className="files-delete-btn"
                          onClick={async () => {
                            if (await askConfirm('למחוק?')) {
                              setFilesHistory((filesHistory || []).filter(fh => fh.id !== f.id));
                              if (typeof notify === 'function') notify('הרשומה נמחקה', 'info');
                            }
                          }}
                        >
                          {texts.btn_delete}
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <Modal isOpen={!!qualityDetailsFile} onClose={() => setQualityDetailsFile(null)} title="פירוט איכות ייבוא">
        <div className="modal-banks-wrap">
          <div className="modal-banks-note">
            קובץ: <strong>{qualityDetailsFile?.name || '—'}</strong>
          </div>
          <div className="modal-banks-note">
            נקלטו: <strong>{Math.max(0, Number(qualityDetailsFile?.quality?.scannedRows || 0) - Number(qualityDetailsFile?.quality?.rejectedRows || 0))}</strong> |
            נסרקו: <strong>{Number(qualityDetailsFile?.quality?.scannedRows || 0)}</strong> |
            נדחו: <strong>{Number(qualityDetailsFile?.quality?.rejectedRows || 0)}</strong>
          </div>
          {qualityReasons.length > 0 ? (
            <div className="settings-grid-stack">
              {qualityReasons.map(([reason, count]) => (
                <div key={reason} className="restorepoint-row">
                  <div className="restorepoint-label">{reason}</div>
                  <div className="files-count">{count}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="modal-banks-note">לא נרשמו סיבות דחייה.</div>
          )}
          <Button className="modal-banks-btn" onClick={() => setQualityDetailsFile(null)}>סגור</Button>
        </div>
      </Modal>
    </>
  );
};

const SettingsView = ({ texts, toggleModal, handleExportBackup, financeSnapshot, currentUser, setIncomes, setExpenses, setLoans, setStandingOrders, setInvestments, updateBankBalance, setMaaserotBalance, notify, requestConfirm }) => {
  const inform = useCallback((message, type = 'info') => {
    if (typeof notify === 'function') notify(message, type);
    else console.info(message);
  }, [notify]);
  const askConfirm = useCallback(async (message, options = {}) => {
    if (typeof requestConfirm === 'function') {
      return requestConfirm({
        title: options.title || 'אישור פעולה',
        message,
        confirmLabel: options.confirmLabel || 'אישור',
        confirmVariant: options.confirmVariant || 'danger'
      });
    }
    return false;
  }, [requestConfirm]);
  const handleRestore = useCallback((e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        try { localStorage.setItem('finoffice_last_restore_undo', JSON.stringify({ exportedAt: new Date().toISOString(), appLocalStorage: (() => { const snap = {}; try { Object.keys(localStorage).forEach(k => { if (String(k).startsWith('finoffice_')) snap[k] = localStorage.getItem(k); }); } catch { /* ignore */ } return snap; })() })); } catch { /* ignore */ }
        if (await askConfirm('לשחזר מהגיבוי? פעולה זו תחליף נתונים קיימים.')) {
            if (parsed?.schemaVersion >= 2 && parsed?.data) {
                const d = parsed.data || {};
                if (d.incomes !== undefined) setIncomes?.(d.incomes); if (d.expenses !== undefined) setExpenses?.(d.expenses); if (d.loans !== undefined) setLoans?.(d.loans); if (d.standingOrders !== undefined) setStandingOrders?.(d.standingOrders); if (d.investments !== undefined) setInvestments?.(d.investments);
                if (d.bankBalances !== undefined) Object.keys(d.bankBalances).forEach(k => updateBankBalance?.(k, Number(d.bankBalances[k]?.amount ?? d.bankBalances[k] ?? 0)));
                if (d.maaserotBalance !== undefined) setMaaserotBalance?.(Number(d.maaserotBalance || 0));
                inform('הגיבוי נטען בהצלחה ✅', 'success');
            } else if (parsed && typeof parsed === 'object') {
                const source = (parsed?.appLocalStorage && typeof parsed.appLocalStorage === 'object') ? parsed.appLocalStorage : parsed;
                const allEntries = Object.entries(source || {});
                const allowed = allEntries.filter(([k]) => String(k || '').startsWith('finoffice_'));
                const blockedCount = Math.max(0, allEntries.length - allowed.length);
                if (allowed.length === 0) {
                  inform('קובץ legacy לא מכיל מפתחות מערכת נתמכים (finoffice_)', 'warning');
                } else {
                  try { Object.keys(localStorage).forEach(k => { if (String(k).startsWith('finoffice_')) localStorage.removeItem(k); }); } catch { /* ignore */ }
                  allowed.forEach(([k, v]) => { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch { /* ignore */ } });
                  inform(`שוחזר גיבוי legacy (${allowed.length} מפתחות${blockedCount > 0 ? `, נחסמו ${blockedCount}` : ''}) ✅ מרענן...`, 'success'); window.location.reload();
                }
            } else { inform('קובץ גיבוי לא מזוהה', 'warning'); }
        }
      } catch (err) { console.error(err); inform('שגיאה בטעינת הקובץ', 'danger'); } finally { try { e.target.value = ''; } catch { /* ignore */ } }
    };
    reader.readAsText(file);
  }, [askConfirm, inform, setExpenses, setIncomes, setInvestments, setLoans, setMaaserotBalance, setStandingOrders, updateBankBalance]);

  const handleUndoRestore = useCallback(async () => {
    try {
      const undo = JSON.parse(localStorage.getItem('finoffice_last_restore_undo') || 'null');
      if (!undo?.appLocalStorage) return inform('אין נקודת שחזור זמינה', 'warning');
      if (!(await askConfirm('להחזיר את מצב הנתונים לפני השחזור האחרון?'))) return;
      try { Object.keys(localStorage).forEach(k => { if (String(k).startsWith('finoffice_')) localStorage.removeItem(k); }); } catch { /* ignore */ }
      Object.entries(undo.appLocalStorage).forEach(([k, v]) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } });
      inform('שוחזר מצב קודם ✅ מרענן...', 'success'); window.location.reload();
    } catch (e) { console.error(e); inform('לא הצלחתי לבצע Undo', 'danger'); }
  }, [askConfirm, inform]);

  const [settingsQuery, setSettingsQuery] = useState('');

  const restoreKey = `finoffice_${currentUser || 'default'}_restore_points_v1`;
  const [restorePoints, setRestorePoints] = useState(() => {
    try { return JSON.parse(localStorage.getItem(restoreKey) || '[]') || []; } catch { return []; }
  });

  const saveRestorePoints = useCallback((pts) => {
    try { localStorage.setItem(restoreKey, JSON.stringify(pts)); } catch { /* ignore */ }
    setRestorePoints(pts);
  }, [restoreKey]);

  useEffect(() => {
    try { setRestorePoints(JSON.parse(localStorage.getItem(restoreKey) || '[]') || []); } catch { setRestorePoints([]); }
  }, [restoreKey]);

  const createRestorePoint = useCallback(() => {
    try {
      const snap = (typeof financeSnapshot === 'function') ? financeSnapshot() : financeSnapshot;
      const now = new Date();
      const point = { id: `${now.getTime()}`, createdAt: now.toISOString(), label: `נקודת שחזור ${now.toLocaleString('he-IL')}`, snapshot: snap };
      const next = [point, ...(restorePoints || [])].slice(0, 12);
      saveRestorePoints(next);
      inform('נוצרה נקודת שחזור ✅', 'success');
    } catch (e) { console.error(e); inform('לא הצלחתי ליצור נקודת שחזור', 'danger'); }
  }, [financeSnapshot, inform, restorePoints, saveRestorePoints]);

  const applyRestorePoint = useCallback(async (point) => {
    if (!point?.snapshot) return;
    if (!(await askConfirm(`לשחזר ל: ${point.label}? פעולה זו תחליף נתונים קיימים.`))) return;
    try {
      // save undo
      try { localStorage.setItem('finoffice_last_restore_undo', JSON.stringify({ exportedAt: new Date().toISOString(), appLocalStorage: (() => { const snap = {}; try { Object.keys(localStorage).forEach(k => { if (String(k).startsWith('finoffice_')) snap[k] = localStorage.getItem(k); }); } catch { /* ignore */ } return snap; })() })); } catch { /* ignore */ }
      const d = point.snapshot?.data || point.snapshot || {};
      if (d.incomes !== undefined) setIncomes?.(d.incomes);
      if (d.expenses !== undefined) setExpenses?.(d.expenses);
      if (d.loans !== undefined) setLoans?.(d.loans);
      if (d.standingOrders !== undefined) setStandingOrders?.(d.standingOrders);
      if (d.investments !== undefined) setInvestments?.(d.investments);
      if (d.bankBalances !== undefined) Object.keys(d.bankBalances).forEach(k => updateBankBalance?.(k, Number(d.bankBalances[k]?.amount ?? d.bankBalances[k] ?? 0)));
      if (d.maaserotBalance !== undefined) setMaaserotBalance?.(Number(d.maaserotBalance || 0));
      inform('שוחזר ✅', 'success');
    } catch (e) { console.error(e); inform('שגיאה בשחזור', 'danger'); }
  }, [askConfirm, inform, setExpenses, setIncomes, setInvestments, setLoans, setMaaserotBalance, setStandingOrders, updateBankBalance]);

  const deleteRestorePoint = useCallback(async (id) => {
    if (!(await askConfirm('למחוק נקודת שחזור?'))) return;
    saveRestorePoints((restorePoints || []).filter(p => p.id !== id));
  }, [askConfirm, restorePoints, saveRestorePoints]);



  const densityKey = `finoffice_ui_density_${currentUser || 'default'}`;
  const [uiDensity, setUiDensity] = useState(() => {
    try { return localStorage.getItem(densityKey) || 'default'; } catch { return 'default'; }
  });
  useEffect(() => {
    try { localStorage.setItem(densityKey, uiDensity); } catch { /* ignore */ }
    try { document.documentElement.dataset.density = uiDensity; } catch { /* ignore */ }
  }, [uiDensity, densityKey]);

  const privacyDefaultKey = `finoffice_privacy_default_${currentUser || 'default'}`;
  const [privacyDefault, setPrivacyDefault] = useState(() => {
    try { return localStorage.getItem(privacyDefaultKey) || 'off'; } catch { return 'off'; }
  });
  useEffect(() => { try { localStorage.setItem(privacyDefaultKey, privacyDefault); } catch { /* ignore */ } }, [privacyDefault, privacyDefaultKey]);

  const copyDiagnostics = useCallback(async () => {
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
        inform('הדוח הועתק ללוח ✅', 'success');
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
        inform('הדוח הועתק ללוח ✅', 'success');
      }
    } catch (e) { console.error(e); inform('לא הצלחתי להעתיק דוח', 'danger'); }
  }, [currentUser, financeSnapshot, inform]);

  const settingsCards = useMemo(() => ([
    {
      key: 'lang',
      title: texts.settings_lang_title,
      desc: texts.settings_lang_desc,
      icon: Type,
      accentClass: 'is-lang',
      action: (
        <Button onClick={() => toggleModal('textEditor')} icon={Type} className="settings-full-btn">
          פתח עורך שפה
        </Button>
      ),
    },
    {
      key: 'backup',
      title: texts.settings_backup_title,
      desc: texts.settings_backup_desc,
      icon: Download,
      accentClass: 'is-backup',
      action: (
        <div className="settings-action-stack">
          <Button onClick={handleExportBackup} icon={Download} className="settings-full-btn">
            שמור גיבוי למחשב
          </Button>
          <Button variant="outline" icon={RotateCcw} onClick={createRestorePoint} className="settings-full-btn">
            צור נקודת שחזור (נשמר במערכת)
          </Button>
          {(restorePoints || []).length > 0 && (
            <div className="restorepoints">
              {restorePoints.slice(0, 6).map((p) => (
                <div key={p.id} className="restorepoint-row">
                  <div className="restorepoint-label">{p.label}</div>
                  <div className="restorepoint-actions">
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
      accentClass: 'is-restore',
      action: (
        <div className="settings-action-stack">
          <label
            className="drop-zone settings-drop-zone"
          >
            <FileJson size={18} />
            בחר קובץ גיבוי
            <input type="file" className="hidden-file-input" onChange={handleRestore} />
          </label>
          <Button variant="ghost" icon={RotateCcw} onClick={handleUndoRestore} className="settings-full-btn">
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
      accentClass: 'is-appearance',
      action: (
        <div className="settings-grid-stack">
          <div className="settings-inline-actions">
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
          <div className="settings-note">נשמר במערכת ונכנס לתוקף מיד.</div>
        </div>
      ),
    },
    {
      key: 'privacy',
      title: 'ברירת מחדל לפרטיות',
      desc: 'האם להפעיל מצב מוסתר כבר בטעינת לוח הבקרה. (חל אחרי רענון).',
      icon: EyeOff,
      accentClass: 'is-privacy',
      action: (
        <div className="settings-inline-actions">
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
      accentClass: 'is-diagnostics',
      action: (
        <Button onClick={copyDiagnostics} icon={FileText} className="settings-full-btn">
          העתק דוח מערכת
        </Button>
      ),
    },
    {
      key: 'danger',
      title: texts.settings_danger_title,
      desc: texts.settings_danger_desc,
      icon: Trash2,
      accentClass: 'is-danger-accent',
      danger: true,
      action: (
        <Button
          onClick={() => toggleModal('reset')}
          variant="danger"
          icon={Trash2}
          className="settings-full-btn"
        >
          {texts.btn_reset_all}
        </Button>
      ),
    },
  ]), [
    texts,
    toggleModal,
    handleExportBackup,
    createRestorePoint,
    restorePoints,
    applyRestorePoint,
    deleteRestorePoint,
    handleRestore,
    handleUndoRestore,
    uiDensity,
    setUiDensity,
    privacyDefault,
    setPrivacyDefault,
    copyDiagnostics,
  ]);

  return (
    <div className="settings-page settings-shell">
      <div className="settings-header">
        <div className="settings-header-title">
          <div className="settings-header-icon"><Settings size={22} color="var(--primary)" /></div>
          <div>
            <div className="settings-header-main">{texts.nav_settings}</div>
            <div className="settings-header-sub">עריכת טקסטים וכותרות לממשק משתמש</div>
          </div>
        </div>
        <div className="settings-search">
          <div className="settings-search-wrap">
            <input value={settingsQuery} onChange={(e) => setSettingsQuery(e.target.value)} placeholder="חיפוש מהיר..." aria-label="חיפוש בהגדרות" className="settings-search-input" />
            <Search size={18} className="settings-search-icon" />
          </div>
        </div>
      </div>
      <div className="settings-grid">
        {settingsCards
          .filter((it) => !settingsQuery || (String(it.title).includes(settingsQuery) || String(it.desc).includes(settingsQuery)))
          .map((it) => {
            const Icon = it.icon;
            return (
              <div
                key={it.key}
                className={`premium-card settings-card ${it.danger ? 'is-danger' : ''}`}
              >
                <div className="settings-card-head">
                  <div className="settings-card-meta">
                    <div className={`settings-card-icon ${it.accentClass || ''}`}>
                      <Icon size={20} color={it.danger ? 'var(--danger)' : 'var(--text-main)'} />
                    </div>
                    <div>
                      <div className={`settings-card-title ${it.danger ? 'is-danger' : ''}`}>
                        {it.title}
                      </div>
                      <div className={`settings-card-desc ${it.danger ? 'is-danger' : ''}`}>
                        {it.desc}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="settings-card-action">{it.action}</div>
              </div>
            );
          })}
      </div>
    </div>
  );
}

const SITE_PROFILE = {
  operatorName: 'יעקב ביטון',
  contactEmail: 'yakov4100@gmail.com',
  city: 'בני ברק, ישראל',
  jurisdiction: 'מדינת ישראל'
};

const FOOTER_DOCS = {
  about: {
    title: 'אודותינו',
    intro: `Family Office היא מערכת לניהול פיננסי למשפחה ולעסק קטן, המופעלת באופן פרטי על ידי ${SITE_PROFILE.operatorName}.`,
    points: ['ניהול תזרים, הלוואות, הוראות קבע והשקעות במסך אחד.', 'התמקדות בבהירות, דיוק ופעולה מעשית.', 'המוצר נבנה עם דגש על נגישות ואמינות.'],
    sections: [
      { title: 'מה אנחנו פותרים', items: ['ריכוז נתונים פיננסיים מפוזרים למקום אחד.', 'הפיכת מספרים להחלטות יומיות ברורות.', 'מעקב שוטף אחרי התחייבויות וצפי עתידי.'] },
      { title: 'עקרונות מוצר', items: ['שקיפות מלאה בנתונים.', 'פשטות שימוש גם למי שלא מקצועי בפיננסים.', 'עיצוב נקי עם חוויית משתמש פרימיום.'] }
    ]
  },
  blog: {
    title: 'בלוג',
    intro: 'מדור הבלוג יכלול תכנים מקצועיים על תזרים, הלוואות, השקעות והתנהלות פיננסית.',
    points: ['תוכן מעשי למשפחות ולעסקים.', 'מדריכים קצרים ויישומיים.', 'מאמרים יתפרסמו באופן שוטף בגרסאות הבאות.'],
    sections: [
      { title: 'קטגוריות מתוכננות', items: ['תזרים מזומנים חכם.', 'ניהול הלוואות וריביות.', 'בניית הרגלים פיננסיים בריאים.'] }
    ]
  },
  contact: {
    title: 'צור קשר',
    intro: 'נשמח לעזור בכל שאלה מקצועית, תקלה טכנית או בקשת שיתוף פעולה.',
    points: [`אימייל שירות: ${SITE_PROFILE.contactEmail}`, `מיקום כללי: ${SITE_PROFILE.city}`, 'זמן מענה יעד: עד שני ימי עסקים.'],
    sections: [
      { title: 'לפני שפונים', items: ['כדאי לצרף צילום מסך של הבעיה.', 'לציין דפדפן ומכשיר (מובייל/מחשב).', 'לכתוב בקצרה מה ציפית שיקרה ומה קרה בפועל.'] }
    ]
  },
  support: {
    title: 'תמיכה',
    intro: 'מרכז התמיכה מיועד לפתרון תקלות, הדרכה ושאלות שימוש.',
    points: ['מדריכי התחלה מהירה.', 'פתרון בעיות נפוצות.', 'תיעוד מורחב יתווסף בהמשך.'],
    sections: [
      { title: 'נושאי תמיכה מרכזיים', items: ['ייבוא קבצים מהבנק.', 'ניהול הלוואות והחזרים.', 'שחזור מידע וגיבויים.', `פניות שירות במייל: ${SITE_PROFILE.contactEmail}`] }
    ]
  },
  help: {
    title: 'עזרה',
    intro: 'מרכז עזרה מסודר עם תשובות קצרות וברורות.',
    points: ['שאלות נפוצות (FAQ).', 'הסברים על דוחות ונתונים.', 'העמוד המלא יושלם בשלב הבא.'],
    sections: [
      { title: 'למי זה מתאים', items: ['משפחות שרוצות שליטה חודשית בתזרים.', 'עצמאים שרוצים תמונת מצב פשוטה.', 'משתמשים שמחפשים מעקב התחייבויות מסודר.'] }
    ]
  },
  privacy: {
    title: 'מדיניות פרטיות',
    intro: 'מדיניות זו מסבירה אילו נתונים מעובדים, מדוע, וכיצד ניתן לממש זכויות פרטיות.',
    points: ['איסוף מינימלי הנדרש לתפקוד השירות.', 'שימוש במידע לצורך תפעול, אבטחה ושיפור המוצר.', 'שמירת מידע לפרקי זמן סבירים בלבד.'],
    sections: [
      { title: 'סוגי מידע', items: ['נתוני שימוש ותוכן שהמשתמש מזין למערכת.', 'מידע טכני בסיסי לשיפור יציבות ואבטחה.', 'נתוני תמיכה שנשלחים ביוזמת המשתמש.'] },
      { title: 'זכויות משתמש', items: ['בקשה לעיון במידע.', 'בקשה לתיקון או מחיקה (בכפוף לדין).', `פנייה בנושא פרטיות לכתובת: ${SITE_PROFILE.contactEmail}`] }
    ]
  },
  terms: {
    title: 'תנאי שימוש',
    intro: 'תנאי השימוש מגדירים את מסגרת השימוש בשירות והתחייבויות המשתמש.',
    points: ['הרשאות שימוש ושימוש אסור.', 'הגבלת אחריות ושיפוי.', 'סמכות שיפוט ועדכוני תנאים.'],
    sections: [
      { title: 'עקרונות שימוש', items: ['השירות מיועד לשימוש חוקי בלבד.', 'המשתמש אחראי לנכונות המידע שהוא מזין.', 'הנתונים במערכת אינם ייעוץ משפטי/פיננסי מחייב.', `הדין החל וסמכות השיפוט: ${SITE_PROFILE.jurisdiction}.`] }
    ]
  },
  conditions: {
    title: 'תנאים והגבלות',
    intro: 'מסמך משלים לתנאי שימוש, כולל תנאים מסחריים ותפעוליים.',
    points: ['מדיניות שירות ותפעול.', 'ביטולים ושינויים.', 'מגבלות שימוש במערכת.'],
    sections: [
      { title: 'מסגרת שירות', items: ['ייתכנו עדכונים ושינויים תקופתיים.', 'זמינות השירות עשויה להיות מושפעת מתחזוקה.', 'תנאים מסחריים יפורסמו בהתאם למסלול השירות.'] }
    ]
  },
  cookies: {
    title: 'מדיניות עוגיות',
    intro: 'המסמך יפרט שימוש בקובצי Cookie וכלי מדידה באתר.',
    points: ['סוגי עוגיות ותפקידן.', 'ניהול הסכמה והעדפות משתמש.', 'הסבר על צדדים שלישיים, ככל שיש.'],
    sections: [
      { title: 'למה משתמשים בעוגיות', items: ['שמירת העדפות משתמש.', 'שיפור ביצועים ואמינות.', 'נכון להיום לא מופעלים כלי מעקב צד שלישי לצורכי פרסום.'] }
    ]
  },
  accessibility: {
    title: 'הצהרת נגישות',
    intro: 'הצהרת הנגישות מתארת את רמת ההנגשה, מגבלות ידועות ודרכי פנייה.',
    points: ['התאמה ל-WCAG 2.1 AA.', 'רכז/ת נגישות וערוצי קשר.', 'שיפורים שוטפים לפי בדיקות תקופתיות.'],
    sections: [
      { title: 'נגישות בפועל במוצר', items: ['ניווט מקלדת מלא במרכיבים מרכזיים.', 'תמיכה בסיסית בקוראי מסך.', 'התאמות Reduced Motion ומשוב פוקוס ברור.', `אחראי נגישות: ${SITE_PROFILE.operatorName} | אימייל: ${SITE_PROFILE.contactEmail}`] }
    ]
  },
  rights: {
    title: 'זכויות יוצרים',
    intro: 'כל התכנים, הממשק והמיתוג מוגנים בזכויות יוצרים בהתאם לדין.',
    points: ['אין להעתיק או להפיץ ללא אישור.', 'שימוש מסחרי דורש הרשאה מפורשת.', 'הבהרות מלאות יתווספו בנוסח הסופי.'],
    sections: [
      { title: 'שימוש מותר', items: ['שימוש פרטי/ארגוני בהתאם לתנאי השימוש.', 'איסור הפצה ללא הרשאה.', 'העתקה חלקית מותרת רק באישור כתוב.'] }
    ]
  }
};

const SiteFooter = ({ onOpenDoc }) => {
  const year = new Date().getFullYear();
  const groups = [
    { title: 'חברה', items: [{ key: 'about', label: 'אודותינו' }, { key: 'blog', label: 'בלוג' }, { key: 'contact', label: 'צור קשר' }] },
    { title: 'תמיכה ושירות', items: [{ key: 'support', label: 'תמיכה' }, { key: 'help', label: 'עזרה' }, { key: 'accessibility', label: 'הצהרת נגישות' }] },
    { title: 'משפט ופרטיות', items: [{ key: 'privacy', label: 'מדיניות פרטיות' }, { key: 'terms', label: 'תנאי שימוש' }, { key: 'conditions', label: 'תנאים והגבלות' }, { key: 'cookies', label: 'מדיניות עוגיות' }, { key: 'rights', label: 'זכויות יוצרים' }] }
  ];

  return (
    <footer className="site-footer" aria-label="פוטר אתר">
      <div className="site-footer-top">
        <div className="site-footer-brand">
          <div className="site-footer-logo">Family Office</div>
          <p className="site-footer-tagline">מערכת פיננסית משפחתית ברמה מקצועית, שקופה ונגישה.</p>
        </div>
        <div className="site-footer-grid">
          {groups.map((group) => (
            <div key={group.title} className="site-footer-col">
              <h4 className="site-footer-title">{group.title}</h4>
              <div className="site-footer-links">
                {group.items.map((item) => (
                  <button key={item.key} type="button" className="site-footer-link" onClick={() => onOpenDoc?.(item.key)}>
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="site-footer-bottom">
        <div className="site-footer-copy">© {year} Family Office. כל הזכויות שמורות.</div>
        <div className="site-footer-meta">מופעל על ידי {SITE_PROFILE.operatorName} (מפעיל פרטי)</div>
      </div>
    </footer>
  );
};

const InfoPagesView = ({ activeKey = 'about', onOpenDoc, notify }) => {
  const doc = FOOTER_DOCS[activeKey] || FOOTER_DOCS.about;
  const [contactForm, setContactForm] = useState({ fullName: '', email: '', topic: 'שאלה כללית', message: '', consent: false, website: '' });
  const [contactErrors, setContactErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const contactOpenedAtRef = useRef(Date.now());
  const docLinks = [
    { key: 'about', label: 'אודותינו' },
    { key: 'contact', label: 'צור קשר' },
    { key: 'privacy', label: 'מדיניות פרטיות' },
    { key: 'terms', label: 'תנאי שימוש' },
    { key: 'conditions', label: 'תנאים והגבלות' },
    { key: 'cookies', label: 'מדיניות עוגיות' },
    { key: 'accessibility', label: 'הצהרת נגישות' },
    { key: 'rights', label: 'זכויות יוצרים' },
    { key: 'support', label: 'תמיכה' },
    { key: 'help', label: 'עזרה' },
    { key: 'blog', label: 'בלוג' },
  ];
  const updateContact = (patch) => setContactForm((prev) => ({ ...prev, ...patch }));
  const resetContactForm = () => {
    setContactForm({ fullName: '', email: '', topic: 'שאלה כללית', message: '', consent: false, website: '' });
    setContactErrors({});
    contactOpenedAtRef.current = Date.now();
  };

  const submitContact = async () => {
    const errs = {};
    const now = Date.now();
    const elapsedMs = now - contactOpenedAtRef.current;
    const cooldownKey = 'finoffice_contact_last_submit_at';
    const lastSubmitAt = Number(window.localStorage.getItem(cooldownKey) || 0);
    const cooldownMs = 45 * 1000;

    if (String(contactForm.website || '').trim()) {
      notify?.('הפנייה נחסמה אוטומטית מסיבות אבטחה', 'warning');
      return;
    }
    if (elapsedMs < 2500) {
      notify?.('אנא נסה/י שוב בעוד כמה שניות', 'warning');
      return;
    }
    if (lastSubmitAt > 0 && now - lastSubmitAt < cooldownMs) {
      const leftSec = Math.ceil((cooldownMs - (now - lastSubmitAt)) / 1000);
      notify?.(`אפשר לשלוח פנייה נוספת בעוד כ-${leftSec} שניות`, 'info');
      return;
    }

    if (!String(contactForm.fullName || '').trim()) errs.fullName = 'יש להזין שם מלא.';
    if (!String(contactForm.email || '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(contactForm.email || '').trim())) errs.email = 'יש להזין כתובת אימייל תקינה.';
    if (!String(contactForm.message || '').trim() || String(contactForm.message || '').trim().length < 10) errs.message = 'יש להזין הודעה מפורטת (לפחות 10 תווים).';
    if (!contactForm.consent) errs.consent = 'יש לאשר יצירת קשר לצורך מענה.';

    setContactErrors(errs);
    if (Object.keys(errs).length > 0) {
      notify?.('יש להשלים את שדות הטופס המסומנים', 'warning');
      return;
    }

    const payload = {
      fullName: String(contactForm.fullName || '').trim(),
      email: String(contactForm.email || '').trim(),
      topic: String(contactForm.topic || 'שאלה כללית').trim(),
      message: String(contactForm.message || '').trim(),
      source: 'family-office-site',
      submittedAt: new Date().toISOString()
    };

    const endpoint = String(import.meta?.env?.VITE_CONTACT_ENDPOINT || '').trim();
    setIsSubmitting(true);
    try {
      if (endpoint) {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error(`Contact endpoint returned ${res.status}`);
        window.localStorage.setItem(cooldownKey, String(Date.now()));
        notify?.('הפנייה נשלחה בהצלחה', 'success');
        resetContactForm();
        return;
      }

      // Netlify Forms (free): works when site is deployed on Netlify and form exists in index.html
      const netlifyPayload = new URLSearchParams({
        'form-name': 'contact',
        fullName: payload.fullName,
        email: payload.email,
        topic: payload.topic,
        message: payload.message,
        'bot-field': ''
      });
      const netlifyRes = await fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: netlifyPayload.toString()
      });
      if (!netlifyRes.ok) throw new Error(`Netlify form returned ${netlifyRes.status}`);
      window.localStorage.setItem(cooldownKey, String(Date.now()));
      notify?.('הפנייה נשלחה בהצלחה', 'success');
      resetContactForm();
      return;
    } catch (e) {
      console.error(e);
      notify?.('שליחה ישירה נכשלה, נפתח טיוטת מייל כחלופה', 'warning');
    } finally {
      setIsSubmitting(false);
    }

    const subject = encodeURIComponent(`[Family Office] ${payload.topic} - ${payload.fullName}`);
    const body = encodeURIComponent(
      `שם: ${payload.fullName}\nאימייל: ${payload.email}\nנושא: ${payload.topic}\n\nהודעה:\n${payload.message}`
    );
    window.localStorage.setItem(cooldownKey, String(Date.now()));
    window.location.href = `mailto:${SITE_PROFILE.contactEmail}?subject=${subject}&body=${body}`;
    notify?.('נפתחה טיוטת מייל למשלוח הפנייה', 'success');
  };

  return (
    <div className="view info-pages-view">
      <ViewHero title={doc.title} subtitle="מרכז מידע, משפט ושירות לקוח" icon={FileText}>
        <div className="info-pages-grid">
          <div className="info-pages-main">
            <Card title={doc.title} subtitle="טיוטה מקצועית לשלב הפיתוח הנוכחי" icon={FileText}>
              <p className="info-doc-intro">{doc.intro}</p>
              <ul className="info-doc-list">
                {(doc.points || []).map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              {(doc.sections || []).map((section) => (
                <div key={section.title} className="info-doc-section">
                  <h4 className="info-doc-section-title">{section.title}</h4>
                  <ul className="info-doc-list">
                    {(section.items || []).map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </Card>
            {activeKey === 'contact' && (
              <Card title="טופס יצירת קשר" subtitle="מענה מקצועי עד שני ימי עסקים" icon={Mail}>
                <div className="contact-form-grid">
                  <div className="contact-field">
                    <label htmlFor="contact-full-name">שם מלא</label>
                    <input id="contact-full-name" className={`input-field ${contactErrors.fullName ? 'input-error' : ''}`} value={contactForm.fullName} onChange={(e) => updateContact({ fullName: e.target.value })} placeholder="לדוגמה: ישראל ישראלי" />
                    {contactErrors.fullName && <div className="contact-error">{contactErrors.fullName}</div>}
                  </div>
                  <div className="contact-field">
                    <label htmlFor="contact-email">אימייל</label>
                    <input id="contact-email" className={`input-field ${contactErrors.email ? 'input-error' : ''}`} value={contactForm.email} onChange={(e) => updateContact({ email: e.target.value })} placeholder="name@company.com" />
                    {contactErrors.email && <div className="contact-error">{contactErrors.email}</div>}
                  </div>
                  <div className="contact-field">
                    <label htmlFor="contact-topic">נושא</label>
                    <select id="contact-topic" className="input-field" value={contactForm.topic} onChange={(e) => updateContact({ topic: e.target.value })}>
                      <option>שאלה כללית</option>
                      <option>תמיכה טכנית</option>
                      <option>בקשת פיצ'ר</option>
                      <option>שיתוף פעולה עסקי</option>
                    </select>
                  </div>
                  <div className="contact-field contact-field-full">
                    <label htmlFor="contact-message">הודעה</label>
                    <textarea id="contact-message" className={`input-field contact-textarea ${contactErrors.message ? 'input-error' : ''}`} value={contactForm.message} onChange={(e) => updateContact({ message: e.target.value })} placeholder="איך נוכל לעזור?" />
                    {contactErrors.message && <div className="contact-error">{contactErrors.message}</div>}
                  </div>
                  <div className="contact-hp-field" aria-hidden="true">
                    <label htmlFor="contact-website">Website</label>
                    <input id="contact-website" tabIndex={-1} autoComplete="off" className="input-field" value={contactForm.website} onChange={(e) => updateContact({ website: e.target.value })} />
                  </div>
                </div>
                <div className="contact-consent-wrap">
                  <label className="contact-consent">
                    <input type="checkbox" checked={contactForm.consent} onChange={(e) => updateContact({ consent: e.target.checked })} />
                    אני מאשר/ת שימוש בפרטים לצורך מענה לפנייה.
                  </label>
                  {contactErrors.consent && <div className="contact-error">{contactErrors.consent}</div>}
                </div>
                <div className="contact-actions">
                  <Button icon={Mail} onClick={submitContact} disabled={isSubmitting}>{isSubmitting ? 'שולח...' : 'שליחת פנייה'}</Button>
                </div>
              </Card>
            )}
          </div>
          <div className="info-pages-side">
            <Card title="ניווט מהיר" subtitle="כל עמודי המידע החשובים" icon={List}>
              <div className="info-doc-links">
                {docLinks.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`info-doc-link ${item.key === activeKey ? 'active' : ''}`}
                    onClick={() => onOpenDoc?.(item.key)}
                    aria-current={item.key === activeKey ? 'page' : undefined}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </Card>
          </div>
        </div>
      </ViewHero>
    </div>
  );
};

const Layout = ({ children, texts, currentUser, setCurrentUser, activeTab, setActiveTab, toggleModal, theme, setTheme, onOpenDoc, headerTitle }) => {
  const menuItems = [{ id: 'dashboard', icon: LayoutDashboard, label: texts.nav_dashboard }, { id: 'loans', icon: Activity, label: texts.nav_loans }, { id: 'finance', icon: CreditCard, label: texts.nav_finance }, { id: 'standing', icon: Heart, label: texts.nav_standing }, { id: 'control', icon: ShieldCheck, label: texts.nav_control }, { id: 'capital', icon: TrendingUp, label: texts.nav_capital }, { id: 'files', icon: FileSpreadsheet, label: texts.nav_files }, { id: 'settings', icon: Settings, label: texts.nav_settings }];
  const onSelectTab = useCallback((tabId) => setActiveTab(tabId), [setActiveTab]);
  return (
    <div className="app-container" data-view={activeTab} data-theme={theme}>
      <a href="#main-content-area" className="skip-link">דלג לתוכן הראשי</a>
      <FontStyles />
      <aside className="sidebar" aria-label="סרגל צד">
        <div className="brand"><div className="brand-icon"><Wallet size={24} /></div><div><div className="brand-title">{texts.app_title}</div><div className="brand-subtitle">{texts.app_subtitle}</div></div></div>
        <div className="user-toggle"><button type="button" onClick={() => setCurrentUser('משפחה')} aria-pressed={currentUser === 'משפחה'} className={`user-btn ${currentUser === 'משפחה' ? 'active' : ''}`}>{texts.user_family}</button><button type="button" onClick={() => setCurrentUser('נוסף')} aria-pressed={currentUser === 'נוסף'} className={`user-btn ${currentUser === 'נוסף' ? 'active' : ''}`}>{texts.user_business}</button></div>
        <nav className="nav-menu" aria-label="ניווט ראשי">{menuItems.map(tab => (<button type="button" key={tab.id} onClick={() => onSelectTab(tab.id)} className={`nav-item nav-item-btn ${activeTab === tab.id ? 'active' : ''}`} aria-current={activeTab === tab.id ? 'page' : undefined}><tab.icon size={20} /> {tab.label}</button>))}</nav>
        <div className="sidebar-footer"><button type="button" className="sidebar-import-btn" onClick={() => toggleModal('import')}><Upload size={16} /> {texts.btn_import_side}</button></div>
      </aside>
      <main className="main-content" id="main-content-area" tabIndex={-1}>
        <div className="top-header">
            <h1 className="page-title">{headerTitle || texts[`nav_${activeTab}`] || texts.nav_dashboard}</h1>
            <div className="header-actions">
                <button type="button" className="icon-pill" aria-pressed={theme === 'dark'} onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "מעבר למצב יום" : "מעבר למצב לילה"}>
                    {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
                    <span className="icon-pill-label">{theme === "dark" ? "מצב יום" : "מצב לילה"}</span>
                </button>
            </div>
        </div>
        <div className="scrollable-area">
          {children}
          <SiteFooter onOpenDoc={onOpenDoc} />
        </div>
        <nav className="mobile-bottom-nav" aria-label="ניווט מהיר">
          {menuItems.map((tab) => (
            <button
              type="button"
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              className={`mobile-nav-item ${activeTab === tab.id ? 'active' : ''}`}
              aria-current={activeTab === tab.id ? 'page' : undefined}
              aria-label={tab.label}
            >
              <tab.icon size={18} />
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>
      </main>
    </div>
  );
}

const GlobalModals = ({ modals, toggleModal, modalContext, formData, setFormData, handleCreateWrapper, handleDeleteWrapper, handleResetWrapper, fileInputRef, handleFileUpload, setSelectedBankName, tempBalance, setTempBalance, updateBankBalance, selectedBankKey, setMaaserotBalance, creditScore, setCreditScore, creditLimit, setCreditLimit, aiAnalysis, texts, textSearch, setTextSearch, activeEditorCategory, setActiveEditorCategory, editorGroups, updateText, currentUser, bankLabels, setBankLabels, notify, confirmConfig, onConfirmDecision }) => {
  return (
    <>
      <Modal isOpen={modals.ai} onClose={() => toggleModal('ai', false)} title="עוזר פיננסי חכם 🤖">
        <div className="ai-modal-wrap">
            {!aiAnalysis ? (
              <div className="animate-in ai-loading">
                <Brain size={48} className="spin-slow ai-loading-icon" color="#6366f1" />
                <h3 className="ai-loading-title">העוזר החכם מנתח את הנתונים שלך...</h3>
                <p className="ai-loading-sub">בודק תזרימים, התחייבויות וחוסן פיננסי</p>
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
                    <div className="ai-kpi-value ai-kpi-value-sm">{(aiAnalysis[0] || '').slice(0, 28)}{(aiAnalysis[0]||'').length>28?'…':''}</div>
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
                  <div className="ai-panel-actions">
                    <Button variant="outline" icon={Lightbulb} onClick={() => { if (typeof notify === 'function') notify('טיפ: ודא שכל העסקאות מסומנות נכון (שולם/התקבל/קבוע) כדי לקבל תובנות מדויקות יותר.', 'info'); else console.info('טיפ: ודא שכל העסקאות מסומנות נכון (שולם/התקבל/קבוע) כדי לקבל תובנות מדויקות יותר.'); }}>טיפ לשיפור הדיוק</Button>
                    <Button variant="success" icon={CheckCircle} onClick={() => toggleModal('ai', false)}>סגור</Button>
                  </div>
                </div>
              </div>
            )}
</div>
      </Modal>
      <Modal isOpen={modals.textEditor} onClose={() => toggleModal('textEditor', false)} title="" className="large text-studio-modal">
        <div className="studio-modal">
          <div className="studio-header"><h2 className="studio-title">סטודיו שפה וממשק 🎨</h2><Button variant="ghost" ariaLabel="סגירת סטודיו שפה וממשק" onClick={() => toggleModal('textEditor', false)}><X size={24} /></Button></div>
          <div className="studio-body">
            <div className="studio-sidebar">{Object.entries(editorGroups || {}).map(([key, group]) => { const Icon = group?.icon || List; return (<button type="button" key={key} className={`studio-category studio-category-btn ${activeEditorCategory === key ? 'active' : ''}`} onClick={() => { setActiveEditorCategory(key); setTextSearch(''); }} title="בחר קטגוריה"><Icon size={18} /> {group?.label || key}</button>); })}</div>
            <div className="studio-content">
              <div className="studio-search-bar"><Search size={20} color="var(--text-muted)" /><input placeholder="חפש/י טקסט, כפתור או כותרת..." aria-label="חיפוש טקסטים בסטודיו" className="studio-search-input" value={textSearch} onChange={e => setTextSearch(e.target.value)} /></div>
              <div className="studio-grid">{(textSearch ? Object.keys(texts) : (editorGroups[activeEditorCategory]?.keys || [])).filter(k => { if (!textSearch) return true; const q = String(textSearch || '').toLowerCase(); const cur = String(texts?.[k] ?? '').toLowerCase(); const def = String(DEFAULT_TEXTS?.[k] ?? '').toLowerCase(); return k.toLowerCase().includes(q) || cur.includes(q) || def.includes(q); }).map((key) => { const defaultValue = (typeof DEFAULT_TEXTS?.[key] === 'string') ? String(DEFAULT_TEXTS[key]) : ''; const humanKey = String(key || '').replace(/_/g, ' '); const label = (TEXT_LABELS && TEXT_LABELS[key]) ? TEXT_LABELS[key] : humanKey; return (<div key={key} className="studio-field-card"><label className="studio-label"><span className="studio-label-text"><span className="studio-label-title">{label}</span><span className="studio-key">{humanKey}</span></span><button type="button" className="studio-reset-icon-btn" onClick={() => updateText(key, DEFAULT_TEXTS?.[key] || '')} aria-label={`איפוס ${label} לברירת מחדל`} title="איפוס לברירת מחדל"><RotateCcw size={14} className="studio-reset-icon" /></button></label><input value={String((texts && Object.prototype.hasOwnProperty.call(texts, key) ? texts[key] : undefined) ?? (DEFAULT_TEXTS?.[key] ?? '') )} onChange={e => updateText(key, e.target.value)} className="studio-input" aria-label={label} placeholder={(defaultValue && String(defaultValue).trim()) ? `ברירת מחדל: ${defaultValue}` : 'הזן/י טקסט...'} /></div>); })}</div>
            </div>
          </div>
        </div>
      </Modal>
      <Modal isOpen={modals.add} onClose={() => toggleModal('add', false)} title="הוספה חדשה">
        <div className="add-modal-form">
          <input placeholder="שם / תיאור" aria-label="שם או תיאור" className="input-field" onChange={e => setFormData({ ...formData, description: e.target.value })} />
          <input type="number" placeholder="סכום בש״ח" aria-label="סכום בשקלים" className="input-field" onChange={e => setFormData({ ...formData, amount: e.target.value })} />
          {(modalContext.type === 'income' || modalContext.type === 'expense') && (
            <>
              <div className="checkbox-wrapper">
                <input type="checkbox" onChange={e => setFormData({ ...formData, isFixed: e.target.checked })} id="isFixed" className="checkbox-md" />
                <label htmlFor="isFixed" className="checkbox-label">האם זו פעולה קבועה?</label>
              </div>
              <input type="number" placeholder="יום בחודש" aria-label="יום בחודש" className="input-field" onChange={e => setFormData({ ...formData, dayOfMonth: e.target.value })} />
            </>
          )}
          {modalContext.type === 'standingOrder' && (
            <>
              <select className="input-field" aria-label="סוג הוראת קבע" onChange={e => setFormData({ ...formData, standingOrderType: e.target.value })}>
                <option value="other">הוראת קבע רגילה</option>
                <option value="donation">תרומה / צדקה</option>
              </select>
              <input type="number" placeholder="יום חיוב בחודש" aria-label="יום חיוב בחודש" className="input-field" onChange={e => setFormData({ ...formData, dayOfMonth: e.target.value })} />
            </>
          )}
          {modalContext.type === 'loan' && (
            <>
              <input type="number" placeholder="יתרה לסילוק (אם יש) / סכום" aria-label="יתרה לסילוק או סכום" className="input-field" onChange={e => setFormData({ ...formData, totalBalance: e.target.value, amount: e.target.value })} />
              <input type="number" placeholder="סכום מקורי" aria-label="סכום מקורי" className="input-field" onChange={e => setFormData({ ...formData, originalAmount: e.target.value })} />
              <input type="number" step="0.01" placeholder="ריבית שנתית (%) לדוגמה 7.9" aria-label="ריבית שנתית באחוזים" className="input-field" onChange={e => setFormData({ ...formData, interestRate: e.target.value })} />
              <input type="number" placeholder="מספר חודשים" aria-label="מספר חודשים" className="input-field" onChange={e => setFormData({ ...formData, totalMonths: e.target.value })} />
              <div className="add-modal-grid2">
                <input type="number" placeholder="חודשים שולמו (אופציונלי)" aria-label="חודשים ששולמו" className="input-field" onChange={e => setFormData({ ...formData, monthsPaid: e.target.value })} />
                <input type="number" placeholder="חודשים נשארו (אופציונלי)" aria-label="חודשים שנותרו" className="input-field" onChange={e => setFormData({ ...formData, monthsRemaining: e.target.value })} />
              </div>
              <div className="add-loan-calc-box">
                <div className="add-loan-calc-label">החזר חודשי מחושב אוטומטית</div>
                <div className="add-loan-calc-value" aria-live="polite">{formatCurrency(Math.round(LoanMath.pmt(Number(formData.interestRate ?? 0), Number(formData.totalMonths ?? 0), Number(formData.totalBalance ?? formData.amount ?? formData.originalAmount ?? 0))))}</div>
              </div>
              <input type="number" placeholder="יום חיוב בחודש" aria-label="יום חיוב בחודש" className="input-field" onChange={e => setFormData({ ...formData, dayOfMonth: e.target.value })} />
            </>
          )}
          {modalContext.type === 'investment' && (
            <>
              <select className="input-field" aria-label="קטגוריית השקעה" onChange={e => setFormData({ ...formData, category: e.target.value })} defaultValue={modalContext.category || formData.category || 'כללי'}>
                <option value="כללי">כללי</option>
                <option value="שוק ההון">שוק ההון</option>
                <option value="קרן השתלמות">קרן השתלמות</option>
                <option value="קרן פנסיה">קרן פנסיה</option>
                <option value="חיסכון לילדים">חיסכון לילדים</option>
                <option value="ביטוח מנהלים">ביטוח מנהלים</option>
                <option value="מכשיר אחר">מכשיר אחר</option>
              </select>
              <input placeholder="מוסד / בית השקעות (לדוגמה: מיטב / הפניקס / כלל)" aria-label="מוסד או בית השקעות" className="input-field" onChange={e => setFormData({ ...formData, institution: e.target.value })} />
              <input type="number" placeholder="עלות / הפקדות עד היום (אופציונלי)" aria-label="עלות או הפקדות עד היום" className="input-field" onChange={e => setFormData({ ...formData, originalAmount: e.target.value })} />
              <input type="number" placeholder="שווי נוכחי (במקום 'סכום')" aria-label="שווי נוכחי" className="input-field" onChange={e => setFormData({ ...formData, currentValue: e.target.value, amount: e.target.value })} />
            </>
          )}
          <Button onClick={handleCreateWrapper}>שמור ועדכן</Button>
        </div>
      </Modal>
      <Modal isOpen={modals.delete} onClose={() => toggleModal('delete', false)} title="מחיקה">
        <div className="modal-confirm-wrap">
          <p className="modal-confirm-text">האם למחוק פריט זה לצמיתות?</p>
          <div className="modal-confirm-actions">
            <Button variant="ghost" className="modal-confirm-btn" onClick={() => toggleModal('delete', false)}>ביטול</Button>
            <Button variant="danger" className="modal-confirm-btn" onClick={handleDeleteWrapper}>כן, מחק</Button>
          </div>
        </div>
      </Modal>
      <Modal isOpen={modals.import} onClose={() => toggleModal('import', false)} title="ייבוא קבצי בנק">
        <div
          className="drop-zone"
          role="button"
          tabIndex={0}
          aria-label="בחירת קבצי בנק לייבוא"
          onClick={() => fileInputRef.current && fileInputRef.current.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current && fileInputRef.current.click();
            }
          }}
        >
          <Upload size={40} color="#94a3b8" className="import-upload-icon" />
          <div className="import-drop-text">לחץ כאן לבחירת קבצי אקסל/CSV</div>
          <select className="input-field import-bank-select" aria-label="בחירת בנק לייבוא" onClick={e => e.stopPropagation()} onChange={e => setSelectedBankName(e.target.value)}>
            <option value="כללי">בחר שם בנק</option>
            <option value="דיסקונט">דיסקונט</option>
            <option value="לאומי">לאומי</option>
            <option value="יהב">יהב</option>
          </select>
        </div>
        <input type="file" multiple ref={fileInputRef} className="hidden-file-input" aria-label="בחירת קבצי CSV או אקסל" onChange={handleFileUpload} accept=".csv, .xlsx, .xls" />
      </Modal>
      <Modal isOpen={modals.reset} onClose={() => toggleModal('reset', false)} title="איפוס נתונים">
        <div className="modal-reset-wrap">
          <AlertOctagon size={48} color="var(--danger)" className="modal-reset-icon" />
          <p className="modal-reset-text">פעולה זו תמחק את כל הנתונים בחשבון <strong>{currentUser}</strong> בלבד.</p>
          <Button variant="danger" className="modal-reset-btn" onClick={handleResetWrapper}>אפס חשבון זה</Button>
        </div>
      </Modal>
      <Modal isOpen={modals.balance} onClose={() => toggleModal('balance', false)} title="עדכון יתרה בבנק">
        <div className="modal-balance-label">עדכון יתרה עבור: <strong>{selectedBankKey === 'discount' ? 'דיסקונט' : selectedBankKey === 'leumi' ? 'לאומי' : selectedBankKey === 'yahav' ? 'יהב' : 'פאגי'}</strong></div>
        <input type="number" aria-label="סכום יתרה בבנק" value={tempBalance} onChange={e => setTempBalance(e.target.value)} className="input-field modal-balance-input" placeholder="0.00" />
        <Button className="modal-balance-btn" onClick={() => { updateBankBalance(selectedBankKey, Number(tempBalance)); toggleModal('balance', false); }}>עדכון</Button>
      </Modal>
      <Modal isOpen={modals.banks} onClose={() => toggleModal('banks', false)} title="עריכת שמות בנקים">
        <div className="modal-banks-wrap">
          <div className="modal-banks-note">
            כאן אפשר לשנות את *שמות התצוגה* של הבנקים. זה לא מוחק נתונים ולא משנה מפתחות פנימיים.
          </div>
          <div className="modal-banks-grid">
            {Object.keys((bankLabels || DEFAULT_BANK_LABELS) || {}).map((key) => (
              <div key={key} className="modal-bank-card">
                <div className="modal-bank-key">{key}</div>
                <input
                  className="input-field bank-name-input"
                  value={String((bankLabels && bankLabels[key]) ?? DEFAULT_BANK_LABELS[key] ?? '')}
                  aria-label={`שם תצוגה לבנק ${key}`}
                  onChange={(e) => {
                    const val = e.target.value;
                    setBankLabels((prev) => ({ ...(prev || DEFAULT_BANK_LABELS), [key]: val }));
                  }}
                  placeholder="שם להצגה"
                />
              </div>
            ))}
          </div>
          <Button className="modal-banks-btn" onClick={() => toggleModal('banks', false)}>
            שמור וסגור
          </Button>
        </div>
      </Modal>
      <Modal isOpen={modals.maaserot} onClose={() => toggleModal('maaserot', false)} title="עדכון חוב צדקה">
        <input type="number" aria-label="סכום חוב צדקה" value={tempBalance} onChange={e => setTempBalance(e.target.value)} className="input-field modal-balance-input" placeholder="0.00" />
        <Button className="modal-balance-btn" onClick={() => { setMaaserotBalance(Number(tempBalance)); toggleModal('maaserot', false); }}>עדכון</Button>
      </Modal>
      <Modal isOpen={modals.credit} onClose={() => toggleModal('credit', false)} title="עדכון נתוני אשראי">
        <div className="modal-credit-wrap">
          <div>
            <label className="modal-credit-label" htmlFor="credit-score-input">דירוג אשראי נוכחי</label>
            <input type="number" id="credit-score-input" aria-label="דירוג אשראי נוכחי" value={creditScore} onChange={e => setCreditScore(Number(e.target.value))} className="input-field" />
          </div>
          <div>
            <label className="modal-credit-label" htmlFor="credit-limit-input">מסגרת אשראי כוללת</label>
            <input type="number" id="credit-limit-input" aria-label="מסגרת אשראי כוללת" value={creditLimit} onChange={e => setCreditLimit(Number(e.target.value))} className="input-field" />
          </div>
          <Button onClick={() => toggleModal('credit', false)}>שמור שינויים</Button>
        </div>
      </Modal>
      <Modal isOpen={modals.confirm} onClose={() => onConfirmDecision(false)} title={confirmConfig?.title || 'אישור'}>
        <div className="modal-confirm-wrap">
          <p className="modal-confirm-text">{confirmConfig?.message || 'האם להמשיך?'}</p>
          <div className="modal-confirm-actions">
            <Button variant="ghost" className="modal-confirm-btn" onClick={() => onConfirmDecision(false)}>ביטול</Button>
            <Button variant={confirmConfig?.confirmVariant || 'danger'} className="modal-confirm-btn" onClick={() => onConfirmDecision(true)}>{confirmConfig?.confirmLabel || 'אישור'}</Button>
          </div>
        </div>
      </Modal>
    </>
  );
};

const MODALS_INITIAL_STATE = { ai: false, textEditor: false, add: false, delete: false, import: false, reset: false, balance: false, banks: false, maaserot: false, credit: false, confirm: false };
const toBankKey = (value) => {
  const v = String(value || '').trim();
  if (v === 'discount' || v === 'דיסקונט') return 'discount';
  if (v === 'leumi' || v === 'לאומי') return 'leumi';
  if (v === 'yahav' || v === 'יהב') return 'yahav';
  if (v === 'pagi' || v === 'פאגי') return 'pagi';
  return 'discount';
};

const App = () => {
  const [currentUser, setCurrentUser] = useState('משפחה');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [infoPageKey, setInfoPageKey] = useState('about');
  const [isPrivacyMode, setIsPrivacyMode] = useState(false);
  useEffect(() => {
    try {
      const key = `finoffice_privacy_default_${currentUser || 'default'}`;
      const v = localStorage.getItem(key);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (v === 'on') setIsPrivacyMode(true);
      if (v === 'off') setIsPrivacyMode(false);
    } catch { /* ignore */ }
  }, [currentUser]);
  const [theme, setTheme] = useState(() => safeLoad('finoffice_theme', 'light'));
  useEffect(() => { try { localStorage.setItem('finoffice_theme', JSON.stringify(theme)); } catch { /* ignore */ } }, [theme]);
  useEffect(() => {
    try {
      localStorage.setItem(`finoffice_privacy_default_${currentUser || 'default'}`, isPrivacyMode ? 'on' : 'off');
    } catch { /* ignore */ }
  }, [currentUser, isPrivacyMode]);
  const [toasts, setToasts] = useState([]);
  const toastTimersRef = useRef(new Set());
  const aiTimerRef = useRef(null);
  const confirmResolverRef = useRef(null);
  const pushToast = useCallback((message, type = 'info') => {
    const id = createId();
    setToasts(prev => [...prev, { id, message, type }]);
    const tid = window.setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
      toastTimersRef.current.delete(tid);
    }, 3200);
    toastTimersRef.current.add(tid);
  }, []);
  const [modals, setModals] = useState(MODALS_INITIAL_STATE);
  const [modalContext, setModalContext] = useState({});
  const [formData, setFormData] = useState({});
  const [confirmConfig, setConfirmConfig] = useState({ title: 'אישור פעולה', message: 'האם להמשיך?', confirmLabel: 'אישור', confirmVariant: 'danger' });
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [textSearch, setTextSearch] = useState('');
  const [activeEditorCategory, setActiveEditorCategory] = useState('general');
  const [selectedBankKey, setSelectedBankName] = useState('discount');
  const [tempBalance, setTempBalance] = useState(''); 
  const finance = useFinanceData(currentUser);
  useEffect(() => {
    const toastTimers = toastTimersRef.current;
    return () => {
      if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
      if (confirmResolverRef.current) confirmResolverRef.current(false);
      toastTimers.forEach(clearTimeout);
      toastTimers.clear();
    };
  }, []);

  const onConfirmDecision = useCallback((ok) => {
    setModals(prev => ({ ...prev, confirm: false }));
    const resolver = confirmResolverRef.current;
    confirmResolverRef.current = null;
    if (resolver) resolver(Boolean(ok));
  }, []);

  const requestConfirm = useCallback((options = {}) => (
    new Promise((resolve) => {
      confirmResolverRef.current = resolve;
      setConfirmConfig({
        title: options.title || 'אישור פעולה',
        message: options.message || 'האם להמשיך?',
        confirmLabel: options.confirmLabel || 'אישור',
        confirmVariant: options.confirmVariant || 'danger'
      });
      setModals(prev => ({ ...prev, confirm: true }));
    })
  ), []);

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

  const toggleModal = useCallback((key, isOpen = true, context = {}) => {
    setModals(prev => ({ ...prev, [key]: isOpen }));
    if (isOpen && key !== 'confirm') {
      setModalContext(context);
      setFormData({});
      setTempBalance(''); 
      if (key === 'ai') {
        setAiAnalysis(null);
        if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
        aiTimerRef.current = window.setTimeout(() => setAiAnalysis(finance.dashboardData.smartInsight), 1500);
      }
    }
  }, [finance.dashboardData.smartInsight]);

  const handleCreateWrapper = useCallback(() => {
    const type = modalContext.type || formData.type;
    if (!type) { toggleModal('add', false); return; }
    if (type === 'investment') {
      const payload = { ...modalContext, id: modalContext.id, name: formData.description || formData.name || modalContext.name || modalContext.description || 'השקעה', category: formData.category || modalContext.category || 'כללי', institution: formData.institution || modalContext.institution || '', originalAmount: Number(formData.originalAmount ?? 0) || 0, currentValue: Number(formData.currentValue ?? formData.amount ?? 0) || 0 };
      finance.addTransaction('investment', payload);
    } else if (type === 'income') { finance.addTransaction('income', { ...modalContext, ...formData, source: formData.description || formData.source || modalContext.source, amount: Number(formData.amount || 0) });
    } else if (type === 'expense') { finance.addTransaction('expense', { ...modalContext, ...formData, target: formData.description || formData.target || modalContext.target, amount: Number(formData.amount || 0) });
    } else if (type === 'standingOrder') { finance.addTransaction('standingOrder', { ...modalContext, ...formData, target: formData.description || formData.target || modalContext.target, amount: Number(formData.amount || 0), date: Number(formData.dayOfMonth || formData.date || 1) });
    } else if (type === 'loan') {
      const totalMonths = Number(formData.totalMonths || 0) || ((Number(formData.monthsPaid || 0) + Number(formData.monthsRemaining || 0)) || 0);
      const totalBalance = Number(formData.totalBalance ?? formData.amount ?? 0) || 0;
      finance.addTransaction('loan', { 
        ...modalContext, 
        ...formData, 
        name: formData.description || formData.name || modalContext.name, 
        originalAmount: Number(formData.originalAmount || 0), 
        interestRate: Number(formData.interestRate || 0), 
        monthsPaid: formData.monthsPaid !== undefined ? Number(formData.monthsPaid || 0) : undefined,
        monthsRemaining: formData.monthsRemaining !== undefined ? Number(formData.monthsRemaining || 0) : undefined,
        totalMonths,
        totalBalance,
        balance: totalBalance,
        monthlyPayment: Math.round(LoanMath.pmt(Number(formData.interestRate ?? 0), Number(totalMonths ?? 0), Number(formData.totalBalance ?? formData.amount ?? formData.originalAmount ?? 0))) || Number(formData.monthlyPayment || 0) || 0, 
        dayOfMonth: Number(formData.dayOfMonth || 1) 
      });
    } else { finance.addTransaction(type, { ...formData, ...modalContext }); }
    pushToast('נשמר בהצלחה ✅', 'success'); toggleModal('add', false);
  }, [finance, formData, modalContext, pushToast, toggleModal]);

  const handleDeleteWrapper = useCallback(() => { if (modalContext.id && modalContext.collection) { finance.deleteItem(modalContext.id, modalContext.collection); } pushToast('נמחק בהצלחה 🗑️', 'success'); toggleModal('delete', false); }, [finance, modalContext, pushToast, toggleModal]);
  const handleResetWrapper = useCallback(() => { finance.resetAll(); pushToast('בוצע איפוס נתונים ✅', 'info'); toggleModal('reset', false); }, [finance, pushToast, toggleModal]);
  const handleFileUpload = useCallback(async (e) => {
    const results = await processBankFile(e, toBankKey(selectedBankKey));
    if (!Array.isArray(results) || results.length === 0) return;

    const imports = {
      investments: [],
      loans: [],
      standingOrders: [],
      expenses: [],
      incomes: []
    };
    const historyEntries = [];
    let importedCount = 0;

    results.forEach((res) => {
      const items = res?.newItems || {};
      imports.investments.push(...(items.investments || []));
      imports.loans.push(...(items.loans || []));
      imports.standingOrders.push(...(items.standingOrders || []));
      imports.expenses.push(...(items.expenses || []));
      imports.incomes.push(...(items.incomes || []));
      if (res?.historyEntry) historyEntries.push(res.historyEntry);
      importedCount += (items.investments || []).length + (items.loans || []).length + (items.standingOrders || []).length + (items.expenses || []).length + (items.incomes || []).length;
      if (Array.isArray(res?.errors) && res.errors.length) {
        pushToast(`${res.fileName}: ${res.errors[0]}`, 'danger');
      } else if (res?.detectedType === 'לא זוהה') {
        pushToast(`לא זוהה מבנה קובץ: "${res.fileName}"`, 'warning');
      }
    });

    if (imports.investments.length) {
      finance.setInvestments((prev) => {
        const map = new Map((prev || []).map((item) => [item.name, item]));
        imports.investments.forEach((item) => map.set(item.name, item));
        return Array.from(map.values());
      });
    }
    if (imports.loans.length) {
      finance.setLoans((prev) => {
        const map = new Map((prev || []).map((item) => [item.name, item]));
        imports.loans.forEach((item) => map.set(item.name, item));
        return Array.from(map.values());
      });
    }
    if (imports.standingOrders.length) {
      finance.setStandingOrders((prev) => {
        const map = new Map((prev || []).map((item) => [item.target, item]));
        imports.standingOrders.forEach((item) => map.set(item.target, item));
        return Array.from(map.values());
      });
    }
    if (imports.expenses.length) {
      finance.setExpenses((prev) => [...(prev || []), ...imports.expenses]);
    }
    if (imports.incomes.length) {
      finance.setIncomes((prev) => [...(prev || []), ...imports.incomes]);
    }
    if (historyEntries.length) {
      finance.setFilesHistory((prev) => [...(prev || []), ...historyEntries]);
    }

    if (importedCount > 0) {
      pushToast(`ייבוא הושלם: ${importedCount} רשומות`, 'success');
    }
    toggleModal('import', false);
  }, [finance, pushToast, selectedBankKey, toggleModal]);

  const onBankClick = useCallback((bank) => { setSelectedBankName(toBankKey(bank)); toggleModal('balance', true); }, [toggleModal]);
  const viewProps = useMemo(() => ({ ...finance, toggleModal, currentUser, isPrivacyMode, setIsPrivacyMode, aiAnalysis, handledAlerts: finance.dismissedAlerts, handleSmartDismiss: finance.dismissAlert, onBankClick, setActiveTab, notify: pushToast, requestConfirm }), [finance, toggleModal, currentUser, isPrivacyMode, aiAnalysis, onBankClick, pushToast, requestConfirm]);
  const openInfoPage = useCallback((key) => {
    if (!key) return;
    setInfoPageKey(key);
    setActiveTab('info');
  }, []);

  const renderView = useCallback(() => {
    const currentHour = new Date().getHours();
    let greetingForHour = finance.texts.greeting_evening;
    if (currentHour < 12) {
      greetingForHour = finance.texts.greeting_morning;
    } else if (currentHour < 18) {
      greetingForHour = finance.texts.greeting_noon;
    }

     switch(activeTab) {
        case 'dashboard': return <DashboardView greeting={greetingForHour} bankLabels={finance.bankLabels} {...viewProps} />;
        case 'loans': return <LoansView bankLabels={finance.bankLabels} onDeleteRequest={(id) => toggleModal('delete', true, { id, collection: 'loans' })} {...viewProps} />;
        case 'finance': return <FinanceView {...viewProps} />;
        case 'standing': return <StandingOrdersView onDeleteRequest={(id) => toggleModal('delete', true, { id, collection: 'standingOrders' })} {...viewProps} />;
        case 'control': return <LoanControlView {...viewProps} />;
        case 'capital': return <CapitalView {...viewProps} />;
        case 'files': return <FilesView {...viewProps} />;
        case 'settings': return <SettingsView currentUser={currentUser} financeSnapshot={() => ({ schemaVersion: 2, data: { incomes: finance.incomes || [], expenses: finance.expenses || [], standingOrders: finance.standingOrders || [], loans: finance.loans || [], investments: finance.investments || [], bankBalances: finance.bankBalances || {}, maaserotBalance: Number(finance.maaserotBalance || 0) } })} handleExportBackup={() => { try { const backup = { schemaVersion: 2, app: 'FamilyOffice', exportedAt: new Date().toISOString(), currentUser, storageKey: finance.storageKey, data: { incomes: finance.incomes || [], expenses: finance.expenses || [], standingOrders: finance.standingOrders || [], loans: finance.loans || [], investments: finance.investments || [], bankBalances: finance.bankBalances || {}, maaserotBalance: Number(finance.maaserotBalance || 0), filesHistory: finance.filesHistory || [], creditScore: Number(finance.creditScore || 0), creditLimit: Number(finance.creditLimit || 0), dismissedAlerts: finance.dismissedAlerts || [], texts: finance.texts || DEFAULT_TEXTS, }, appLocalStorage: (() => { const snap = {}; try { Object.keys(localStorage).forEach(k => { if (String(k).startsWith('finoffice_')) snap[k] = localStorage.getItem(k); }); } catch { /* ignore */ } return snap; })() }; const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backup)); const downloadAnchorNode = document.createElement('a'); downloadAnchorNode.setAttribute("href", dataStr); downloadAnchorNode.setAttribute("download", `finance_backup_${currentUser}_${new Date().toISOString().slice(0,10)}.json`); document.body.appendChild(downloadAnchorNode); downloadAnchorNode.click(); downloadAnchorNode.remove(); pushToast('הגיבוי ירד למחשב בהצלחה ✅', 'success'); } catch (e) { console.error(e); pushToast('שגיאה ביצירת גיבוי', 'danger'); } }} {...viewProps} />;
        case 'info': return <InfoPagesView activeKey={infoPageKey} onOpenDoc={openInfoPage} notify={pushToast} />;
        default: return <div>Not Found</div>;
     }
  }, [activeTab, finance, viewProps, toggleModal, currentUser, pushToast, infoPageKey, openInfoPage]);

  const layoutTitle = activeTab === 'info'
    ? (FOOTER_DOCS[infoPageKey]?.title || 'מידע משפטי ושירות')
    : undefined;

  return (
    <Layout texts={finance.texts} currentUser={currentUser} setCurrentUser={setCurrentUser} activeTab={activeTab} setActiveTab={setActiveTab} toggleModal={toggleModal} theme={theme} setTheme={setTheme} onOpenDoc={openInfoPage} headerTitle={layoutTitle}>
       {renderView()}
       <ToastHost toasts={toasts} />
       <GlobalModals modals={modals} toggleModal={toggleModal} modalContext={modalContext} formData={formData} setFormData={setFormData} handleCreateWrapper={handleCreateWrapper} handleDeleteWrapper={handleDeleteWrapper} handleResetWrapper={handleResetWrapper} fileInputRef={finance.fileInputRef} handleFileUpload={handleFileUpload} setSelectedBankName={setSelectedBankName} tempBalance={tempBalance} setTempBalance={setTempBalance} updateBankBalance={finance.updateBankBalance} selectedBankKey={selectedBankKey} bankLabels={finance.bankLabels} setBankLabels={finance.setBankLabels} setMaaserotBalance={finance.setMaaserotBalance} creditScore={finance.creditScore} setCreditScore={finance.setCreditScore} creditLimit={finance.creditLimit} setCreditLimit={finance.setCreditLimit} aiAnalysis={aiAnalysis} texts={finance.texts} textSearch={textSearch} setTextSearch={setTextSearch} activeEditorCategory={activeEditorCategory} setActiveEditorCategory={setActiveEditorCategory} editorGroups={editorGroups} updateText={finance.updateText} currentUser={currentUser} notify={pushToast} confirmConfig={confirmConfig} onConfirmDecision={onConfirmDecision} />
    </Layout>
  );
}

export default App;


