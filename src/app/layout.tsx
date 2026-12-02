import './globals.css';
import type { ReactNode } from 'react';
import Providers from '../components/Providers';
import Nav from '../components/Nav';

export const metadata = { title: 'MediCare+', description: 'Online hospital appointments and video consultations' };

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',   // safe-area insets for notched phones
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip">Skip to content</a>
        <div className="banner" role="note">
          Not for emergencies. In an emergency call <a href="tel:999">999</a> or go to the nearest emergency department.
        </div>
        <Providers>
          <Nav />
          <main id="main" className="container">{children}</main>
        </Providers>
      {/* impeccable-live-start */}
<script src="http://localhost:8400/live.js?token=9618c342-2389-480e-8598-39c1b7861ca1"></script>
{/* impeccable-live-end */}
</body>
    </html>
  );
}
