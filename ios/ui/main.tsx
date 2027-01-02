import '../texts/use';
import './enter';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@common/styles.css';
import './phone.css';
import './touch.css';
import { startCoreSync } from '@common/store';
import { startUiSync } from '../../src/renderer/ui/store';
import { PhoneApp } from './PhoneApp';

startCoreSync();
startUiSync();

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <PhoneApp />
  </StrictMode>,
);
