import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import { keepFresh } from './net/freshness';
import { initPhysics } from './physics/world';
import { blockBrowserGestures } from './ui/blockGestures';

blockBrowserGestures();
keepFresh();
await initPhysics();
createRoot(document.getElementById('root')!).render(<App />);
