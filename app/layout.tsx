import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Rotten Tomatoes Tomatometer Predictor',
  description: 'Data-driven Rotten Tomatoes tomatometer band prediction for upcoming movies',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}


