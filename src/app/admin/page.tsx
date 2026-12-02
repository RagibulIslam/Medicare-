'use client';
import { useState } from 'react';
import { api, useApi } from '../../lib/client';
import { Badge, ErrorBox, Loading } from '../../components/ui';

export default function Admin() {
  const { data, error, loading, reload } = useApi<{ doctors: any[] }>('/api/admin/doctors');
  const [err, setErr] = useState<unknown>();

  async function decide(userId: string, status: 'verified' | 'rejected') {
    setErr(undefined);
    const reason = status === 'rejected' ? window.prompt('Reason for rejection (optional)') ?? undefined : undefined;
    try { await api(`/api/admin/doctors/${userId}/verify`, { body: { status, reason } }); reload(); } catch (e) { setErr(e); }
  }

  return (
    <div className="stack">
      <h1>Admin: doctor licenses</h1>
      <p className="muted">Check each license against the issuing body's register before verifying. Only verified doctors appear to patients.</p>
      {loading && <Loading />}
      <ErrorBox error={error} /><ErrorBox error={err} />
      {data && (
        <div className="tablewrap"><table>
          <thead><tr><th>Doctor</th><th>Specialty</th><th>License</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{data.doctors.map((d) => (
            <tr key={d.userId}>
              <td>{d.name}<div className="small muted">{d.email}</div></td><td>{d.specialization}</td>
              <td>{d.licenseNumber}{d.issuingBody ? ` (${d.issuingBody})` : ''}</td>
              <td><Badge solid={d.status === 'verified'}>{d.status}</Badge></td>
              <td><div className="row">
                {d.status !== 'verified' && <button onClick={() => decide(d.userId, 'verified')}>Verify</button>}
                {d.status !== 'rejected' && <button className="danger" onClick={() => decide(d.userId, 'rejected')}>Reject</button>}
              </div></td>
            </tr>))}</tbody></table></div>
      )}
    </div>
  );
}
