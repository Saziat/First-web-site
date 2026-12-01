export type AppMode = 'live_voice' | 'ielts_simulation';

export interface GrammarCorrection {
  original: string;
  corrected: string;
  explanation: string;
}

export interface VocabularyTip {
  word: string;
  meaning: string;
  example: string;
  category?: 'cybersecurity' | 'academic' | 'daily' | 'malaysia';
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'dania';
  text: string;
  timestamp: string;
  grammarCorrection?: GrammarCorrection | null;
  vocabularyTips?: VocabularyTip[];
  ieltsTip?: string | null;
  audioBase64?: string;
  isPlayingAudio?: boolean;
}

export type IELTSTart = 'part1' | 'part2' | 'part3';

export interface CueCardTopic {
  id: string;
  title: string;
  category: string;
  description: string;
  bulletPoints: string[];
  targetVocab: string[];
}

export interface WordMistake {
  originalWord: string;
  betterWord: string;
  explanation: string;
}

export interface GrammarMistake {
  original: string;
  exactMistakeToken?: string;
  corrected: string;
  explanation: string;
  category?: string;
  type?: 'Actual Error' | 'Sentence Structure Error' | 'Minor Usage Issue' | 'Naturalness/Style Issue';
}

export interface CriterionReasoning {
  fluencyReasoning: string;
  lexicalReasoning: string;
  grammarReasoning: string;
  pronunciationReasoning: string;
}

export interface IELTSEvaluation {
  overallBand: number;
  fluencyScore: number;
  lexicalScore: number;
  grammarScore: number;
  pronunciationScore: number;
  cefrLevel?: 'B1' | 'B2' | 'C1' | 'C2';
  trfNumber?: string;
  performanceLevel?: string;
  criterionReasoning?: CriterionReasoning;
  strengths: string[];
  improvements: string[];
  grammarMistakes?: GrammarMistake[];
  wordMistakes?: WordMistake[];
  highBandPhrases: {
    basic: string;
    highBand: string;
    explanation: string;
  }[];
  daniaFeedback: string;
  timestamp?: string;
}

export interface SavedVocab {
  id: string;
  word: string;
  meaning: string;
  example: string;
  category: 'cybersecurity' | 'academic' | 'daily' | 'malaysia';
  masteryLevel: number; // 1-5
  dateAdded: string;
}

export interface SavedGrammarRule {
  id: string;
  original: string;
  corrected: string;
  explanation: string;
  dateAdded: string;
}

export interface PracticeTopic {
  id: string;
  title: string;
  category: 'Cyber Security' | 'IELTS Speaking' | 'Malaysia Life' | 'Academic English';
  description: string;
  starterPrompt: string;
  recommendedVocab: string[];
  difficulty: 'Intermediate' | 'Advanced' | 'IELTS Band 7+';
}
