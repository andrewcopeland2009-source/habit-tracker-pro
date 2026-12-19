import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { seedIfEmpty } from './db/defaults';
import './index.css';
import { DataProvider } from './state/data';
import { UIProvider } from './state/ui';

registerSW({ immediate: true });

function Boot() {
  return <div className="flex min-h-[100dvh] items-center justify-center text-[13px] tracking-[0.3em] text-faint">ASCEND</div>;
}

function Fatal({ error }: { error: string }) {
  return (
    <div className="mx-auto max-w-md p-6 pt-24 text-center">
      <h1 className="text-[20px] font-semibold">ASCEND can’t open its database</h1>
      <p className="mt-3 text-[14px] leading-relaxed text-muted">
        This browser blocked local storage (private browsing can do this) or the storage is full. Your data has not been changed.
      </p>
      <p className="mt-4 text-[12px] text-faint">{error}</p>
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root')!);
seedIfEmpty()
  .then(() => {
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => undefined);
    root.render(
      <React.StrictMode>
        <UIProvider>
          <DataProvider fallback={<Boot />}>
            <App />
          </DataProvider>
        </UIProvider>
      </React.StrictMode>,
    );
  })
  .catch((e) => root.render(<Fatal error={String(e?.message ?? e)} />));
