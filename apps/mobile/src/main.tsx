import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { arrancar } from './native/arranque';
import './styles.css';

void arrancar();

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
