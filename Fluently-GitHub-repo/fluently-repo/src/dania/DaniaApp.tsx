// Dania AI (live voice partner + IELTS speaking exam), embedded in the planner shell.
import { useState } from 'react';
import { AppMode } from './types';
import { Header } from './components/Header';
import { LiveVoiceSession } from './components/LiveVoiceSession';
import { IELTSSimulation } from './components/IELTSSimulation';

export default function DaniaApp() {
  const [currentMode, setCurrentMode] = useState<AppMode>('live_voice');
  const [selectedVoice, setSelectedVoice] = useState<string>('Kore');
  const [activeTopicContext] = useState<string | undefined>(undefined);

  return (
    <div className="w-full max-w-full overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-slate-100 font-sans flex flex-col min-h-[calc(100vh-9rem)] selection:bg-teal-500 selection:text-white">
      <Header
        currentMode={currentMode}
        onSelectMode={setCurrentMode}
        selectedVoice={selectedVoice}
        onSelectVoice={setSelectedVoice}
        isLiveActive={currentMode === 'live_voice'}
      />

      <main className="flex-1 pb-8">
        {currentMode === 'live_voice' && <LiveVoiceSession topicContext={activeTopicContext} />}

        {currentMode === 'ielts_simulation' && <IELTSSimulation />}
      </main>
    </div>
  );
}
