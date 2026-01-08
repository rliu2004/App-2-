import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'RT Pattern Trainer',
  description: 'Train your pattern recognition skills to predict Rotten Tomatoes scores',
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


