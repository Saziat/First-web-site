import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { AppMode } from '../types';
import { Mic, Award, ShieldCheck, GraduationCap, Volume2, Key } from 'lucide-react';

interface HeaderProps {
  currentMode: AppMode;
  onSelectMode: (mode: AppMode) => void;
  selectedVoice: string;
  onSelectVoice: (voice: string) => void;
  isLiveActive?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentMode,
  onSelectMode,
  selectedVoice,
  onSelectVoice,
  isLiveActive = false,
}) => {
  const { isAdmin } = useAuth();

  return (
    <header className="bg-slate-900 border-b border-slate-800 text-white relative z-10 w-full">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 w-full">
        <div className="flex items-center justify-between h-16 gap-2">
          {/* Brand & Persona */}
          <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
            <div className="relative shrink-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-tr from-teal-500 via-indigo-500 to-purple-500 p-0.5 shadow-lg flex items-center justify-center">
                <div className="w-full h-full bg-slate-950 rounded-full flex items-center justify-center font-bold text-teal-300 text-base sm:text-lg">
                  D
                </div>
              </div>
              <span className={`absolute bottom-0 right-0 w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full border-2 border-slate-900 ${isLiveActive ? 'bg-emerald-400 animate-ping' : 'bg-emerald-500'}`} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-1.5 sm:space-x-2">
                <h1 className="font-bold text-base sm:text-lg text-slate-100 tracking-tight shrink-0">Dania</h1>
                <span className="bg-teal-500/20 text-teal-300 text-[10px] sm:text-xs px-1.5 sm:px-2 py-0.5 rounded-full font-medium border border-teal-500/30 flex items-center gap-1 shrink-0">
                  <GraduationCap className="w-3 h-3" /> <span className="hidden xs:inline">Practice Partner</span><span className="xs:hidden">Tutor</span>
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block truncate">
                IELTS Speaking Tutor • Cyber Security & Study Abroad
              </p>
            </div>
          </div>

          {/* Goal Badge */}
          <div className="hidden lg:flex items-center space-x-3 bg-slate-800/80 px-3 py-1.5 rounded-lg border border-slate-700/60 text-xs text-slate-300 shrink-0">
            <div className="flex items-center gap-1.5 text-amber-400 font-semibold">
              <Award className="w-4 h-4" />
              <span>Target: Band 7.5+</span>
            </div>
            <span className="text-slate-600">|</span>
            <div className="flex items-center gap-1.5 text-cyan-400 font-medium">
              <ShieldCheck className="w-4 h-4" />
              <span>BSc Cyber Security (Malaysia)</span>
            </div>
          </div>

          {/* Controls: API Key & Voice Selector */}
          <div className="flex items-center space-x-1.5 sm:space-x-3 shrink-0">
            {/* API keys are managed by the admin only */}
            {isAdmin && (
              <Link
                to="/admin#keys"
                className="flex items-center space-x-1 sm:space-x-1.5 bg-slate-800/80 hover:bg-slate-700/80 px-2 sm:px-2.5 py-1.5 rounded-lg border border-slate-700 text-[11px] sm:text-xs font-medium text-amber-300 hover:text-amber-200 transition-colors"
                title="Manage API keys (admin)"
              >
                <Key className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden xs:inline">API Keys</span>
              </Link>
            )}

            {/* Voice Select */}
            <div className="flex items-center space-x-1 sm:space-x-1.5 bg-slate-800/80 px-2 sm:px-2.5 py-1.5 rounded-lg border border-slate-700 text-[11px] sm:text-xs text-slate-300">
              <Volume2 className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span className="hidden sm:inline text-slate-400">Voice:</span>
              <select
                value={selectedVoice}
                onChange={(e) => onSelectVoice(e.target.value)}
                className="bg-transparent text-slate-200 font-medium focus:outline-none cursor-pointer max-w-[70px] sm:max-w-none text-ellipsis"
              >
                <option value="Kore" className="bg-slate-900 text-white">Kore (Warm)</option>
                <option value="Zephyr" className="bg-slate-900 text-white">Zephyr (Clear)</option>
                <option value="Puck" className="bg-slate-900 text-white">Puck (Friendly)</option>
                <option value="Fenrir" className="bg-slate-900 text-white">Fenrir (Deep)</option>
                <option value="Charon" className="bg-slate-900 text-white">Charon (Calm)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Navigation Tabs - Only Live Voice Real-Time & IELTS Speaking Exam */}
        <div className="flex space-x-2 overflow-x-auto pb-2 pt-1 border-t border-slate-800/60 no-scrollbar w-full">
          <button
            onClick={() => onSelectMode('live_voice')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
              currentMode === 'live_voice'
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 shadow-sm animate-pulse'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            <Mic className="w-4 h-4 text-rose-400" />
            <span>Live Voice Real-Time</span>
            <span className="bg-rose-500 text-white text-[10px] px-1.5 py-0.2 rounded font-bold uppercase tracking-wider">
              Real-time
            </span>
          </button>

          <button
            onClick={() => onSelectMode('ielts_simulation')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
              currentMode === 'ielts_simulation'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            <Award className="w-4 h-4 text-amber-400" />
            <span>IELTS Speaking Exam</span>
          </button>
        </div>
      </div>

    </header>
  );
};
