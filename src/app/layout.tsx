import type { Metadata } from 'next';
import './globals.css';
import './premium.css';

export const metadata: Metadata = { title: 'Fazenda Varela IA', description: 'Gestão da fazenda em um só lugar', applicationName: 'Fazenda Varela IA', appleWebApp: { capable: true, title: 'Fazenda IA', statusBarStyle: 'black-translucent' } };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:"try{var t=localStorage.getItem(\'fv-theme\');if(t===\'light\'||t===\'dark\')document.documentElement.dataset.theme=t}catch(e){}"}}/></head><body>{children}</body></html>;
}
