import { z } from 'zod';
import { route, body, requireUser, rateLimit, HttpError } from '../../../lib/api';
import { GoogleGenAI } from '@google/genai';

// ---- Safety utilities ----------------------------------------------
// Very basic emergency keyword lists – can be extended.
const emergencyKeywordsEN = [
  'chest pain',
  'shortness of breath',
  'difficulty breathing',
  'severe headache',
  'stroke',
  'heart attack',
  'bleeding',
  'cough',
  'burn',
  'pain',
  'unable to swallow',
  'emergency',
];
const emergencyKeywordsBN = [
  'বুক ব্যথা',
  'শ্বাসকষ্ট',
  'মাথা ব্যথা',
  'স্ট্রোক',
  'হৃদরোগ',
  'রক্তপাত',
  'কাশি',
  'পুড়ে যাওয়া',
  'ব্যথা',
  'চোখ',
  'জরুরি',
];

function containsEmoji(message: string, keywords: string[]): boolean {
  return keywords.some(k => message.toLowerCase().includes(k));
}
/** Return a fixed emergency response if any keyword is detected. */
function detectEmergency(msg: string): string | undefined {
  const lower = msg.toLowerCase();
  if (containsEmoji(lower, emergencyKeywordsEN)) {
    return 'This sounds like a potential medical emergency. Please call 911 or go to the nearest emergency department immediately. This assistant cannot replace professional medical advice.';
  }
  if (containsEmoji(lower, emergencyKeywordsBN)) {
    return 'এটা মনে হচ্ছে জরুরি চিকিৎসা প্রয়োজন হতে পারে। অনুগ্রহ করে ৯১১ নম্বরে কল করুন অথবা নিকটবর্তী জরুরি বিভাগে যান। এই সহকারী পেশাদার চিকিৎসা পরামর্শের বিকল্প নয়।';
  }
  return undefined;
}

// ---- Route handler -----------------------------------------------------
const requestSchema = z.object({
  text: z.string().min(1).max(1000),
  chatHistory: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().min(1).max(1000),
      })
    )
    .max(20)
    .optional(),
});

export const POST = route(async (req) => {
  // Auth: only patients
  const user = await requireUser(['patient']);
  rateLimit(`assistant:${user.id}`, 60, 60 * 1000); // 60 req/min

  const { text, chatHistory = [] } = await body(req, requestSchema);

  // Emergency safety – returns early if detected
  const emergencyNotice = detectEmergency(text);
  if (emergencyNotice) {
    return { ok: true, text: emergencyNotice };
  }

  // --- Gemini integration ---
  const apiKey = process.env.GEMINI_API_KEY;
  const modelName = process.env.GEMINI_MODEL ?? 'gemini-3.8-flash';
  if (!apiKey) {
    throw new HttpError(500, 'Gemini API key not configured in environment');
  }

  const genAI = new GoogleGenAI({ apiKey });
  // @ts-ignore
const model = genAI.getGenerativeModel({ model: modelName });

  // Build chat structure for Gemini
  const messages = [
    {
      role: 'system',
      parts: [
        {
          text: 'You are an AI healthcare assistant. Provide general health information and symptom guidance. Do not diagnose or prescribe medication. Encourage users to consult qualified healthcare professionals. Respond in the same language as the user. Keep responses brief and accessible for patients. Always state that you are an AI assistant, not a doctor.',
        },
      ],
    },
    // previous conversation
    ...chatHistory.map((m) => ({ role: m.role as any, parts: [{ text: m.text }] })),
    { role: 'user', parts: [{ text }] },
  ];

  try {
    const result = await model.generateContent(messages);
    const aiContent = result.response;
    const reply = aiContent.text();
    if (!reply) {
      throw new Error('Empty reply from Gemini');
    }
    return { ok: true, text: reply };
  } catch (e: any) {
    console.error('[Gemini error]', e);
    throw new HttpError(502, 'AI service unavailable', e?.message);
  }
});
