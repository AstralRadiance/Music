import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import { App } from './App';
import {
  applySanctuaryThemeToDom,
  loadSavedSanctuaryTheme,
  loadSavedStarfieldReactivity,
  liveAudioEnergyBus,
} from './utils/sanctuaryTheme';
import { registerOfflineServiceWorker } from './utils/offlineVault';

applySanctuaryThemeToDom(loadSavedSanctuaryTheme());
liveAudioEnergyBus.reactiveEnabled = loadSavedStarfieldReactivity();
registerOfflineServiceWorker();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
