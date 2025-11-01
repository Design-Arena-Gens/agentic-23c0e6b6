import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Zone ? Focus Sound',
  description: 'Seamless ambient audio that follows your focus',
  themeColor: '#0c1220'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
