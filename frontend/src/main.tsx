import '@fontsource-variable/inter';
import '@fontsource-variable/bricolage-grotesque';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { ApiProvider } from './api/ApiProvider';
import { createAppServices } from './appServices';
import { AuthProvider } from './auth/AuthProvider';

const rootElement = document.getElementById('root');
if (rootElement === null) {
  throw new Error('Root element #root not found in index.html');
}

const { api, storage, unauthorized } = createAppServices();

createRoot(rootElement).render(
  <StrictMode>
    <BrowserRouter>
      <ApiProvider api={api}>
        <AuthProvider storage={storage} unauthorized={unauthorized}>
          <App />
        </AuthProvider>
      </ApiProvider>
    </BrowserRouter>
  </StrictMode>,
);
