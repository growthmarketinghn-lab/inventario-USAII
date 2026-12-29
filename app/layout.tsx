import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'USA II | Inventario',description:'Sistema administrativo de inventario de USA II',robots:{index:false,follow:false}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="es"><body>{children}</body></html>}
