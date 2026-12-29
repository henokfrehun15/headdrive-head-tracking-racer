import React from 'react';
import { createRoot } from 'react-dom/client';
import { HeadDriveApp } from './headdrive/HeadDriveApp';
import { headdriveInput } from './headdrive/bridge';
import './headdrive/headdrive.css';
import './headdrive/camera-preview.css';

const root = document.getElementById('headdrive-root');
if (!root) throw new Error('HeadDrive root element is missing.');
createRoot(root).render(<React.StrictMode><HeadDriveApp /></React.StrictMode>);
(window as Window & { __headdrive?: typeof headdriveInput }).__headdrive = headdriveInput;

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
	void navigator.serviceWorker.register('/sw.js');
}

// Keep the original Three.js racer and physics; React provides camera, controls and setup UI.
void import('./main.js');
