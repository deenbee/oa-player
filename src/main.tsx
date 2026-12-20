import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

import EqualizerWindow from './components/EqualizerWindow'
import NaturalDynamicsWindow from './components/NaturalDynamicsWindow'
import HighsExciterWindow from './components/HighsExciterWindow'
import HotkeysWindow from './components/HotkeysWindow'
import AudiusWindow from './components/AudiusWindow'
import LimiterWindow from './components/LimiterWindow'
import AdvancedBassWindow from './components/AdvancedBassWindow'
import AdvancedStereoWindow from './components/AdvancedStereoWindow'
import FolderSelectorWindow from './components/FolderSelectorWindow'
import AgcWindow from './components/AgcWindow'
import ReverbWindow from './components/ReverbWindow'
import DigitalToReelWindow from './components/DigitalToReelWindow'
import OaNatureWindow from './components/OaNatureWindow'
import ClockWindow from './components/ClockWindow'
import DspWindows from './components/DspWindows'
import ExternalPlaylistWindow from './components/ExternalPlaylistWindow'
import VisualizerWindow from './components/VisualizerWindow'

const urlParams = new URLSearchParams(window.location.search);const isVisualizer = urlParams.get('window') === 'visualizer' || window.location.hash === '#visualizer';
const isEq = urlParams.get('window') === 'equalizer' || window.location.hash === '#equalizer';
const isNaturalDynamics = urlParams.get('window') === 'natural-dynamics' || window.location.hash === '#natural-dynamics';
const isHighsExciter = urlParams.get('window') === 'highs-exciter' || window.location.hash === '#highs-exciter';
const isHotkeys = urlParams.get('window') === 'hotkeys' || window.location.hash === '#hotkeys';
const isAudius = urlParams.get('window') === 'audius' || window.location.hash === '#audius';
const isLimiter = urlParams.get('window') === 'limiter' || window.location.hash === '#limiter';
const isAdvancedBass = urlParams.get('window') === 'advanced-bass' || window.location.hash === '#advanced-bass';
const isAdvancedStereo = urlParams.get('window') === 'advanced-stereo' || window.location.hash === '#advanced-stereo';
const isFolderSelector = urlParams.get('window') === 'folder-selector' || window.location.hash === '#folder-selector';
const isAgc = urlParams.get('window') === 'agc' || window.location.hash === '#agc';
const isReverb = urlParams.get('window') === 'reverb' || window.location.hash === '#reverb';
const isDigitalToReel = urlParams.get('window') === 'digital-to-reel' || window.location.hash === '#digital-to-reel';
const isOaNature = urlParams.get('window') === 'oa-nature' || window.location.hash === '#oa-nature';
const isClock = urlParams.get('window') === 'clock' || window.location.hash === '#clock';
const isDsp = urlParams.get('window') === 'dsp' || window.location.hash === '#dsp';
const isExternalPlaylist = urlParams.get('window') === 'external-playlist' || window.location.hash === '#external-playlist';

// Quitar el splash de carga una vez que React toma el control
document.getElementById('boot')?.remove();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isVisualizer ? <VisualizerWindow /> : isClock ? <ClockWindow /> : isDsp ? <DspWindows /> : isExternalPlaylist ? <ExternalPlaylistWindow /> : isOaNature ? <OaNatureWindow /> : isDigitalToReel ? <DigitalToReelWindow /> : isReverb ? <ReverbWindow /> : isAgc ? <AgcWindow /> : isEq ? <EqualizerWindow /> : isNaturalDynamics ? <NaturalDynamicsWindow /> : isHighsExciter ? <HighsExciterWindow /> : isHotkeys ? <HotkeysWindow /> : isAudius ? <AudiusWindow /> : isLimiter ? <LimiterWindow /> : isAdvancedBass ? <AdvancedBassWindow /> : isAdvancedStereo ? <AdvancedStereoWindow /> : isFolderSelector ? <FolderSelectorWindow /> : <App />}
  </React.StrictMode>,
)

// Use contextBridge with explicit types for TS
window.ipcRenderer.on('main-process-message', (_event: any, message: any) => {
  console.log(message)
})
