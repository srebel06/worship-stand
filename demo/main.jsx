import { createRoot } from 'react-dom/client';
import { demoMe, demoSettings, resetDemo } from './mockApi.js';
import StandApp from '../components/StandApp.jsx';

function signOut() { resetDemo(); }
createRoot(document.getElementById('root')).render(<StandApp me={demoMe} settings={demoSettings()} signOut={signOut} />);
