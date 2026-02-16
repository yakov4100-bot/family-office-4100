export const safeLoad = (key, fallback) => {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch { return fallback; }
};

export const formatCurrency = (num) => {
    if (num === undefined || num === null || isNaN(num)) {
        return new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', maximumFractionDigits: 0 }).format(0);
    }
    return new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', maximumFractionDigits: 0 }).format(num);
};

export const formatDateTime = (d) => { 
    try { 
        if (!d) return '';
        const date = new Date(d); 
        if (isNaN(date.getTime())) return '';
        return `${String(date.getDate()).padStart(2,'0')}/${String(date.getMonth()+1).padStart(2,'0')} ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`; 
    } catch(e) { return ''; } 
};

export const parseMoney = (val) => {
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

export const parseDate = (val) => {
    const defaultDate = { day: new Date().getDate(), fullDate: new Date() };
    if (!val) return defaultDate;
    try {
        if (typeof val === 'number') {
            if (val > 30000) {
                const dateObj = new Date(Math.round((val - 25569)*86400*1000));
                return { day: dateObj.getDate(), fullDate: dateObj };
            }
            if (val >= 1 && val <= 31) return { day: val, fullDate: new Date() }; 
        }
        const str = String(val).trim();
        const parts = str.split(/[\/\-\.]/);
        if (parts.length >= 2) {
            let d = parseInt(parts[0]), m = parseInt(parts[1]) - 1, y = parseInt(parts[2]);
            if (y < 100) y += 2000;
            if (parts[0].length === 4) { y = parseInt(parts[0]); m = parseInt(parts[1]) - 1; d = parseInt(parts[2]); }
            const dateObj = new Date(y, m, d);
            if (!isNaN(dateObj.getTime())) return { day: d, fullDate: dateObj };
        }
        const regDate = new Date(str);
        if (!isNaN(regDate.getTime())) return { day: regDate.getDate(), fullDate: regDate };
        return defaultDate;
    } catch (e) { return defaultDate; }
};