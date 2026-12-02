import Link from 'next/link';

export default function Home() {
  return (
    <div className="container stack" style={{ gap: 0 }}>

      {/* ── HERO ── */}
      <div className="home-hero">
        <p className="section-label">MediCare+</p>
        <h1>See a doctor without <em>the queue</em></h1>
        <p>
          Book an appointment, or talk to a doctor by video for non-emergency problems.
          Your records and prescriptions stay in one safe place.
        </p>
        <div className="row">
          <Link href="/doctors" className="btn">Find a doctor</Link>
          <Link href="/register" className="btn secondary">Create an account</Link>
        </div>
      </div>

      {/* ── SERVICE CARDS ── */}
      <div className="home-cards">
        <div className="home-card">
          <h2>Book online</h2>
          <p>Pick a doctor, choose a free time slot, and pay online — in under 5 minutes.</p>
          <Link href="/doctors" className="btn secondary" style={{ marginTop: 'auto', alignSelf: 'flex-start' }}>Find a doctor</Link>
        </div>
        <div className="home-card">
          <h2>Video consultation</h2>
          <p>For non-emergency problems. You will answer a short safety check first, then wait in a virtual waiting room.</p>
          <Link href="/doctors?telemedicine=true" className="btn secondary" style={{ marginTop: 'auto', alignSelf: 'flex-start' }}>Video doctors</Link>
        </div>
        <div className="home-card">
          <h2>Records &amp; prescriptions</h2>
          <p>See your past visits, diagnoses, and download prescriptions any time from your account.</p>
          <Link href="/patient/records" className="btn secondary" style={{ marginTop: 'auto', alignSelf: 'flex-start' }}>My records</Link>
        </div>
        <div className="home-card emergency">
          <h2>Emergencies</h2>
          <p>
            Video consultations are <strong>not</strong> for emergencies.{' '}
            Call <a href="tel:999"><strong>999</strong></a> for chest pain, trouble breathing,
            stroke signs, or heavy bleeding.
          </p>
        </div>
      </div>

    </div>
  );
}
