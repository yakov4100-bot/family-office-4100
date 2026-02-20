import React, { useState } from 'react';
import { X, Save, Activity } from 'lucide-react'; 
import { formatCurrency } from './utils';

export const FontStyles = () => null;

export const Card = ({ title, subtitle, icon: Icon, action, children, className = '', style }) => (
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

export const Button = ({ children, variant = 'primary', icon: Icon, onClick, className = '', style, ariaLabel, type = 'button' }) => {
  const btnClass = `btn btn-${variant} ${className}`;
  return (
    <button type={type} className={btnClass} onClick={onClick} style={style} aria-label={ariaLabel}>
      {Icon && <Icon size={16} />}
      {children}
    </button>
  );
};

// --- כאן התיקון: הוספתי תמיכה ב-className למודאל כדי שנוכל להגדיל אותו ---
export const Modal = ({ isOpen, onClose, title, children, className = '' }) => {
  if (!isOpen) return null;
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className={`modal-content ${className}`} onClick={e => e.stopPropagation()}>
        {/* כותרת וכפתור סגירה */}
        {(title || className.includes('large')) && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: title ? '24px' : '0' }}>
            {title && <h2 style={{ fontSize: '20px', fontWeight: 'bold', margin: 0 }}>{title}</h2>}
            {/* בסטודיו הגדול הכפתור נמצא בתוך ה-Header הפנימי, אז כאן נסתיר אותו אם אין כותרת */}
            {title && <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={24} color="#94a3b8" /></button>}
            </div>
        )}
        {children}
      </div>
    </div>
  );
};

export const VisualStats = ({ income, expense }) => {
  const total = income + expense;
  const incPerc = total ? (income / total) * 100 : 0;
  const expPerc = total ? (expense / total) * 100 : 0;

  return (
    <Card>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 15 }}>
        <span style={{ fontWeight: 600 }}>הכנסות מול הוצאות</span>
      </div>
      <div style={{ display: 'flex', height: 12, borderRadius: 6, overflow: 'hidden', marginBottom: 15 }}>
        <div style={{ width: `${incPerc}%`, background: 'var(--success)' }}></div>
        <div style={{ width: `${expPerc}%`, background: 'var(--danger)' }}></div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
        <div>
          <div style={{ color: 'var(--success)', fontWeight: 'bold' }}>{formatCurrency(income)}</div>
          <div style={{ color: 'var(--text-sub)' }}>הכנסות ({Math.round(incPerc)}%)</div>
        </div>
        <div style={{ textAlign: 'left' }}>
          <div style={{ color: 'var(--danger)', fontWeight: 'bold' }}>{formatCurrency(expense)}</div>
          <div style={{ color: 'var(--text-sub)' }}>הוצאות ({Math.round(expPerc)}%)</div>
        </div>
      </div>
    </Card>
  );
};

export const EditableRow = ({ item, type, onSave, onCancel }) => {
  const [editData, setEditData] = useState({ ...item });

  const getDateValue = () => type === 'loan' ? editData.dayOfMonth : editData.date;
  const getAmountValue = () => {
      if(type === 'loan') return editData.monthlyPayment;
      if(type === 'investment') return editData.currentValue;
      return editData.amount;
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 5, background: '#fff', borderRadius: 8, boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}>
      <div style={{ flex: 1 }}>
        <input 
          autoFocus
          value={editData.name || editData.source || editData.target || editData.description || ''} 
          onChange={(e) => {
             const val = e.target.value;
             if(editData.name !== undefined) setEditData({ ...editData, name: val });
             else if(editData.source !== undefined) setEditData({ ...editData, source: val });
             else if(editData.target !== undefined) setEditData({ ...editData, target: val });
          }}
          className="input-field"
          style={{ padding: '8px', fontSize: '14px' }}
        />
      </div>
      
      {type !== 'investment' && (
        <div style={{ width: '60px' }}>
            <input 
            type="number" min="1" max="31"
            value={getDateValue() || ''} 
            onChange={(e) => {
                const val = Number(e.target.value);
                if(type === 'loan') setEditData({ ...editData, dayOfMonth: val });
                else setEditData({ ...editData, date: val });
            }}
            className="input-field"
            style={{ padding: '8px', textAlign: 'center' }}
            placeholder="יום"
            />
        </div>
      )}

      <div style={{ width: '100px' }}>
        <input 
          type="number"
          value={getAmountValue() || 0} 
          onChange={(e) => {
             const val = Number(e.target.value);
             if(type === 'loan') setEditData({ ...editData, monthlyPayment: val });
             else if(type === 'investment') setEditData({ ...editData, currentValue: val });
             else setEditData({ ...editData, amount: val });
          }}
          className="input-field"
          style={{ padding: '8px', fontWeight: 'bold' }}
        />
      </div>
      <div style={{ display: 'flex', gap: 5 }}>
        <Button variant="success" className="btn-icon" onClick={() => onSave(editData)} icon={Save} ariaLabel="שמירת שינויים" />
        <Button variant="ghost" className="btn-icon" onClick={onCancel} icon={X} ariaLabel="ביטול עריכה" />
      </div>
    </div>
  );
};
