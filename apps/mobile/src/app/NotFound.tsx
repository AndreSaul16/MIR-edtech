import { Link } from 'react-router-dom';

export function NotFound() {
  return <><h1>No encontramos esta página</h1><p>Vuelve a tu práctica para continuar.</p><Link className="button primary" to="/">Ir al inicio</Link></>;
}
