import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';

interface NcdsAdminPanelProps {
  apiBaseUrl: string;
  apiKey: string;
}

export const NcdsAdminPanel: React.FC<NcdsAdminPanelProps> = ({ apiBaseUrl, apiKey }) => {
  const [cfg, setCfg] = useState({
    ncds_enabled: false,
    ncds_campaign_id: '',
    ncds_tambon_label: '',
    ncds_lat: '',
    ncds_lng: '',
    ncds_device_id: 'mhs-kiosk-01',
  });

  const [tambonQuery, setTambonQuery] = useState('');
  const [tambonResults, setTambonResults] = useState<any[]>([]);
  const [summary, setSummary] = useState({ success: 0, pending: 0, failed: 0 });
  const [logs, setLogs] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);

  const headers = { 'x-api-key': apiKey };

  const loadAll = async () => {
    try {
      const [cRes, sRes] = await Promise.all([
        axios.get(`${apiBaseUrl}/jhcis-api/ncds/config`, { headers }),
        axios.get(`${apiBaseUrl}/jhcis-api/ncds/status`, { headers }),
      ]);
      if (cRes.data?.success) setCfg(cRes.data.config);
      if (sRes.data?.success) {
        setSummary(sRes.data.summary);
        setLogs(sRes.data.logs || []);
      }
    } catch (e) {
      console.error('Load NCDs status error:', e);
    }
  };

  useEffect(() => {
    loadAll();
    const timer = setInterval(loadAll, 15000);
    return () => clearInterval(timer);
  }, []);

  const handleSearchTambon = async (q: string) => {
    setTambonQuery(q);
    if (q.trim().length < 2) {
      setTambonResults([]);
      return;
    }
    try {
      const res = await axios.get(`${apiBaseUrl}/jhcis-api/ncds/tambons?q=${encodeURIComponent(q.trim())}`, { headers });
      if (res.data?.success) setTambonResults(res.data.data || []);
    } catch {}
  };

  const handleSelectTambon = (t: any) => {
    setCfg(prev => ({
      ...prev,
      ncds_campaign_id: t.ta_id,
      ncds_tambon_label: `${t.tambon_t} ${t.amphoe_t} ${t.changwat_t}`.trim(),
      ncds_lat: t.lat,
      ncds_lng: t.lng,
      ncds_device_id: prev.ncds_device_id || `mhs-kiosk-${t.ta_id}-01`,
    }));
    setTambonQuery('');
    setTambonResults([]);
  };

  const handleSaveConfig = async () => {
    setBusy(true);
    try {
      const res = await axios.put(`${apiBaseUrl}/jhcis-api/ncds/config`, cfg, { headers });
      if (res.data?.success) {
        Swal.fire({ title: 'บันทึกสำเร็จ', text: 'อัปเดตการตั้งค่า NCDs Dashboard เรียบร้อย', icon: 'success', timer: 1500, showConfirmButton: false });
      }
    } catch (err: any) {
      Swal.fire('บันทึกไม่สำเร็จ', err.response?.data?.message || err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleTestConnection = async () => {
    setBusy(true);
    try {
      const res = await axios.post(`${apiBaseUrl}/jhcis-api/ncds/test-connection`, {}, { headers });
      Swal.fire('เชื่อมต่อสำเร็จ', res.data.message, 'success');
    } catch (err: any) {
      Swal.fire('เชื่อมต่อไม่สำเร็จ', err.response?.data?.message || err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRetry = async (id?: number) => {
    setBusy(true);
    try {
      const url = id ? `${apiBaseUrl}/jhcis-api/ncds/retry/${id}` : `${apiBaseUrl}/jhcis-api/ncds/retry`;
      const res = await axios.post(url, {}, { headers });
      await loadAll();
      if (id) {
        Swal.fire(res.data.success ? 'ส่งข้อมูลสำเร็จ' : 'ยังส่งไม่ผ่าน', '', res.data.success ? 'success' : 'warning');
      } else {
        Swal.fire('ส่งซ้ำเสร็จสิ้น', `สำเร็จ ${res.data.succeeded}/${res.data.attempted} รายการ`, 'info');
      }
    } catch (err: any) {
      Swal.fire('เกิดข้อผิดพลาด', err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #e0f2fe', paddingBottom: '10px', flexWrap: 'wrap', gap: '10px' }}>
        <h2 style={{ margin: 0, color: '#0284c7', fontSize: '20px' }}>
          <i className="fa-solid fa-cloud-arrow-up"></i> เชื่อมต่อ NCDs Prevention Center Dashboard
        </h2>
        <button
          type="button"
          disabled={busy}
          onClick={handleTestConnection}
          style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #0284c7', background: '#f0f9ff', color: '#0284c7', fontWeight: 'bold', cursor: 'pointer' }}
        >
          ทดสอบ Token API
        </button>
      </div>

      <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 'bold', fontSize: '16px', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={cfg.ncds_enabled}
            onChange={e => setCfg(prev => ({ ...prev, ncds_enabled: e.target.checked }))}
            style={{ width: '20px', height: '20px' }}
          />
          เปิดใช้งานการส่งข้อมูลอัตโนมัติขึ้น NCDs Dashboard (Non-blocking)
        </label>

        <div style={{ position: 'relative' }}>
          <label style={{ fontSize: '13px', fontWeight: 'bold', color: '#475569', display: 'block', marginBottom: '4px' }}>
            ค้นหาตำบล / อำเภอ / จังหวัด หรือรหัส 6 หลัก (TA_ID)
          </label>
          <input
            type="text"
            value={tambonQuery}
            onChange={e => handleSearchTambon(e.target.value)}
            placeholder="พิมพ์เช่น ทับพริก, อรัญประเทศ หรือ 270607..."
            style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
          />
          {tambonResults.length > 0 && (
            <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'white', border: '1px solid #cbd5e1', borderRadius: '8px', maxHeight: '210px', overflowY: 'auto', zIndex: 50, boxShadow: '0 8px 20px rgba(0,0,0,0.12)' }}>
              {tambonResults.map(t => (
                <div
                  key={t.ta_id}
                  onClick={() => handleSelectTambon(t)}
                  style={{ padding: '9px 12px', borderBottom: '1px solid #f1f5f9', cursor: 'pointer', fontSize: '14px' }}
                >
                  <strong style={{ color: '#0284c7', marginRight: '8px' }}>{t.ta_id}</strong>
                  <span>{t.tambon_t} {t.amphoe_t} {t.changwat_t}</span>
                  <span style={{ float: 'right', fontSize: '12px', color: '#64748b' }}>({t.lat}, {t.lng})</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {cfg.ncds_tambon_label && (
          <div style={{ fontSize: '13.5px', color: '#0369a1', background: '#e0f2fe', padding: '8px 12px', borderRadius: '8px' }}>
            พื้นที่ที่เลือก: <strong>{cfg.ncds_tambon_label}</strong> (BASE_TAMBOL = <strong>{cfg.ncds_campaign_id}</strong>)
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>รหัสตำบล 6 หลัก (campaignid)</label>
            <input
              type="text"
              maxLength={6}
              value={cfg.ncds_campaign_id}
              onChange={e => setCfg(prev => ({ ...prev, ncds_campaign_id: e.target.value.replace(/\D/g, '') }))}
              style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
            />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>Latitude</label>
            <input
              type="text"
              value={cfg.ncds_lat}
              onChange={e => setCfg(prev => ({ ...prev, ncds_lat: e.target.value }))}
              style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
            />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>Longitude</label>
            <input
              type="text"
              value={cfg.ncds_lng}
              onChange={e => setCfg(prev => ({ ...prev, ncds_lng: e.target.value }))}
              style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
            />
          </div>
        </div>

        <div>
          <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>รหัสประจำเครื่อง Kiosk (macaddress)</label>
          <input
            type="text"
            value={cfg.ncds_device_id}
            onChange={e => setCfg(prev => ({ ...prev, ncds_device_id: e.target.value }))}
            placeholder="เช่น mhs-kiosk-270607-01"
            style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
          />
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleSaveConfig}
          style={{ padding: '11px', borderRadius: '10px', border: 'none', background: '#10b981', color: 'white', fontWeight: 'bold', fontSize: '15px', cursor: 'pointer' }}
        >
          💾 บันทึกการตั้งค่า NCDs Dashboard
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
        <div style={{ background: '#dcfce7', padding: '14px', borderRadius: '10px', textAlign: 'center' }}>
          <div style={{ fontSize: '12px', color: '#15803d', fontWeight: 'bold' }}>ส่งสำเร็จวันนี้</div>
          <div style={{ fontSize: '26px', color: '#166534', fontWeight: 'bold' }}>{summary.success}</div>
        </div>
        <div style={{ background: '#fef9c3', padding: '14px', borderRadius: '10px', textAlign: 'center' }}>
          <div style={{ fontSize: '12px', color: '#a16207', fontWeight: 'bold' }}>รอส่ง</div>
          <div style={{ fontSize: '26px', color: '#854d0e', fontWeight: 'bold' }}>{summary.pending}</div>
        </div>
        <div style={{ background: '#fee2e2', padding: '14px', borderRadius: '10px', textAlign: 'center' }}>
          <div style={{ fontSize: '12px', color: '#b91c1c', fontWeight: 'bold' }}>ส่งไม่ผ่าน</div>
          <div style={{ fontSize: '26px', color: '#991b1b', fontWeight: 'bold' }}>{summary.failed}</div>
        </div>
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
          <strong style={{ color: '#334155' }}>ประวัติการส่งล่าสุด (50 รายการ)</strong>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" onClick={loadAll} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: 'white', cursor: 'pointer', fontSize: '13px' }}>
              รีเฟรช
            </button>
            {(summary.pending > 0 || summary.failed > 0) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleRetry()}
                style={{ padding: '6px 14px', borderRadius: '8px', border: 'none', background: '#f59e0b', color: 'white', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' }}
              >
                🔄 ส่งซ้ำรายการค้างทั้งหมด
              </button>
            )}
          </div>
        </div>

        <div style={{ maxHeight: '300px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '10px', background: 'white' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead style={{ background: '#f8fafc', position: 'sticky', top: 0 }}>
              <tr>
                <th style={{ padding: '9px', textAlign: 'left' }}>SEQ / ผู้ป่วย</th>
                <th style={{ padding: '9px' }}>ตำบล</th>
                <th style={{ padding: '9px' }}>สถานะ</th>
                <th style={{ padding: '9px' }}>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr><td colSpan={4} style={{ padding: '20px', textAlign: 'center', color: '#94a3b8' }}>ยังไม่มีประวัติการส่งข้อมูล</td></tr>
              ) : logs.map(log => (
                <tr key={log.id} style={{ borderTop: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '8px' }}>
                    <strong>{log.patient_name || log.cid}</strong>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>SEQ {log.visitno || '-'} · {String(log.created_at || '').slice(0, 19).replace('T', ' ')}</div>
                  </td>
                  <td style={{ padding: '8px', textAlign: 'center', fontFamily: 'monospace' }}>{log.campaign_id}</td>
                  <td style={{ padding: '8px', textAlign: 'center' }}>
                    {log.status === 'success' && <span style={{ background: '#dcfce7', color: '#15803d', padding: '2px 8px', borderRadius: '12px', fontWeight: 'bold' }}>สำเร็จ ({log.http_code})</span>}
                    {log.status === 'pending' && <span style={{ background: '#fef9c3', color: '#a16207', padding: '2px 8px', borderRadius: '12px', fontWeight: 'bold' }}>รอส่ง</span>}
                    {log.status === 'failed' && <span style={{ background: '#fee2e2', color: '#b91c1c', padding: '2px 8px', borderRadius: '12px', fontWeight: 'bold' }} title={log.response_text}>ไม่ผ่าน ({log.retry_count}x)</span>}
                  </td>
                  <td style={{ padding: '8px', textAlign: 'center' }}>
                    {log.status !== 'success' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRetry(log.id)}
                        style={{ padding: '4px 10px', borderRadius: '6px', border: 'none', background: '#0284c7', color: 'white', cursor: 'pointer', fontSize: '12px' }}
                      >
                        ส่งซ้ำ
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};