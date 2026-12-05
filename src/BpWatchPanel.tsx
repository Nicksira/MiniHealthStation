import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';

interface BpWatchPanelProps {
  apiBaseUrl: string;
  apiKey: string;
  externalTarget?: { cid: string; ts: number } | null;
}

interface SearchPatient {
  pid: number;
  pcucodeperson: string;
  cid: string;
  fullname: string;
  birth: string | null;
  age: number | null;
  latestSys: number | null;
  latestDia: number | null;
  latestDate: string | null;
  latestZone: string | null;
  latestColor: string | null;
  latestLabel: string | null;
  bpCount: number;
}

interface BpRecord {
  visitno: number | null;
  date: string;
  sys: number;
  dia: number;
  pulse: number | null;
  symptoms: string;
  source: string;
  zone: string;
  level: number;
  color: string;
  bg: string;
  label: string;
  deltaSys: number | null;
  deltaDia: number | null;
  trend: 'up' | 'down' | 'same' | 'first';
}

interface BpHistoryResponse {
  success: boolean;
  patient: {
    pid: number;
    pcucodeperson: string;
    cid: string;
    fullname: string;
    birth: string | null;
    age: number | null;
    sex: string;
  };
  summary: {
    totalCount: number;
    latest: BpRecord | null;
    previous: BpRecord | null;
    avgSys10: number | null;
    avgDia10: number | null;
  };
  chartData: BpRecord[];
  allHistory: BpRecord[];
}

const THAI_MONTHS = [
  '\u0e21.\u0e04.', '\u0e01.\u0e1e.', '\u0e21\u0e35.\u0e04.', '\u0e40\u0e21.\u0e22.',
  '\u0e1e.\u0e04.', '\u0e21\u0e34.\u0e22.', '\u0e01.\u0e04.', '\u0e2a.\u0e04.',
  '\u0e01.\u0e22.', '\u0e15.\u0e04.', '\u0e1e.\u0e22.', '\u0e18.\u0e04.'
];

function fmtThaiDate(iso?: string | null, shortYear = false): string {
  if (!iso) return '-';
  const parts = String(iso).slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  const d = parseInt(parts[2], 10);
  const m = THAI_MONTHS[parseInt(parts[1], 10) - 1] || parts[1];
  const y = parseInt(parts[0], 10) + 543;
  return shortYear ? `${d} ${m} ${String(y).slice(-2)}` : `${d} ${m} ${y}`;
}

function formatDelta(val: number | null): string {
  if (val === null || val === undefined) return '-';
  if (val > 0) return `+${val}`;
  return String(val);
}

const ZONE_LEGEND = [
  { color: '#16a34a', bg: '#dcfce7', text: '< 120/80 \u0e1b\u0e01\u0e15\u0e34' },
  { color: '#ca8a04', bg: '#fef9c3', text: '120/80 \u0e40\u0e23\u0e34\u0e48\u0e21\u0e2a\u0e39\u0e07' },
  { color: '#f97316', bg: '#ffedd5', text: '121/81-140/90 \u0e40\u0e2a\u0e35\u0e48\u0e22\u0e07\u0e2a\u0e39\u0e07' },
  { color: '#dc2626', bg: '#fee2e2', text: '141/91-179/109 \u0e2a\u0e39\u0e07' },
  { color: '#7f1d1d', bg: '#fecaca', text: '\u2265 180/110 \u0e27\u0e34\u0e01\u0e24\u0e15' },
];

export const BpWatchPanel: React.FC<BpWatchPanelProps> = ({ apiBaseUrl, apiKey, externalTarget }) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SearchPatient[]>([]);
  const [searchedOnce, setSearchedOnce] = useState(false);

  const [loadingHist, setLoadingHist] = useState(false);
  const [historyData, setHistoryData] = useState<BpHistoryResponse | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const headers = { 'x-api-key': apiKey };

  const runSearch = async (keyword: string) => {
    const q = keyword.trim();
    if (q.length < 2) {
      setResults([]);
      setSearchedOnce(false);
      return;
    }
    setSearching(true);
    setErrorMsg('');
    try {
      const res = await axios.get(`${apiBaseUrl}/jhcis-api/bp/search?q=${encodeURIComponent(q)}`, {
        headers,
        timeout: 10000
      });
      if (res.data?.success) {
        setResults(res.data.data || []);
        setSearchedOnce(true);
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || err.message || '\u0e04\u0e49\u0e19\u0e2b\u0e32\u0e44\u0e21\u0e48\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08');
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if (query.trim().length >= 2) {
        runSearch(query);
      } else {
        setResults([]);
        setSearchedOnce(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [query]);

  const openPatientHistory = async (cidOrPid: string, shouldScroll = false) => {
    if (!cidOrPid) return;
    setLoadingHist(true);
    setErrorMsg('');
    if (shouldScroll) {
      panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    try {
      const res = await axios.get(`${apiBaseUrl}/jhcis-api/bp/history/${encodeURIComponent(cidOrPid)}`, {
        headers,
        timeout: 12000
      });
      if (res.data?.success) {
        setHistoryData(res.data);
        const len = (res.data.chartData || []).length;
        setSelectedIdx(len > 0 ? len - 1 : null);
        if (shouldScroll) {
          setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || err.message || '\u0e44\u0e21\u0e48\u0e2a\u0e32\u0e21\u0e32\u0e23\u0e16\u0e42\u0e2b\u0e25\u0e14\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e44\u0e14\u0e49');
    } finally {
      setLoadingHist(false);
    }
  };

  useEffect(() => {
    if (externalTarget?.cid) {
      openPatientHistory(externalTarget.cid, true);
    }
  }, [externalTarget?.cid, externalTarget?.ts]);

  const renderLineChart = (data: BpRecord[]) => {
    if (!data || data.length === 0) {
      return (
        <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8', background: '#f8fafc', borderRadius: '12px' }}>
          {'\u0e44\u0e21\u0e48\u0e1e\u0e1a\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34\u0e01\u0e32\u0e23\u0e27\u0e31\u0e14\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e42\u0e25\u0e2b\u0e34\u0e15\u0e43\u0e19\u0e10\u0e32\u0e19\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25 JHCIS'}
        </div>
      );
    }

    const W = 760;
    const H = 310;
    const padL = 48;
    const padR = 26;
    const padT = 26;
    const padB = 52;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxSysVal = Math.max(...data.map(d => d.sys), 185);
    const minDiaVal = Math.min(...data.map(d => d.dia), 60);
    const yMax = Math.max(200, Math.ceil((maxSysVal + 12) / 10) * 10);
    const yMin = Math.min(50, Math.floor((minDiaVal - 10) / 10) * 10);

    const getY = (val: number) => {
      const clamped = Math.max(yMin, Math.min(yMax, val));
      return padT + ((yMax - clamped) / (yMax - yMin)) * plotH;
    };

    const getX = (i: number) => {
      if (data.length === 1) return padL + plotW / 2;
      return padL + (i / (data.length - 1)) * plotW;
    };

    const bands = [
      { from: 180, to: yMax, fill: 'rgba(127, 29, 29, 0.22)' },
      { from: 141, to: 180, fill: 'rgba(220, 38, 38, 0.14)' },
      { from: 121, to: 141, fill: 'rgba(249, 115, 22, 0.15)' },
      { from: 118.5, to: 121, fill: 'rgba(234, 179, 8, 0.34)' },
      { from: yMin, to: 118.5, fill: 'rgba(22, 163, 74, 0.13)' },
    ];

    const yTicks = [60, 80, 100, 120, 140, 160, 180, 200].filter(t => t >= yMin && t <= yMax);
    const sysPoints = data.map((d, i) => `${getX(i)},${getY(d.sys)}`).join(' ');
    const diaPoints = data.map((d, i) => `${getX(i)},${getY(d.dia)}`).join(' ');
    const active = selectedIdx !== null && data[selectedIdx] ? data[selectedIdx] : data[data.length - 1];

    return (
      <div>
        <div style={{ width: '100%', overflowX: 'auto' }}>
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', minWidth: '520px', height: 'auto', display: 'block', background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            {bands.map((b, idx) => {
              const yTop = getY(Math.min(yMax, b.to));
              const yBot = getY(Math.max(yMin, b.from));
              const h = Math.max(0, yBot - yTop);
              return <rect key={idx} x={padL} y={yTop} width={plotW} height={h} fill={b.fill} />;
            })}

            {yTicks.map(tick => {
              const y = getY(tick);
              const isKey = tick === 120 || tick === 140 || tick === 180;
              return (
                <g key={tick}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={padL + plotW}
                    y2={y}
                    stroke={tick === 180 ? '#7f1d1d' : tick === 140 ? '#dc2626' : tick === 120 ? '#ca8a04' : '#cbd5e1'}
                    strokeWidth={isKey ? 1.2 : 0.8}
                    strokeDasharray={isKey ? '4 3' : '2 3'}
                  />
                  <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#475569" fontWeight={isKey ? 'bold' : 'normal'}>
                    {tick}
                  </text>
                </g>
              );
            })}

            {data.length > 1 && (
              <>
                <polyline fill="none" stroke="#1e293b" strokeWidth="2.5" points={sysPoints} />
                <polyline fill="none" stroke="#64748b" strokeWidth="2" strokeDasharray="5 4" points={diaPoints} />
              </>
            )}

            {data.map((d, i) => {
              const x = getX(i);
              const ySys = getY(d.sys);
              const yDia = getY(d.dia);
              const isSel = selectedIdx === i;
              return (
                <g key={i} style={{ cursor: 'pointer' }} onClick={() => setSelectedIdx(i)} onMouseEnter={() => setSelectedIdx(i)}>
                  <line x1={x} y1={ySys} x2={x} y2={yDia} stroke={d.color} strokeWidth={isSel ? 2.5 : 1.2} strokeOpacity="0.45" />
                  <circle cx={x} cy={ySys} r={isSel ? 7 : 5.5} fill={d.color} stroke="#ffffff" strokeWidth="2" />
                  <circle cx={x} cy={yDia} r={isSel ? 5.5 : 4.2} fill="#ffffff" stroke={d.color} strokeWidth="2.2" />
                  <text x={x} y={ySys - 10} textAnchor="middle" fontSize="11" fontWeight="bold" fill="#0f172a">
                    {d.sys}
                  </text>
                  <text x={x} y={yDia + 15} textAnchor="middle" fontSize="10.5" fontWeight="bold" fill="#475569">
                    {d.dia}
                  </text>
                  <text x={x} y={H - 22} textAnchor="middle" fontSize="10.5" fill={isSel ? '#0f172a' : '#64748b'} fontWeight={isSel ? 'bold' : 'normal'}>
                    {fmtThaiDate(d.date, true)}
                  </text>
                  <text x={x} y={H - 8} textAnchor="middle" fontSize="9.5" fill="#94a3b8">
                    #{i + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px', justifyContent: 'center' }}>
          {ZONE_LEGEND.map((z, idx) => (
            <span key={idx} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: z.bg, color: z.color, padding: '3px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 'bold' }}>
              <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: z.color, display: 'inline-block' }} />
              {z.text}
            </span>
          ))}
        </div>

        {active && (
          <div style={{ marginTop: '12px', padding: '12px 14px', borderRadius: '10px', background: '#f8fafc', border: `1.5px solid ${active.color}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <div style={{ fontSize: '13px', color: '#64748b' }}>
                {fmtThaiDate(active.date)} {active.visitno ? `(SEQ ${active.visitno})` : ''}
              </div>
              <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#0f172a' }}>
                {active.sys}/{active.dia} <span style={{ fontSize: '13px', fontWeight: 'normal', color: '#64748b' }}>mmHg</span>
                {active.pulse ? <span style={{ marginLeft: '12px', fontSize: '13px', color: '#475569' }}>{'\u0e0a\u0e35\u0e1e\u0e08\u0e23'}: {active.pulse} bpm</span> : null}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {active.deltaSys !== null && (
                <span style={{
                  padding: '4px 10px',
                  borderRadius: '8px',
                  fontSize: '12.5px',
                  fontWeight: 'bold',
                  background: active.trend === 'up' ? '#fee2e2' : active.trend === 'down' ? '#dcfce7' : '#e2e8f0',
                  color: active.trend === 'up' ? '#b91c1c' : active.trend === 'down' ? '#15803d' : '#475569'
                }}>
                  {active.trend === 'up' ? '\u25b2 \u0e40\u0e1e\u0e34\u0e48\u0e21\u0e02\u0e36\u0e49\u0e19' : active.trend === 'down' ? '\u25bc \u0e25\u0e14\u0e25\u0e07' : '\u25cf \u0e04\u0e07\u0e17\u0e35\u0e48'} ({formatDelta(active.deltaSys)} / {formatDelta(active.deltaDia)})
                </span>
              )}
              <span style={{ padding: '4px 11px', borderRadius: '999px', fontSize: '12.5px', fontWeight: 'bold', background: active.bg, color: active.color }}>
                {active.label}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  };

  if (historyData) {
    const { patient, summary, chartData, allHistory } = historyData;
    const latest = summary.latest;

    return (
      <div ref={panelRef} style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '18px', marginBottom: '22px', boxShadow: '0 2px 8px rgba(15,23,42,0.05)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px', marginBottom: '14px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '19px', color: '#0f172a' }}>{patient.fullname}</h3>
            <div style={{ fontSize: '13px', color: '#64748b', marginTop: '2px' }}>
              {'\u0e40\u0e25\u0e02\u0e1a\u0e31\u0e15\u0e23\u0e1b\u0e23\u0e30\u0e0a\u0e32\u0e0a\u0e19'}: <strong>{patient.cid || '-'}</strong>
              {patient.age !== null ? ` \u2022 ${patient.age} \u0e1b\u0e35` : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={() => { setHistoryData(null); setSelectedIdx(null); }}
            style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#334155', fontWeight: 'bold', cursor: 'pointer' }}
          >
            &larr; {'\u0e01\u0e25\u0e31\u0e1a\u0e44\u0e1b\u0e04\u0e49\u0e19\u0e2b\u0e32'}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px', marginBottom: '16px' }}>
          <div style={{ background: latest ? latest.bg : '#f1f5f9', padding: '12px', borderRadius: '10px', border: `1px solid ${latest ? latest.color : '#cbd5e1'}` }}>
            <div style={{ fontSize: '12px', color: '#475569', fontWeight: 'bold' }}>{'\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e25\u0e48\u0e32\u0e2a\u0e38\u0e14'}</div>
            <div style={{ fontSize: '24px', fontWeight: 'bold', color: latest ? latest.color : '#334155', marginTop: '2px' }}>
              {latest ? `${latest.sys}/${latest.dia}` : '-'}
            </div>
            <div style={{ fontSize: '11.5px', color: latest ? latest.color : '#64748b', fontWeight: 'bold' }}>
              {latest ? latest.label : '\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19'}
            </div>
          </div>

          <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '12px', color: '#475569', fontWeight: 'bold' }}>{'\u0e40\u0e17\u0e35\u0e22\u0e1a\u0e01\u0e31\u0e1a\u0e04\u0e23\u0e31\u0e49\u0e07\u0e01\u0e48\u0e2d\u0e19\u0e2b\u0e19\u0e49\u0e32'}</div>
            <div style={{
              fontSize: '20px',
              fontWeight: 'bold',
              marginTop: '4px',
              color: !latest || latest.trend === 'first' ? '#64748b' : latest.trend === 'up' ? '#dc2626' : latest.trend === 'down' ? '#16a34a' : '#334155'
            }}>
              {!latest || latest.trend === 'first'
                ? '\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e04\u0e23\u0e31\u0e49\u0e07\u0e41\u0e23\u0e01'
                : latest.trend === 'up'
                  ? `\u25b2 \u0e40\u0e1e\u0e34\u0e48\u0e21\u0e02\u0e36\u0e49\u0e19 (${formatDelta(latest.deltaSys)}/${formatDelta(latest.deltaDia)})`
                  : latest.trend === 'down'
                    ? `\u25bc \u0e25\u0e14\u0e25\u0e07 (${formatDelta(latest.deltaSys)}/${formatDelta(latest.deltaDia)})`
                    : '\u25cf \u0e04\u0e07\u0e17\u0e35\u0e48 (0/0)'}
            </div>
            <div style={{ fontSize: '11.5px', color: '#64748b' }}>
              {summary.previous ? `${fmtThaiDate(summary.previous.date)}: ${summary.previous.sys}/${summary.previous.dia}` : '-'}
            </div>
          </div>

          <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '12px', color: '#475569', fontWeight: 'bold' }}>{'\u0e04\u0e48\u0e32\u0e40\u0e09\u0e25\u0e35\u0e48\u0e22 10 \u0e04\u0e23\u0e31\u0e49\u0e07\u0e25\u0e48\u0e32\u0e2a\u0e38\u0e14'}</div>
            <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#0f172a', marginTop: '2px' }}>
              {summary.avgSys10 && summary.avgDia10 ? `${summary.avgSys10}/${summary.avgDia10}` : '-'}
            </div>
            <div style={{ fontSize: '11.5px', color: '#64748b' }}>
              {'\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34\u0e17\u0e31\u0e49\u0e07\u0e2b\u0e21\u0e14'} {summary.totalCount} {'\u0e04\u0e23\u0e31\u0e49\u0e07'}
            </div>
          </div>
        </div>

        <div style={{ marginBottom: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
            <strong style={{ color: '#0f172a', fontSize: '15px' }}>{'\u0e01\u0e23\u0e32\u0e1f\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21\u0e41\u0e19\u0e27\u0e42\u0e19\u0e49\u0e21\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e42\u0e25\u0e2b\u0e34\u0e15 (10 \u0e04\u0e23\u0e31\u0e49\u0e07\u0e25\u0e48\u0e32\u0e2a\u0e38\u0e14)'}</strong>
            <span style={{ fontSize: '12px', color: '#64748b' }}>
              {'\u0e40\u0e23\u0e35\u0e22\u0e07\u0e08\u0e32\u0e01\u0e40\u0e01\u0e48\u0e32\u0e44\u0e1b\u0e43\u0e2b\u0e21\u0e48 (\u0e0b\u0e49\u0e32\u0e22 -> \u0e02\u0e27\u0e32) \u2022 \u0e41\u0e15\u0e30\u0e2b\u0e23\u0e37\u0e2d\u0e0a\u0e35\u0e49\u0e08\u0e38\u0e14\u0e40\u0e1e\u0e37\u0e48\u0e2d\u0e14\u0e39\u0e23\u0e32\u0e22\u0e25\u0e30\u0e40\u0e2d\u0e35\u0e22\u0e14'}
            </span>
          </div>
          {renderLineChart(chartData)}
        </div>

        <div>
          <strong style={{ color: '#0f172a', fontSize: '15px', display: 'block', marginBottom: '8px' }}>
            {'\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34\u0e01\u0e32\u0e23\u0e27\u0e31\u0e14\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e17\u0e31\u0e49\u0e07\u0e2b\u0e21\u0e14'} ({allHistory.length} {'\u0e04\u0e23\u0e31\u0e49\u0e07'})
          </strong>
          <div style={{ maxHeight: '320px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '10px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead style={{ background: '#f8fafc', position: 'sticky', top: 0 }}>
                <tr>
                  <th style={{ padding: '9px', textAlign: 'center' }}>#</th>
                  <th style={{ padding: '9px', textAlign: 'left' }}>{'\u0e27\u0e31\u0e19\u0e17\u0e35\u0e48\u0e15\u0e23\u0e27\u0e08'}</th>
                  <th style={{ padding: '9px', textAlign: 'center' }}>{'\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19 (mmHg)'}</th>
                  <th style={{ padding: '9px', textAlign: 'center' }}>{'\u0e0a\u0e35\u0e1e\u0e08\u0e23'}</th>
                  <th style={{ padding: '9px', textAlign: 'center' }}>{'\u0e41\u0e19\u0e27\u0e42\u0e19\u0e49\u0e21 (\u0e40\u0e17\u0e35\u0e22\u0e1a\u0e04\u0e23\u0e31\u0e49\u0e07\u0e01\u0e48\u0e2d\u0e19)'}</th>
                  <th style={{ padding: '9px', textAlign: 'center' }}>{'\u0e23\u0e30\u0e14\u0e31\u0e1a\u0e04\u0e27\u0e32\u0e21\u0e40\u0e2a\u0e35\u0e48\u0e22\u0e07'}</th>
                </tr>
              </thead>
              <tbody>
                {allHistory.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '20px', textAlign: 'center', color: '#94a3b8' }}>
                      {'\u0e44\u0e21\u0e48\u0e1e\u0e1a\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34\u0e01\u0e32\u0e23\u0e27\u0e31\u0e14\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e42\u0e25\u0e2b\u0e34\u0e15\u0e43\u0e19\u0e10\u0e32\u0e19\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25 JHCIS'}
                    </td>
                  </tr>
                ) : allHistory.map((r, idx) => (
                  <tr key={`${r.date}-${r.visitno || idx}`} style={{ borderTop: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '8px', textAlign: 'center', color: '#64748b' }}>{allHistory.length - idx}</td>
                    <td style={{ padding: '8px' }}>
                      <div style={{ fontWeight: 'bold', color: '#1e293b' }}>{fmtThaiDate(r.date)}</div>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>{r.source}</div>
                    </td>
                    <td style={{ padding: '8px', textAlign: 'center', fontWeight: 'bold', fontSize: '14px', color: r.color }}>
                      {r.sys}/{r.dia}
                    </td>
                    <td style={{ padding: '8px', textAlign: 'center', color: '#475569' }}>
                      {r.pulse ? `${r.pulse}` : '-'}
                    </td>
                    <td style={{ padding: '8px', textAlign: 'center' }}>
                      {r.trend === 'first' ? (
                        <span style={{ color: '#94a3b8', fontSize: '12px' }}>{'\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e04\u0e23\u0e31\u0e49\u0e07\u0e41\u0e23\u0e01'}</span>
                      ) : (
                        <span style={{
                          fontWeight: 'bold',
                          fontSize: '12px',
                          color: r.trend === 'up' ? '#dc2626' : r.trend === 'down' ? '#16a34a' : '#64748b'
                        }}>
                          {r.trend === 'up' ? '\u25b2' : r.trend === 'down' ? '\u25bc' : '\u25cf'} {formatDelta(r.deltaSys)} / {formatDelta(r.deltaDia)}
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '8px', textAlign: 'center' }}>
                      <span style={{ background: r.bg, color: r.color, padding: '2px 9px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                        {r.label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={panelRef} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '16px', marginBottom: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
        <h3 style={{ margin: 0, fontSize: '16px', color: '#0f172a' }}>
          <i className="fa-solid fa-magnifying-glass-chart" style={{ color: '#dc2626', marginRight: '8px' }}></i>
          {'\u0e04\u0e49\u0e19\u0e2b\u0e32\u0e1c\u0e39\u0e49\u0e1b\u0e48\u0e27\u0e22\u0e41\u0e25\u0e30\u0e15\u0e34\u0e14\u0e15\u0e32\u0e21\u0e01\u0e23\u0e32\u0e1f\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e42\u0e25\u0e2b\u0e34\u0e15'}
        </h3>
        <span style={{ fontSize: '12px', color: '#64748b' }}>
          Line Chart 10 {'\u0e04\u0e23\u0e31\u0e49\u0e07\u0e25\u0e48\u0e32\u0e2a\u0e38\u0e14'}
        </span>
      </div>

      <div style={{ display: 'flex', gap: '8px' }}>
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') runSearch(query); }}
          placeholder={'\u0e1e\u0e34\u0e21\u0e1e\u0e4c\u0e0a\u0e37\u0e48\u0e2d, \u0e19\u0e32\u0e21\u0e2a\u0e01\u0e38\u0e25 \u0e2b\u0e23\u0e37\u0e2d\u0e40\u0e25\u0e02\u0e1a\u0e31\u0e15\u0e23\u0e1b\u0e23\u0e30\u0e0a\u0e32\u0e0a\u0e19 13 \u0e2b\u0e25\u0e31\u0e01...'}
          style={{ flex: 1, padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '14px', background: '#ffffff' }}
        />
        <button
          type="button"
          disabled={searching}
          onClick={() => runSearch(query)}
          style={{ padding: '10px 16px', borderRadius: '10px', border: 'none', background: '#dc2626', color: '#ffffff', fontWeight: 'bold', cursor: 'pointer', whiteSpace: 'nowrap' }}
        >
          {searching ? '\u0e01\u0e33\u0e25\u0e31\u0e07\u0e04\u0e49\u0e19\u0e2b\u0e32...' : '\u0e04\u0e49\u0e19\u0e2b\u0e32'}
        </button>
      </div>

      <div style={{ marginTop: '7px', fontSize: '12px', color: '#64748b' }}>
        {'\ud83d\udca1 \u0e04\u0e25\u0e34\u0e01\u0e17\u0e35\u0e48\u0e23\u0e32\u0e22\u0e0a\u0e37\u0e48\u0e2d\u0e1c\u0e39\u0e49\u0e1b\u0e48\u0e27\u0e22\u0e43\u0e19\u0e15\u0e32\u0e23\u0e32\u0e07\u0e40\u0e1d\u0e49\u0e32\u0e23\u0e30\u0e27\u0e31\u0e07\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19\u0e14\u0e49\u0e32\u0e19\u0e25\u0e48\u0e32\u0e07\u0e40\u0e1e\u0e37\u0e48\u0e2d\u0e14\u0e39\u0e01\u0e23\u0e32\u0e1f\u0e44\u0e14\u0e49\u0e17\u0e31\u0e19\u0e17\u0e35'}
      </div>

      {errorMsg && (
        <div style={{ marginTop: '8px', color: '#b91c1c', fontSize: '13px' }}>{errorMsg}</div>
      )}

      {loadingHist && (
        <div style={{ marginTop: '12px', textAlign: 'center', color: '#0284c7', fontWeight: 'bold', fontSize: '14px' }}>
          {'\u0e01\u0e33\u0e25\u0e31\u0e07\u0e42\u0e2b\u0e25\u0e14\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19...'}
        </div>
      )}

      {!loadingHist && results.length > 0 && (
        <div style={{ marginTop: '12px', border: '1px solid #e2e8f0', borderRadius: '10px', background: '#ffffff', maxHeight: '280px', overflowY: 'auto' }}>
          {results.map(p => (
            <div
              key={`${p.pcucodeperson}-${p.pid}`}
              onClick={() => openPatientHistory(p.cid || String(p.pid))}
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', padding: '10px 12px', borderBottom: '1px solid #f1f5f9', cursor: 'pointer', flexWrap: 'wrap' }}
            >
              <div>
                <div style={{ fontWeight: 'bold', color: '#0f172a', fontSize: '14.5px' }}>{p.fullname}</div>
                <div style={{ fontSize: '12px', color: '#64748b' }}>
                  CID: {p.cid || '-'} {p.age !== null ? `\u2022 ${p.age} \u0e1b\u0e35` : ''} {'\u2022'} {p.bpCount} {'\u0e04\u0e23\u0e31\u0e49\u0e07'}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {p.latestSys && p.latestDia ? (
                  <span style={{ padding: '3px 10px', borderRadius: '999px', fontSize: '12.5px', fontWeight: 'bold', background: '#f8fafc', border: `1.5px solid ${p.latestColor || '#94a3b8'}`, color: p.latestColor || '#334155' }}>
                    {p.latestSys}/{p.latestDia} ({fmtThaiDate(p.latestDate, true)})
                  </span>
                ) : (
                  <span style={{ fontSize: '12px', color: '#94a3b8' }}>{'\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34\u0e04\u0e27\u0e32\u0e21\u0e14\u0e31\u0e19'}</span>
                )}
                <span style={{ padding: '5px 10px', borderRadius: '8px', background: '#0284c7', color: '#ffffff', fontSize: '12px', fontWeight: 'bold' }}>
                  {'\u0e14\u0e39\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34 & \u0e01\u0e23\u0e32\u0e1f'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loadingHist && searchedOnce && !searching && results.length === 0 && (
        <div style={{ marginTop: '10px', textAlign: 'center', color: '#94a3b8', fontSize: '13.5px' }}>
          {'\u0e44\u0e21\u0e48\u0e1e\u0e1a\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e1c\u0e39\u0e49\u0e1b\u0e48\u0e27\u0e22\u0e17\u0e35\u0e48\u0e04\u0e49\u0e19\u0e2b\u0e32'}
        </div>
      )}
    </div>
  );
};