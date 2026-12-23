import { Component, lazy, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { ContentProvider, useContent } from './app/ContentProvider';
import { NotFound } from './app/NotFound';
import { Shell } from './app/Shell';
import { Simulacro } from './components/Simulacro';
import { Ajustes } from './screens/Ajustes';
import { Buscar } from './screens/Buscar';
import { Escucha } from './screens/Escucha';
import { Inicio } from './screens/Inicio';
import { Panel } from './screens/Panel';
import { QuestionRoute, SolutionRoute } from './screens/Pregunta';
import { SesionRoute } from './screens/Sesion';
import { SyncProvider } from './sync/SyncProvider';

// Three.js y GSAP solo se cargan al abrir el atlas: el arranque sigue siendo inmediato.
const Atlas = lazy(() => import('./features/atlas/AtlasInicio'));
const OrganoPantalla = lazy(() => import('./features/atlas/OrganoPantalla'));
const CuerpoPantalla = lazy(() => import('./features/atlas/CuerpoPantalla'));

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('MIR visual:', error, info.componentStack); }
  render() {
    if (this.state.failed) return <main><h1>No se pudo abrir tu cuaderno</h1><p>Comprueba que el navegador permite el almacenamiento local y vuelve a intentarlo.</p><button className="primary" onClick={() => window.location.reload()}>Volver a cargar</button></main>;
    return this.props.children;
  }
}

function SimulacroRoute() { return <Simulacro content={useContent()} />; }

export default function App() {
  return <ErrorBoundary><SyncProvider><HashRouter><ContentProvider>
    <Suspense fallback={<main><p role="status">Abriendo…</p></main>}>
      <Routes>
        <Route path="/atlas/cuerpo" element={<CuerpoPantalla />} />
        <Route path="/atlas/:organo" element={<OrganoPantalla />} />
        <Route element={<Shell />}>
          <Route path="/" element={<Inicio />} />
          <Route path="/atlas" element={<Atlas />} />
          <Route path="/buscar" element={<Buscar />} />
          <Route path="/pregunta/:id" element={<QuestionRoute />} />
          <Route path="/solucion/:id/:attemptId" element={<SolutionRoute />} />
          <Route path="/sesion" element={<SesionRoute />} />
          <Route path="/simulacro" element={<SimulacroRoute />} />
          <Route path="/escucha" element={<Escucha />} />
          <Route path="/panel" element={<Panel />} />
          <Route path="/ajustes" element={<Ajustes />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  </ContentProvider></HashRouter></SyncProvider></ErrorBoundary>;
}
