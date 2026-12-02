'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useApi } from '../../lib/client';
import { Badge, ErrorBox, Loading } from '../../components/ui';

type Doctor = {
  doctorId: string; name: string; specialization: string; experienceYears?: number; consultationFee: number;
  telemedicineEnabled: boolean; isOnline: boolean; qualifications?: string[];
};

export default function DoctorSearch() {
  const [q, setQ] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [video, setVideo] = useState(false);
  const [applied, setApplied] = useState('');

  const { data, error, loading } = useApi<{ doctors: Doctor[] }>(`/api/doctors${applied}`);

  function search(e: FormEvent) {
    e.preventDefault();
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (specialty.trim()) p.set('specialty', specialty.trim());
    if (video) p.set('telemedicine', 'true');
    setApplied(p.toString() ? `?${p}` : '');
  }

  return (
    <div className="stack">
      <h1>Find a doctor</h1>
      <form onSubmit={search} className="card grid two" role="search">
        <div className="field"><label htmlFor="q">Doctor name</label><input id="q" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="field"><label htmlFor="sp">Specialty</label><input id="sp" placeholder="e.g. Cardiology" value={specialty} onChange={(e) => setSpecialty(e.target.value)} /></div>
        <label className="check"><input type="checkbox" checked={video} onChange={(e) => setVideo(e.target.checked)} />Offers video consultation</label>
        <div><button>Search</button></div>
      </form>

      {loading && <Loading />}
      <ErrorBox error={error} />
      {data && data.doctors.length === 0 && <div className="alert">No doctors found. Try changing your filters.</div>}
      <div className="grid two">
        {data?.doctors.map((d) => (
          <article key={d.doctorId} className="card stack">
            <h2 style={{ margin: 0 }}>{d.name}</h2>
            <p style={{ margin: 0 }}>{d.specialization}{d.experienceYears ? ` · ${d.experienceYears} years` : ''}</p>
            <div>
              {d.telemedicineEnabled && <Badge>Video</Badge>}
              {d.isOnline && <Badge solid>Online now</Badge>}
            </div>
            <p style={{ margin: 0 }}>Fee: <strong>BDT {d.consultationFee}</strong></p>
            <Link className="btn" href={`/doctors/${d.doctorId}`}>View profile and book</Link>
          </article>
        ))}
      </div>
    </div>
  );
}
