import Link from 'next/link';
export default function Unauthorized() {
  return (<div className="stack"><h1>No access</h1><p>You do not have permission to open that page.</p><Link href="/" className="btn">Go home</Link></div>);
}
