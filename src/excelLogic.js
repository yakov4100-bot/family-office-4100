import * as XLSX from 'xlsx';
import { parseMoney, parseDate } from './utils';

export const processBankFile = (event, selectedBankName, callbacks) => {
  const { 
    setInvestments, setLoans, setStandingOrders, setExpenses, setIncomes, setFilesHistory, 
    toggleModal 
  } = callbacks;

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

        if (!rawData || rawData.length === 0) {
          alert('הקובץ ריק');
          return;
        }

        const batchId = Date.now().toString();
        const importTime = new Date().toISOString();
        
        let newInvestments = [];
        let newLoans = [];
        let newStandingOrders = [];
        let newExpenses = [];
        let newIncomes = [];
        let detectedType = 'לא זוהה';

        // פונקציית עזר למציאת שורת הכותרת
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

        // 1. זיהוי שוק ההון
        if ((headerRow = findHeader(['שם נייר', 'שווי', 'מספר נייר'])) !== -1) {
            detectedType = 'שוק ההון';
            const rows = rawData.slice(headerRow + 1);
            const headers = rawData[headerRow];
            const nameIdx = headers.findIndex(h => String(h).includes('שם נייר'));
            const valIdx = headers.findIndex(h => String(h).includes('שווי'));
            rows.forEach(row => {
                const name = row[nameIdx];
                const val = parseMoney(row[valIdx]);
                if (name && val > 0 && String(name) !== 'סה"כ') { 
                    newInvestments.push({ id: Math.random(), batchId, name, currentValue: val, originalAmount: val, lastUpdated: importTime }); 
                }
            });
            if (newInvestments.length > 0) { 
                setInvestments(prev => { 
                    const map = new Map(prev.map(i => [i.name, i])); 
                    newInvestments.forEach(inv => map.set(inv.name, inv)); 
                    return Array.from(map.values()); 
                }); 
            }
        }
        // 2. זיהוי הלוואות
        else if ((headerRow = findHeader(['שם הלוואה', 'יתרת חוב'])) !== -1) {
            detectedType = 'הלוואות';
            const rows = rawData.slice(headerRow + 1);
            const headers = rawData[headerRow];
            const nameIdx = headers.findIndex(h => String(h).includes('שם הלוואה'));
            const balanceIdx = headers.findIndex(h => String(h).includes('יתרת חוב') || String(h).includes('יתרה לסילוק'));
            const monthlyIdx = headers.findIndex(h => String(h).includes('סכום תשלום קרוב') || String(h).includes('החזר'));
            const dateIdx = headers.findIndex(h => String(h).includes('מועד') || String(h).includes('תאריך פירעון'));
            rows.forEach(row => {
                const name = row[nameIdx];
                const balance = parseMoney(row[balanceIdx]);
                const monthly = parseMoney(row[monthlyIdx]);
                let dayOfMonth = 10;
                if (dateIdx > -1 && row[dateIdx]) { const d = parseDate(row[dateIdx]); if(d.day) dayOfMonth = d.day; }
                if (name && balance > 0) { 
                    newLoans.push({ id: Math.random(), batchId, name, bank: selectedBankName, totalBalance: balance, balance: balance, monthlyPayment: monthly, dayOfMonth, status: 'pending', lastUpdated: importTime }); 
                }
            });
            if (newLoans.length) { 
                setLoans(prev => { 
                    const map = new Map(prev.map(i => [i.name, i])); 
                    newLoans.forEach(l => map.set(l.name, l)); 
                    return Array.from(map.values()); 
                }); 
            }
        }
        // 3. זיהוי הוראות קבע
        else if ((headerRow = findHeader(['שם המוטב', 'סכום'])) !== -1) {
            detectedType = 'הוראות קבע';
            const rows = rawData.slice(headerRow + 1);
            const headers = rawData[headerRow];
            const targetIdx = headers.findIndex(h => String(h).includes('שם המוטב'));
            const amountIdx = headers.findIndex(h => String(h).includes('סכום'));
            const dateIdx = headers.findIndex(h => String(h).includes('ההעברה הבאה'));
            rows.forEach(row => {
                const target = row[targetIdx];
                const amount = parseMoney(row[amountIdx]);
                let day = 1;
                if (dateIdx > -1 && row[dateIdx]) { const d = parseDate(row[dateIdx]); if(d.day) day = d.day; }
                if (target && amount > 0) { 
                    newStandingOrders.push({ id: Math.random(), batchId, target, amount, category: 'הו"ק', type: 'other', date: day, lastUpdated: importTime }); 
                }
            });
            if (newStandingOrders.length) { 
                setStandingOrders(prev => { 
                    const map = new Map(prev.map(i => [i.target, i])); 
                    newStandingOrders.forEach(s => map.set(s.target, s)); 
                    return Array.from(map.values()); 
                }); 
            }
        }
        // 4. זיהוי כרטיסי אשראי
        else if ((headerRow = findHeader(['בית עסק', 'סכום העסקה'])) !== -1 || (headerRow = findHeader(['שם בית עסק', 'סכום חיוב'])) !== -1) {
            detectedType = 'כרטיסי אשראי';
            const rows = rawData.slice(headerRow + 1);
            const headers = rawData[headerRow];
            const descIdx = headers.findIndex(h => String(h).includes('בית עסק') || String(h).includes('שם בית עסק'));
            const amountIdx = headers.findIndex(h => String(h).includes('סכום העסקה') || String(h).includes('סכום מקורי') || String(h).includes('סכום חיוב'));
            const dateIdx = headers.findIndex(h => String(h).includes('תאריך עסקה') || String(h).includes('תאריך רכישה'));
            rows.forEach(row => {
                const desc = row[descIdx];
                const amount = parseMoney(row[amountIdx]);
                if (desc && amount > 0) {
                    let day = 2; let fullDate = null;
                    if(dateIdx > -1 && row[dateIdx]) { const d = parseDate(row[dateIdx]); if(d.day) day = d.day; if(d.fullDate) fullDate = d.fullDate.toISOString(); }
                    newExpenses.push({ id: Math.random(), batchId, target: desc, amount: amount, category: 'אשראי', isFixed: false, paid: true, date: day, transactionDate: fullDate, lastUpdated: importTime });
                }
            });
            if (newExpenses.length) setExpenses(prev => [...prev, ...newExpenses]);
        }
        // 5. זיהוי עובר ושב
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
                const desc = row[descIdx];
                if (!desc) return;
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
                if (creditAmount > 0) newIncomes.push({ id: Math.random(), batchId, source: desc, amount: creditAmount, category: 'עו"ש', received: true, date: day, transactionDate: isoDate, lastUpdated: importTime });
                if (debitAmount > 0) newExpenses.push({ id: Math.random(), batchId, target: desc, amount: debitAmount, category: 'עו"ש', paid: true, date: day, transactionDate: isoDate, lastUpdated: importTime });
            });
            if (newIncomes.length) setIncomes(prev => [...prev, ...newIncomes]);
            if (newExpenses.length) setExpenses(prev => [...prev, ...newExpenses]);
        }
        // התעלמות מדוח סיכום
        else if (findHeader(['סוג הכנסה', 'ממוצע']) !== -1 || findHeader(['סוג הוצאה', 'ממוצע']) !== -1) {
                detectedType = 'דוח סיכום (התעלם)';
                alert(`הקובץ "${file.name}" הוא דוח סיכום.`); return;
        }

        // סיכום ועדכון היסטוריה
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