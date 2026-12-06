import { APP_NAME } from '@shrimply/shared';

export function App() {
  return (
    <main style={{ fontFamily: 'monospace', padding: '2rem', background: '#1e1b18', color: '#f5efe6', minHeight: '100vh' }}>
      <h1>{APP_NAME}</h1>
      <p>Cozy pixel-art shrimp terrarium — workspace scaffolded.</p>
    </main>
  );
}
