// 20-week / 150-day roadmap data (from ielts-roadmap.html)
export type Week = {
  t: string
  g: string
  gr: string
  vo: string
  sp: string
  wr: string
  l?: string
  r?: string
  ck: string[]
}

export const WEEKS: Week[] = [
  { t: 'Sentence-er bhitti', g: 'Simple sentence bujha ar banano', gr: 'am/is/are, pronouns (I/he/she/they), a/an/the', vo: 'Family, Self, Numbers', sp: 'Nijer porichoy: name, age, family (5 sentence)', wr: '"About me" - 5 ta sentence', ck: ['Nijer porichoy 5 sentence-e likhte pari', 'am/is/are bhul chara bebohar kori'] },
  { t: 'Present Simple', g: 'Daily kaaj-er kotha bola o lekha', gr: 'Present Simple: do/does, negative, question', vo: 'Daily routine, Time, Days', sp: 'Amar daily routine (6 sentence)', wr: '"My daily routine" - 6 sentence', ck: ['do/does diye question banate pari'] },
  { t: 'Past & Future', g: 'Ja hoyeche ar ja hobe sheta bola', gr: 'Past Simple (V2, was/were), Future (will/going to)', vo: 'Food, Places, Shopping', sp: 'Kal ki korechho', wr: '"Yesterday" - 6 sentence', ck: ['Past ar Future sentence alada korte pari'] },
  { t: 'Present Continuous + Preposition', g: 'Month 1 shesh: basic shesh', gr: 'Present Continuous, in/on/at, There is/are', vo: 'Home, Hobbies, Clothes', sp: 'Amar ghor / amar shokh', wr: 'Describe your room (8 sentence)', ck: ['MONTH 1 CHECK: nijer din 10 sentence-e likhte pari', 'Shohoj What/Where/When question-er uttor dite pari'] },
  { t: 'Tense revision + SVA', g: 'Bhul dhorte shekha', gr: 'Tense revision, Subject-Verb agreement', vo: 'Work & Study', sp: 'Amar kaj/poRashona (1 min)', wr: 'My study/job paragraph (8 sentence)', ck: ['Nijer likha-e tense/SVA bhul chinhte pari'] },
  { t: 'Modals + Nouns', g: 'Advice, ability, permission', gr: 'can/could/should/must, countable vs uncountable, some/any', vo: 'Health & Body, Shopping', sp: 'Advice dao: "You should..."', wr: 'Short advice message (8 sentence)', ck: ['Modal verb thikmoto bebohar kori'] },
  { t: 'Compare + Connect', g: 'Sentence-ke jora dewa', gr: 'Comparatives/superlatives, and/but/because/although, question forms', vo: 'Travel, Weather, Transport', sp: 'Duita jayga compare koro', wr: 'Compare two places (8 sentence)', ck: ['because/although diye sentence jure dite pari'] },
  { t: 'Paragraph + Email', g: 'Month 2 shesh: paragraph ar 1-2 min kotha', gr: 'Paragraph structure, simple email, Present Perfect (basic)', vo: 'Friends, Technology, Events', sp: '1-2 min nirbadhe: My hometown', wr: 'Email to a friend (8-10 sentence)', ck: ['MONTH 2 CHECK: ek topic-e 1-2 min bolte pari', '8-10 sentence-er paragraph kom bhul-e likhi', 'Simple English audio-r main idea bujhi'] },
  { t: 'Bridge: Listening + transcript', g: 'General English theke IELTS-er dike', gr: 'Linking words, Present Perfect vs Past Simple, Article revision', vo: 'Education, Jobs', sp: 'Part 1 style: Hometown, Work/Study', wr: 'Opinion + reason paragraph (10 sentence)', l: '6 Minute English shuno -> transcript dekho -> abar shuno', r: 'News in Levels Level 3 / BBC Learning English reading', ck: ['Transcript chara 6 Minute English-er main idea bujhi'] },
  { t: 'Bridge: Reading skills', g: 'Skimming, scanning, vocab in context', gr: 'Complex sentences (if/when/because/which), Passive (basic)', vo: 'Environment, Society', sp: 'Part 1: Hobbies, Food, Home', wr: 'Opinion paragraph: "Online study bhalo?"', l: '6 Minute English + shadowing (nijer mukhe repeat)', r: 'Shohoj passage-e skimming/scanning practice (IELTS Liz Reading tips)', ck: ['Passage-er topic 1 minute-e dhorte pari'] },
  { t: 'Bridge: Opinion + Part 2', g: 'Opinion deya, 1 min bolte shekha', gr: 'Conditionals (0/1/2), Modal revision', vo: 'Technology, Health', sp: 'Part 2 intro: cue card style 1 min', wr: 'Intro + 1 body paragraph', l: 'IELTS Listening Section 1 (official practice)', r: 'IELTS Reading Passage 1 (shomoy chara)', ck: ['Cue card-e 1 min bolte pari'] },
  { t: 'Bridge: Format + Diagnostic', g: 'Month 3 shesh: IELTS format bujha + baseline', gr: 'Error-correction: nijer likha bhul-er list', vo: 'Culture, Travel', sp: 'Part 1 full + Part 2 (1-2 min)', wr: 'Task 2 structure: Intro + 2 body + Conclusion (ekhono band-er chinta nai)', l: 'Listening Section 1-2 (official free test)', r: 'Reading Passage 1 (official free test)', ck: ['MONTH 3 CHECK: 4 module-er format bujhi', 'Diagnostic: L Section 1-2 + R Passage 1 diye baseline noto', 'Weakest skill kon ta likhe rakhlam'] },
  { t: 'IELTS: Listening', g: 'Listening question type ar bhul analysis', gr: 'Weekly: nijer error list theke 1 ta grammar point', vo: 'IELTS topic words (Education, Work)', sp: 'Part 1 - roj 3 ta question record', wr: 'Task 1 intro: line graph describe', l: 'Section 1-3: form/note completion, MCQ, map. Transcript diye bhul analysis', r: 'Passage 1 (T/F/NG)', ck: ['Listening bhul-er karon-gulo note korechi'] },
  { t: 'IELTS: Reading', g: 'Reading technique + time', gr: 'Weekly: error list theke 1 ta point', vo: 'IELTS topic words (Environment, Tech)', sp: 'Part 1 + Part 2 alternate', wr: 'Task 1: bar chart / table', l: 'Section 2-3 timed', r: 'Passage 1-2 timed: Matching headings, T/F/NG, Summary completion', ck: ['Passage 1 ke 20 min-e shesh korte pari'] },
  { t: 'IELTS: Writing', g: 'Task 1 + Task 2 structure', gr: 'Weekly: error list theke 1 ta point', vo: 'IELTS topic words (Health, Society)', sp: 'Part 2 daily 1 ta', wr: 'Task 1 + Task 2. Model answer-er shathe compare koro. FEEDBACK nao', l: 'Section 1-4 timed', r: 'Passage 2-3 start', ck: ['Task 1 (150+ word) ar Task 2 (250+ word) shomoy-e shesh kori', 'Kono manush/teacher-er feedback peyechi'] },
  { t: 'IELTS: Speaking', g: 'Month 4 shesh: 4 module timed practice', gr: 'Weekly: error list theke 1 ta point', vo: 'IELTS topic words (Culture, Travel)', sp: 'Part 1, 2, 3 roj record - fluency, pronunciation', wr: 'Task 2 essay + feedback fix', l: 'Full Listening timed', r: 'Full Reading (3 passage) timed', ck: ['MONTH 4 CHECK: 4 module-er timed practice shuru korechi', 'Exam-er date book korechi'] },
  { t: 'Mock phase 1', g: 'Real exam stamina', gr: 'Error list revision', vo: 'Weak topic words', sp: 'Speaking mock (record + self-check)', wr: 'Task 2 daily 1 ta (shomoy dhore)', l: 'Weak section-e extra 30 min', r: 'Timed passage', ck: ['Full mock #1 diyechi, score likhechi'] },
  { t: 'Timed L + R', g: 'Listening + Reading speed ar accuracy', gr: 'Error list revision', vo: 'Weak topic words', sp: 'Part 2 + 3 mock', wr: 'Task 1 + Task 2 alternate', l: 'Timed Listening (full)', r: 'Timed Reading (full)', ck: ['Full mock #2 diyechi'] },
  { t: 'Writing feedback + Speaking mock', g: 'Output skill-er polish', gr: 'Error list revision', vo: 'Weak topic words', sp: 'Full speaking mock, kono ekjon-er shathe', wr: 'Feedback onujayi rewrite', l: 'Light practice', r: 'Light practice', ck: ['Writing ar Speaking-e feedback peyechi', 'Full mock #3 diyechi'] },
  { t: 'Final push + Rest', g: 'Revision, ghum, confidence', gr: 'Shudhu revision', vo: 'Shudhu revision', sp: 'Light speaking', wr: '1 ta Task 2 + 1 ta Task 1', l: 'Light', r: 'Light', ck: ['Shesh 3 din notun kichu shikhi nai', 'Exam-er age-r din rest + document ready'] },
]

export type Phase = 'f' | 'b' | 'i'
export const PHN: Record<Phase, string> = { f: 'Foundation', b: 'Bridge', i: 'IELTS' }

export const MONTHS: { t: string; w: [number, number]; ph: Phase }[] = [
  { t: 'Month 1 - Zero theke Basic', w: [1, 4], ph: 'f' },
  { t: 'Month 2 - Grammar + Communication', w: [5, 8], ph: 'f' },
  { t: 'Month 3 - Bridge to IELTS', w: [9, 12], ph: 'b' },
  { t: 'Month 4 - IELTS module training', w: [13, 16], ph: 'i' },
  { t: 'Month 5 - Mock tests + Final', w: [17, 20], ph: 'i' },
]

// 5-month overview strip (from index.html final advice)
export const FIVE_MONTH_OVERVIEW = [
  { m: 'Month 1', label: 'Basic Grammar + Listening' },
  { m: 'Month 2', label: 'Sentence + Fluency' },
  { m: 'Month 3', label: 'IELTS Intro' },
  { m: 'Month 4', label: 'Intensive Practice' },
  { m: 'Month 5', label: 'Mock Marathon' },
]

// Daily time split (from index.html - total 2h 45m)
export const TIME_SPLIT = [
  { min: 40, label: 'Grammar' },
  { min: 40, label: 'Listening' },
  { min: 25, label: 'Vocabulary' },
  { min: 30, label: 'Speaking / Writing' },
  { min: 20, label: 'Reading / Review' },
]
