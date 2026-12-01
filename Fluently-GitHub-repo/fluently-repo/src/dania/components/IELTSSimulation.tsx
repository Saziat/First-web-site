import React, { useState, useEffect, useRef } from 'react';
import { CueCardTopic, IELTSEvaluation } from '../types';
import { INITIAL_CUE_CARDS } from '../data/initialData';
import { authFetch } from '../../auth/session';
import {
  Award,
  Timer,
  Mic,
  RefreshCw,
  CheckCircle2,
  TrendingUp,
  Zap,
  BookOpen,
  AlertTriangle,
  Wand2,
  Key,
  Pause,
  Play,
  RotateCcw,
  Check,
  FileText,
  ShieldCheck,
  CheckSquare,
  HelpCircle,
  X
} from 'lucide-react';

export const IELTSSimulation: React.FC = () => {
  const [cueCards, setCueCards] = useState<CueCardTopic[]>(INITIAL_CUE_CARDS);
  const [selectedCueCard, setSelectedCueCard] = useState<CueCardTopic>(INITIAL_CUE_CARDS[0]);
  const [isGeneratingTopic, setIsGeneratingTopic] = useState<boolean>(false);
  const [customTopicPrompt, setCustomTopicPrompt] = useState<string>('');
  const [showCustomInput, setShowCustomInput] = useState<boolean>(false);

  // Timers
  const [prepTimer, setPrepTimer] = useState<number>(60);
  const [isPrepTimerRunning, setIsPrepTimerRunning] = useState<boolean>(false);

  const [speakTimer, setSpeakTimer] = useState<number>(120);
  const [isSpeakTimerRunning, setIsSpeakTimerRunning] = useState<boolean>(false);

  // Speech Recognition & Evaluation
  const [speechTranscript, setSpeechTranscript] = useState<string>('');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [evaluation, setEvaluation] = useState<IELTSEvaluation | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  const prepIntervalRef = useRef<any>(null);
  const speakIntervalRef = useRef<any>(null);
  const recognitionRef = useRef<any>(null);

  // Prep Timer Effect
  useEffect(() => {
    if (isPrepTimerRunning && prepTimer > 0) {
      prepIntervalRef.current = setInterval(() => {
        setPrepTimer((prev) => prev - 1);
      }, 1000);
    } else if (prepTimer === 0) {
      setIsPrepTimerRunning(false);
      clearInterval(prepIntervalRef.current);
    }
    return () => clearInterval(prepIntervalRef.current);
  }, [isPrepTimerRunning, prepTimer]);

  // Speak Timer Effect
  useEffect(() => {
    if (isSpeakTimerRunning && speakTimer > 0) {
      speakIntervalRef.current = setInterval(() => {
        setSpeakTimer((prev) => prev - 1);
      }, 1000);
    } else if (speakTimer === 0) {
      setIsSpeakTimerRunning(false);
      stopSpeechRecognition();
      clearInterval(speakIntervalRef.current);
    }
    return () => clearInterval(speakIntervalRef.current);
  }, [isSpeakTimerRunning, speakTimer]);

  // Prep Timer Controls
  const handleStartPrep = () => {
    setIsPrepTimerRunning(true);
  };

  const handleStopPrep = () => {
    setIsPrepTimerRunning(false);
    if (prepIntervalRef.current) clearInterval(prepIntervalRef.current);
  };

  const handleRestartPrep = () => {
    setIsPrepTimerRunning(false);
    if (prepIntervalRef.current) clearInterval(prepIntervalRef.current);
    setPrepTimer(60);
  };

  // Speak Timer Controls
  const handleStartSpeaking = () => {
    setIsSpeakTimerRunning(true);
    startSpeechRecognition();
  };

  const handleStopSpeaking = () => {
    setIsSpeakTimerRunning(false);
    if (speakIntervalRef.current) clearInterval(speakIntervalRef.current);
    stopSpeechRecognition();
  };

  const handleRestartSpeaking = () => {
    setIsSpeakTimerRunning(false);
    if (speakIntervalRef.current) clearInterval(speakIntervalRef.current);
    stopSpeechRecognition();
    setSpeakTimer(120);
    setSpeechTranscript('');
  };

  // Speech Recognition setup
  const startSpeechRecognition = () => {
    setMicError(null);
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognitionRef.current = recognition;
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onstart = () => {
          setIsRecording(true);
        };

        recognition.onresult = (event: any) => {
          let currentText = '';
          for (let i = 0; i < event.results.length; i++) {
            currentText += event.results[i][0].transcript + ' ';
          }
          setSpeechTranscript(currentText);
        };

        recognition.onerror = (err: any) => {
          console.warn('IELTS Speech Rec notice:', err.error || err);
          if (err.error === 'not-allowed' || err.error === 'service-not-allowed' || err.error === 'audio-capture') {
            setMicError('Microphone permission not granted by browser. You can type your response below.');
          }
          setIsRecording(false);
        };

        recognition.onend = () => {
          setIsRecording(false);
        };

        recognition.start();
      } catch (e: any) {
        console.error('Failed to start speech recognition:', e);
        setMicError('Could not start speech recognition. You can type your response below.');
        setIsRecording(false);
      }
    } else {
      setMicError('Browser speech recognition not supported. You can type your response transcript below.');
      setIsRecording(false);
    }
  };

  const stopSpeechRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
      recognitionRef.current = null;
    }
    setIsRecording(false);
  };

  const handleRunEvaluation = async () => {
    if (!speechTranscript.trim()) {
      alert('Please speak or type your answer before requesting evaluation.');
      return;
    }

    setIsEvaluating(true);

    try {
      const res = await authFetch('/api/ielts-eval', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transcript: speechTranscript,
          partType: 'Full IELTS Speaking Exam (Part 1, Part 2 & Part 3)',
        }),
      });

      if (!res.ok) throw new Error('Evaluation request failed');

      const data = await res.json();
      setEvaluation(data);
    } catch (e) {
      console.error('IELTS evaluation error:', e);
      alert('Could not evaluate answer at this time. Please try again.');
    } finally {
      setIsEvaluating(false);
    }
  };

  const resetTest = () => {
    handleRestartPrep();
    handleRestartSpeaking();
    setSpeechTranscript('');
    setEvaluation(null);
  };

  const handleGenerateNewTopic = async (preference?: string) => {
    setIsGeneratingTopic(true);
    try {
      const res = await authFetch('/api/generate-topic', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ customPreference: preference || customTopicPrompt }),
      });

      if (!res.ok) throw new Error('Topic generation failed');

      const newTopic: CueCardTopic = await res.json();
      setCueCards((prev) => [newTopic, ...prev]);
      setSelectedCueCard(newTopic);
      resetTest();
      setCustomTopicPrompt('');
      setShowCustomInput(false);
    } catch (e) {
      console.error('Error generating topic:', e);
      alert('Could not generate a new topic. Please try again.');
    } finally {
      setIsGeneratingTopic(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-2.5 sm:p-4 lg:p-6 space-y-4 sm:space-y-6 w-full max-w-full overflow-x-hidden">
      {/* Test Banner Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xl relative overflow-hidden w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 z-10 relative">
            <div>
              <div className="flex items-center space-x-2">
                <Award className="w-6 h-6 sm:w-7 sm:h-7 text-amber-400 shrink-0" />
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-100 tracking-tight">
                    IELTS Speaking Exam Simulation
                  </h2>
                  <span className="text-[11px] sm:text-xs font-bold text-amber-400 bg-amber-500/10 px-2 sm:px-2.5 py-0.5 rounded border border-amber-500/30 inline-block mt-1">
                    (#_#) : Cue Card Speaking Practice
                  </span>
                </div>
              </div>
            </div>

        </div>
      </div>

      {/* Main Examination View */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Cue Card Topic Selector & Timers */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-200 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-amber-400" />
                <span>Select Cue Card Topic</span>
              </h3>
              <span className="text-[10px] bg-slate-800 text-teal-300 px-2 py-0.5 rounded border border-slate-700 font-semibold">
                {cueCards.length} Topics
              </span>
            </div>

            {/* AI Topic Generator Box */}
            <div className="bg-gradient-to-r from-amber-500/10 via-teal-500/10 to-indigo-500/10 border border-amber-500/30 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                  <span>Generate Topic</span>
                </span>
                <button
                  onClick={() => setShowCustomInput(!showCustomInput)}
                  className="text-[10px] text-teal-400 hover:underline font-semibold"
                >
                  {showCustomInput ? 'Quick Generate' : '+ Custom Topic'}
                </button>
              </div>

              {showCustomInput ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={customTopicPrompt}
                    onChange={(e) => setCustomTopicPrompt(e.target.value)}
                    placeholder="e.g. AI ethics, cyber attack, Malaysia trip..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    onClick={() => handleGenerateNewTopic()}
                    disabled={isGeneratingTopic}
                    className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs py-1.5 rounded-lg transition-all flex items-center justify-center space-x-1 disabled:opacity-40"
                  >
                    {isGeneratingTopic ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Creating...</span>
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>Generate Custom Topic</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => handleGenerateNewTopic()}
                  disabled={isGeneratingTopic}
                  className="w-full bg-gradient-to-r from-amber-500 to-teal-500 hover:from-amber-400 hover:to-teal-400 text-slate-950 font-extrabold text-xs py-2 rounded-lg transition-all shadow-md flex items-center justify-center space-x-1.5 disabled:opacity-50"
                >
                  {isGeneratingTopic ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Generating Fresh Topic...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>✨ Generate AI Cue Card Topic</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* List of Cue Cards */}
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {cueCards.map((card) => (
                <button
                  key={card.id}
                  onClick={() => {
                    setSelectedCueCard(card);
                    resetTest();
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-all text-xs ${
                    selectedCueCard.id === card.id
                      ? 'bg-amber-500/10 border-amber-500/50 text-amber-200 font-semibold shadow-sm'
                      : 'bg-slate-800/60 border-slate-700/60 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-teal-400">
                      {card.category}
                    </span>
                    {card.id.startsWith('topic-') && (
                      <span className="text-[9px] bg-amber-500/20 text-amber-300 px-1.5 py-0.2 rounded font-semibold border border-amber-500/30">
                        AI Generated
                      </span>
                    )}
                  </div>
                  <div className="line-clamp-2">{card.title}</div>
                </button>
              ))}
            </div>

            {/* Timers Section with Stop and Restart Controls */}
            <div className="pt-3 border-t border-slate-800 space-y-4">
              {/* 1-Min Preparation Timer Box */}
              <div className="bg-slate-800/80 p-3.5 rounded-xl border border-slate-700 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-300 font-bold flex items-center gap-1.5">
                    <Timer className="w-4 h-4 text-amber-400" />
                    <span>1-Min Preparation Timer</span>
                  </span>
                  <span className="font-mono text-xl font-bold text-amber-400">{prepTimer}s</span>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  {!isPrepTimerRunning ? (
                    <button
                      onClick={handleStartPrep}
                      className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs py-1.5 rounded-lg font-bold flex items-center justify-center gap-1 shadow"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{prepTimer < 60 ? 'Resume Prep' : 'Start 1m Prep'}</span>
                    </button>
                  ) : (
                    <button
                      onClick={handleStopPrep}
                      className="flex-1 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs py-1.5 rounded-lg font-bold flex items-center justify-center gap-1 shadow"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Stop Prep</span>
                    </button>
                  )}

                  <button
                    onClick={handleRestartPrep}
                    className="bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs px-2.5 py-1.5 rounded-lg font-semibold border border-slate-600 flex items-center gap-1"
                    title="Restart 1-Min Prep Timer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-slate-300" />
                    <span>Restart</span>
                  </button>
                </div>
              </div>

              {/* 2-Min Speaking Timer Box */}
              <div className="bg-slate-800/80 p-3.5 rounded-xl border border-slate-700 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-300 font-bold flex items-center gap-1.5">
                    <Mic className="w-4 h-4 text-emerald-400" />
                    <span>2-Min Speaking Timer</span>
                  </span>
                  <span className="font-mono text-xl font-bold text-emerald-400">{speakTimer}s</span>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  {!isSpeakTimerRunning ? (
                    <button
                      onClick={handleStartSpeaking}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs py-1.5 rounded-lg font-bold flex items-center justify-center gap-1 shadow"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{speakTimer < 120 ? 'Resume Speaking' : 'Start 2m Speak'}</span>
                    </button>
                  ) : (
                    <button
                      onClick={handleStopSpeaking}
                      className="flex-1 bg-rose-600 hover:bg-rose-500 text-white text-xs py-1.5 rounded-lg font-bold flex items-center justify-center gap-1 shadow"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Stop Speaking</span>
                    </button>
                  )}

                  <button
                    onClick={handleRestartSpeaking}
                    className="bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs px-2.5 py-1.5 rounded-lg font-semibold border border-slate-600 flex items-center gap-1"
                    title="Restart 2-Min Speaking Timer & Clear Transcript"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-slate-300" />
                    <span>Restart</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Unified Exam Card & Evaluation Results */}
        <div className="lg:col-span-2 space-y-4">
          {/* Candidate Task Card (Showing Part 2 Cue Card Topic) */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <span className="text-xs font-extrabold text-amber-400 uppercase tracking-widest flex items-center gap-1.5">
                <FileText className="w-4 h-4" />
                <span>Official Candidate Examination Card</span>
              </span>
              <span className="text-[10px] bg-teal-500/20 text-teal-300 px-2 py-0.5 rounded font-bold border border-teal-500/30">
                Cue Card Topic
              </span>
            </div>

            {/* Part 2 Cue Card Task Section */}
            <div className="bg-slate-950/80 rounded-xl p-5 border border-amber-500/30 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                  (^_^): Main Cue Card Task (2 Minutes)
                </span>
                <span className="text-[10px] text-slate-400 italic">1 min prep • 2 min speech</span>
              </div>

              <h3 className="text-base font-bold text-slate-100">{selectedCueCard.title}</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{selectedCueCard.description}</p>

              <div className="space-y-1 pt-1">
                <span className="text-[11px] font-semibold text-slate-400 block">You should say:</span>
                <ul className="list-disc list-inside text-xs text-slate-200 space-y-1">
                  {selectedCueCard.bulletPoints.map((point, i) => (
                    <li key={i}>{point}</li>
                  ))}
                </ul>
              </div>

              {/* Target Band 8+ Vocabulary */}
              <div className="flex items-center flex-wrap gap-1.5 pt-1">
                <span className="text-[11px] text-slate-400 font-medium">Recommended Band 8+ Vocabulary:</span>
                {selectedCueCard.targetVocab.map((v, idx) => (
                  <span
                    key={idx}
                    className="bg-teal-500/10 text-teal-300 border border-teal-500/30 text-[10px] px-2 py-0.5 rounded-full font-semibold"
                  >
                    {v}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* User Spoken Answer Transcript & Evaluation Trigger Box */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-200 flex items-center gap-2">
                <Mic className="w-4 h-4 text-rose-400" />
                <span>Your Spoken Answer Transcript</span>
              </label>
              {isRecording && (
                <span className="text-xs text-rose-400 font-semibold animate-pulse flex items-center gap-1">
                  ● Recording mic speech...
                </span>
              )}
            </div>

            {micError && (
              <div className="bg-amber-950/80 border border-amber-500/50 rounded-xl p-3 text-amber-200 text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">{micError}</p>
                  <p className="text-[11px] text-amber-300/80">
                    You can type your spoken answer manually into the text box below to evaluate your IELTS Band Score & Grammar precision.
                  </p>
                </div>
              </div>
            )}

            <textarea
              value={speechTranscript}
              onChange={(e) => setSpeechTranscript(e.target.value)}
              placeholder="Click 'Start 2m Speak' or start typing your answer here to receive an IELTS Band Score evaluation..."
              rows={5}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500/50 leading-relaxed font-sans"
            />

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={resetTest}
                className="text-xs text-slate-400 hover:text-slate-200 transition-colors"
              >
                Reset Answer
              </button>

              <button
                onClick={handleRunEvaluation}
                disabled={isEvaluating || !speechTranscript.trim()}
                className="bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-bold px-6 py-2.5 rounded-xl shadow-lg transition-all flex items-center space-x-2 disabled:opacity-40"
              >
                {isEvaluating ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Dania is Evaluating...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>Get IELTS Test Result</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* IELTS Official Diagnostic Evaluation Report */}
          {evaluation && (
            <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-3.5 sm:p-6 shadow-2xl space-y-4 sm:space-y-6 animate-fadeIn w-full">
              {/* Official Test Report Form Header */}
              <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 p-3.5 sm:p-4 rounded-xl border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center space-x-2">
                    <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
                    <h4 className="text-sm sm:text-base font-extrabold text-amber-300">
                      Official IELTS Test Result Form
                    </h4>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-400 mt-1">
                    Evaluation according to British Council & IDP Band Descriptors.
                  </p>

                  <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-2 text-[10px] sm:text-[11px] text-slate-300">
                    <span className="bg-slate-800 px-2 py-0.5 rounded border border-slate-700 font-mono">
                      {evaluation.trfNumber || 'TRF-2026-MY-8921'}
                    </span>
                    <span className="bg-teal-500/20 text-teal-300 px-2 py-0.5 rounded font-bold border border-teal-500/30">
                      CEFR Level: {evaluation.cefrLevel || 'C1'}
                    </span>
                  </div>
                </div>

                <div className="bg-amber-500 text-slate-950 rounded-2xl px-4 py-2.5 sm:px-5 sm:py-3 text-center shadow-lg shrink-0 self-start sm:self-auto">
                  <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider block">Overall Band Score</span>
                  <span className="font-extrabold text-2xl sm:text-3xl">{evaluation.overallBand.toFixed(1)}</span>
                </div>
              </div>

              {/* Four Sub-Score Criteria Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                <div className="bg-slate-800/80 p-2.5 sm:p-3 rounded-xl border border-slate-700 text-center">
                  <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium block">Fluency & Coherence</span>
                  <span className="text-lg sm:text-xl font-bold text-teal-300">{evaluation.fluencyScore.toFixed(1)}</span>
                </div>
                <div className="bg-slate-800/80 p-2.5 sm:p-3 rounded-xl border border-slate-700 text-center">
                  <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium block">Lexical Resource</span>
                  <span className="text-lg sm:text-xl font-bold text-indigo-300">{evaluation.lexicalScore.toFixed(1)}</span>
                </div>
                <div className="bg-slate-800/80 p-2.5 sm:p-3 rounded-xl border border-slate-700 text-center">
                  <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium block">Grammar Range & Accuracy</span>
                  <span className="text-lg sm:text-xl font-bold text-cyan-300">{evaluation.grammarScore.toFixed(1)}</span>
                </div>
                <div className="bg-slate-800/80 p-2.5 sm:p-3 rounded-xl border border-slate-700 text-center">
                  <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium block">Pronunciation</span>
                  <span className="text-lg sm:text-xl font-bold text-amber-300">{evaluation.pronunciationScore.toFixed(1)}</span>
                </div>
              </div>



              {/* Dania Examiner Feedback */}
              <div className="bg-teal-950/30 border border-teal-500/30 rounded-xl p-3 sm:p-4 text-xs text-teal-200 leading-relaxed break-words">
                <span className="font-bold text-teal-300 block mb-1">Dania's Examiner Commentary:</span>
                "{evaluation.daniaFeedback}"
              </div>

              {/* Detailed Grammar & Structure Mistakes Check */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <span className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>Grammar, Sentence Structure & Expression Audit</span>
                  </span>
                  {evaluation.grammarMistakes && evaluation.grammarMistakes.length > 0 ? (
                    <span className="text-[10px] bg-rose-500/20 text-rose-300 border border-rose-500/30 px-2 py-0.5 rounded font-bold">
                      {evaluation.grammarMistakes.length} Issue{evaluation.grammarMistakes.length > 1 ? 's' : ''} Detected
                    </span>
                  ) : (
                    <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded font-bold">
                      Flawless Grammar & Structure!
                    </span>
                  )}
                </div>

                {evaluation.grammarMistakes && evaluation.grammarMistakes.length > 0 ? (
                  <div className="space-y-3">
                    {evaluation.grammarMistakes.map((gm, idx) => {
                      const cat = gm.category || 'Grammar Rule';
                      const errType = gm.type || 'Actual Error';
                      
                      let typeBadgeStyle = 'bg-rose-950 text-rose-300 border-rose-500/40';
                      if (errType === 'Sentence Structure Error') {
                        typeBadgeStyle = 'bg-amber-950 text-amber-300 border-amber-500/40';
                      } else if (errType === 'Minor Usage Issue') {
                        typeBadgeStyle = 'bg-sky-950 text-sky-300 border-sky-500/40';
                      } else if (errType === 'Naturalness/Style Issue') {
                        typeBadgeStyle = 'bg-teal-950 text-teal-300 border-teal-500/40';
                      }

                      // Highlight token if present inside original
                      const originalText = gm.original;
                      const token = gm.exactMistakeToken;
                      
                      return (
                        <div
                          key={idx}
                          className="bg-slate-950/90 p-3.5 sm:p-4 rounded-xl border border-rose-500/20 space-y-2.5 text-xs shadow-md"
                        >
                          <div className="flex items-center justify-between flex-wrap gap-1.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`text-[10px] px-2 py-0.5 rounded border font-extrabold ${typeBadgeStyle}`}>
                                {errType}
                              </span>
                              <span className="text-[10px] bg-slate-900 text-slate-300 px-2 py-0.5 rounded border border-slate-700 font-semibold">
                                {cat}
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-500 font-mono">
                              Issue #{idx + 1}
                            </span>
                          </div>

                          <div className="space-y-2 pt-0.5">
                            <div className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-2">
                              <span className="text-rose-400 font-bold text-xs shrink-0 sm:w-20">Original:</span>
                              <div className="text-rose-200 bg-rose-950/60 px-2.5 py-1.5 rounded font-mono break-words border border-rose-500/20 flex-1 leading-relaxed">
                                {token && originalText.includes(token) ? (
                                  <>
                                    {originalText.split(token)[0]}
                                    <mark className="bg-rose-500/40 text-rose-100 font-bold px-1 rounded underline decoration-rose-400 decoration-2">
                                      {token}
                                    </mark>
                                    {originalText.split(token).slice(1).join(token)}
                                  </>
                                ) : (
                                  originalText
                                )}
                              </div>
                            </div>

                            <div className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-2">
                              <span className="text-emerald-400 font-bold text-xs shrink-0 sm:w-20">Corrected:</span>
                              <span className="text-emerald-300 font-semibold bg-emerald-950/60 px-2.5 py-1.5 rounded font-mono break-words border border-emerald-500/20 flex-1 leading-relaxed">
                                "{gm.corrected}"
                              </span>
                            </div>
                          </div>

                          <div className="bg-slate-900/90 p-2.5 rounded-lg border border-slate-800 text-[11px] leading-relaxed text-slate-300 mt-1">
                            <strong className="text-amber-400 font-semibold">Why & How to Improve: </strong>
                            {gm.explanation}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="bg-emerald-950/20 border border-emerald-500/20 rounded-xl p-3 text-xs text-emerald-300 text-center">
                    No grammatical or sentence structure errors detected in this response! Excellent command of English grammar.
                  </div>
                )}
              </div>

              {/* Word & Vocabulary Choice Mistakes */}
              {evaluation.wordMistakes && evaluation.wordMistakes.length > 0 && (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-indigo-400" />
                      <span>Word & Vocabulary Choice Upgrades</span>
                    </span>
                    <span className="text-[10px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded font-bold">
                      {evaluation.wordMistakes.length} Lexical Upgrade{evaluation.wordMistakes.length > 1 ? 's' : ''}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {evaluation.wordMistakes.map((wm, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-950/80 p-3.5 rounded-xl border border-indigo-500/20 space-y-1 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="line-through text-slate-400 font-mono">"{wm.originalWord}"</span>
                          <span className="text-indigo-400 font-bold">→</span>
                          <span className="text-teal-300 font-bold bg-teal-950/60 px-2 py-0.5 rounded border border-teal-500/30 font-mono">
                            "{wm.betterWord}"
                          </span>
                        </div>
                        <p className="text-slate-400 text-[11px] italic pt-0.5">{wm.explanation}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Strengths & Areas for Improvement */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-2">
                  <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Demonstrated Strengths
                  </span>
                  <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                    {evaluation.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-2">
                  <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4" /> Band 8+ Targets
                  </span>
                  <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                    {evaluation.improvements.map((imp, i) => (
                      <li key={i}>{imp}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* High Band Collocation Upgrades */}
              {evaluation.highBandPhrases && evaluation.highBandPhrases.length > 0 && (
                <div className="space-y-2 pt-1">
                  <span className="text-xs font-bold text-slate-200 block">Band 8+ Collocation Upgrades</span>
                  <div className="space-y-2">
                    {evaluation.highBandPhrases.map((phrase, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-800/80 p-3 rounded-xl border border-slate-700/80 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="space-y-0.5">
                          <span className="line-through text-slate-400 mr-2">{phrase.basic}</span>
                          <span className="font-bold text-teal-300">→ {phrase.highBand}</span>
                          <p className="text-slate-400 italic text-[11px]">{phrase.explanation}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

    </div>
  );
};
