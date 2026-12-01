import { createRoot } from 'react-dom/client';
import './index.css';
import { BnAudioDemo } from './BnAudioDemo';

const script = document.createElement('script');
script.type = 'module';
script.crossOrigin = 'anonymous';
script.src = '/assets/index-Bp42OsQP-v26.js';
document.head.appendChild(script);

const demoHostId = 'bn-demo-root';
let demoHost = document.getElementById(demoHostId);
if (!demoHost) {
  demoHost = document.createElement('div');
  demoHost.id = demoHostId;
  document.body.appendChild(demoHost);
}

createRoot(demoHost).render(<BnAudioDemo />);
