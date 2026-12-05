import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';

interface StaffWorkbenchPanelProps {
  apiBaseUrl: string;
  apiKey: string;
  initialMode?: 'date' | 'specialpp' | 'delete';
  initialDate?: string;
  onEditVisit?: (visitRow: any) => void;
  onDataChanged?: () => void;
}

interface SpecialPpItem {
  code: string;
  name: string;
  servplace?: string;
}

interface StaffVisitRow {
  pcucode: string;
  visitno: number;
  visitdate: string;
  visitTime: string;
  pcucodeperson: string;
  pid: number;
  cid: string;
  fullname: string;
  age: number | null;
  weight: string | number;
  height: string | number;
  waist: string | number;
  pressure: string;
  temperature: string | number;
  pulse: string | number;
  symptoms: string;
  specialpp: SpecialPpItem[];
}

interface PatientSearchHit {
  pid: number;
  pcucodeperson: string;
  cid: string;
  fullname: string;
  age: number | null;
}

interface SppCodeOption {
  code: string;
  name: string;
}

const THAI_MONTHS = [
  '\u0e21.\u0e04.', '\u0e01.\u0e1e.', '\u0e21\u0e35.\u0e04.', '\u0e40\u0e21.\u0e22.',
  '\u0e1e.\u0e04.', '\u0e21\u0e34.\u0e22.', '\u0e01.\u0e04.', '\u0e2a.\u0e04.',
  '\u0e01.\u0e22.', '\u0e15.\u0e04.', '\u0e1e.\u0e22.', '\u0e18.\u0e04.'
];

function getTodayBkkIso(): string {
  const now = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (isNaN(d.getTime())) return getTodayBkkIso();
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function fmtThaiDate(iso?: string | null): string {
  if (!iso) return '-';
  const parts = String(iso).slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  const d = parseInt(parts[2], 10);
  const m = THAI_MONTHS[parseInt(parts[1], 10) - 1] || parts[1];
  const y = parseInt(parts[0], 10) + 543;
  return `${d} ${m} ${y}`;
}

export const StaffWorkbenchPanel: React.FC<StaffWorkbenchPanelProps> = ({ apiBaseUrl, apiKey, initialMode = 'date', initialDate, onEditVisit, onDataChanged }) => {
  const todayIso = getTodayBkkIso();
  const [selectedDate, setSelectedDate] = useState<string>(initialDate || todayIso);
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [visits, setVisits] = useState<StaffVisitRow[]>([]);
  const [filterText, setFilterText] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [showNewModal, setShowNewModal] = useState<boolean>(false);
  const [ptQuery, setPtQuery] = useState<string>('');
  const [ptResults, setPtResults] = useState<PatientSearchHit[]>([]);
  const [selectedPt, setSelectedPt] = useState<PatientSearchHit | null>(null);
  const [formWeight, setFormWeight] = useState<string>('');
  const [formHeight, setFormHeight] = useState<string>('');
  const [formWaist, setFormWaist] = useState<string>('');
  const [formSys, setFormSys] = useState<string>('');
  const [formDia, setFormDia] = useState<string>('');
  const [formPulse, setFormPulse] = useState<string>('');
  const [formTemp, setFormTemp] = useState<string>('');
  const [formSymptoms, setFormSymptoms] = useState<string>('\u0e15\u0e23\u0e27\u0e08\u0e2a\u0e38\u0e02\u0e20\u0e32\u0e1e / \u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e2a\u0e31\u0e0d\u0e0d\u0e32\u0e13\u0e0a\u0e35\u0e1e (Mini Health Station)');
  const [formOptSpp, setFormOptSpp] = useState<string>('');
  const [formOptPlace, setFormOptPlace] = useState<string>('1');
  const [savingVisit, setSavingVisit] = useState<boolean>(false);

  const [sppTarget, setSppTarget] = useState<StaffVisitRow | null>(null);
  const [sppSearch, setSppSearch] = useState<string>('');
  const [sppPresets, setSppPresets] = useState<SppCodeOption[]>([]);
  const [sppOptions, setSppOptions] = useState<SppCodeOption[]>([]);
  const [selectedSppCode, setSelectedSppCode] = useState<string>('');
  const [selectedSppName, setSelectedSppName] = useState<string>('');
  const [sppPlace, setSppPlace] = useState<string>('1');
  const [savingSpp, setSavingSpp] = useState<boolean>(false);

  const headers = { 'x-api-key': apiKey };

  const loadVisits = async (dateStr = selectedDate) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await axios.get(`${apiBaseUrl}/jhcis-api/staff/visits?date=${encodeURIComponent(dateStr)}`, {
        headers,
        timeout: 15000
      });
      if (res.data?.success) {
        setVisits(res.data.visits || []);
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || err.message || '\u0e40\u0e01\u0e34\u0e14\u0e02\u0e49\u0e2d\u0e1c\u0e34\u0e14\u0e1e\u0e25\u0e32\u0e14');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate)) setSelectedDate(initialDate);
  }, [initialDate]);

  useEffect(() => {
    loadVisits(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    setCollapsed(false);
  }, [initialMode]);

  useEffect(() => {
    if (!showNewModal) return;
    const q = ptQuery.trim();
    if (q.length < 2) {
      setPtResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await axios.get(`${apiBaseUrl}/jhcis-api/bp/search?q=${encodeURIComponent(q)}`, {
          headers,
          timeout: 10000
        });
        if (res.data?.success) {
          setPtResults(res.data.data || []);
        }
      } catch {}
    }, 300);
    return () => clearTimeout(t);
  }, [ptQuery, showNewModal]);

  const fetchSppCodes = async (q = '') => {
    try {
      const res = await axios.get(`${apiBaseUrl}/jhcis-api/staff/specialpp/codes?q=${encodeURIComponent(q)}`, {
        headers,
        timeout: 10000
      });
      if (res.data?.success) {
        setSppPresets(res.data.presets || []);
        setSppOptions(res.data.data || []);
      }
    } catch {}
  };

  useEffect(() => {
    if (!sppTarget && !showNewModal) return;
    const t = setTimeout(() => {
      fetchSppCodes(sppSearch.trim());
    }, 250);
    return () => clearTimeout(t);
  }, [sppSearch, sppTarget, showNewModal]);

  const handleDeleteVisit = async (row: StaffVisitRow) => {
    const confirm = await Swal.fire({
      title: '\u0e22\u0e37\u0e19\u0e22\u0e31\u0e19\u0e25\u0e1a\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e1c\u0e39\u0e49\u0e1b\u0e48\u0e27\u0e22\u0e2d\u0e2d\u0e01\u0e08\u0e32\u0e01 JHCIS?',
      html: `<div style="text-align:left; font-size:14px; line-height:1.7; color:#334155;">
        <div style="background:#fef2f2; border:1px solid #fecaca; border-radius:10px; padding:10px 12px; margin-bottom:10px;">
          <strong style="color:#b91c1c; font-size:15.5px;">${row.fullname}</strong>
          <div style="font-size:12.5px; color:#7f1d1d;">CID: ${row.cid || '-'} | SEQ: ${row.visitno}</div>
          <div style="font-size:12.5px; color:#7f1d1d;">\u0e27\u0e31\u0e19\u0e17\u0e35\u0e48\u0e1b\u0e0f\u0e34\u0e1a\u0e31\u0e15\u0e34\u0e07\u0e32\u0e19: ${fmtThaiDate(row.visitdate)}</div>
        </div>
        <div style="color:#b91c1c; font-size:13px;">
          \u0e01\u0e32\u0e23\u0e25\u0e1a\u0e19\u0e35\u0e49\u0e08\u0e30\u0e25\u0e1a Visit (SEQ) \u0e41\u0e25\u0e30\u0e23\u0e32\u0e22\u0e01\u0e32\u0e23\u0e15\u0e23\u0e27\u0e08/\u0e27\u0e34\u0e19\u0e34\u0e08\u0e09\u0e31\u0e22/\u0e22\u0e32/SpecialPP \u0e02\u0e2d\u0e07\u0e04\u0e23\u0e31\u0e49\u0e07\u0e19\u0e35\u0e49\u0e43\u0e19\u0e10\u0e32\u0e19\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25 JHCIS \u0e16\u0e32\u0e27\u0e23 (\u0e44\u0e21\u0e48\u0e25\u0e1a\u0e17\u0e30\u0e40\u0e1a\u0e35\u0e22\u0e19\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34\u0e1a\u0e38\u0e04\u0e04\u0e25)
        </div>
      </div>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: '\u0e22\u0e37\u0e19\u0e22\u0e31\u0e19\u0e25\u0e1a\u0e2d\u0e2d\u0e01\u0e08\u0e32\u0e01 JHCIS',
      cancelButtonText: '\u0e22\u0e01\u0e40\u0e25\u0e34\u0e01',
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#94a3b8'
    });

    if (!confirm.isConfirmed) return;

    try {
      const res = await axios.post(
        `${apiBaseUrl}/jhcis-api/staff/visit/delete`,
        { visitno: row.visitno, pcucode: row.pcucode },
        { headers, timeout: 15000 }
      );
      if (res.data?.success) {
        await loadVisits(selectedDate);
        if (onDataChanged) onDataChanged();
        const tables = (res.data.deletedFrom || []).map((t: any) => `${t.table}(${t.rows})`).join(', ');
        Swal.fire({
          title: '\u0e25\u0e1a\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e2d\u0e2d\u0e01\u0e08\u0e32\u0e01 JHCIS \u0e40\u0e23\u0e35\u0e22\u0e1a\u0e23\u0e49\u0e2d\u0e22\u0e41\u0e25\u0e49\u0e27',
          text: `SEQ ${row.visitno}: ${tables}`,
          icon: 'success',
          timer: 1800,
          showConfirmButton: false
        });
      }
    } catch (err: any) {
      Swal.fire('\u0e40\u0e01\u0e34\u0e14\u0e02\u0e49\u0e2d\u0e1c\u0e34\u0e14\u0e1e\u0e25\u0e32\u0e14', err.response?.data?.message || err.message, 'error');
    }
  };

  const handleSaveBackdateVisit = async () => {
    if (!selectedPt) {
      Swal.fire('\u0e40\u0e01\u0e34\u0e14\u0e02\u0e49\u0e2d\u0e1c\u0e34\u0e14\u0e1e\u0e25\u0e32\u0e14', '\u0e01\u0e23\u0e38\u0e13\u0e32\u0e04\u0e49\u0e19\u0e2b\u0e32\u0e41\u0e25\u0e30\u0e40\u0e25\u0e37\u0e2d\u0e01\u0e1c\u0e39\u0e49\u0e1b\u0e48\u0e27\u0e22\u0e01\u0e48\u0e2d\u0e19\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01', 'warning');
      return;
    }
    setSavingVisit(true);
    try {
      const res = await axios.post(
        `${apiBaseUrl}/jhcis-api/staff/backdate-visit`,
        {
          cid: selectedPt.cid,
          pid: selectedPt.pid,
          visitdate: selectedDate,
          weight: formWeight,
          height: formHeight,
          waist: formWaist,
          sys: formSys,
          dia: formDia,
          pulse: formPulse,
          temp: formTemp,
          symptoms: formSymptoms,
          ppspecial: formOptSpp,
          servplace: formOptPlace
        },
        { headers, timeout: 15000 }
      );
      if (res.data?.success) {
        setShowNewModal(false);
        setSelectedPt(null);
        setPtQuery('');
        setFormWeight('');
        setFormHeight('');
        setFormWaist('');
        setFormSys('');
        setFormDia('');
        setFormPulse('');
        setFormTemp('');
        setFormOptSpp('');
        await loadVisits(selectedDate);
        if (onDataChanged) onDataChanged();
        Swal.fire({
          title: '\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01 Visit \u0e25\u0e07 JHCIS \u0e40\u0e23\u0e35\u0e22\u0e1a\u0e23\u0e49\u0e2d\u0e22\u0e41\u0e25\u0e49\u0e27',
          text: `SEQ ${res.data.visitno} (${fmtThaiDate(res.data.visitdate)})`,
          icon: 'success',
          timer: 1600,
          showConfirmButton: false
        });
      }
    } catch (err: any) {
      Swal.fire('\u0e40\u0e01\u0e34\u0e14\u0e02\u0e49\u0e2d\u0e1c\u0e34\u0e14\u0e1e\u0e25\u0e32\u0e14', err.response?.data?.message || err.message, 'error');
    } finally {
      setSavingVisit(false);
    }
  };

  const handleSaveSpecialPp = async () => {
    if (!sppTarget) return;
    if (!selectedSppCode.trim()) {
      Swal.fire('\u0e40\u0e01\u0e34\u0e14\u0e02\u0e49\u0e2d\u0e1c\u0e34\u0e14\u0e1e\u0e25\u0e32\u0e14', '\u0e01\u0e23\u0e38\u0e13\u0e32\u0e40\u0e25\u0e37\u0e2d\u0e01\u0e23\u0e2b\u0e31\u0e2a SpecialPP \u0e01\u0e48\u0e2d\u0e19\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01', 'warning');
      return;
    }
    setSavingSpp(true);
    try {
      const res = await axios.post(
        `${apiBaseUrl}/jhcis-api/staff/specialpp`,
        {
          pcucode: sppTarget.pcucode,
          pcucodeperson: sppTarget.pcucodeperson,
          pid: sppTarget.pid,
          visitno: sppTarget.visitno,
          dateserv: sppTarget.visitdate,
          ppspecial: selectedSppCode.trim(),
          servplace: sppPlace
        },
        { headers, timeout: 15000 }
      );
      if (res.data?.success) {
        const added: SpecialPpItem = {
          code: selectedSppCode.trim(),
          name: selectedSppName || selectedSppCode.trim(),
          servplace: sppPlace
        };
        setSppTarget(prev => prev ? { ...prev, specialpp: [...prev.specialpp, added] } : null);
        setSelectedSppCode('');
        setSelectedSppName('');
        await loadVisits(selectedDate);
        Swal.fire({
          title: '\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01 SpecialPP \u0e25\u0e07 JHCIS \u0e41\u0e25\u0e49\u0e27',
          text: `${added.code} - ${added.name}`,
          icon: 'success',
          timer: 1300,
          showConfirmButton: false
        });
      }
    } catch (err: any) {
      Swal.fire('\u0e40\u0e01\u0e34\u0e14\u0e02\u0e49\u0e2d\u0e1c\u0e34\u0e14\u0e1e\u0e25\u0e32\u0e14', err.response?.data?.message || err.message, 'error');
    } finally {
      setSavingSpp(false);
    }
  };

  const handleDeleteSpecialPp = async (row: StaffVisitRow, code: string) => {
    try {
      const res = await axios.post(
        `${apiBaseUrl}/jhcis-api/staff/specialpp/delete`,
        { visitno: row.visitno, dateserv: row.visitdate, ppspecial: code },
        { headers, timeout: 10000 }
      );
      if (res.data?.success) {
        setSppTarget(prev => prev ? { ...prev, specialpp: prev.specialpp.filter(x => x.code !== code) } : null);
        await loadVisits(selectedDate);
      }
    } catch (err: any) {
      Swal.fire('\u0e40\u0e01\u0e34\u0e14\u0e02\u0e49\u0e2d\u0e1c\u0e34\u0e14\u0e1e\u0e25\u0e32\u0e14', err.response?.data?.message || err.message, 'error');
    }
  };

  const filteredVisits = visits.filter(v => {
    const q = filterText.trim().toLowerCase();
    if (!q) return true;
    return `${v.fullname} ${v.cid} ${v.visitno} ${v.symptoms}`.toLowerCase().includes(q);
  });

  const isBackdate = selectedDate !== todayIso;

  return (
    <div style={{ maxWidth: '1240px', margin: '12px auto 16px auto', padding: '0 14px', boxSizing: 'border-box' }}>
      <div style={{ background: '#ffffff', border: isBackdate ? '2px solid #f59e0b' : '1px solid #cbd5e1', borderRadius: '16px', boxShadow: '0 4px 16px rgba(15,23,42,0.06)', overflow: 'hidden' }}>
        <div style={{ background: isBackdate ? '#fffbeb' : '#f8fafc', padding: '12px 16px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <strong style={{ fontSize: '15.5px', color: '#0f172a' }}>
              <i className="fa-solid fa-calendar-days" style={{ color: isBackdate ? '#d97706' : '#0284c7', marginRight: '8px' }}></i>
              {'\u0e23\u0e30\u0e1a\u0e1a\u0e08\u0e31\u0e14\u0e01\u0e32\u0e23\u0e2b\u0e19\u0e49\u0e32\u0e40\u0e08\u0e49\u0e32\u0e2b\u0e19\u0e49\u0e32\u0e17\u0e35\u0e48 (\u0e04\u0e35\u0e22\u0e4c\u0e22\u0e49\u0e2d\u0e19\u0e2b\u0e25\u0e31\u0e07 \u2022 \u0e14\u0e39\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34\u0e23\u0e32\u0e22\u0e27\u0e31\u0e19 \u2022 \u0e25\u0e1a Visit \u0e43\u0e19 JHCIS \u2022 \u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07 SpecialPP)'}
            </strong>
            <span style={{
              padding: '2px 10px',
              borderRadius: '999px',
              fontSize: '12px',
              fontWeight: 'bold',
              background: isBackdate ? '#fef3c7' : '#dcfce7',
              color: isBackdate ? '#b45309' : '#15803d'
            }}>
              {isBackdate ? `\u0e42\u0e2b\u0e21\u0e14\u0e22\u0e49\u0e2d\u0e19\u0e2b\u0e25\u0e31\u0e07 (${fmtThaiDate(selectedDate)})` : `\u0e27\u0e31\u0e19\u0e19\u0e35\u0e49 (${fmtThaiDate(selectedDate)})`}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setCollapsed(c => !c)}
            style={{ padding: '5px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontWeight: 'bold', cursor: 'pointer', fontSize: '12.5px' }}
          >
            {collapsed ? '\u25bc \u0e02\u0e22\u0e32\u0e22' : '\u25b2 \u0e22\u0e48\u0e2d'}
          </button>
        </div>

        {!collapsed && (
          <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => setSelectedDate(d => shiftIsoDate(d, -1))}
                  style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', cursor: 'pointer', fontWeight: 'bold' }}
                >
                  &lt;
                </button>
                <input
                  type="date"
                  value={selectedDate}
                  max={todayIso}
                  onChange={e => { if (e.target.value) setSelectedDate(e.target.value); }}
                  style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #94a3b8', fontWeight: 'bold', fontSize: '13.5px', color: '#0f172a' }}
                />
                <button
                  type="button"
                  disabled={selectedDate >= todayIso}
                  onClick={() => setSelectedDate(d => { const n = shiftIsoDate(d, 1); return n > todayIso ? todayIso : n; })}
                  style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', cursor: selectedDate >= todayIso ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}
                >
                  &gt;
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayIso)}
                  style={{ padding: '7px 11px', borderRadius: '8px', border: '1px solid #0284c7', background: selectedDate === todayIso ? '#0284c7' : '#f0f9ff', color: selectedDate === todayIso ? '#ffffff' : '#0284c7', fontWeight: 'bold', cursor: 'pointer', fontSize: '12.5px' }}
                >
                  {'\u0e27\u0e31\u0e19\u0e19\u0e35\u0e49'}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate(shiftIsoDate(todayIso, -1))}
                  style={{ padding: '7px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', fontWeight: 'bold', cursor: 'pointer', fontSize: '12.5px' }}
                >
                  {'\u0e40\u0e21\u0e37\u0e48\u0e2d\u0e27\u0e32\u0e19'}
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => { setShowNewModal(true); fetchSppCodes(''); }}
                  style={{ padding: '8px 14px', borderRadius: '9px', border: 'none', background: '#10b981', color: '#ffffff', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' }}
                >
                  {'+ \u0e04\u0e35\u0e22\u0e4c\u0e22\u0e49\u0e2d\u0e19\u0e2b\u0e25\u0e31\u0e07 / \u0e25\u0e07\u0e15\u0e23\u0e27\u0e08\u0e43\u0e2b\u0e21\u0e48'}
                </button>
                <button
                  type="button"
                  onClick={() => loadVisits(selectedDate)}
                  style={{ padding: '8px 12px', borderRadius: '9px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' }}
                >
                  {'\u0e23\u0e35\u0e40\u0e1f\u0e23\u0e0a'}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ fontSize: '13px', color: '#475569' }}>
                {'\u0e1c\u0e39\u0e49\u0e23\u0e31\u0e1a\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23\u0e43\u0e19\u0e27\u0e31\u0e19\u0e19\u0e35\u0e49'}: <strong style={{ color: '#0f172a' }}>{filteredVisits.length}</strong> {'\u0e23\u0e32\u0e22'}
              </div>
              <input
                type="text"
                value={filterText}
                onChange={e => setFilterText(e.target.value)}
                placeholder={'\u0e01\u0e23\u0e2d\u0e07\u0e0a\u0e37\u0e48\u0e2d, \u0e40\u0e25\u0e02\u0e1a\u0e31\u0e15\u0e23, SEQ \u0e2b\u0e23\u0e37\u0e2d\u0e2d\u0e32\u0e01\u0e32\u0e23\u0e43\u0e19\u0e27\u0e31\u0e19\u0e19\u0e35\u0e49...'}
                style={{ width: '280px', maxWidth: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
              />
            </div>

            {initialMode === 'specialpp' && (
              <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', color: '#5b21b6', padding: '8px 12px', borderRadius: '9px', fontSize: '13px', fontWeight: 600 }}>
                {'\u0e42\u0e2b\u0e21\u0e14\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07 SpecialPP \u2014 \u0e01\u0e14\u0e1b\u0e38\u0e48\u0e21 + SpecialPP \u0e17\u0e35\u0e48\u0e23\u0e32\u0e22\u0e0a\u0e37\u0e48\u0e2d\u0e1c\u0e39\u0e49\u0e23\u0e31\u0e1a\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23\u0e14\u0e49\u0e32\u0e19\u0e25\u0e48\u0e32\u0e07 (\u0e40\u0e1b\u0e25\u0e35\u0e48\u0e22\u0e19\u0e27\u0e31\u0e19\u0e17\u0e35\u0e48\u0e44\u0e14\u0e49)'}
              </div>
            )}
            {initialMode === 'delete' && (
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '8px 12px', borderRadius: '9px', fontSize: '13px', fontWeight: 600 }}>
                {'\u0e42\u0e2b\u0e21\u0e14\u0e25\u0e1a\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e43\u0e19 JHCIS \u2014 \u0e01\u0e14\u0e1b\u0e38\u0e48\u0e21 \u0e25\u0e1a (JHCIS) \u0e17\u0e35\u0e48\u0e23\u0e32\u0e22\u0e0a\u0e37\u0e48\u0e2d\u0e1c\u0e39\u0e49\u0e23\u0e31\u0e1a\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23\u0e17\u0e35\u0e48\u0e15\u0e49\u0e2d\u0e07\u0e01\u0e32\u0e23\u0e25\u0e1a (\u0e40\u0e1b\u0e25\u0e35\u0e48\u0e22\u0e19\u0e27\u0e31\u0e19\u0e17\u0e35\u0e48\u0e44\u0e14\u0e49)'}
              </div>
            )}
            {errorMsg && <div style={{ color: '#b91c1c', background: '#fef2f2', padding: '9px 12px', borderRadius: '8px', fontSize: '13px' }}>{errorMsg}</div>}

            {loading ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#0284c7', fontWeight: 'bold' }}>
                {'\u0e01\u0e33\u0e25\u0e31\u0e07\u0e42\u0e2b\u0e25\u0e14\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e08\u0e32\u0e01 JHCIS...'}
              </div>
            ) : (
              <div style={{ maxHeight: '340px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '10px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead style={{ background: '#f8fafc', position: 'sticky', top: 0, zIndex: 4 }}>
                    <tr>
                      <th style={{ padding: '8px', textAlign: 'center' }}>{'SEQ / \u0e40\u0e27\u0e25\u0e32'}</th>
                      <th style={{ padding: '8px', textAlign: 'left' }}>{'\u0e1c\u0e39\u0e49\u0e23\u0e31\u0e1a\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23'}</th>
                      <th style={{ padding: '8px', textAlign: 'center' }}>{'\u0e2a\u0e31\u0e0d\u0e0d\u0e32\u0e13\u0e0a\u0e35\u0e1e'}</th>
                      <th style={{ padding: '8px', textAlign: 'left' }}>{'\u0e2d\u0e32\u0e01\u0e32\u0e23 / \u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23'}</th>
                      <th style={{ padding: '8px', textAlign: 'left' }}>SpecialPP</th>
                      <th style={{ padding: '8px', textAlign: 'center' }}>{'\u0e08\u0e31\u0e14\u0e01\u0e32\u0e23'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredVisits.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ padding: '20px', textAlign: 'center', color: '#94a3b8' }}>
                          {'\u0e44\u0e21\u0e48\u0e1e\u0e1a\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34\u0e1c\u0e39\u0e49\u0e23\u0e31\u0e1a\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23\u0e43\u0e19\u0e27\u0e31\u0e19\u0e17\u0e35\u0e48\u0e40\u0e25\u0e37\u0e2d\u0e01'}
                        </td>
                      </tr>
                    ) : filteredVisits.map(v => (
                      <tr key={`${v.pcucode}-${v.visitno}`} style={{ borderTop: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '8px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: 'bold', color: '#0f172a' }}>{v.visitno}</div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>{v.visitTime || '-'}</div>
                        </td>
                        <td style={{ padding: '8px' }}>
                          <div style={{ fontWeight: 'bold', color: '#0f172a' }}>
                            {v.fullname} {v.age !== null ? <span style={{ fontWeight: 'normal', color: '#64748b', fontSize: '12px' }}>({v.age} {'\u0e1b\u0e35'})</span> : null}
                          </div>
                          <div style={{ fontSize: '11.5px', color: '#64748b' }}>CID: {v.cid || '-'}</div>
                        </td>
                        <td style={{ padding: '8px', textAlign: 'center', fontSize: '12px', color: '#334155' }}>
                          {v.pressure ? <div style={{ fontWeight: 'bold', color: '#0369a1' }}>BP {v.pressure}</div> : null}
                          <div>
                            {v.weight ? `W:${v.weight}` : ''} {v.height ? `H:${v.height}` : ''} {v.pulse ? `P:${v.pulse}` : ''}
                          </div>
                        </td>
                        <td style={{ padding: '8px', maxWidth: '210px', fontSize: '12px', color: '#475569' }}>
                          {v.symptoms || '-'}
                        </td>
                        <td style={{ padding: '8px', maxWidth: '200px' }}>
                          {v.specialpp.length === 0 ? (
                            <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>-</span>
                          ) : (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                              {v.specialpp.map((s, idx) => (
                                <span key={`${s.code}-${idx}`} title={s.name} style={{ background: '#ede9fe', color: '#6d28d9', padding: '2px 7px', borderRadius: '999px', fontSize: '11px', fontWeight: 'bold' }}>
                                  {s.code}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '8px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                            {onEditVisit && (
                              <button
                                type="button"
                                onClick={() => onEditVisit(v)}
                                style={{ padding: '4px 10px', borderRadius: '6px', border: 'none', background: '#0284c7', color: '#ffffff', fontWeight: 'bold', cursor: 'pointer', fontSize: '11.5px' }}
                              >
                                {'\u0e41\u0e01\u0e49\u0e44\u0e02'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => { setSppTarget(v); setSppSearch(''); setSelectedSppCode(''); setSelectedSppName(''); fetchSppCodes(''); }}
                              style={{ padding: '4px 9px', borderRadius: '6px', border: 'none', background: '#7c3aed', color: '#ffffff', fontWeight: 'bold', cursor: 'pointer', fontSize: '11.5px' }}
                            >
                              + SpecialPP
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteVisit(v)}
                              style={{ padding: '4px 9px', borderRadius: '6px', border: 'none', background: '#dc2626', color: '#ffffff', fontWeight: 'bold', cursor: 'pointer', fontSize: '11.5px' }}
                            >
                              {'\u0e25\u0e1a (JHCIS)'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {showNewModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '16px' }}>
          <div style={{ background: '#ffffff', borderRadius: '14px', padding: '20px', maxWidth: '560px', width: '100%', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 45px rgba(0,0,0,0.28)' }}>
            <h3 style={{ margin: '0 0 6px 0', color: '#0f172a', fontSize: '17px' }}>
              {'\u0e04\u0e35\u0e22\u0e4c\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e1c\u0e39\u0e49\u0e23\u0e31\u0e1a\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23\u0e22\u0e49\u0e2d\u0e19\u0e2b\u0e25\u0e31\u0e07\u0e25\u0e07 JHCIS'}
            </h3>
            <div style={{ fontSize: '13px', color: '#b45309', background: '#fffbeb', padding: '7px 10px', borderRadius: '8px', marginBottom: '12px', fontWeight: 'bold' }}>
              {'\u0e27\u0e31\u0e19\u0e17\u0e35\u0e48\u0e1b\u0e0f\u0e34\u0e1a\u0e31\u0e15\u0e34\u0e07\u0e32\u0e19'}: {fmtThaiDate(selectedDate)} ({selectedDate})
            </div>

            {!selectedPt ? (
              <div style={{ marginBottom: '12px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: 'bold', color: '#334155', display: 'block', marginBottom: '4px' }}>
                  {'\u0e04\u0e49\u0e19\u0e2b\u0e32\u0e1c\u0e39\u0e49\u0e1b\u0e48\u0e27\u0e22 (\u0e1e\u0e34\u0e21\u0e1e\u0e4c\u0e0a\u0e37\u0e48\u0e2d, \u0e19\u0e32\u0e21\u0e2a\u0e01\u0e38\u0e25 \u0e2b\u0e23\u0e37\u0e2d\u0e40\u0e25\u0e02\u0e1a\u0e31\u0e15\u0e23 13 \u0e2b\u0e25\u0e31\u0e01)'}
                </label>
                <input
                  type="text"
                  value={ptQuery}
                  onChange={e => setPtQuery(e.target.value)}
                  placeholder={'\u0e1e\u0e34\u0e21\u0e1e\u0e4c\u0e2d\u0e22\u0e48\u0e32\u0e07\u0e19\u0e49\u0e2d\u0e22 2 \u0e15\u0e31\u0e27\u0e2d\u0e31\u0e01\u0e29\u0e23...'}
                  style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                />
                {ptResults.length > 0 && (
                  <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', maxHeight: '160px', overflowY: 'auto', marginTop: '4px', background: '#ffffff' }}>
                    {ptResults.map(p => (
                      <div
                        key={`${p.pcucodeperson}-${p.pid}`}
                        onClick={() => { setSelectedPt(p); setPtResults([]); }}
                        style={{ padding: '8px 10px', borderBottom: '1px solid #f1f5f9', cursor: 'pointer', fontSize: '13.5px' }}
                      >
                        <strong>{p.fullname}</strong> <span style={{ color: '#64748b', fontSize: '12px' }}>CID: {p.cid}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '9px', padding: '10px 12px', marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 'bold', color: '#0369a1' }}>{selectedPt.fullname}</div>
                  <div style={{ fontSize: '12px', color: '#475569' }}>CID: {selectedPt.cid}</div>
                </div>
                <button type="button" onClick={() => setSelectedPt(null)} style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid #0284c7', background: '#ffffff', color: '#0284c7', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px' }}>
                  {'\u0e40\u0e1b\u0e25\u0e35\u0e48\u0e22\u0e19\u0e04\u0e19\u0e44\u0e02\u0e49'}
                </button>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '10px' }}>
              <div>
                <label style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#475569' }}>{'\u0e19\u0e49\u0e33\u0e2b\u0e19\u0e31\u0e01 (\u0e01\u0e01.)'}</label>
                <input type="number" step="0.1" value={formWeight} onChange={e => setFormWeight(e.target.value)} style={{ width: '100%', padding: '7px', borderRadius: '7px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#475569' }}>{'\u0e2a\u0e48\u0e27\u0e19\u0e2a\u0e39\u0e07 (\u0e0b\u0e21.)'}</label>
                <input type="number" step="0.1" value={formHeight} onChange={e => setFormHeight(e.target.value)} style={{ width: '100%', padding: '7px', borderRadius: '7px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#475569' }}>{'\u0e23\u0e2d\u0e1a\u0e40\u0e2d\u0e27 (\u0e0b\u0e21.)'}</label>
                <input type="number" step="0.1" value={formWaist} onChange={e => setFormWaist(e.target.value)} style={{ width: '100%', padding: '7px', borderRadius: '7px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', marginBottom: '10px' }}>
              <div>
                <label style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#475569' }}>{'\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e1a\u0e19 (SYS)'}</label>
                <input type="number" value={formSys} onChange={e => setFormSys(e.target.value)} style={{ width: '100%', padding: '7px', borderRadius: '7px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#475569' }}>{'\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e25\u0e48\u0e32\u0e07 (DIA)'}</label>
                <input type="number" value={formDia} onChange={e => setFormDia(e.target.value)} style={{ width: '100%', padding: '7px', borderRadius: '7px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#475569' }}>{'\u0e0a\u0e35\u0e1e\u0e08\u0e23 (bpm)'}</label>
                <input type="number" value={formPulse} onChange={e => setFormPulse(e.target.value)} style={{ width: '100%', padding: '7px', borderRadius: '7px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#475569' }}>{'\u0e2d\u0e38\u0e13\u0e2b\u0e20\u0e39\u0e21\u0e34 (\u00b0C)'}</label>
                <input type="number" step="0.1" value={formTemp} onChange={e => setFormTemp(e.target.value)} style={{ width: '100%', padding: '7px', borderRadius: '7px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
              </div>
            </div>

            <div style={{ marginBottom: '10px' }}>
              <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569', display: 'block', marginBottom: '3px' }}>
                {'\u0e2d\u0e32\u0e01\u0e32\u0e23\u0e2a\u0e33\u0e04\u0e31\u0e0d / \u0e01\u0e34\u0e08\u0e01\u0e23\u0e23\u0e21\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23'}
              </label>
              <input type="text" value={formSymptoms} onChange={e => setFormSymptoms(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '8px', marginBottom: '14px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#6d28d9', display: 'block', marginBottom: '3px' }}>
                  {'\u0e25\u0e07\u0e23\u0e2b\u0e31\u0e2a\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07 SpecialPP \u0e1e\u0e23\u0e49\u0e2d\u0e21\u0e01\u0e31\u0e19 (\u0e44\u0e21\u0e48\u0e1a\u0e31\u0e07\u0e04\u0e31\u0e1a)'}
                </label>
                <select value={formOptSpp} onChange={e => setFormOptSpp(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}>
                  <option value="">-- {'\u0e44\u0e21\u0e48\u0e25\u0e07'} SpecialPP --</option>
                  {sppPresets.map(p => (
                    <option key={p.code} value={p.code}>{p.code} - {p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569', display: 'block', marginBottom: '3px' }}>
                  {'\u0e2a\u0e16\u0e32\u0e19\u0e17\u0e35\u0e48\u0e43\u0e2b\u0e49\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23'}
                </label>
                <select value={formOptPlace} onChange={e => setFormOptPlace(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}>
                  <option value="1">{'1 - \u0e43\u0e19\u0e2a\u0e16\u0e32\u0e19\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23'}</option>
                  <option value="2">{'2 - \u0e19\u0e2d\u0e01\u0e2a\u0e16\u0e32\u0e19\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23 (\u0e0a\u0e38\u0e21\u0e0a\u0e19/\u0e1a\u0e49\u0e32\u0e19)'}</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" disabled={savingVisit} onClick={() => setShowNewModal(false)} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontWeight: 'bold', cursor: 'pointer' }}>
                {'\u0e22\u0e01\u0e40\u0e25\u0e34\u0e01'}
              </button>
              <button type="button" disabled={savingVisit} onClick={handleSaveBackdateVisit} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#10b981', color: '#ffffff', fontWeight: 'bold', cursor: 'pointer' }}>
                {'\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e25\u0e07 JHCIS'}
              </button>
            </div>
          </div>
        </div>
      )}

      {sppTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '16px' }}>
          <div style={{ background: '#ffffff', borderRadius: '14px', padding: '20px', maxWidth: '580px', width: '100%', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 45px rgba(0,0,0,0.28)' }}>
            <h3 style={{ margin: '0 0 6px 0', color: '#6d28d9', fontSize: '17px' }}>
              {'\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07 SpecialPP (f43specialpp)'}
            </h3>
            <div style={{ fontSize: '13px', color: '#334155', background: '#f5f3ff', padding: '8px 12px', borderRadius: '8px', marginBottom: '12px' }}>
              <strong>{sppTarget.fullname}</strong> (SEQ {sppTarget.visitno} {'\u2022'} {fmtThaiDate(sppTarget.visitdate)})
            </div>

            <div style={{ marginBottom: '12px' }}>
              <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569', marginBottom: '5px' }}>
                {'\u0e23\u0e32\u0e22\u0e01\u0e32\u0e23 SpecialPP \u0e17\u0e35\u0e48\u0e25\u0e07\u0e44\u0e27\u0e49\u0e41\u0e25\u0e49\u0e27\u0e43\u0e19 Visit \u0e19\u0e35\u0e49'}
              </div>
              {sppTarget.specialpp.length === 0 ? (
                <div style={{ fontSize: '12.5px', color: '#94a3b8' }}>{'\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e23\u0e32\u0e22\u0e01\u0e32\u0e23 SpecialPP'}</div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {sppTarget.specialpp.map((s, idx) => (
                    <span key={`${s.code}-${idx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#ede9fe', color: '#5b21b6', padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 'bold' }}>
                      {s.code} - {s.name}
                      <button
                        type="button"
                        onClick={() => handleDeleteSpecialPp(sppTarget, s.code)}
                        style={{ border: 'none', background: 'transparent', color: '#dc2626', fontWeight: 'bold', cursor: 'pointer', padding: 0 }}
                      >
                        &times;
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div style={{ marginBottom: '10px' }}>
              <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569', marginBottom: '5px' }}>
                {'\u0e23\u0e2b\u0e31\u0e2a\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07\u0e17\u0e35\u0e48\u0e43\u0e0a\u0e49\u0e1a\u0e48\u0e2d\u0e22 (\u0e01\u0e14\u0e40\u0e25\u0e37\u0e2d\u0e01\u0e44\u0e14\u0e49\u0e17\u0e31\u0e19\u0e17\u0e35)'}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {sppPresets.map(p => (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => { setSelectedSppCode(p.code); setSelectedSppName(p.name); }}
                    style={{
                      padding: '5px 9px',
                      borderRadius: '8px',
                      border: selectedSppCode === p.code ? '2px solid #7c3aed' : '1px solid #cbd5e1',
                      background: selectedSppCode === p.code ? '#f5f3ff' : '#ffffff',
                      color: '#334155',
                      fontSize: '12px',
                      cursor: 'pointer'
                    }}
                  >
                    <strong>{p.code}</strong> {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: '10px' }}>
              <input
                type="text"
                value={sppSearch}
                onChange={e => setSppSearch(e.target.value)}
                placeholder={'\u0e04\u0e49\u0e19\u0e2b\u0e32\u0e23\u0e2b\u0e31\u0e2a\u0e2b\u0e23\u0e37\u0e2d\u0e0a\u0e37\u0e48\u0e2d SpecialPP \u0e08\u0e32\u0e01\u0e15\u0e32\u0e23\u0e32\u0e07 JHCIS (\u0e40\u0e0a\u0e48\u0e19 1B, \u0e0b\u0e36\u0e21\u0e40\u0e28\u0e23\u0e49\u0e32, \u0e1a\u0e38\u0e2b\u0e23\u0e35\u0e48, \u0e2b\u0e01\u0e25\u0e49\u0e21)...'}
                style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', fontSize: '13px' }}
              />
              {sppOptions.length > 0 && (
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', maxHeight: '140px', overflowY: 'auto', marginTop: '5px' }}>
                  {sppOptions.map(opt => (
                    <div
                      key={opt.code}
                      onClick={() => { setSelectedSppCode(opt.code); setSelectedSppName(opt.name); }}
                      style={{
                        padding: '7px 10px',
                        borderBottom: '1px solid #f1f5f9',
                        cursor: 'pointer',
                        fontSize: '12.5px',
                        background: selectedSppCode === opt.code ? '#f5f3ff' : '#ffffff'
                      }}
                    >
                      <strong style={{ color: '#6d28d9', marginRight: '6px' }}>{opt.code}</strong>
                      <span>{opt.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '14px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>SpecialPP Code</label>
                <input
                  type="text"
                  value={selectedSppCode}
                  onChange={e => setSelectedSppCode(e.target.value)}
                  placeholder="1B028"
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', fontWeight: 'bold' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>{'\u0e2a\u0e16\u0e32\u0e19\u0e17\u0e35\u0e48\u0e43\u0e2b\u0e49\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23'}</label>
                <select value={sppPlace} onChange={e => setSppPlace(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}>
                  <option value="1">{'1 - \u0e43\u0e19\u0e2a\u0e16\u0e32\u0e19\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23'}</option>
                  <option value="2">{'2 - \u0e19\u0e2d\u0e01\u0e2a\u0e16\u0e32\u0e19\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23 (\u0e0a\u0e38\u0e21\u0e0a\u0e19/\u0e1a\u0e49\u0e32\u0e19)'}</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" disabled={savingSpp} onClick={() => setSppTarget(null)} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontWeight: 'bold', cursor: 'pointer' }}>
                {'\u0e1b\u0e34\u0e14'}
              </button>
              <button type="button" disabled={savingSpp} onClick={handleSaveSpecialPp} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#7c3aed', color: '#ffffff', fontWeight: 'bold', cursor: 'pointer' }}>
                {'\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e23\u0e2b\u0e31\u0e2a SpecialPP \u0e25\u0e07 JHCIS'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};