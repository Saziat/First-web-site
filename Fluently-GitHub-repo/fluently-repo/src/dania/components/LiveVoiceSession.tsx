import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, PhoneOff, Volume2, ShieldCheck, AlertCircle, RefreshCw, MessageSquare, Radio, Activity } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { pcmFloat32To16kHzBase64, PCMPlayer } from '../utils/audioUtils';
import { InteractiveOasisCard } from './InteractiveOasisCard';
import { getToken } from '../../auth/session';

interface LiveVoiceSessionProps {
  topicContext?: string;
}

interface TranscriptItem {
  id: string;
  sender: 'user' | 'dania';
  text: string;
  timestamp: string;
}

export const LiveVoiceSession: React.FC<LiveVoiceSessionProps> = ({ topicContext }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [daniaSpeaking, setDaniaSpeaking] = useState(false);
  const [userSpeaking, setUserSpeaking] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Click "Start Live Voice Session" to practice speaking with Dania in real time.');
  const [transcripts, setTranscripts] = useState<TranscriptItem[]>([]);
  const [audioLevel, setAudioLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [micGranted, setMicGranted] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const pcmPlayerRef = useRef<PCMPlayer | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const isMutedRef = useRef(false);
  const transcriptCounterRef = useRef(0);

  useEffect(() => {
    pcmPlayerRef.current = new PCMPlayer(24000);
    return () => {
      stopSession();
    };
  }, []);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  const requestMicAccess = async (): Promise<MediaStream | null> => {
    setMicError(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Your browser does not support microphone input. Please try Chrome, Edge, or Firefox.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      setMicGranted(true);
      setMicError(null);
      return stream;
    } catch (err: any) {
      console.error('Microphone access error:', err);
      let userErrMsg = 'Microphone permission denied or blocked by browser.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        userErrMsg = 'Microphone permission was blocked. Please allow microphone access in your browser site settings (click the lock or mic icon near address bar).';
      } else if (err.name === 'NotFoundError') {
        userErrMsg = 'No microphone device found. Please connect a mic and try again.';
      } else if (err.message) {
        userErrMsg = err.message;
      }
      setMicError(userErrMsg);
      setMicGranted(false);
      return null;
    }
  };

  const startSession = async () => {
    setIsConnecting(true);
    setMicError(null);
    setStatusMessage('Connecting to Dania via Live Voice API...');

    // Initialize WebAudio context during user click gesture
    pcmPlayerRef.current?.init();

    // 1. Request Microphone Access
    const stream = await requestMicAccess();
    if (!stream) {
      setIsConnecting(false);
      setIsConnected(false);
      setStatusMessage('Microphone access required to start live voice session.');
      return;
    }

    try {
      mediaStreamRef.current = stream;
      isMutedRef.current = isMuted;
      stream.getAudioTracks().forEach((track) => {
        track.enabled = !isMuted;
      });

      // 2. Setup WebSocket Connection with custom API key support
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsParams = new URLSearchParams({ token: getToken() });
      const wsUrl = `${protocol}//${window.location.host}/live?${wsParams.toString()}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        setIsConnecting(false);
        setStatusMessage('Live Voice Session active! Speak into your microphone to talk with Dania.');

        // Initialize Audio Processor for microphone input
        setupMicAudioProcessor(stream, ws);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);

          if (msg.type === 'ready') {
            setStatusMessage('Dania is connected & listening...');
            if (topicContext && wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({ text: `Hi Dania! I would like to chat about ${topicContext}.` }));
            }
          } else if (msg.type === 'audio' && msg.audio) {
            setDaniaSpeaking(true);
            pcmPlayerRef.current?.playChunk(msg.audio);
          } else if (msg.type === 'text_out' && msg.text) {
            appendTranscript('dania', msg.text);
          } else if (msg.type === 'text_in' && msg.text) {
            appendTranscript('user', msg.text);
          } else if (msg.type === 'turn_complete') {
            setDaniaSpeaking(false);
          } else if (msg.type === 'interrupted') {
            setDaniaSpeaking(false);
            pcmPlayerRef.current?.stop();
            pcmPlayerRef.current = new PCMPlayer(24000);
          } else if (msg.type === 'error') {
            setStatusMessage(`Error: ${msg.message}`);
          }
        } catch (e) {
          console.error('WS parse error:', e);
        }
      };

      ws.onerror = (err) => {
        console.error('WebSocket Live error:', err);
        setStatusMessage('Connection error. Please check your internet connection and try again.');
        setIsConnecting(false);
        setIsConnected(false);
      };

      ws.onclose = () => {
        setIsConnected(false);
        setIsConnecting(false);
        setStatusMessage('Live session ended.');
        setDaniaSpeaking(false);
      };
    } catch (err: any) {
      console.error('Microphone or connection error:', err);
      setStatusMessage(`Failed to start mic: ${err.message || 'Microphone access denied'}`);
      setIsConnecting(false);
      setIsConnected(false);
    }
  };

  const setupMicAudioProcessor = (stream: MediaStream, ws: WebSocket) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioCtx({ sampleRate: 16000 });
      audioContextRef.current = audioCtx;
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }

      const source = audioCtx.createMediaStreamSource(stream);
      // 4096 buffer size yields ~250ms chunks
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      source.connect(processor);
      processor.connect(audioCtx.destination);

      processor.onaudioprocess = (e) => {
        if (isMutedRef.current) {
          setAudioLevel(0);
          setUserSpeaking(false);
          return;
        }

        const inputBuffer = e.inputBuffer.getChannelData(0);

        // Simple volume level estimation
        let sum = 0;
        for (let i = 0; i < inputBuffer.length; i++) {
          sum += Math.abs(inputBuffer[i]);
        }
        const avg = sum / inputBuffer.length;
        setAudioLevel(Math.min(100, Math.round(avg * 400)));
        setUserSpeaking(avg > 0.02);

        // ConvertFloat32 to PCM 16kHz Base64
        const pcmBase64 = pcmFloat32To16kHzBase64(inputBuffer, audioCtx.sampleRate);

        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ audio: pcmBase64 }));
        }
      };
    } catch (e) {
      console.error('Audio processor setup error:', e);
    }
  };

  const stopSession = () => {
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch (e) {}
      processorRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        if (audioContextRef.current.state !== 'closed') {
          audioContextRef.current.close().catch(() => {});
        }
      } catch (e) {}
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch (e) {}
      wsRef.current = null;
    }
    pcmPlayerRef.current?.stop();

    setIsConnected(false);
    setIsConnecting(false);
    setDaniaSpeaking(false);
    setUserSpeaking(false);
    setAudioLevel(0);
    setStatusMessage('Live Voice Session ended.');
  };

  const appendTranscript = (sender: 'user' | 'dania', text: string) => {
    if (!text) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.sender === sender) {
        const needsSpace = last.text.length > 0 && !/\s$/.test(last.text) && !/^\s/.test(text);
        const newText = last.text + (needsSpace ? ' ' : '') + text;
        return [
          ...prev.slice(0, -1),
          { ...last, text: newText },
        ];
      }
      transcriptCounterRef.current += 1;
      return [
        ...prev,
        {
          id: `t_${transcriptCounterRef.current}_${Date.now()}`,
          sender,
          text: text.trim(),
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ];
    });
  };

  const toggleMute = () => {
    setIsMuted((prev) => {
      const nextMute = !prev;
      isMutedRef.current = nextMute;
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getAudioTracks().forEach((track) => {
          track.enabled = !nextMute;
        });
      }
      return nextMute;
    });
  };

  const isCallActive = isConnected || isConnecting || transcripts.length > 0;

  return (
    <div className="flex flex-col min-h-[calc(100vh-120px)] lg:h-[calc(100vh-120px)] max-w-5xl mx-auto p-2.5 sm:p-4 space-y-3 sm:space-y-4 w-full max-w-full overflow-x-hidden">
      {/* Top Banner & Visualizer */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xl relative overflow-hidden flex flex-col items-center justify-center min-h-[220px] sm:min-h-[260px] w-full">
        {/* Background glow effects */}
        <div className="absolute inset-0 bg-gradient-to-b from-teal-500/5 via-indigo-500/5 to-slate-900/50 pointer-events-none" />

        {/* Dania Animated Orb */}
        <div className="relative mb-5 sm:mb-7 z-10 flex items-center justify-center">
          {/* Animated Ripples */}
          {daniaSpeaking && (
            <>
              <div className="absolute w-48 h-48 sm:w-60 sm:h-60 md:w-72 md:h-72 rounded-full bg-teal-500/20 animate-ping pointer-events-none" />
              <div className="absolute w-40 h-40 sm:w-52 sm:h-52 md:w-64 md:h-64 rounded-full bg-rose-500/25 animate-pulse pointer-events-none" />
            </>
          )}

          {userSpeaking && !daniaSpeaking && (
            <div className="absolute w-44 h-44 sm:w-56 sm:h-56 md:w-68 md:h-68 rounded-full bg-cyan-500/20 animate-ping pointer-events-none" />
          )}

          {/* Ambient Outer Halo Glow when Offline or Idle */}
          {!daniaSpeaking && !userSpeaking && (
            <div className="absolute w-36 h-36 sm:w-48 sm:h-48 md:w-56 md:h-56 rounded-full bg-teal-500/10 blur-xl pointer-events-none animate-pulse" />
          )}

          <div
            className={`w-32 h-32 sm:w-40 sm:h-40 md:w-48 md:h-48 rounded-full bg-gradient-to-tr from-teal-500 via-indigo-600 to-purple-600 p-1.5 shadow-2xl transition-all duration-300 transform flex items-center justify-center relative ${
              daniaSpeaking
                ? 'scale-110 shadow-teal-500/60 ring-8 ring-teal-400/30'
                : isConnected
                ? 'scale-100 shadow-indigo-500/30 ring-4 ring-indigo-500/20'
                : 'scale-100 shadow-slate-900/80 ring-2 ring-slate-700/50'
            }`}
          >
            <div className="w-full h-full bg-slate-950 rounded-full flex flex-col items-center justify-center text-center p-3 border border-slate-800/80 shadow-inner relative overflow-hidden">
              {/* Subtle inner background gradient */}
              <div className="absolute inset-0 bg-gradient-to-b from-teal-500/10 via-transparent to-indigo-500/10 pointer-events-none" />

              <span className="font-extrabold text-2xl sm:text-3xl md:text-4xl text-transparent bg-clip-text bg-gradient-to-r from-teal-300 via-indigo-200 to-teal-100 drop-shadow-sm">
                Dania
              </span>
              
              <div className="flex items-center gap-1.5 mt-1 sm:mt-1.5 z-10">
                <span className={`w-2 h-2 rounded-full ${
                  daniaSpeaking ? 'bg-teal-400 animate-ping' :
                  userSpeaking ? 'bg-cyan-400 animate-pulse' :
                  isConnected ? 'bg-emerald-400 animate-pulse' :
                  'bg-slate-500'
                }`} />
                <span className={`text-[10px] sm:text-xs font-bold tracking-wider uppercase ${
                  daniaSpeaking ? 'text-teal-300' :
                  userSpeaking ? 'text-cyan-300' :
                  isConnected ? 'text-emerald-400' :
                  'text-slate-400'
                }`}>
                  {daniaSpeaking ? 'Speaking...' : userSpeaking ? 'Listening...' : isConnected ? 'Online' : 'Offline'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Status Message */}
        <p className="text-slate-300 text-xs sm:text-sm font-medium text-center z-10 max-w-md px-2">
          {statusMessage}
        </p>

        {topicContext && (
          <div className="mt-2 text-[11px] sm:text-xs bg-slate-800/80 text-teal-300 px-2.5 py-1 rounded-full border border-slate-700 max-w-full truncate">
            Topic Focus: <span className="font-semibold">{topicContext}</span>
          </div>
        )}

        {/* Microphone Permission Error Helper Box */}
        {micError && (
          <div className="mt-3 z-10 w-full max-w-xl bg-amber-950/80 border border-amber-500/50 rounded-xl p-3 sm:p-4 text-slate-200 text-xs space-y-2.5 shadow-lg backdrop-blur-sm">
            <div className="flex items-start gap-2 text-amber-300 font-semibold text-xs sm:text-sm">
              <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="break-words">Microphone Permission Required / মাইক্রোফোন পারমিশন প্রয়োজন</p>
                <p className="text-[11px] font-normal text-amber-200/90 mt-0.5 break-words">{micError}</p>
              </div>
            </div>

            <div className="bg-slate-950/60 p-2.5 rounded-lg border border-amber-500/20 space-y-1.5 text-slate-300">
              <p className="font-semibold text-amber-300 text-[11px] sm:text-xs">How to Allow Permission / পারমিশন যেভাবে এলাউ করবেন:</p>
              <p className="text-[10px] sm:text-[11px] leading-relaxed text-slate-300">
                Click the <strong className="text-amber-300">Lock 🔒 or Mic 🎙️ icon</strong> in your browser's address bar at the top, change Microphone permission to <strong className="text-emerald-400">"Allow"</strong>, then click "Try Mic Again" below.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                onClick={startSession}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-lg transition-all flex items-center gap-1.5 shadow-md text-xs"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-950" />
                <span>Try Mic Again</span>
              </button>
            </div>
          </div>
        )}

        {/* Action Controls */}
        <div className="mt-4 sm:mt-6 flex flex-wrap items-center justify-center gap-2.5 sm:gap-4 z-10 w-full">
          {!isConnected ? (
            <button
              onClick={startSession}
              disabled={isConnecting}
              className="bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 text-white font-bold px-5 py-2.5 sm:px-6 sm:py-3 rounded-xl shadow-lg transition-all flex items-center space-x-2 transform hover:scale-105 disabled:opacity-50 text-xs sm:text-sm"
            >
              {isConnecting ? (
                <>
                  <RefreshCw className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" />
                  <span>Connecting...</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span>Start Live Voice Session</span>
                </>
              )}
            </button>
          ) : (
            <>
              <button
                onClick={toggleMute}
                className={`p-2.5 sm:p-3.5 rounded-xl border transition-all shadow-md ${
                  isMuted
                    ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
                title={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
              >
                {isMuted ? <MicOff className="w-4 h-4 sm:w-5 sm:h-5" /> : <Mic className="w-4 h-4 sm:w-5 sm:h-5" />}
              </button>

              <button
                onClick={stopSession}
                className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-5 py-2.5 sm:px-6 sm:py-3 rounded-xl shadow-lg transition-all flex items-center space-x-2 transform hover:scale-105 text-xs sm:text-sm"
              >
                <PhoneOff className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>End Voice Call</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Second Premium Interactive Card occupies remaining half of the homepage */}
      <InteractiveOasisCard
        transcripts={transcripts}
        isCallActive={isCallActive}
      />
    </div>
  );
};

