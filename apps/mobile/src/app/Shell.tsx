import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useSync } from '../sync/SyncProvider';
import { useContent } from './ContentProvider';
import { Icono } from './Iconos';

function useConnection() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  return online;
}

const NAV = [['/', 'inicio', 'Inicio'], ['/atlas', 'atlas', 'Atlas 3D'], ['/simulacro', 'simulacro', 'Simulacro'], ['/panel', 'panel', 'Panel'], ['/ajustes', 'ajustes', 'Ajustes']] as const;

export function Shell() {
  const content = useContent();
  const online = useConnection();
  const { configured, status } = useSync();
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <>
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault();
        document.getElementById('main-content')?.focus();
      }}>Saltar al contenido</a>
      <header className={`app-header ${pathname === '/' ? 'sobre-portada' : ''}`}><Link className="brand" to="/" aria-label="MIR visual, inicio"><img className="brand-mark" src="/marca.svg" alt="" /><span>MIR <b>visual</b></span></Link>
        <span className="header-tools">{/* Todo funciona sin red: la conexión solo importa si hay algo que sincronizar. */}
          {configured && <span className="connection"><span className={online ? 'online-dot' : 'offline-dot'} />{online ? status : 'Sin conexión'}</span>}
          <Link className="icon-link" to="/buscar" aria-label="Buscar preguntas"><Icono de="buscar" /></Link></span></header>
      <main id="main-content" tabIndex={-1}>
        {content.source === 'demo' && <aside className="demo-banner"><strong>Cuaderno de demostración</strong><span>Casos ficticios para probar la app. No son preguntas ni respuestas oficiales del MIR.</span></aside>}
        <Outlet />
        <footer className="app-footer">Pregunta a pregunta, hasta el MIR.</footer>
      </main>
      <nav className="bottom-nav" aria-label="Navegación principal">
        {NAV.map(([path, icon, label]) => <NavLink key={path} to={path} end={path === '/'}><Icono de={icon} /><span>{label}</span></NavLink>)}
      </nav>
    </>
  );
}
