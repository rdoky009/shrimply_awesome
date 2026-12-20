import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { SpriteSheetPreview } from './components/SpriteSheetPreview.js';

const showSpriteSheet = new URLSearchParams(window.location.search).has('sprites');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {showSpriteSheet ? <SpriteSheetPreview /> : <App />}
  </StrictMode>,
);
