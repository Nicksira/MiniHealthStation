import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';

interface Target35PanelProps {
  apiBaseUrl: string;
  apiKey: string;
  onViewChart?: (cid: string) => void;
}

interface VillageProgress {
  villcode: string;
  villno: string;
  villname: string;
  label: string;
  target: number;
  screened: number;
  remaining: number;
  percent: number;
}

interface ResidentRow {
  pid: number;
  pcucodeperson: string;
  cid: string;
  fullname: string;
  age: number | null;
  phone: string;
  hno: string;
  villcode: string;
  villno: string;
  villname: string;
  isChronicDmHt: boolean;
  screened: boolean;
  lastScreenDate: string | null;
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

function getBarColor(pct: number): string {
  if (pct >= 90) return '#16a34a';
  if (pct >= 60) return '#f59e0b';
  return '#dc2626';
}

export const Target35Panel: React.FC<Target35PanelProps> = ({ apiBaseUrl, apiKey, onViewChart }) => {
  const [excludeChronic, setExcludeChronic] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [fiscalYearBE, setFiscalYearBE] = useState<number | null>(null);
  const [fiscalRange, setFiscalRange] = useState<{ start: string; end: string }>({ start: '', end: '' });
  const [summary, setSummary] = useState({ target: 0, screened: 0, remaining: 0, percent: 0, chronicExcluded: 0 });
  const [villages, setVillages] = useState<VillageProgress[]>([]);

  const [selectedVillage, setSelectedVillage] = useState<VillageProgress | null>(null);
  const [loadingVillage, setLoadingVillage] = useState<boolean>(false);
  const [residents, setResidents] = useState<ResidentRow[]>([]);
  const [screenFilter, setScreenFilter] = useState<'unscreened' | 'screened' | 'all'>('unscreened');
  const [searchText, setSearchText] = useState<string>('');

  const headers = { 'x-api-key': apiKey };

  const loadSummary = async (exChronic = excludeChronic) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await axios.get(`${apiBaseUrl}/jhcis-api/target-35/summary?excludeChronic=${exChronic ? 1 : 0}`, {
        headers,
        timeout: 20000
      });
      if (res.data?.success) {
        setFiscalYearBE(res.data.fiscalYearBE);
        setFiscalRange({ start: res.data.fiscalStart, end: res.data.fiscalEnd });
        setSummary(res.data.summary || { target: 0, screened: 0, remaining: 0, percent: 0, chronicExcluded: 0 });
        setVillages(res.data.villages || []);
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || err.message || '\u0e42\u0e2b\u0e25\u0e14\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e44\u0e21\u0e48\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08');
    } finally {
      setLoading(false);
    }
  };

  const openVillage = async (v: VillageProgress, exChronic = excludeChronic) => {
    setSelectedVillage(v);
    setLoadingVillage(true);
    setErrorMsg('');
    setScreenFilter('unscreened');
    setSearchText('');
    try {
      const res = await axios.get(
        `${apiBaseUrl}/jhcis-api/target-35/village/${encodeURIComponent(v.villcode)}?excludeChronic=${exChronic ? 1 : 0}`,
        { headers, timeout: 20000 }
      );
      if (res.data?.success) {
        setResidents(res.data.residents || []);
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || err.message || '\u0e42\u0e2b\u0e25\u0e14\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e44\u0e21\u0e48\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08');
    } finally {
      setLoadingVillage(false);
    }
  };

  useEffect(() => {
    loadSummary(excludeChronic);
    if (selectedVillage) {
      openVillage(selectedVillage, excludeChronic);
    }
  }, [excludeChronic]);

  const filteredResidents = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return residents.filter(r => {
      if (screenFilter === 'unscreened' && r.screened) return false;
      if (screenFilter === 'screened' && !r.screened) return false;
      if (q) {
        const hay = `${r.fullname} ${r.cid} ${r.hno} ${r.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [residents, screenFilter, searchText]);

  const exportVillageCsv = () => {
    if (!selectedVillage) return;
    const headerRow = [
      '\u0e25\u0e33\u0e14\u0e31\u0e1a',
      '\u0e2b\u0e21\u0e39\u0e48\u0e1a\u0e49\u0e32\u0e19',
      '\u0e1a\u0e49\u0e32\u0e19\u0e40\u0e25\u0e02\u0e17\u0e35\u0e48',
      '\u0e0a\u0e37\u0e48\u0e2d-\u0e2a\u0e01\u0e38\u0e25',
      '\u0e40\u0e25\u0e02\u0e1a\u0e31\u0e15\u0e23\u0e1b\u0e23\u0e30\u0e0a\u0e32\u0e0a\u0e19',
      '\u0e2d\u0e32\u0e22\u0e38',
      '\u0e40\u0e1a\u0e2d\u0e23\u0e4c\u0e42\u0e17\u0e23',
      '\u0e2a\u0e16\u0e32\u0e19\u0e30\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07',
      '\u0e27\u0e31\u0e19\u0e17\u0e35\u0e48\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07\u0e25\u0e48\u0e32\u0e2a\u0e38\u0e14'
    ];
    const escCell = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filteredResidents.map((r, idx) => [
      idx + 1,
      selectedVillage.label,
      r.hno,
      r.fullname,
      r.cid ? `="${r.cid}"` : '',
      r.age ?? '',
      r.phone,
      r.screened ? '\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07\u0e41\u0e25\u0e49\u0e27' : '\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07',
      r.lastScreenDate ? fmtThaiDate(r.lastScreenDate) : ''
    ]);
    const csv = '\uFEFF' + [headerRow, ...rows].map(r => r.map(escCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `target35_moo${selectedVillage.villno || selectedVillage.villcode}_${screenFilter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (selectedVillage) {
    const vScreened = residents.filter(r => r.screened).length;
    const vTarget = residents.length;
    const vRemain = vTarget - vScreened;
    const vPct = vTarget > 0 ? Math.round((vScreened / vTarget) * 1000) / 10 : 0;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', borderBottom: '2px solid #d1fae5', paddingBottom: '10px' }}>
          <div>
            <h2 style={{ margin: 0, color: '#047857', fontSize: '19px' }}>
              {selectedVillage.label} ({'\u0e1b\u0e35\u0e07\u0e1a\u0e1b\u0e23\u0e30\u0e21\u0e32\u0e13'} {fiscalYearBE || ''})
            </h2>
            <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '3px' }}>
              {'\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07\u0e41\u0e25\u0e49\u0e27'} <strong>{vScreened}</strong> / {vTarget} {'\u0e04\u0e19'} ({vPct}%) {'\u2022'} {'\u0e04\u0e07\u0e40\u0e2b\u0e25\u0e37\u0e2d'} <strong style={{ color: '#dc2626' }}>{vRemain}</strong> {'\u0e04\u0e19'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={filteredResidents.length === 0}
              onClick={exportVillageCsv}
              style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', background: '#059669', color: '#ffffff', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' }}
            >
              {'\u0e2a\u0e48\u0e07\u0e2d\u0e2d\u0e01 Excel (CSV)'}
            </button>
            <button
              type="button"
              onClick={() => setSelectedVillage(null)}
              style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#334155', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' }}
            >
              &larr; {'\u0e01\u0e25\u0e31\u0e1a\u0e2b\u0e19\u0e49\u0e32\u0e23\u0e27\u0e21\u0e2b\u0e21\u0e39\u0e48\u0e1a\u0e49\u0e32\u0e19'}
            </button>
          </div>
        </div>

        <div style={{ height: '10px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
          <div style={{ width: `${Math.min(100, vPct)}%`, height: '100%', background: getBarColor(vPct), transition: 'width 0.3s' }} />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => setScreenFilter('unscreened')}
            style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px', background: screenFilter === 'unscreened' ? '#dc2626' : '#f1f5f9', color: screenFilter === 'unscreened' ? '#ffffff' : '#475569' }}
          >
            {'\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07'} ({vRemain})
          </button>
          <button
            type="button"
            onClick={() => setScreenFilter('screened')}
            style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px', background: screenFilter === 'screened' ? '#16a34a' : '#f1f5f9', color: screenFilter === 'screened' ? '#ffffff' : '#475569' }}
          >
            {'\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07\u0e41\u0e25\u0e49\u0e27'} ({vScreened})
          </button>
          <button
            type="button"
            onClick={() => setScreenFilter('all')}
            style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px', background: screenFilter === 'all' ? '#0284c7' : '#f1f5f9', color: screenFilter === 'all' ? '#ffffff' : '#475569' }}
          >
            {'\u0e17\u0e31\u0e49\u0e07\u0e2b\u0e21\u0e14'} ({vTarget})
          </button>

          <input
            type="text"
            value={searchText}
            onChange={e => setSearchText(e.target.value)}
            placeholder={'\u0e04\u0e49\u0e19\u0e2b\u0e32\u0e0a\u0e37\u0e48\u0e2d, \u0e19\u0e32\u0e21\u0e2a\u0e01\u0e38\u0e25, \u0e40\u0e25\u0e02\u0e1a\u0e31\u0e15\u0e23 \u0e2b\u0e23\u0e37\u0e2d\u0e1a\u0e49\u0e32\u0e19\u0e40\u0e25\u0e02\u0e17\u0e35\u0e48...'}
            style={{ flex: 1, minWidth: '180px', padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
          />
        </div>

        {loadingVillage ? (
          <div style={{ padding: '24px', textAlign: 'center', color: '#0284c7', fontWeight: 'bold' }}>
            {'\u0e01\u0e33\u0e25\u0e31\u0e07\u0e42\u0e2b\u0e25\u0e14\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e08\u0e32\u0e01 JHCIS...'}
          </div>
        ) : (
          <div style={{ maxHeight: '440px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '10px', background: '#ffffff' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead style={{ background: '#f8fafc', position: 'sticky', top: 0 }}>
                <tr>
                  <th style={{ padding: '9px', textAlign: 'center' }}>{'\u0e1a\u0e49\u0e32\u0e19\u0e40\u0e25\u0e02\u0e17\u0e35\u0e48'}</th>
                  <th style={{ padding: '9px', textAlign: 'left' }}>{'\u0e0a\u0e37\u0e48\u0e2d-\u0e2a\u0e01\u0e38\u0e25 / \u0e40\u0e25\u0e02\u0e1a\u0e31\u0e15\u0e23'}</th>
                  <th style={{ padding: '9px', textAlign: 'center' }}>{'\u0e2d\u0e32\u0e22\u0e38'}</th>
                  <th style={{ padding: '9px', textAlign: 'center' }}>{'\u0e42\u0e17\u0e23'}</th>
                  <th style={{ padding: '9px', textAlign: 'center' }}>{'\u0e2a\u0e16\u0e32\u0e19\u0e30'}</th>
                  <th style={{ padding: '9px', textAlign: 'center' }}>{'\u0e01\u0e23\u0e32\u0e1f BP'}</th>
                </tr>
              </thead>
              <tbody>
                {filteredResidents.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '22px', textAlign: 'center', color: '#94a3b8' }}>
                      {'\u0e44\u0e21\u0e48\u0e1e\u0e1a\u0e23\u0e32\u0e22\u0e0a\u0e37\u0e48\u0e2d\u0e15\u0e32\u0e21\u0e40\u0e07\u0e37\u0e48\u0e2d\u0e19\u0e44\u0e02\u0e17\u0e35\u0e48\u0e40\u0e25\u0e37\u0e2d\u0e01'}
                    </td>
                  </tr>
                ) : filteredResidents.map(r => (
                  <tr key={`${r.pcucodeperson}-${r.pid}`} style={{ borderTop: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '8px', textAlign: 'center', fontWeight: 'bold', color: '#334155' }}>{r.hno || '-'}</td>
                    <td style={{ padding: '8px' }}>
                      <div style={{ fontWeight: 'bold', color: '#0f172a' }}>
                        {r.fullname}
                        {r.isChronicDmHt && (
                          <span style={{ marginLeft: '6px', fontSize: '10.5px', background: '#ede9fe', color: '#6d28d9', padding: '1px 6px', borderRadius: '999px' }}>
                            {'\u0e1b\u0e48\u0e27\u0e22 DM/HT \u0e40\u0e14\u0e34\u0e21'}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#64748b' }}>CID: {r.cid || '-'}</div>
                    </td>
                    <td style={{ padding: '8px', textAlign: 'center', color: '#475569' }}>{r.age !== null ? `${r.age} \u0e1b\u0e35` : '-'}</td>
                    <td style={{ padding: '8px', textAlign: 'center', color: '#475569', fontSize: '12px' }}>{r.phone || '-'}</td>
                    <td style={{ padding: '8px', textAlign: 'center' }}>
                      {r.screened ? (
                        <div>
                          <span style={{ background: '#dcfce7', color: '#15803d', padding: '2px 8px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 'bold' }}>
                            {'\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07\u0e41\u0e25\u0e49\u0e27'}
                          </span>
                          <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '2px' }}>{fmtThaiDate(r.lastScreenDate)}</div>
                        </div>
                      ) : (
                        <span style={{ background: '#fee2e2', color: '#b91c1c', padding: '2px 8px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 'bold' }}>
                          {'\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07'}
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '8px', textAlign: 'center' }}>
                      {onViewChart && r.cid ? (
                        <button
                          type="button"
                          onClick={() => onViewChart(r.cid)}
                          style={{ padding: '4px 9px', borderRadius: '6px', border: '1px solid #0284c7', background: '#f0f9ff', color: '#0284c7', fontWeight: 'bold', cursor: 'pointer', fontSize: '11.5px' }}
                        >
                          {'\u0e14\u0e39\u0e01\u0e23\u0e32\u0e1f'}
                        </button>
                      ) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px', borderBottom: '2px solid #d1fae5', paddingBottom: '10px' }}>
        <div>
          <h2 style={{ margin: 0, color: '#047857', fontSize: '19px' }}>
            <i className="fa-solid fa-bullseye" style={{ marginRight: '8px' }}></i>
            {'\u0e17\u0e30\u0e40\u0e1a\u0e35\u0e22\u0e19\u0e40\u0e1b\u0e49\u0e32\u0e2b\u0e21\u0e32\u0e22\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07 35 \u0e1b\u0e35\u0e23\u0e32\u0e22\u0e2b\u0e21\u0e39\u0e48\u0e1a\u0e49\u0e32\u0e19 (Target Progress)'}
          </h2>
          <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '4px' }}>
            {'\u0e1b\u0e23\u0e30\u0e0a\u0e32\u0e01\u0e23\u0e2d\u0e32\u0e22\u0e38 35 \u0e1b\u0e35\u0e02\u0e36\u0e49\u0e19\u0e44\u0e1b\u0e43\u0e19\u0e40\u0e02\u0e15\u0e23\u0e31\u0e1a\u0e1c\u0e34\u0e14\u0e0a\u0e2d\u0e1a (Typearea 1, 3) \u0e1b\u0e35\u0e07\u0e1a\u0e1b\u0e23\u0e30\u0e21\u0e32\u0e13'} {fiscalYearBE || ''} {fiscalRange.start ? `(${fmtThaiDate(fiscalRange.start)} - ${fmtThaiDate(fiscalRange.end)})` : ''}
          </div>
        </div>
        <button
          type="button"
          onClick={() => loadSummary(excludeChronic)}
          style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' }}
        >
          {'\u0e23\u0e35\u0e40\u0e1f\u0e23\u0e0a'}
        </button>
      </div>

      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', fontWeight: 'bold', color: '#334155', cursor: 'pointer', background: '#f8fafc', padding: '9px 12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
        <input
          type="checkbox"
          checked={excludeChronic}
          onChange={e => setExcludeChronic(e.target.checked)}
          style={{ width: '17px', height: '17px' }}
        />
        {'\u0e44\u0e21\u0e48\u0e23\u0e27\u0e21\u0e1c\u0e39\u0e49\u0e1b\u0e48\u0e27\u0e22 DM/HT \u0e40\u0e14\u0e34\u0e21 (\u0e17\u0e30\u0e40\u0e1a\u0e35\u0e22\u0e19\u0e40\u0e23\u0e37\u0e49\u0e2d\u0e23\u0e31\u0e07)'}
        {excludeChronic && summary.chronicExcluded > 0 ? <span style={{ color: '#64748b', fontWeight: 'normal' }}>({summary.chronicExcluded} {'\u0e04\u0e19'})</span> : null}
      </label>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '10px' }}>
        <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '12px', textAlign: 'center' }}>
          <div style={{ fontSize: '12px', color: '#475569', fontWeight: 'bold' }}>{'\u0e40\u0e1b\u0e49\u0e32\u0e2b\u0e21\u0e32\u0e22\u0e17\u0e31\u0e49\u0e07\u0e2b\u0e21\u0e14'}</div>
          <div style={{ fontSize: '25px', color: '#0f172a', fontWeight: 'bold' }}>{summary.target.toLocaleString()}</div>
        </div>
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '12px', textAlign: 'center' }}>
          <div style={{ fontSize: '12px', color: '#15803d', fontWeight: 'bold' }}>{'\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07\u0e41\u0e25\u0e49\u0e27'}</div>
          <div style={{ fontSize: '25px', color: '#166534', fontWeight: 'bold' }}>{summary.screened.toLocaleString()}</div>
        </div>
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '12px', textAlign: 'center' }}>
          <div style={{ fontSize: '12px', color: '#b91c1c', fontWeight: 'bold' }}>{'\u0e04\u0e07\u0e40\u0e2b\u0e25\u0e37\u0e2d\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07'}</div>
          <div style={{ fontSize: '25px', color: '#991b1b', fontWeight: 'bold' }}>{summary.remaining.toLocaleString()}</div>
        </div>
        <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '12px', textAlign: 'center' }}>
          <div style={{ fontSize: '12px', color: '#1d4ed8', fontWeight: 'bold' }}>{'\u0e04\u0e27\u0e32\u0e21\u0e04\u0e23\u0e2d\u0e1a\u0e04\u0e25\u0e38\u0e21'}</div>
          <div style={{ fontSize: '25px', color: getBarColor(summary.percent), fontWeight: 'bold' }}>{summary.percent}%</div>
        </div>
      </div>

      {errorMsg && <div style={{ color: '#b91c1c', fontSize: '13px', background: '#fef2f2', padding: '10px', borderRadius: '8px' }}>{errorMsg}</div>}

      {loading ? (
        <div style={{ padding: '26px', textAlign: 'center', color: '#0284c7', fontWeight: 'bold' }}>
          {'\u0e01\u0e33\u0e25\u0e31\u0e07\u0e42\u0e2b\u0e25\u0e14\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e08\u0e32\u0e01 JHCIS...'}
        </div>
      ) : (
        <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', overflow: 'hidden', background: '#ffffff' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13.5px' }}>
            <thead style={{ background: '#f8fafc' }}>
              <tr>
                <th style={{ padding: '10px', textAlign: 'left' }}>{'\u0e2b\u0e21\u0e39\u0e48\u0e1a\u0e49\u0e32\u0e19'}</th>
                <th style={{ padding: '10px', textAlign: 'center' }}>{'\u0e40\u0e1b\u0e49\u0e32\u0e2b\u0e21\u0e32\u0e22'}</th>
                <th style={{ padding: '10px', textAlign: 'center' }}>{'\u0e04\u0e31\u0e14\u0e01\u0e23\u0e2d\u0e07\u0e41\u0e25\u0e49\u0e27'}</th>
                <th style={{ padding: '10px', textAlign: 'center' }}>{'\u0e04\u0e07\u0e40\u0e2b\u0e25\u0e37\u0e2d'}</th>
                <th style={{ padding: '10px', textAlign: 'left', minWidth: '170px' }}>{'\u0e04\u0e27\u0e32\u0e21\u0e04\u0e37\u0e1a\u0e2b\u0e19\u0e49\u0e32'}</th>
                <th style={{ padding: '10px', textAlign: 'center' }}>{'\u0e14\u0e39\u0e23\u0e32\u0e22\u0e0a\u0e37\u0e48\u0e2d'}</th>
              </tr>
            </thead>
            <tbody>
              {villages.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
                    {'\u0e44\u0e21\u0e48\u0e1e\u0e1a\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e01\u0e25\u0e38\u0e48\u0e21\u0e40\u0e1b\u0e49\u0e32\u0e2b\u0e21\u0e32\u0e22 35 \u0e1b\u0e35\u0e43\u0e19\u0e10\u0e32\u0e19\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25 JHCIS'}
                  </td>
                </tr>
              ) : villages.map(v => (
                <tr key={v.villcode} style={{ borderTop: '1px solid #f1f5f9', cursor: 'pointer' }} onClick={() => openVillage(v)}>
                  <td style={{ padding: '10px', fontWeight: 'bold', color: '#0f172a' }}>{v.label}</td>
                  <td style={{ padding: '10px', textAlign: 'center' }}>{v.target.toLocaleString()}</td>
                  <td style={{ padding: '10px', textAlign: 'center', color: '#15803d', fontWeight: 'bold' }}>{v.screened.toLocaleString()}</td>
                  <td style={{ padding: '10px', textAlign: 'center', color: v.remaining > 0 ? '#dc2626' : '#64748b', fontWeight: 'bold' }}>{v.remaining.toLocaleString()}</td>
                  <td style={{ padding: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ flex: 1, height: '9px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                        <div style={{ width: `${Math.min(100, v.percent)}%`, height: '100%', background: getBarColor(v.percent) }} />
                      </div>
                      <span style={{ fontSize: '12px', fontWeight: 'bold', color: getBarColor(v.percent), minWidth: '44px', textAlign: 'right' }}>{v.percent}%</span>
                    </div>
                  </td>
                  <td style={{ padding: '10px', textAlign: 'center' }}>
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); openVillage(v); }}
                      style={{ padding: '5px 11px', borderRadius: '7px', border: 'none', background: '#059669', color: '#ffffff', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px' }}
                    >
                      {'\u0e40\u0e1b\u0e34\u0e14\u0e23\u0e32\u0e22\u0e0a\u0e37\u0e48\u0e2d'}
                    </button>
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