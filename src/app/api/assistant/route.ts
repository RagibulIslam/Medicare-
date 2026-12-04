import { z } from 'zod';
import { route, body, requireUser, rateLimit, HttpError } from '../../../lib/api';
import { decryptField, encryptField } from '../../../lib/crypto';
import { dbResult, getSupabase } from '../../../lib/db';
import { GoogleGenAI, type Content, type GenerateContentResponse } from '@google/genai';

const messageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().min(1).max(20000),
});
const messagesSchema = z.array(messageSchema).max(20);
const requestSchema = z.object({
  text: z.string().trim().min(1).max(1000),
});

type ChatMessage = z.infer<typeof messageSchema>;
type ChatStreamEvent = { text?: string; done?: boolean; error?: string };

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

function detectEmergency(message: string): string | undefined {
  const lower = message.toLowerCase();
  const emergencyNumber = process.env.EMERGENCY_NUMBER ?? '999';
  if (emergencyKeywordsEN.some((keyword) => lower.includes(keyword))) {
    return `This sounds like a potential medical emergency. Please call ${emergencyNumber} or go to the nearest emergency department immediately. This assistant cannot replace professional medical advice.`;
  }
  if (emergencyKeywordsBN.some((keyword) => lower.includes(keyword))) {
    return `এটা মনে হচ্ছে জরুরি চিকিৎসা প্রয়োজন হতে পারে। অনুগ্রহ করে ${emergencyNumber} নম্বরে কল করুন অথবা নিকটবর্তী জরুরি বিভাগে যান। এই সহকারী পেশাদার চিকিৎসা পরামর্শের বিকল্প নয়।`;
  }
  return undefined;
}

async function loadMessages(userId: string): Promise<ChatMessage[]> {
  const row = await dbResult(
    getSupabase()
      .from('assistant_conversations')
      .select('messages')
      .eq('userId', userId)
      .maybeSingle(),
  );
  const serialized = decryptField(row?.messages);
  return serialized ? messagesSchema.parse(JSON.parse(serialized)) : [];
}

async function saveMessages(userId: string, messages: ChatMessage[]): Promise<void> {
  const encrypted = encryptField(JSON.stringify(messages));
  if (!encrypted) throw new Error('Unable to encrypt assistant conversation');
  await dbResult(
    getSupabase()
      .from('assistant_conversations')
      .upsert(
        { userId, messages: encrypted, updatedAt: new Date().toISOString() },
        { onConflict: 'userId' },
      ),
  );
}

function geminiErrorMessage(error: unknown): string {
  const statusCode =
    typeof error === 'object' &&
    error !== null &&
    'statusCode' in error &&
    typeof error.statusCode === 'number'
      ? error.statusCode
      : undefined;
  if (statusCode === 400) return 'Gemini rejected the request. Check GEMINI_API_KEY and GEMINI_MODEL.';
  if (statusCode === 401) return 'Gemini rejected the API key. Check GEMINI_API_KEY.';
  if (statusCode === 403) return 'Gemini denied this request. Check the API key restrictions and project access.';
  if (statusCode === 404) return 'Gemini model not found. Check GEMINI_MODEL.';
  if (statusCode === 429) return 'Gemini request limit reached. Check the Google AI quota or try again later.';
  if (statusCode !== undefined && statusCode >= 500) return 'Gemini is temporarily unavailable. Please try again later.';
  return 'AI service unavailable';
}

function eventResponse(stream: ReadableStream<Uint8Array>): Response {
  return new Response(stream, {
    headers: {
      'Cache-Control': 'no-cache, no-transform',
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export const GET = route(async () => {
  const user = await requireUser(['patient']);
  return { messages: await loadMessages(user.id) };
});

export const DELETE = route(async () => {
  const user = await requireUser(['patient']);
  await dbResult(
    getSupabase()
      .from('assistant_conversations')
      .delete()
      .eq('userId', user.id),
  );
  return { ok: true };
});

export const POST = route(async (req) => {
  const user = await requireUser(['patient']);
  rateLimit(`assistant:${user.id}`, 60, 60 * 1000);
  const { text } = await body(req, requestSchema);
  const history = await loadMessages(user.id);

  const emergencyNotice = detectEmergency(text);
  if (emergencyNotice) {
    return { ok: true, text: emergencyNotice };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  const modelName = process.env.GEMINI_MODEL ?? 'gemini-3.5-flash';
  if (!apiKey) {
    throw new HttpError(500, 'Gemini API key not configured in environment');
  }

  const genAI = new GoogleGenAI({ apiKey });
  const contents: Content[] = [
    ...history.map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.text }],
    })),
    { role: 'user', parts: [{ text }] },
  ];

  let generated: AsyncGenerator<GenerateContentResponse> | undefined;
  const fallbackModel = 'gemini-3.5-flash';
  const modelCandidates = modelName === fallbackModel ? [modelName] : [modelName, fallbackModel];
  let lastError: unknown;
  for (const candidate of modelCandidates) {
    try {
      generated = await genAI.models.generateContentStream({
        model: candidate,
        contents,
        config: {
          systemInstruction: 'You are an AI healthcare assistant. Provide general health information and symptom guidance. Do not diagnose or prescribe medication. Encourage users to consult qualified healthcare professionals. Respond in the same language as the user. Keep responses brief and accessible for patients. Always state that you are an AI assistant, not a doctor.',
        },
      });
      break;
    } catch (error: unknown) {
      lastError = error;
      console.error(`[Gemini error: ${candidate}]`, error);
    }
  }
  if (!generated) {
    throw new HttpError(502, geminiErrorMessage(lastError));
  }

  const encoder = new TextEncoder();
  const responseStream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: ChatStreamEvent) => {
        if (controller.desiredSize !== null) {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        }
      };
      const close = () => {
        if (controller.desiredSize !== null) controller.close();
      };

      const chunks: string[] = [];
      try {
        for await (const response of generated) {
          const chunk = response.text;
          if (!chunk) continue;
          chunks.push(chunk);
          emit({ text: chunk });
        }
      } catch (error: unknown) {
        console.error('[Gemini stream error]', error);
        emit({ error: geminiErrorMessage(error) });
        close();
        return;
      }

      const reply = chunks.join('');
      if (!reply.trim()) {
        emit({ error: 'Gemini returned an empty response. Please try again.' });
        close();
        return;
      }

      const updatedMessages = [
        ...history,
        { role: 'user' as const, text },
        { role: 'assistant' as const, text: reply },
      ].slice(-20);
      try {
        await saveMessages(user.id, updatedMessages);
      } catch (error: unknown) {
        console.error('[Assistant conversation save failed]', error);
        emit({ error: 'The reply could not be saved. Check your connection and try again.' });
        close();
        return;
      }

      emit({ done: true });
      close();
    },
  });

  return eventResponse(responseStream);
});
