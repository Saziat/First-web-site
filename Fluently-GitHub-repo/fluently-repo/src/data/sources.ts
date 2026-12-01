// Unified learning-resource library, merged from all four uploaded roadmap files.
export type Source = { t: string; u: string }

export const SRC: Record<string, Source> = {
  bbc: { t: 'BBC Learning English', u: 'https://www.bbc.co.uk/learningenglish' },
  bc: { t: 'British Council LearnEnglish', u: 'https://learnenglish.britishcouncil.org' },
  voa: { t: 'VOA Learning English', u: 'https://learningenglish.voanews.com' },
  engvid: { t: 'engVid', u: 'https://www.engvid.com' },
  nil: { t: 'News in Levels', u: 'https://www.newsinlevels.com' },
  liz: { t: 'IELTS Liz', u: 'https://ieltsliz.com' },
  adv: { t: 'IELTS Advantage', u: 'https://www.ieltsadvantage.com' },
  sim: { t: 'IELTS Simon', u: 'https://ielts-simon.com' },
  buddy: { t: 'IELTS Buddy', u: 'https://www.ieltsbuddy.com' },
  bci: { t: 'British Council IELTS (free practice)', u: 'https://takeielts.britishcouncil.org' },
  ielts: { t: 'IELTS.org official', u: 'https://ielts.org' },
  tms: { t: '10 Minute School', u: 'https://10minuteschool.com' },
  anki: { t: 'Anki', u: 'https://apps.ankiweb.net' },
  quiz: { t: 'Quizlet', u: 'https://quizlet.com' },
  ytg: { t: 'YouTube: Bangla basic grammar', u: 'https://www.youtube.com/results?search_query=basic+english+grammar+bangla+tense' },
  yt6: { t: 'YouTube: 6 Minute English', u: 'https://www.youtube.com/results?search_query=BBC+6+Minute+English' },
  yte2: { t: 'YouTube: E2 IELTS', u: 'https://www.youtube.com/results?search_query=E2+IELTS' },
  ytliz: { t: 'YouTube: IELTS Liz', u: 'https://www.youtube.com/results?search_query=IELTS+Liz' },
  ytadv: { t: 'YouTube: IELTS Advantage', u: 'https://www.youtube.com/results?search_query=IELTS+Advantage' },
  ht: { t: 'HelloTalk / Tandem (speaking partner)', u: 'https://www.hellotalk.com' },
}

export type Resource = {
  n: string
  u: string
  tags: string[]
  type: string
  d: string
  descBn?: string
}

export const RES: Resource[] = [
  { n: 'BBC Learning English', u: 'https://www.bbc.co.uk/learningenglish', tags: ['basic', 'grammar', 'listening', 'vocab'], type: 'Official free', d: 'Level onujayi grammar, vocab, listening. 6 Minute English podcast.', descBn: 'Grammar, vocabulary, listening, reading এবং level-based practice. Short listening lessons ও pronunciation practice. Beginner হিসেবে subtitle/transcript সহ শোনো।' },
  { n: 'British Council LearnEnglish', u: 'https://learnenglish.britishcouncil.org', tags: ['basic', 'grammar', 'listening', 'reading', 'vocab'], type: 'Official free', d: 'A1-B2 level lesson, exercise, transcript shoho.', descBn: 'Grammar, vocabulary, listening, reading এবং level-based practice. A1/A2 থেকে শুরু করো।' },
  { n: 'VOA Learning English', u: 'https://learningenglish.voanews.com', tags: ['basic', 'listening', 'reading'], type: 'Official free', d: 'Dhire bola English - beginner listening-er jonno bhalo.', descBn: 'ধীরগতির spoken English এবং reading. প্রথমে transcript ছাড়া, পরে transcript দেখে আবার শোনো।' },
  { n: 'engVid', u: 'https://www.engvid.com', tags: ['basic', 'grammar', 'vocab'], type: 'Free video', d: 'Grammar ar vocabulary-r video lesson.', descBn: 'বিভিন্ন শিক্ষকের free grammar ও vocabulary lessons. একবারে একটি topic বেছে নাও।' },
  { n: 'News in Levels', u: 'https://www.newsinlevels.com', tags: ['basic', 'reading'], type: 'Free', d: 'Ekoi khobor 3 level-e. Beginner reading-er jonno.', descBn: 'সহজ স্তরের ছোট article দিয়ে reading habit গড়ো; প্রতিটি শব্দ translate না করে main idea ধরো।' },
  { n: '10 Minute School (IELTS / English)', u: 'https://10minuteschool.com', tags: ['basic', 'ielts', 'grammar'], type: 'Free + paid', d: 'Bangla-te explanation. Free content theke shuru koro.', descBn: 'বাংলায় English/IELTS content খুঁজতে পারো; free lesson-কে structured daily plan-এর supplement হিসেবে ব্যবহার করো।' },
  { n: 'IELTS Liz', u: 'https://ieltsliz.com', tags: ['ielts', 'listening', 'reading', 'writing', 'speaking'], type: 'Free', d: 'Shob module-er tips, sample answer, Speaking question.', descBn: 'IELTS format, question types, Speaking এবং Writing lessons. Foundation তৈরি হওয়ার পর ব্যবহার করো।' },
  { n: 'IELTS Advantage', u: 'https://www.ieltsadvantage.com', tags: ['ielts', 'writing', 'speaking'], type: 'Free', d: 'Writing structure ar common mistake.', descBn: 'বিশেষ করে Writing-এর structure ও ভুল বোঝার জন্য। মুখস্থ template নয়, feedback-সহ practice করো।' },
  { n: 'IELTS Simon', u: 'https://ielts-simon.com', tags: ['ielts', 'writing'], type: 'Free', d: 'Task 1 ar Task 2 model answer. Kichu post purano - date dekhe nao.' },
  { n: 'IELTS Buddy', u: 'https://www.ieltsbuddy.com', tags: ['ielts', 'grammar', 'vocab', 'writing'], type: 'Free', d: 'Grammar, vocab ar module practice.' },
  { n: 'British Council IELTS (free practice)', u: 'https://takeielts.britishcouncil.org', tags: ['ielts', 'listening', 'reading', 'writing', 'speaking'], type: 'Official free', d: 'Official free practice test ar preparation resource.', descBn: 'পরীক্ষার format, preparation tips এবং official practice resources. Month 3 থেকে পরিচিত হও।' },
  { n: 'IELTS.org', u: 'https://ielts.org', tags: ['ielts'], type: 'Official free', d: 'Official format, sample test, exam information.', descBn: 'IELTS test format ও sample questions সম্পর্কে official information. Academic/General type ঠিক হলে সেই অনুযায়ী practice করো।' },
  { n: 'Cambridge IELTS book (buy / library)', u: 'https://www.google.com/search?q=Cambridge+IELTS+official+practice+tests+buy', tags: ['ielts', 'listening', 'reading', 'writing'], type: 'Paid (original)', d: 'Real exam-er moto test. Kena ba library theke nao.' },
  { n: 'Anki', u: 'https://apps.ankiweb.net', tags: ['vocab', 'basic'], type: 'Free app', d: 'Spaced repetition flashcard - word bhule jabe na.' },
  { n: 'Quizlet', u: 'https://quizlet.com', tags: ['vocab', 'basic'], type: 'Free app', d: 'Flashcard ar test mode.' },
  { n: 'HelloTalk / Tandem', u: 'https://www.hellotalk.com', tags: ['speaking', 'basic'], type: 'Free app', d: 'English speaking partner khujo. Quality bhinno - ekta consistent partner rakho.' },
  { n: 'YouTube: Bangla basic grammar', u: 'https://www.youtube.com/results?search_query=basic+english+grammar+bangla+tense', tags: ['basic', 'grammar'], type: 'Free video', d: 'Bangla explanation chaile search koro. Ekta playlist dhore sheta shesh koro.' },
  { n: 'YouTube: BBC 6 Minute English', u: 'https://www.youtube.com/results?search_query=BBC+6+Minute+English', tags: ['basic', 'listening'], type: 'Free video', d: 'Roj 1 ta episode, transcript shoho.' },
  { n: 'YouTube: E2 IELTS', u: 'https://www.youtube.com/results?search_query=E2+IELTS', tags: ['ielts', 'listening', 'reading', 'writing', 'speaking'], type: 'Free video', d: 'Structured IELTS lesson.' },
]

export const RESOURCE_TAGS = [
  ['all', 'All'],
  ['basic', 'Basic English'],
  ['ielts', 'IELTS'],
  ['grammar', 'Grammar'],
  ['vocab', 'Vocab'],
  ['listening', 'Listening'],
  ['reading', 'Reading'],
  ['writing', 'Writing'],
  ['speaking', 'Speaking'],
] as const

export const DAILY_APPS = [
  'Anki / Quizlet (Vocab)',
  'British Council LearnEnglish App',
  'HelloTalk / Tandem (Speaking Partner)',
  'Voice Recorder (নিজের Speaking)',
]
