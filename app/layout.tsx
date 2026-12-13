import type { ReactNode } from 'react';

export const metadata = {
  title: 'Flight Club',
  description: 'Arcade gliding simulator',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body style={{ margin: 0, background: '#000', color: '#fff', fontFamily: 'monospace' }}>
        {children}
      </body>
    </html>
  );
}
