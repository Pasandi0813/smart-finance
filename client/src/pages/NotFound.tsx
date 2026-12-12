import { Link } from 'react-router';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <p className="font-display text-7xl font-semibold text-forest-900/30">404</p>
      <h1 className="mt-4 text-2xl font-semibold">This page doesn't exist</h1>
      <p className="mt-2 text-muted">The link may be broken or the page may have moved.</p>
      <Link to="/" className="btn-primary mt-6">Go to the home page</Link>
    </div>
  );
}
