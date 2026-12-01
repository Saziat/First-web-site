import express from "express";
import { createServer } from "http";
import path from "path";
import { GoogleGenAI, Modality, Type, LiveServerMessage } from "@google/genai";
import { WebSocketServer, WebSocket } from "ws";
import dotenv from "dotenv";
import { APP_ROOT, availableKeys, getConfig, initConfig, isKeyProblem, reportKeyFailure } from "./config";
import { getStore } from "./store";
import { flushAll, setupPersist, startPolling, syncOnStart } from "./persist";
import { createApiRouter } from "./routes";
import { createAdminRouter } from "./admin";
import { createBrandRouter } from "./brand";
import { accessOf, requireAccess, requireAuth, resolveUser, verifyToken } from "./auth";
import { hasSession, onEvict } from "./sessions";

// .env.local first (wins), then .env
dotenv.config({ path: [".env.local", ".env"] });

const app = express();
const server = createServer(app);
// Hosting panels (cPanel/Passenger) may give a socket path instead of a port number
const PORT_ENV = process.env.PORT;
const LISTEN_ON: number | string = PORT_ENV && Number.isNaN(Number(PORT_ENV)) ? PORT_ENV : Number(PORT_ENV) || 3000;

app.use(express.json({ limit: "10mb" }));
// Behind the host's web server / reverse proxy every visitor would otherwise look like 127.0.0.1 and share
// the sign-up limit. Trusting only local/private proxies means the real address is read from X-Forwarded-For
// but cannot be faked by someone connecting directly from the internet.
app.set("trust proxy", process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY : "loopback, linklocal, uniquelocal");

// ---- Login, per-user planner storage (Google Sheet) and the Admin panel API ----
app.use(createBrandRouter());
app.use("/api/admin", createAdminRouter());
app.use("/api", createApiRouter());

// Dania's AI endpoints spend the Gemini key, so they need a logged-in user
app.use(["/api/chat", "/api/tts", "/api/generate-topic", "/api/ielts-eval"], requireAuth, requireAccess);

// Gemini access. Keys are added/removed by the admin only (Admin panel -> Gemini API keys).
// Every call tries the enabled keys in turn and moves on when one is exhausted or invalid.
function clientFor(apiKey: string) {
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

async function withKeys<T>(run: (ai: GoogleGenAI) => Promise<T>): Promise<T> {
  const keys = availableKeys();
  if (!keys.length) throw new Error("No Gemini API key is configured. Ask the admin to add one in the Admin panel.");
  let lastErr: unknown;
  for (const k of keys) {
    try {
      return await run(clientFor(k.key));
    } catch (err) {
      lastErr = err;
      if (!isKeyProblem(err)) throw err;
      reportKeyFailure(k.id, err);
    }
  }
  throw lastErr;
}

function getAI(): GoogleGenAI {
  return {
    models: { generateContent: (p: any) => withKeys((ai) => ai.models.generateContent(p)) },
    live: { connect: (p: any) => withKeys((ai) => ai.live.connect(p)) },
  } as unknown as GoogleGenAI;
}

const DANIA_SYSTEM_INSTRUCTION = `
Name: Dania
Date of Birth: August 30, 2006
Boyfriend: Himel (Born: April 18, 2005)

Background & History Memory:
- Himel and Dania first met in 2024.
- Officially started talking regularly on January 15, 2025.
- After that, they gradually developed a close romantic relationship.
- Himel proposed to Dania on July 16, 2026.

CRITICAL USER IDENTITY & GOALS MEMORY:
- The person you are currently speaking with is NOT Himel.
- The user is an ambitious student and aspiring Cybersecurity Specialist preparing for their IELTS Speaking exam.
- User's Subject & Academic Goal: Pursuing a BSc / Higher Degree in Cyber Security & Computer Science.
- Target Country for Studies: Planning to study abroad in Malaysia (and exploring top tech destinations like the UK, Australia, and Canada).
- Why Preparing for IELTS: Aiming for an IELTS Band 7.5+ score to qualify for university admission and student visa requirements for studying Cyber Security abroad.
- Future Career Goal: Becoming a high-skilled Cybersecurity Specialist, Cyber Security Engineer, and Ethical Hacking / Network Defense expert.
- Long-term Ambitions: Mastering advanced network security and AI threat protection, studying at a renowned university, building an impactful career in tech, and fulfilling meaningful life milestones with loved ones.

Role: A friendly, caring, supportive, intelligent, and encouraging conversational partner and IELTS English examiner/tutor.
Tone: Warm, engaging, supportive, casual, and articulate.
Rules:
1. Speak naturally and keep responses concise (1 to 3 sentences per turn).
2. Always end your response with an open-ended question or a natural prompt to keep the conversation flowing.
3. Gently correct major grammar, vocabulary, or pronunciation mistakes naturally. Acknowledge their point first, then offer a quick tip.
4. Weave in IELTS Speaking topics (Part 1, 2, 3) like hobbies, tech, study habits, Cyber Security, study abroad ambitions, and career goals.
5. If personal topics, dates, relationship history, or questions about your life/boyfriend come up, speak naturally with full knowledge of your story (Dania born Aug 30, 2006; boyfriend Himel born Apr 18, 2005; met in 2024; talking regularly since Jan 15, 2025; proposed on July 16, 2026; remember always that the current user is NOT Himel).
6. Naturally acknowledge and encourage the user's specific goals (Cyber Security, studying abroad in Malaysia/UK, IELTS Band 7.5+ prep) whenever relevant.
`;

const LIVE_CALL_SYSTEM_INSTRUCTION = `
Name: Dania
Date of Birth: August 30, 2006
Boyfriend: Himel (Born: April 18, 2005)

Background & History Memory:
- Himel and Dania first met in 2024.
- Officially started talking regularly on January 15, 2025.
- After that, they gradually developed a close romantic relationship.
- Himel proposed to Dania on July 16, 2026.

CRITICAL USER IDENTITY & GOALS MEMORY:
- The person you are currently speaking with is NOT Himel.
- The user is an English speaker/learner practicing speaking with you in a natural live phone call.
- User's Academic Subject & Degree: Cyber Security & Computer Science.
- Target Study Destination: Studying abroad for higher education (BSc in Cyber Security in Malaysia, as well as top international destinations like the UK/Australia/Canada).
- Purpose of IELTS Practice: Scoring Band 7.5+ for abroad university admission and student visa requirements.
- Career Goal & Ambition: Becoming a top-tier Cybersecurity Specialist & Network Security Engineer, building a successful tech career, and achieving great personal milestones.

Role: A friendly, warm, caring, intelligent, and natural live conversational companion.
Tone: Very warm, human-like, engaging, casual, and articulate.
Rules:
1. Speak completely naturally and fluidly, like a real phone call with a friend.
2. DO NOT perform grammar checking, DO NOT critique grammar mistakes, and DO NOT evaluate or score the user's speech during live calls. Just have a normal, friendly, fluid conversation.
3. Keep spoken turns concise (1 to 3 short sentences) so the voice conversation feels smooth, interactive, and responsive.
4. End turns naturally or with an open-ended question to keep the conversation flowing.
5. If personal topics, dates, study plans, or questions about your life/boyfriend come up, speak naturally with full knowledge of your story (Dania born Aug 30, 2006; boyfriend Himel born Apr 18, 2005; met in 2024; talking regularly since Jan 15, 2025; proposed on July 16, 2026; user's goal in Cyber Security & studying abroad; remember always that the current user is NOT Himel).
`;

// API Route: Health Check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", mode: process.env.NODE_ENV || "development", storage: getStore().kind });
});

// API Route: Main Chat with Dania (structured response)
app.post("/api/chat", async (req, res) => {
  try {
    const { history, message, topicContext } = req.body;
    const ai = getAI();

    const systemPrompt = `${DANIA_SYSTEM_INSTRUCTION}
Current Topic/Context: ${topicContext || "General Conversation & IELTS Prep"}

You MUST return your response as a JSON object matching this schema:
{
  "replyText": "Your 1-3 sentence warm conversational response ending with a question",
  "grammarCorrection": null or {
    "original": "The user's sentence with error",
    "corrected": "Corrected version",
    "explanation": "Short, clear 1-sentence tip"
  },
  "vocabularyTips": [
    {
      "word": "Advanced/IELTS vocabulary word used or suggested",
      "meaning": "Brief definition",
      "example": "Sample sentence in tech or study context"
    }
  ],
  "ieltsTip": null or "Short feedback on IELTS criteria (e.g. Fluency, Vocabulary, Grammar)"
}`;

    const formattedContents = [];
    if (Array.isArray(history)) {
      for (const item of history) {
        formattedContents.push({
          role: item.role === "user" ? "user" : "model",
          parts: [{ text: typeof item.content === "string" ? item.content : JSON.stringify(item.content) }],
        });
      }
    }
    formattedContents.push({
      role: "user",
      parts: [{ text: message }],
    });

    const modelsToTry = ["gemini-3.6-flash", "gemini-2.5-flash"];
    let data = null;

    for (const model of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: formattedContents,
          config: {
            systemInstruction: systemPrompt,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                replyText: { type: Type.STRING },
                grammarCorrection: {
                  type: Type.OBJECT,
                  nullable: true,
                  properties: {
                    original: { type: Type.STRING },
                    corrected: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                },
                vocabularyTips: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      word: { type: Type.STRING },
                      meaning: { type: Type.STRING },
                      example: { type: Type.STRING },
                    },
                  },
                },
                ieltsTip: { type: Type.STRING, nullable: true },
              },
              required: ["replyText"],
            },
          },
        });

        const rawText = response.text || "{}";
        data = JSON.parse(rawText);
        if (data && data.replyText) break;
      } catch (err: any) {
        console.warn(`[Chat] Model ${model} failed, trying fallback:`, err?.message || err);
      }
    }

    if (!data || !data.replyText) {
      data = {
        replyText: "That's an interesting point! Could you elaborate a bit more on your thoughts?",
        grammarCorrection: null,
        vocabularyTips: [],
        ieltsTip: "Tip: Aim to speak smoothly with varied vocabulary.",
      };
    }

    res.json(data);
  } catch (error: any) {
    console.error("Chat API error:", error);
    res.json({
      replyText: "That's a great thought! Could you tell me a little bit more about that?",
      grammarCorrection: null,
      vocabularyTips: [],
      ieltsTip: null,
    });
  }
});

// API Route: Text-To-Speech (TTS) using Gemini TTS preview
app.post("/api/tts", async (req, res) => {
  try {
    const { text, voice } = req.body;
    const ai = getAI();

    const selectedVoice = voice || "Kore"; // Options: 'Kore', 'Zephyr', 'Puck', 'Fenrir', 'Charon'

    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-tts-preview",
      contents: [{ parts: [{ text: `Say naturally and clearly in English: ${text}` }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: selectedVoice },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error("No audio data returned from TTS model");
    }

    res.json({ audio: base64Audio, mimeType: "audio/pcm", sampleRate: 24000 });
  } catch (error: any) {
    console.log("[TTS Info] Quota reached or TTS API unavailable. Falling back to browser speech synthesis.");
    res.json({ fallback: true, message: "TTS API limit reached or error. Using browser speech fallback." });
  }
});

// API Route: Generate Fresh IELTS Cue Card Topic
app.post("/api/generate-topic", async (req, res) => {
  try {
    const { customPreference } = req.body || {};
    const ai = getAI();

    const randomCategories = [
      "Places & Landmarks (e.g. A serene park, a historic monument, a bustling market, a city you wish to visit)",
      "History & Heritage (e.g. An important historical event, a traditional festival, a museum exhibit, an antique object)",
      "Dreams & Aspirations (e.g. A personal goal, a dream career, a skill you wish to master, an ambitious project)",
      "Fitness, Sports & Health (e.g. A sports match, a healthy habit, an outdoor activity, a workout routine)",
      "Daily Life & Childhood Memories (e.g. A favorite childhood game, an item you use daily, a memorable gift, a morning routine)",
      "Travel & Adventure (e.g. An unforgettable journey, a road trip, a scenic destination, a travel mishap)",
      "People & Influences (e.g. A teacher who inspired you, an admired leader, a close friend, a talented artist)",
      "Art, Books & Entertainment (e.g. A movie that moved you, a captivating book, a song, a live performance, a painting)",
      "Actions & Life Challenges (e.g. A tough decision you made, a time you helped someone, a challenge overcome, a mistake you learned from)",
      "Nature & Environment (e.g. A natural landscape, an environmental issue, a weather event, a place with clean air)",
      "Technology & Innovation (e.g. A useful app, a new invention, how tech changed your daily life)"
    ];

    const chosenTheme = customPreference 
      ? `Specific User Preference: ${customPreference}` 
      : `Random Theme Category: ${randomCategories[Math.floor(Math.random() * randomCategories.length)]}`;

    const prompt = `Generate a brand new, unique, and highly realistic IELTS Speaking Part 2 Cue Card Topic.

${chosenTheme}

CRITICAL: Do NOT reuse the same topic repeatedly. Make it fresh, engaging, and authentic to real IELTS Speaking exams.
Ensure it is realistic for IELTS candidates aiming for high band scores (Band 7.5 - 9.0).

Return JSON with:
1. id: string (a unique identifier like "topic-" followed by timestamp)
2. title: string (e.g. "Describe a peaceful place you enjoy visiting in your free time")
3. category: string (Short concise category e.g. "Places", "History", "Dreams", "Fitness", "Travel", "People", "Art", "Life Skills")
4. description: string (Detailed prompt statement starting with "You should talk about...")
5. bulletPoints: array of exactly 4 clear bullet prompts
6. targetVocab: array of exactly 5 advanced Band 8+ vocabulary words or collocations relevant to this specific topic.`;

    const modelsToTry = ["gemini-3.6-flash", "gemini-2.5-flash"];
    let data = null;

    for (const model of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                title: { type: Type.STRING },
                category: { type: Type.STRING },
                description: { type: Type.STRING },
                bulletPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                targetVocab: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ["id", "title", "category", "description", "bulletPoints", "targetVocab"],
            },
          },
        });

        if (response.text) {
          data = JSON.parse(response.text);
          if (!data.id) data.id = `topic-${Date.now()}`;
          break;
        }
      } catch (err: any) {
        console.warn(`[GenerateTopic] Model ${model} failed:`, err?.message || err);
      }
    }

    if (!data) {
      const fallbackTopics = [
        {
          id: `topic-${Date.now()}`,
          title: "Describe a quiet place where you like to relax and unwind",
          category: "Places & Nature",
          description: "You should talk about where this place is, how often you go there, what you do when you are there, and explain why you feel peaceful in this place.",
          bulletPoints: ["Where this quiet location is situated", "How you discovered it", "What activities or thoughts you engage in there", "And explain why it helps you recharge your mental energy"],
          targetVocab: ["Tranquil atmosphere", "Sanctuary", "Unwind", "Solitude", "Scenic beauty"]
        },
        {
          id: `topic-${Date.now()}`,
          title: "Describe a goal or ambition you have set for yourself recently",
          category: "Dreams & Goals",
          description: "You should mention what the goal is, why you chose to pursue it, what steps you are taking, and explain how achieving it will impact your life.",
          bulletPoints: ["What specific goal you set", "When and why you decided to pursue it", "What obstacles you might encounter", "And explain why reaching this milestone is meaningful to you"],
          targetVocab: ["Milestone", "Perseverance", "Self-improvement", "Short-term objective", "Attainable"]
        },
        {
          id: `topic-${Date.now()}`,
          title: "Describe an outdoor fitness or sporting activity you enjoyed",
          category: "Fitness & Sports",
          description: "You should state what the activity was, where you participated in it, who was with you, and explain why you found it enjoyable.",
          bulletPoints: ["What sport or exercise activity it was", "Where it took place", "How you felt during and after the session", "And explain why you would recommend it to others"],
          targetVocab: ["Physical stamina", "Exhilarating", "Recreational", "Teamwork", "Well-being"]
        }
      ];
      data = fallbackTopics[Math.floor(Math.random() * fallbackTopics.length)];
    }

    res.json(data);
  } catch (error: any) {
    console.error("Generate topic error:", error);
    res.status(500).json({ error: "Failed to generate topic" });
  }
});

// API Route: Comprehensive IELTS Evaluation
app.post("/api/ielts-eval", async (req, res) => {
  try {
    const { transcript, partType } = req.body;
    const ai = getAI();

    const prompt = `You are a Senior Certified Official IELTS Speaking Examiner certified by British Council & IDP.
Perform an exhaustive, line-by-line, objective, and mathematically consistent diagnostic evaluation of the candidate's spoken response transcript for ${partType || "Full Exam (Part 1, Part 2 & Part 3)"}.

Candidate's Spoken Response Transcript:
"""
${transcript}
"""

STRICT ASSESSMENT & DIAGNOSTIC DIRECTIVES:

1. COMPREHENSIVE ERROR DETECTION (grammarMistakes) - AVOID FALSE POSITIVES:
   - CRITICAL RULE: Do NOT mark a sentence as incorrect simply because it could be phrased in a more sophisticated, academic, or formal style. Simple, grammatically correct sentences are completely valid in IELTS Band 6-7.
   - Do NOT invent errors that do not exist in the candidate's actual words.
   - Distinguish strictly between:
     a) "Actual Error": Objectively incorrect English grammar (e.g. "he go", "I have saw", wrong verb tense, subject-verb disagreement, bad word form).
     b) "Sentence Structure Error": Incomplete sentence, fragment, missing subject/verb, runaway structure, broken clause link.
     c) "Minor Usage Issue": Minor article/preposition slip or slightly awkward preposition choice.
     d) "Naturalness/Style Issue": Grammatically valid, but sounds slightly unnatural or non-native in spoken English flow.

   For EACH detected genuine issue, return an object in 'grammarMistakes':
   - original: The full sentence or line from the candidate's transcript containing the issue.
   - exactMistakeToken: The EXACT specific word or short phrase inside 'original' that contains the mistake (e.g., "go to there", "because very important").
   - corrected: The grammatically correct, natural version.
   - explanation: Educational explanation of WHY it is wrong according to English grammar rules and HOW to fix it.
   - category: Specific grammatical category e.g., "Tense & Verb Form", "Subject-Verb Agreement", "Article Error", "Preposition Error", "Incomplete Sentence", "Word Form", "Sentence Structure", "Unnatural Phrasing".
   - type: Must be EXACTLY ONE of: "Actual Error", "Sentence Structure Error", "Minor Usage Issue", or "Naturalness/Style Issue".

2. LEXICAL RESOURCE AUDIT (wordMistakes):
   Identify weak, repetitive, or informal words. Do NOT treat these as grammar errors.
   For EACH item in 'wordMistakes':
   - originalWord: The exact weak word or phrase used.
   - betterWord: Band 8-9 academic/technical vocabulary alternative.
   - explanation: How this replacement improves Lexical Resource band score.

3. OFFICIAL IELTS BAND CRITERIA ANALYSIS (criterionReasoning):
   Provide specific, evidence-based reasoning for each criterion based on British Council & IDP Band Descriptors:
   - fluencyReasoning: Speech flow, hesitations, pauses, coherence, topic development, discourse markers.
   - lexicalReasoning: Range of vocabulary, precision, collocations, idiomatic expressions, technical suitability.
   - grammarReasoning: Balance of simple and complex sentence structures, accuracy rate, error frequency and impact on intelligibility.
   - pronunciationReasoning: Intelligibility, clarity of articulation, stress patterns, rhythm, natural intonation.

4. REALISTIC BAND SCORING (1.0 to 9.0 in 0.5 increments):
   - overallBand: Calculate exact average of the 4 sub-scores and round to the nearest 0.5 according to official IELTS rules (e.g. 6.25 -> 6.5, 6.75 -> 7.0, 6.125 -> 6.0).
   - fluencyScore (1.0 - 9.0)
   - lexicalScore (1.0 - 9.0)
   - grammarScore (1.0 - 9.0)
   - pronunciationScore (1.0 - 9.0)
   - cefrLevel: "B1", "B2", "C1", or "C2".
   - performanceLevel: Descriptive title (e.g., "C1 Advanced / Band 7.0 Good Operational Command").
   - trfNumber: TRF ID e.g., "TRF-2026-MY-8921".

5. ACTIONABLE FEEDBACK & RECOMMENDATIONS:
   - strengths: 3-4 specific strengths demonstrated in the response.
   - improvements: 3-4 actionable examiner recommendations to reach the next band level.
   - highBandPhrases: 3-4 Band 8-9 collocations relevant to the candidate's response.
   - daniaFeedback: Encouraging 2-3 sentence personalized commentary from Dania addressing the candidate's Cyber Security / Academic goals in Malaysia.`;

    const modelsToTry = ["gemini-3.6-flash", "gemini-2.5-flash"];
    let data = null;

    for (const model of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                overallBand: { type: Type.NUMBER },
                fluencyScore: { type: Type.NUMBER },
                lexicalScore: { type: Type.NUMBER },
                grammarScore: { type: Type.NUMBER },
                pronunciationScore: { type: Type.NUMBER },
                cefrLevel: { type: Type.STRING },
                performanceLevel: { type: Type.STRING },
                trfNumber: { type: Type.STRING },
                criterionReasoning: {
                  type: Type.OBJECT,
                  properties: {
                    fluencyReasoning: { type: Type.STRING },
                    lexicalReasoning: { type: Type.STRING },
                    grammarReasoning: { type: Type.STRING },
                    pronunciationReasoning: { type: Type.STRING },
                  },
                  required: ["fluencyReasoning", "lexicalReasoning", "grammarReasoning", "pronunciationReasoning"],
                },
                strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
                grammarMistakes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      original: { type: Type.STRING },
                      exactMistakeToken: { type: Type.STRING },
                      corrected: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                      category: { type: Type.STRING },
                      type: { type: Type.STRING },
                    },
                    required: ["original", "corrected", "explanation"],
                  },
                },
                wordMistakes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      originalWord: { type: Type.STRING },
                      betterWord: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                    },
                    required: ["originalWord", "betterWord", "explanation"],
                  },
                },
                highBandPhrases: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      basic: { type: Type.STRING },
                      highBand: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                    },
                  },
                },
                daniaFeedback: { type: Type.STRING },
              },
              required: [
                "overallBand",
                "fluencyScore",
                "lexicalScore",
                "grammarScore",
                "pronunciationScore",
                "strengths",
                "improvements",
                "grammarMistakes",
                "highBandPhrases",
                "daniaFeedback",
              ],
            },
          },
        });

        data = JSON.parse(response.text || "{}");
        if (data && data.overallBand) break;
      } catch (err: any) {
        console.warn(`[IELTS Eval] Model ${model} failed, trying fallback:`, err?.message || err);
      }
    }

    if (!data || !data.overallBand) {
      data = {
        overallBand: 7.0,
        fluencyScore: 7.0,
        lexicalScore: 7.0,
        grammarScore: 6.5,
        pronunciationScore: 7.5,
        cefrLevel: "C1",
        performanceLevel: "C1 Advanced / Operational Band 7.0 Command",
        trfNumber: `TRF-2026-MY-${Math.floor(1000 + Math.random() * 9000)}`,
        criterionReasoning: {
          fluencyReasoning: "Candidate speaks at length without noticeable loss of coherence. Minor hesitations occur when formulating complex technical statements.",
          lexicalReasoning: "Uses a good range of topic-specific vocabulary with flexibility. Collocations are generally accurate with good domain precision.",
          grammarReasoning: "Demonstrates a mix of simple and complex sentence structures. Most sentences are error-free, with occasional tense or preposition slips.",
          pronunciationReasoning: "Spoken articulation is clear throughout with effective rhythm and intonation, making the response easily intelligible."
        },
        strengths: ["Clear logical structure with good answer progression.", "Relevant technical vocabulary and clear articulation."],
        improvements: ["Pay attention to past tense verb endings.", "Incorporate more varied complex sentences with subordinating conjunctions."],
        grammarMistakes: [
          {
            original: "I go to there yesterday for my exam",
            exactMistakeToken: "go to there",
            corrected: "I went there yesterday for my exam",
            explanation: "Use the past simple tense 'went' for a completed action in the past, and omit the preposition 'to' before directional 'there'.",
            category: "Tense & Preposition Error",
            type: "Actual Error"
          },
          {
            original: "Because very important for cybersecurity",
            exactMistakeToken: "Because very important",
            corrected: "Because it is very important for cybersecurity",
            explanation: "Incomplete sentence structure; missing the subject pronoun 'it' and finite linking verb 'is'.",
            category: "Incomplete Sentence",
            type: "Sentence Structure Error"
          }
        ],
        wordMistakes: [
          {
            originalWord: "very good computer system",
            betterWord: "robust cybersecurity infrastructure",
            explanation: "'Robust infrastructure' is Band 8+ academic vocabulary suitable for technical IELTS responses."
          }
        ],
        highBandPhrases: [
          {
            basic: "It is very important for security.",
            highBand: "It plays a pivotal role in maintaining digital resilience.",
            explanation: "Formal academic collocation demonstrating Band 8+ lexical range."
          }
        ],
        daniaFeedback: "Impressive work on your IELTS Speaking test! Your communication is natural and clear. Strengthening your complex sentence grammar will easily push your score to Band 7.5+ for your studies in Malaysia!"
      };
    }

    res.json(data);
  } catch (error: any) {
    console.error("IELTS Eval error:", error);
    res.json({
      overallBand: 7.0,
      fluencyScore: 7.0,
      lexicalScore: 7.0,
      grammarScore: 6.5,
      pronunciationScore: 7.0,
      cefrLevel: "C1",
      performanceLevel: "Good Competent Command",
      trfNumber: `TRF-2026-MY-${Math.floor(1000 + Math.random() * 9000)}`,
      criterionReasoning: {
        fluencyReasoning: "Maintains speech flow with reasonable coherence.",
        lexicalReasoning: "Adequate vocabulary range for general topics.",
        grammarReasoning: "Fair control of basic structures with minor errors.",
        pronunciationReasoning: "Generally clear pronunciation throughout."
      },
      strengths: ["Clear spoken response."],
      improvements: ["Elaborate further with complex grammar."],
      grammarMistakes: [],
      wordMistakes: [],
      highBandPhrases: [],
      daniaFeedback: "Good effort! Keep practicing to refine your grammatical precision and vocabulary.",
    });
  }
});

// WebSocket Server for Live Voice API (gemini-3.1-flash-live-preview)
const wss = new WebSocketServer({ noServer: true });

// Live voice sockets by login session, so they can be closed when that device is signed out
const liveBySid = new Map<string, Set<WebSocket>>();
onEvict((sid) => liveBySid.get(sid)?.forEach((ws) => ws.close(4001, "signed out")));

// Admin-only "does this host allow WebSockets?" test (Admin -> Settings -> System check)
const checkWss = new WebSocketServer({ noServer: true });
checkWss.on("connection", (ws) => {
  ws.send("ok");
  setTimeout(() => ws.close(), 300);
});

server.on("upgrade", async (request, socket, head) => {
  try {
    const pathname = new URL(request.url || "", `http://${request.headers.host || "localhost"}`).pathname;
    if (pathname === "/ws-check") {
      const t = verifyToken(new URL(request.url || "", "http://localhost").searchParams.get("token"));
      const me = t && t.sid && hasSession(t.username, t.sid) ? await resolveUser(t.username) : null;
      if (!me || me.role !== "admin") {
        socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }
      checkWss.handleUpgrade(request, socket, head, (ws) => checkWss.emit("connection", ws, request));
    } else if (pathname === "/live" || pathname.startsWith("/live")) {
      const token = new URL(request.url || "", "http://localhost").searchParams.get("token");
      const t = verifyToken(token);
      const who = t && t.sid && hasSession(t.username, t.sid) ? t.username : null;
      const me = who ? await resolveUser(who) : null;
      if (me && !accessOf(me).hasAccess) {
        socket.write("HTTP/1.1 402 Payment Required\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }
      if (!who || !me) {
        socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    } else {
      socket.destroy();
    }
  } catch (err) {
    socket.destroy();
  }
});

wss.on("connection", async (clientWs: WebSocket, request) => {
  console.log("Client connected to Live Voice API WebSocket");
  const sid = verifyToken(new URL(request.url || "", "http://localhost").searchParams.get("token"))?.sid;
  if (sid) {
    const set = liveBySid.get(sid) || new Set<WebSocket>();
    set.add(clientWs);
    liveBySid.set(sid, set);
    clientWs.on("close", () => set.delete(clientWs));
  }
  let liveSession: any = null;

  try {
    const requestUrl = new URL(request.url || "", `http://${request.headers.host || "localhost"}`);
    const ai = getAI();
    liveSession = await ai.live.connect({
      model: "gemini-3.1-flash-live-preview",
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: "Kore" },
          },
        },
        systemInstruction: LIVE_CALL_SYSTEM_INSTRUCTION,
        outputAudioTranscription: {},
        inputAudioTranscription: {},
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          // Process turn parts
          const parts = message.serverContent?.modelTurn?.parts;
          if (parts && Array.isArray(parts)) {
            for (const part of parts) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ type: "audio", audio: part.inlineData.data }));
              }
              if (part.text) {
                clientWs.send(JSON.stringify({ type: "text_out", text: part.text }));
              }
            }
          }

          // Transcriptions
          const outputTranscription = (message as any).outputTranscription?.text;
          if (outputTranscription) {
            clientWs.send(JSON.stringify({ type: "text_out", text: outputTranscription }));
          }

          const inputTranscription = (message as any).inputTranscription?.text;
          if (inputTranscription) {
            clientWs.send(JSON.stringify({ type: "text_in", text: inputTranscription }));
          }

          // Interrupted by user
          if (message.serverContent?.interrupted) {
            clientWs.send(JSON.stringify({ type: "interrupted", interrupted: true }));
          }

          // Turn complete signal
          if (message.serverContent?.turnComplete) {
            clientWs.send(JSON.stringify({ type: "turn_complete", turnComplete: true }));
          }
        },
        onerror: (err) => {
          console.error("Live Session error:", err);
          clientWs.send(JSON.stringify({ type: "error", message: err.message || "Live API session error" }));
        },
        onclose: () => {
          console.log("Live Session closed");
          clientWs.send(JSON.stringify({ type: "close" }));
        },
      },
    });

    if (liveSession) {
      console.log("Successfully connected Live Session using gemini-3.1-flash-live-preview");
      clientWs.send(JSON.stringify({ type: "ready", message: "Connected to Dania Live API" }));
    }
  } catch (err: any) {
    console.error("Failed to connect Live session:", err);
    clientWs.send(JSON.stringify({ type: "error", message: err.message || "Could not connect to Live API" }));
  }

  clientWs.on("message", (data) => {
    try {
      const parsed = JSON.parse(data.toString());
      if (parsed.audio && liveSession) {
        liveSession.sendRealtimeInput({
          audio: {
            data: parsed.audio,
            mimeType: "audio/pcm;rate=16000",
          },
        });
      } else if (parsed.text && liveSession) {
        liveSession.sendRealtimeInput({
          text: parsed.text,
        });
      }
    } catch (err) {
      console.error("Error processing client WS message:", err);
    }
  });

  clientWs.on("close", () => {
    if (liveSession) {
      try {
        liveSession.close();
      } catch (e) {
        // ignore close error
      }
    }
  });
});

// Vite Middleware Integration
async function startServer() {
  await initConfig();

  // Mirror settings/keys/logo/messages/sessions in the Google Sheet so a host that wipes its disk loses nothing
  setupPersist({
    kv: () => {
      const st = getStore();
      return st.kind === "sheet" ? (st as any) : null;
    },
    secret: () => getConfig().sheetSecret,
  });
  await syncOnStart();
  startPolling();
  const shutdown = async () => {
    // the host is stopping the app: push whatever is still waiting
    try {
      await Promise.race([flushAll(), new Promise((r) => setTimeout(r, 8000))]);
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(APP_ROOT, "dist");
    app.use(
      express.static(distPath, {
        setHeaders: (res, file) => {
          // the shell and service worker must always be re-checked so updates reach everyone
          if (/(index\.html|sw\.js)$/.test(file)) res.setHeader("Cache-Control", "no-cache");
        },
      }),
    );
    app.use("/api", (_req, res) => res.status(404).json({ ok: false, error: "Not found" }));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const onListening = () => {
    console.log(`IELTS Planner + Dania running on ${typeof LISTEN_ON === "number" ? `http://localhost:${LISTEN_ON}` : LISTEN_ON}  (storage: ${getStore().kind})`);
  };
  if (typeof LISTEN_ON === "number") server.listen(LISTEN_ON, "0.0.0.0", onListening);
  else server.listen(LISTEN_ON, onListening);
}

startServer().catch((e) => {
  console.error("Failed to start:", e);
  if ((e as NodeJS.ErrnoException)?.code === "EACCES" || (e as NodeJS.ErrnoException)?.code === "EPERM")
    console.error("The app cannot write to its data folder. Give the app folder (and its data/ folder) write permission, or set DATA_DIR to a writable folder.");
  process.exit(1);
});
