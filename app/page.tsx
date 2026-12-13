'use client';

import dynamic from 'next/dynamic';

// WebGL, audio and keyboard: client only.
const GameApp = dynamic(() => import('@/components/GameApp'), {
  ssr: false,
  loading: () => <p className="fc-loading">Flight Club is loading...</p>,
});

export default function Home() {
  return <GameApp />;
}
