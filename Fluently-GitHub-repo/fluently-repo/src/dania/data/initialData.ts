import { CueCardTopic, PracticeTopic, SavedVocab } from '../types';

export const INITIAL_CUE_CARDS: CueCardTopic[] = [
  {
    id: 'historical-place',
    title: 'Describe a historic place or monument you visited or would like to visit',
    category: 'History & Places',
    description: 'You should talk about where this historic site is located, what happened there in history, why it is famous, and explain how you felt when visiting it (or why you wish to visit it).',
    bulletPoints: [
      'Where this historic location is situated',
      'What significant event or era it is associated with',
      'What architectural or cultural features stand out',
      'And explain why this place left a deep impression on you'
    ],
    targetVocab: ['Heritage site', 'Architectural marvel', 'Cultural significance', 'Immense historical value', 'Preservation']
  },
  {
    id: 'fitness-habit',
    title: 'Describe a healthy activity or fitness routine you enjoy',
    category: 'Fitness & Health',
    description: 'You should mention what activity it is, how often you engage in it, who you do it with, and explain how it contributes to your physical and mental well-being.',
    bulletPoints: [
      'What fitness or sports activity you do',
      'How long you have been practicing it',
      'What equipment or environment is required',
      'And explain why this routine keeps you energized and focused'
    ],
    targetVocab: ['Stamina', 'Physical endurance', 'Mental clarity', 'Sedentary lifestyle', 'Rejuvenate']
  },
  {
    id: 'childhood-dream',
    title: 'Describe a dream or major goal you had when you were younger',
    category: 'Dreams & Ambitions',
    description: 'You should say what the dream was, how it developed, whether you have achieved it or changed your mind, and explain why it was important to you.',
    bulletPoints: [
      'What you dreamed of becoming or doing as a child',
      'What inspired this ambition',
      'How your perspective evolved as you grew up',
      'And explain what steps you are taking now to fulfill your aspirations'
    ],
    targetVocab: ['Childhood ambition', 'Aspiration', 'Unwavering determination', 'Pivot', 'Fulfillment']
  },
  {
    id: 'memorable-journey',
    title: 'Describe a memorable trip or journey you took with friends or family',
    category: 'Travel & Memory',
    description: 'You should talk about where you went, how you traveled, what interesting activities you did, and explain why this journey remains special in your memory.',
    bulletPoints: [
      'Where you traveled to and who accompanied you',
      'What the highlights of the journey were',
      'What unexpected or fun events happened along the way',
      'And explain why this trip holds a special place in your heart'
    ],
    targetVocab: ['Scenic landscape', 'Spontaneous', 'Unforgettable experience', 'Bonding time', 'Picturesque']
  },
  {
    id: 'cyber-incident',
    title: 'Describe a cybersecurity threat or incident you read about',
    category: 'Cyber Security',
    description: 'You should talk about what the threat was, how it affected people or companies, what actions were taken to mitigate it, and explain why this incident interested you.',
    bulletPoints: [
      'What kind of cybersecurity threat or breach it was',
      'When and where it occurred',
      'How security engineers responded to it',
      'And explain why you found this incident significant for your studies'
    ],
    targetVocab: ['Vulnerability', 'Phishing attack', 'Encryption', 'Malware mitigation', 'Zero-day vulnerability']
  },
  {
    id: 'study-abroad-malaysia',
    title: 'Describe your decision to study abroad in Malaysia',
    category: 'Malaysia & Abroad',
    description: 'You should mention why you chose Malaysia, what course you plan to pursue, how you are preparing for student life, and what you hope to achieve.',
    bulletPoints: [
      'Why you selected Malaysia for your BSc in Cyber Security',
      'What expectations you have regarding university life',
      'How you are working on your English fluency',
      'And explain why this step is important for your future career'
    ],
    targetVocab: ['Multicultural environment', 'Academic excellence', 'Cultural adaptation', 'Career trajectory', 'Global perspective']
  }
];

export const INITIAL_PRACTICE_TOPICS: PracticeTopic[] = [
  {
    id: 'topic-cybersec-1',
    title: 'Cybersecurity Trends & Ethical Hacking',
    category: 'Cyber Security',
    description: 'Discuss current cyber threats, ethical hacking practices, penetration testing, and why network defense is crucial today.',
    starterPrompt: "Hi Dania! I'd like to discuss ethical hacking and how cybersecurity measures protect user data.",
    recommendedVocab: ['Firewall', 'Penetration testing', 'Authentication', 'Data integrity'],
    difficulty: 'IELTS Band 7+'
  },
  {
    id: 'topic-malaysia-life',
    title: 'Student Life & Culture in Malaysia',
    category: 'Malaysia Life',
    description: 'Practice discussing university campuses in Kuala Lumpur, multicultural food, transportation, and adjusting to English medium instruction.',
    starterPrompt: "Hey Dania! Can we talk about living in Malaysia, food, and what to expect at university?",
    recommendedVocab: ['Diversity', 'Campus amenities', 'Public transit', 'Hospitality'],
    difficulty: 'Intermediate'
  },
  {
    id: 'topic-ielts-hobbies',
    title: 'IELTS Speaking Part 1: Tech & Hobbies',
    category: 'IELTS Speaking',
    description: 'Quick-fire introductory questions about leisure activities, screen time, computer usage, and daily study routines.',
    starterPrompt: "Hi Dania! Let's do a quick IELTS Part 1 warmup on my daily habits and tech hobbies.",
    recommendedVocab: ['Balance', 'Passion project', 'Immerse', 'Recreation'],
    difficulty: 'Intermediate'
  },
  {
    id: 'topic-ai-ethics',
    title: 'AI in Cybersecurity: Benefits & Risks',
    category: 'Academic English',
    description: 'Explore high-level academic discussions on artificial intelligence, automated threat detection, and ethical implications.',
    starterPrompt: "Dania, how is artificial intelligence impacting network security and modern privacy?",
    recommendedVocab: ['Automation', 'Anomaly detection', 'Machine learning', 'Sovereignty'],
    difficulty: 'Advanced'
  }
];

export const DEFAULT_VOCABULARY: SavedVocab[] = [
  {
    id: 'v1',
    word: 'Mitigate',
    meaning: 'To make something less severe, harmful, or painful.',
    example: 'Cyber security protocols help mitigate the risk of data breaches.',
    category: 'cybersecurity',
    masteryLevel: 4,
    dateAdded: '2026-07-25'
  },
  {
    id: 'v2',
    word: 'Resilience',
    meaning: 'The capacity to recover quickly from difficulties; toughness.',
    example: 'Building system resilience ensures high availability during network attacks.',
    category: 'cybersecurity',
    masteryLevel: 5,
    dateAdded: '2026-07-25'
  },
  {
    id: 'v3',
    word: 'Coherent',
    meaning: 'Logical and consistent; easy to follow in speaking or writing.',
    example: 'In IELTS Speaking, structuring your answers with clear linking words makes you sound coherent.',
    category: 'academic',
    masteryLevel: 3,
    dateAdded: '2026-07-26'
  },
  {
    id: 'v4',
    word: 'Multicultural',
    meaning: 'Relating to or constituting several cultural or ethnic groups.',
    example: 'Malaysia is renowned for its vibrant multicultural society and friendly student community.',
    category: 'malaysia',
    masteryLevel: 4,
    dateAdded: '2026-07-26'
  }
];
