import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';

interface RecallHbpmPanelProps {
  apiBaseUrl: string;
  apiKey: string;
  onViewChart?: (cid: string) => void;
}

interface RecallItem {
  key: string;
  pid: number;
  pcucodeperson: string;
  cid: string;
  fullname: string;
  age: number | null;
  phone: string;
  villcode: string;
  villno: string;
  villname: string;
  villLabel: string;
  hno: string;
  riskLevel: 'critical' | 'high';
  riskSys: number;
  riskDia: number;
  riskDate: string;
  riskVisitno: number | null;
  followDays: number;
  dueDate: string;
  daysToDue: number;
  status: 'overdue' | 'pending' | 'done';
  autoCompleted: boolean;
  followupSys: number | null;
  followupDia: number | null;
  followupDate: string | null;
  followupSource: 'jhcis' | 'hbpm' | null;
  deltaSys: number | null;
  deltaDia: number | null;
  vhvName: string;
  note: string;
  hbpmSys: number | string;
  hbpmDia: number | string;
  updatedAt: string | null;
}

interface VillageOption {
  villcode: string;
  villno: string;
  label: string;
}

const THAI_MONTHS = [
  '\u0e21.\u0e04.', '\u0e01.\u0e1e.', '\u0e21\u0e35.\u0e04.', '\u0e40\u0e21.\u0e22.',
  '\u0e1e.\u0e04.', '\u0e21\u0e34.\u0e22.', '\u0e01.\u0e04.', '\u0e2a.\u0e04.',
  '\u0e01.\u0e22.', '\u0e15.\u0e04.', '\u0e1e.\u0e22.', '\u0e18.\u0e04.'
];

function fmtThaiDate(iso?: string | null): string {
  if (!iso) return '-';
  const parts = String(iso).slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  const d = parseInt(parts[2], 10);
  const m = THAI_MONTHS[parseInt(parts[1], 10) - 1] || parts[1];
  const y = parseInt(parts[0], 10) + 543;
  return `${d} ${m} ${y}`;
}

function fmtDelta(v: number | null): string {
  if (v === null || v === undefined) return '-';
  return v > 0 ? `+${v}` : String(v);
}

export const RecallHbpmPanel: React.FC<RecallHbpmPanelProps> = ({ apiBaseUrl, apiKey, onViewChart }) => {
  const [days, setDays] = useState<number>(60);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [summary, setSummary] = useState({ total: 0, overdue: 0, pending: 0, done: 0, critical: 0 });
  const [villages, setVillages] = useState<VillageOption[]>([]);
  const [items, setItems] = useState<RecallItem[]>([]);

  const [statusFilter, setStatusFilter] = useState<'all' | 'overdue' | 'pending' | 'done'>('all');
  const [riskFilter, setRiskFilter] = useState<'all' | 'critical' | 'high'>('all');
  const [villageFilter, setVillageFilter] = useState<string>('ALL');
  const [searchText, setSearchText] = useState<string>('');

  const [editing, setEditing] = useState<RecallItem | null>(null);
  const [formStatus, setFormStatus] = useState<'pending' | 'done'>('done');
  const [formVhv, setFormVhv] = useState<string>('');
  const [formSys, setFormSys] = useState<string>('');
  const [formDia, setFormDia] = useState<string>('');
  const [formNote, setFormNote] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  const headers = { 'x-api-key': apiKey };

  const loadData = async (lookbackDays = days) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await axios.get(`${apiBaseUrl}/jhcis-api/recall/list?days=${lookbackDays}`, {
        headers,
        timeout: 15000
      });
      if (res.data?.success) {
        setSummary(res.data.summary || { total: 0, overdue: 0, pending: 0, done: 0, critical: 0 });
        setVillages(res.data.villages || []);
        setItems(res.data.items || []);
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || err.message || '\u0e42\u0e2b\u0e25\u0e14\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e44\u0e21\u0e48\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(days);
  }, [days]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return items.filter(it => {
      if (statusFilter !== 'all' && it.status !== statusFilter) return false;
      if (riskFilter !== 'all' && it.riskLevel !== riskFilter) return false;
      if (villageFilter !== 'ALL' && it.villcode !== villageFilter) return false;
      if (q) {
        const hay = `${it.fullname} ${it.cid} ${it.hno} ${it.villLabel} ${it.vhvName} ${it.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, statusFilter, riskFilter, villageFilter, searchText]);

  const openModal = (it: RecallItem) => {
    setEditing(it);
    setFormStatus('done');
    setFormVhv(it.vhvName || '');
    setFormSys(it.hbpmSys ? String(it.hbpmSys) : '');
    setFormDia(it.hbpmDia ? String(it.hbpmDia) : '');
    setFormNote(it.note || '');
  };

  const saveEdit = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const res = await axios.post(
        `${apiBaseUrl}/jhcis-api/recall/update`,
        {
          key: editing.key,
          status: formStatus,
          vhvName: formVhv,
          hbpmSys: formSys,
          hbpmDia: formDia,
          note: formNote
        },
        { headers, timeout: 10000 }
      );
      if (res.data?.success) {
        setEditing(null);
        await loadData(days);
        Swal.fire({
          title: '\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e01\u0e32\u0e23\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21\u0e40\u0e23\u0e35\u0e22\u0e1a\u0e23\u0e49\u0e2d\u0e22\u0e41\u0e25\u0e49\u0e27',
          icon: 'success',
          timer: 1300,
          showConfirmButton: false
        });
      }
    } catch (err: any) {
      Swal.fire('\u0e40\u0e01\u0e34\u0e14\u0e02\u0e49\u0e2d\u0e1c\u0e34\u0e14\u0e1e\u0e25\u0e32\u0e14', err.response?.data?.message || err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const exportCsv = () => {
    const headerRow = [
      '\u0e25\u0e33\u0e14\u0e31\u0e1a',
      '\u0e0a\u0e37\u0e48\u0e2d-\u0e2a\u0e01\u0e38\u0e25',
      '\u0e40\u0e25\u0e02\u0e1a\u0e31\u0e15\u0e23\u0e1b\u0e23\u0e30\u0e0a\u0e32\u0e0a\u0e19',
      '\u0e2d\u0e32\u0e22\u0e38',
      '\u0e2b\u0e21\u0e39\u0e48\u0e1a\u0e49\u0e32\u0e19',
      '\u0e1a\u0e49\u0e32\u0e19\u0e40\u0e25\u0e02\u0e17\u0e35\u0e48',
      '\u0e40\u0e1a\u0e2d\u0e23\u0e4c\u0e42\u0e17\u0e23',
      '\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e04\u0e23\u0e31\u0e49\u0e07\u0e17\u0e35\u0e48\u0e40\u0e2a\u0e35\u0e48\u0e22\u0e07',
      '\u0e27\u0e31\u0e19\u0e17\u0e35\u0e48\u0e1e\u0e1a\u0e40\u0e2a\u0e35\u0e48\u0e22\u0e07',
      '\u0e01\u0e33\u0e2b\u0e19\u0e14\u0e27\u0e31\u0e14\u0e0b\u0e49\u0e33',
      '\u0e2a\u0e16\u0e32\u0e19\u0e30',
      '\u0e1c\u0e25\u0e27\u0e31\u0e14\u0e0b\u0e49\u0e33\u0e25\u0e48\u0e32\u0e2a\u0e38\u0e14',
      '\u0e2d\u0e2a\u0e21.\u0e1c\u0e39\u0e49\u0e23\u0e31\u0e1a\u0e1c\u0e34\u0e14\u0e0a\u0e2d\u0e1a',
      '\u0e2b\u0e21\u0e32\u0e22\u0e40\u0e2b\u0e15\u0e38'
    ];
    const escCell = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map((it, idx) => [
      idx + 1,
      it.fullname,
      it.cid ? `="${it.cid}"` : '',
      it.age ?? '',
      it.villLabel,
      it.hno,
      it.phone,
      `${it.riskSys}/${it.riskDia}`,
      fmtThaiDate(it.riskDate),
      fmtThaiDate(it.dueDate),
      it.status === 'done' ? '\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21\u0e41\u0e25\u0e49\u0e27' : it.status === 'overdue' ? '\u0e40\u0e01\u0e34\u0e19\u0e01\u0e33\u0e2b\u0e19\u0e14\u0e19\u0e31\u0e14' : '\u0e23\u0e2d\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21',
      it.followupSys && it.followupDia ? `${it.followupSys}/${it.followupDia}` : '',
      it.vhvName,
      it.note
    ]);
    const csv = '\uFEFF' + [headerRow, ...rows].map(r => r.map(escCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bp_recall_hbpm_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px', borderBottom: '2px solid #ffe4e6', paddingBottom: '10px' }}>
        <div>
          <h2 style={{ margin: 0, color: '#be123c', fontSize: '19px' }}>
            <i className="fa-solid fa-clipboard-check" style={{ marginRight: '8px' }}></i>
            {'\u0e23\u0e30\u0e1a\u0e1a\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21\u0e01\u0e25\u0e38\u0e48\u0e21\u0e40\u0e2a\u0e35\u0e48\u0e22\u0e07\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e2a\u0e39\u0e07 (Recall List / HBPM)'}
          </h2>
          <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '4px' }}>
            {'\u0e14\u0e36\u0e07\u0e40\u0e04\u0e2a\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e42\u0e0b\u0e19\u0e41\u0e14\u0e07 (141/91-179/109 \u0e19\u0e31\u0e14\u0e0b\u0e49\u0e33 14 \u0e27\u0e31\u0e19) \u0e41\u0e25\u0e30\u0e27\u0e34\u0e01\u0e24\u0e15 (\u2265180/110 \u0e19\u0e31\u0e14\u0e0b\u0e49\u0e33 7 \u0e27\u0e31\u0e19) \u0e1e\u0e23\u0e49\u0e2d\u0e21\u0e15\u0e23\u0e27\u0e08\u0e1c\u0e25\u0e27\u0e31\u0e14\u0e0b\u0e49\u0e33\u0e08\u0e32\u0e01 JHCIS \u0e2d\u0e31\u0e15\u0e42\u0e19\u0e21\u0e31\u0e15\u0e34'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => loadData(days)}
            style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' }}
          >
            {'\u0e23\u0e35\u0e40\u0e1f\u0e23\u0e0a'}
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={exportCsv}
            style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', background: '#059669', color: '#ffffff', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' }}
          >
            {'\u0e2a\u0e48\u0e07\u0e2d\u0e2d\u0e01 Excel (CSV)'}
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
        <div onClick={() => setStatusFilter('overdue')} style={{ cursor: 'pointer', background: '#fef2f2', border: statusFilter === 'overdue' ? '2px solid #dc2626' : '1px solid #fecaca', borderRadius: '10px', padding: '12px', textAlign: 'center' }}>
          <div style={{ fontSize: '12px', color: '#b91c1c', fontWeight: 'bold' }}>{'\u0e40\u0e01\u0e34\u0e19\u0e01\u0e33\u0e2b\u0e19\u0e14\u0e19\u0e31\u0e14'}</div>
          <div style={{ fontSize: '26px', color: '#991b1b', fontWeight: 'bold' }}>{summary.overdue}</div>
        </div>
        <div onClick={() => setStatusFilter('pending')} style={{ cursor: 'pointer', background: '#fffbeb', border: statusFilter === 'pending' ? '2px solid #d97706' : '1px solid #fde68a', borderRadius: '10px', padding: '12px', textAlign: 'center' }}>
          <div style={{ fontSize: '12px', color: '#b45309', fontWeight: 'bold' }}>{'\u0e23\u0e2d\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21'}</div>
          <div style={{ fontSize: '26px', color: '#92400e', fontWeight: 'bold' }}>{summary.pending}</div>
        </div>
        <div onClick={() => setStatusFilter('done')} style={{ cursor: 'pointer', background: '#f0fdf4', border: statusFilter === 'done' ? '2px solid #16a34a' : '1px solid #bbf7d0', borderRadius: '10px', padding: '12px', textAlign: 'center' }}>
          <div style={{ fontSize: '12px', color: '#15803d', fontWeight: 'bold' }}>{'\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21\u0e41\u0e25\u0e49\u0e27'}</div>
          <div style={{ fontSize: '26px', color: '#166534', fontWeight: 'bold' }}>{summary.done}</div>
        </div>
        <div onClick={() => { setStatusFilter('all'); setRiskFilter(riskFilter === 'critical' ? 'all' : 'critical'); }} style={{ cursor: 'pointer', background: '#450a0a', border: riskFilter === 'critical' ? '2px solid #f87171' : '1px solid #7f1d1d', borderRadius: '10px', padding: '12px', textAlign: 'center' }}>
          <div style={{ fontSize: '12px', color: '#fecaca', fontWeight: 'bold' }}>{'\u0e27\u0e34\u0e01\u0e24\u0e15 (\u2265180/110)'}</div>
          <div style={{ fontSize: '26px', color: '#ffffff', fontWeight: 'bold' }}>{summary.critical}</div>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', background: '#f8fafc', padding: '10px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
        <select value={days} onChange={e => setDays(Number(e.target.value))} style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '13px' }}>
          <option value={30}>{'\u0e22\u0e49\u0e2d\u0e19\u0e2b\u0e25\u0e31\u0e07 30 \u0e27\u0e31\u0e19'}</option>
          <option value={60}>{'\u0e22\u0e49\u0e2d\u0e19\u0e2b\u0e25\u0e31\u0e07 60 \u0e27\u0e31\u0e19'}</option>
          <option value={90}>{'\u0e22\u0e49\u0e2d\u0e19\u0e2b\u0e25\u0e31\u0e07 90 \u0e27\u0e31\u0e19'}</option>
          <option value={180}>{'\u0e22\u0e49\u0e2d\u0e19\u0e2b\u0e25\u0e31\u0e07 180 \u0e27\u0e31\u0e19'}</option>
        </select>

        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as any)} style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '13px' }}>
          <option value="all">{'\u0e17\u0e31\u0e49\u0e07\u0e2b\u0e21\u0e14'} ({summary.total})</option>
          <option value="overdue">{'\u0e40\u0e01\u0e34\u0e19\u0e01\u0e33\u0e2b\u0e19\u0e14\u0e19\u0e31\u0e14'} ({summary.overdue})</option>
          <option value="pending">{'\u0e23\u0e2d\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21'} ({summary.pending})</option>
          <option value="done">{'\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21\u0e41\u0e25\u0e49\u0e27'} ({summary.done})</option>
        </select>

        <select value={riskFilter} onChange={e => setRiskFilter(e.target.value as any)} style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '13px' }}>
          <option value="all">{'\u0e17\u0e38\u0e01\u0e23\u0e30\u0e14\u0e31\u0e1a\u0e40\u0e2a\u0e35\u0e48\u0e22\u0e07'}</option>
          <option value="critical">{'\u0e27\u0e34\u0e01\u0e24\u0e15 (\u2265180/110)'}</option>
          <option value="high">{'\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e2a\u0e39\u0e07 (141/91-179/109)'}</option>
        </select>

        <select value={villageFilter} onChange={e => setVillageFilter(e.target.value)} style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '13px' }}>
          <option value="ALL">{'\u0e17\u0e38\u0e01\u0e2b\u0e21\u0e39\u0e48\u0e1a\u0e49\u0e32\u0e19'}</option>
          {villages.map(v => (
            <option key={v.villcode} value={v.villcode}>{v.label}</option>
          ))}
        </select>

        <input
          type="text"
          value={searchText}
          onChange={e => setSearchText(e.target.value)}
          placeholder={'\u0e04\u0e49\u0e19\u0e2b\u0e32\u0e0a\u0e37\u0e48\u0e2d, \u0e19\u0e32\u0e21\u0e2a\u0e01\u0e38\u0e25, \u0e40\u0e25\u0e02\u0e1a\u0e31\u0e15\u0e23 \u0e2b\u0e23\u0e37\u0e2d\u0e1a\u0e49\u0e32\u0e19\u0e40\u0e25\u0e02\u0e17\u0e35\u0e48...'}
          style={{ flex: 1, minWidth: '180px', padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '13px' }}
        />
      </div>

      {errorMsg && <div style={{ color: '#b91c1c', fontSize: '13px', background: '#fef2f2', padding: '10px', borderRadius: '8px' }}>{errorMsg}</div>}

      {loading ? (
        <div style={{ padding: '26px', textAlign: 'center', color: '#0284c7', fontWeight: 'bold' }}>
          {'\u0e01\u0e33\u0e25\u0e31\u0e07\u0e42\u0e2b\u0e25\u0e14\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e08\u0e32\u0e01 JHCIS...'}
        </div>
      ) : (
        <div style={{ maxHeight: '460px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '10px', background: '#ffffff' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead style={{ background: '#f8fafc', position: 'sticky', top: 0, zIndex: 5 }}>
              <tr>
                <th style={{ padding: '9px', textAlign: 'left' }}>{'\u0e1c\u0e39\u0e49\u0e1b\u0e48\u0e27\u0e22 / \u0e17\u0e35\u0e48\u0e2d\u0e22\u0e39\u0e48'}</th>
                <th style={{ padding: '9px', textAlign: 'center' }}>{'\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e04\u0e23\u0e31\u0e49\u0e07\u0e17\u0e35\u0e48\u0e40\u0e2a\u0e35\u0e48\u0e22\u0e07'}</th>
                <th style={{ padding: '9px', textAlign: 'center' }}>{'\u0e01\u0e33\u0e2b\u0e19\u0e14\u0e27\u0e31\u0e14\u0e0b\u0e49\u0e33'}</th>
                <th style={{ padding: '9px', textAlign: 'center' }}>{'\u0e1c\u0e25\u0e27\u0e31\u0e14\u0e0b\u0e49\u0e33\u0e25\u0e48\u0e32\u0e2a\u0e38\u0e14'}</th>
                <th style={{ padding: '9px', textAlign: 'left' }}>{'\u0e2d\u0e2a\u0e21. / \u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01'}</th>
                <th style={{ padding: '9px', textAlign: 'center' }}>{'\u0e08\u0e31\u0e14\u0e01\u0e32\u0e23'}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
                    {'\u0e44\u0e21\u0e48\u0e1e\u0e1a\u0e23\u0e32\u0e22\u0e0a\u0e37\u0e48\u0e2d\u0e01\u0e25\u0e38\u0e48\u0e21\u0e40\u0e2a\u0e35\u0e48\u0e22\u0e07\u0e15\u0e32\u0e21\u0e40\u0e07\u0e37\u0e48\u0e2d\u0e19\u0e44\u0e02\u0e17\u0e35\u0e48\u0e40\u0e25\u0e37\u0e2d\u0e01'}
                  </td>
                </tr>
              ) : filtered.map(it => {
                const isCrit = it.riskLevel === 'critical';
                return (
                  <tr key={it.key} style={{ borderTop: '1px solid #f1f5f9', background: it.status === 'overdue' ? '#fff7f7' : '#ffffff' }}>
                    <td style={{ padding: '9px' }}>
                      <div style={{ fontWeight: 'bold', color: '#0f172a' }}>
                        {it.fullname} {it.age !== null ? <span style={{ fontWeight: 'normal', color: '#64748b', fontSize: '12px' }}>({it.age} {'\u0e1b\u0e35'})</span> : null}
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#475569' }}>
                        {it.villLabel}{it.hno ? ` \u2022 \u0e1a\u0e49\u0e32\u0e19\u0e40\u0e25\u0e02\u0e17\u0e35\u0e48 ${it.hno}` : ''}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>
                        CID: {it.cid || '-'}{it.phone ? ` \u2022 \u0e42\u0e17\u0e23 ${it.phone}` : ''}
                      </div>
                    </td>
                    <td style={{ padding: '9px', textAlign: 'center' }}>
                      <div style={{
                        display: 'inline-block',
                        padding: '3px 9px',
                        borderRadius: '999px',
                        fontWeight: 'bold',
                        background: isCrit ? '#7f1d1d' : '#fee2e2',
                        color: isCrit ? '#ffffff' : '#dc2626'
                      }}>
                        {it.riskSys}/{it.riskDia}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px' }}>{fmtThaiDate(it.riskDate)}</div>
                    </td>
                    <td style={{ padding: '9px', textAlign: 'center' }}>
                      <div style={{ fontWeight: 'bold', color: '#334155' }}>{fmtThaiDate(it.dueDate)}</div>
                      {it.status === 'done' ? (
                        <span style={{ fontSize: '11px', background: '#dcfce7', color: '#15803d', padding: '1px 7px', borderRadius: '999px', fontWeight: 'bold' }}>
                          {'\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21\u0e41\u0e25\u0e49\u0e27'}
                        </span>
                      ) : it.daysToDue < 0 ? (
                        <span style={{ fontSize: '11px', background: '#fee2e2', color: '#b91c1c', padding: '1px 7px', borderRadius: '999px', fontWeight: 'bold' }}>
                          {'\u0e40\u0e01\u0e34\u0e19\u0e01\u0e33\u0e2b\u0e19\u0e14'} {Math.abs(it.daysToDue)} {'\u0e27\u0e31\u0e19'}
                        </span>
                      ) : it.daysToDue === 0 ? (
                        <span style={{ fontSize: '11px', background: '#fef3c7', color: '#b45309', padding: '1px 7px', borderRadius: '999px', fontWeight: 'bold' }}>
                          {'\u0e04\u0e23\u0e1a\u0e01\u0e33\u0e2b\u0e19\u0e14\u0e27\u0e31\u0e19\u0e19\u0e35\u0e49'}
                        </span>
                      ) : (
                        <span style={{ fontSize: '11px', background: '#e0f2fe', color: '#0369a1', padding: '1px 7px', borderRadius: '999px', fontWeight: 'bold' }}>
                          {'\u0e2d\u0e35\u0e01'} {it.daysToDue} {'\u0e27\u0e31\u0e19'}
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '9px', textAlign: 'center' }}>
                      {it.followupSys && it.followupDia ? (
                        <div>
                          <div style={{ fontWeight: 'bold', color: it.followupSys < 140 && it.followupDia < 90 ? '#16a34a' : '#dc2626' }}>
                            {it.followupSys}/{it.followupDia}
                          </div>
                          {it.deltaSys !== null && (
                            <div style={{ fontSize: '11px', fontWeight: 'bold', color: it.deltaSys < 0 ? '#16a34a' : it.deltaSys > 0 ? '#dc2626' : '#64748b' }}>
                              {it.deltaSys < 0 ? '\u25bc' : it.deltaSys > 0 ? '\u25b2' : '\u25cf'} {fmtDelta(it.deltaSys)}/{fmtDelta(it.deltaDia)}
                            </div>
                          )}
                          <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                            {it.followupSource === 'jhcis' ? 'JHCIS' : 'HBPM'} {fmtThaiDate(it.followupDate)}
                          </div>
                        </div>
                      ) : (
                        <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>{'\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e1c\u0e25\u0e27\u0e31\u0e14\u0e0b\u0e49\u0e33'}</span>
                      )}
                    </td>
                    <td style={{ padding: '9px', maxWidth: '180px' }}>
                      {it.vhvName ? <div style={{ fontWeight: 'bold', color: '#0369a1', fontSize: '12px' }}>{it.vhvName}</div> : null}
                      {it.note ? <div style={{ fontSize: '11.5px', color: '#475569', wordBreak: 'break-word' }}>{it.note}</div> : null}
                      {!it.vhvName && !it.note && it.autoCompleted ? (
                        <span style={{ fontSize: '11px', color: '#15803d' }}>{'\u0e1e\u0e1a\u0e1c\u0e25\u0e27\u0e31\u0e14\u0e0b\u0e49\u0e33\u0e43\u0e19 JHCIS'}</span>
                      ) : null}
                    </td>
                    <td style={{ padding: '9px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', alignItems: 'center' }}>
                        <button
                          type="button"
                          onClick={() => openModal(it)}
                          style={{ padding: '4px 10px', borderRadius: '6px', border: 'none', background: '#e11d48', color: '#ffffff', fontWeight: 'bold', cursor: 'pointer', fontSize: '11.5px', width: '92px' }}
                        >
                          {'\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21'}
                        </button>
                        {onViewChart && it.cid && (
                          <button
                            type="button"
                            onClick={() => onViewChart(it.cid)}
                            style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid #0284c7', background: '#f0f9ff', color: '#0284c7', fontWeight: 'bold', cursor: 'pointer', fontSize: '11.5px', width: '92px' }}
                          >
                            {'\u0e14\u0e39\u0e01\u0e23\u0e32\u0e1f'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div style={{ background: '#ffffff', borderRadius: '14px', padding: '20px', maxWidth: '460px', width: '100%', boxShadow: '0 20px 45px rgba(0,0,0,0.25)' }}>
            <h3 style={{ margin: '0 0 6px 0', color: '#0f172a', fontSize: '17px' }}>
              {'\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e01\u0e32\u0e23\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19 / HBPM'}
            </h3>
            <div style={{ fontSize: '13px', color: '#475569', background: '#f8fafc', padding: '8px 10px', borderRadius: '8px', marginBottom: '12px' }}>
              <strong>{editing.fullname}</strong> ({editing.villLabel})<br />
              {'\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e04\u0e23\u0e31\u0e49\u0e07\u0e17\u0e35\u0e48\u0e40\u0e2a\u0e35\u0e48\u0e22\u0e07'}: <strong style={{ color: '#dc2626' }}>{editing.riskSys}/{editing.riskDia}</strong> ({fmtThaiDate(editing.riskDate)})
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: 'bold', color: '#334155', display: 'block', marginBottom: '4px' }}>
                  {'\u0e2a\u0e16\u0e32\u0e19\u0e30\u0e01\u0e32\u0e23\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21'}
                </label>
                <select value={formStatus} onChange={e => setFormStatus(e.target.value as any)} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}>
                  <option value="done">{'\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21\u0e41\u0e25\u0e49\u0e27'}</option>
                  <option value="pending">{'\u0e23\u0e2d\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21'}</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '12.5px', fontWeight: 'bold', color: '#334155', display: 'block', marginBottom: '4px' }}>
                  {'\u0e2d\u0e2a\u0e21. \u0e1c\u0e39\u0e49\u0e23\u0e31\u0e1a\u0e1c\u0e34\u0e14\u0e0a\u0e2d\u0e1a'}
                </label>
                <input
                  type="text"
                  value={formVhv}
                  onChange={e => setFormVhv(e.target.value)}
                  placeholder={'\u0e23\u0e30\u0e1a\u0e38\u0e0a\u0e37\u0e48\u0e2d \u0e2d\u0e2a\u0e21. \u0e2b\u0e23\u0e37\u0e2d\u0e40\u0e08\u0e49\u0e32\u0e2b\u0e19\u0e49\u0e32\u0e17\u0e35\u0e48\u0e1c\u0e39\u0e49\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21...'}
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#334155', display: 'block', marginBottom: '4px' }}>
                    {'\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e15\u0e31\u0e27\u0e1a\u0e19\u0e17\u0e35\u0e48\u0e27\u0e31\u0e14\u0e0b\u0e49\u0e33 (SYS)'}
                  </label>
                  <input
                    type="number"
                    value={formSys}
                    onChange={e => setFormSys(e.target.value)}
                    placeholder="130"
                    style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#334155', display: 'block', marginBottom: '4px' }}>
                    {'\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e15\u0e31\u0e27\u0e25\u0e48\u0e32\u0e07\u0e17\u0e35\u0e48\u0e27\u0e31\u0e14\u0e0b\u0e49\u0e33 (DIA)'}
                  </label>
                  <input
                    type="number"
                    value={formDia}
                    onChange={e => setFormDia(e.target.value)}
                    placeholder="82"
                    style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '12.5px', fontWeight: 'bold', color: '#334155', display: 'block', marginBottom: '4px' }}>
                  {'\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21 / HBPM'}
                </label>
                <textarea
                  rows={3}
                  value={formNote}
                  onChange={e => setFormNote(e.target.value)}
                  placeholder={'\u0e40\u0e0a\u0e48\u0e19 \u0e27\u0e31\u0e14\u0e0b\u0e49\u0e33\u0e17\u0e35\u0e48\u0e1a\u0e49\u0e32\u0e19 3 \u0e27\u0e31\u0e19 \u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e25\u0e14\u0e25\u0e07 / \u0e19\u0e31\u0e14\u0e1e\u0e1a\u0e41\u0e1e\u0e17\u0e22\u0e4c \u0e23\u0e1e.\u0e2a\u0e15. \u0e41\u0e25\u0e49\u0e27...'}
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', fontFamily: 'inherit' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditing(null)}
                  style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  {'\u0e22\u0e01\u0e40\u0e25\u0e34\u0e01'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={saveEdit}
                  style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#10b981', color: '#ffffff', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  {'\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};