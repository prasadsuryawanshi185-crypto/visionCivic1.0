import { GoogleGenerativeAI } from '@google/generative-ai';
import fs from 'fs';
import { AIAnalysisResult, IssueCategory, IssueSeverity } from '../types/index.js';
import { departmentForCategory, normalizeCategory } from '../utils/geo.js';

const MODEL_NAME = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const GEMINI_TIMEOUT_MS = 45000;

export type FallbackReason =
  | 'missing-api-key'
  | 'missing-image-file'
  | 'timeout'
  | 'quota-exceeded'
  | 'invalid-response'
  | 'api-error'
  | null;

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('GEMINI_TIMEOUT')), ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function classifyGeminiError(err: unknown): Exclude<FallbackReason, null> {
  const msg = String(err instanceof Error ? err.message : err).toLowerCase();
  if (msg.includes('gemini_timeout') || msg.includes('timeout') || msg.includes('abort')) return 'timeout';
  if (msg.includes('429') || msg.includes('quota') || msg.includes('resource_exhausted')) return 'quota-exceeded';
  if (err instanceof SyntaxError || msg.includes('json') || msg.includes('invalid')) return 'invalid-response';
  return 'api-error';
}

export async function analyzeImageWithGemini(
  filePath?: string,
  fileMimeType: string = 'image/jpeg',
  hintText?: string
): Promise<AIAnalysisResult & { fallbackReason?: FallbackReason }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return { ...getFallbackAIAnalysis(hintText, filePath), fallbackReason: 'missing-api-key' };
  }
  if (!filePath || !fs.existsSync(filePath)) {
    return { ...getFallbackAIAnalysis(hintText, filePath), fallbackReason: 'missing-image-file' };
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: MODEL_NAME });

    const imageBuffer = fs.readFileSync(filePath);
    const base64Image = imageBuffer.toString('base64');

    const prompt = `
You are an expert civil infrastructure inspection AI for a municipal platform called CivicSense.
Analyze this public infrastructure photograph carefully. User context hint (optional): "${hintText || 'none'}".

Choose "issueType" strictly from:
- "Potholes and Damaged Roads"
- "Garbage Accumulation"
- "Waterlogging"
- "Drainage Problems"
- "Damaged Streetlights"
- "Water Supply Problems"
- "Broken Footpaths"
- "Public Property Damage"
- "Open Manholes"
- "Other Infrastructure Problems"

Respond ONLY with valid raw JSON (no markdown fences):
{
  "issueType": "...",
  "title": "Concise 5-8 word issue title",
  "confidence": number between 0.50 and 0.99,
  "severity": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "description": "Concise objective technical summary of visible defect",
  "visibleDamage": ["visible defect 1", "visible defect 2"],
  "recommendedAction": "Initial repair/inspection action",
  "riskFactors": ["public safety risk 1", "risk 2"],
  "riskScore": integer 0-100
}
`;

    const result = await withTimeout(
      model.generateContent([
        prompt,
        { inlineData: { data: base64Image, mimeType: fileMimeType } },
      ]),
      GEMINI_TIMEOUT_MS
    );

    const rawText = result.response.text()?.trim() || '';
    if (!rawText) throw new Error('Empty invalid Gemini response');
    const cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleaned) as Partial<AIAnalysisResult>;
    if (!parsed || typeof parsed !== 'object' || !parsed.issueType) {
      throw new Error('Invalid JSON structure from Gemini');
    }

    const category = normalizeCategory(parsed.issueType);
    const dept = departmentForCategory(category);

    return {
      issueType: category,
      title: parsed.title || `${category} Reported`,
      confidence:
        typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
          ? Number(Math.min(0.99, Math.max(0.5, parsed.confidence)).toFixed(2))
          : 0.85,
      severity: (['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(String(parsed.severity))
        ? parsed.severity
        : 'HIGH') as IssueSeverity,
      description: parsed.description || 'Infrastructure defect identified via Gemini Vision analysis.',
      visibleDamage: Array.isArray(parsed.visibleDamage) ? parsed.visibleDamage.slice(0, 6) : ['Surface defect detected'],
      department: dept.name,
      recommendedAction: parsed.recommendedAction || 'Dispatch field engineer for verification and repair.',
      riskFactors: Array.isArray(parsed.riskFactors) ? parsed.riskFactors.slice(0, 6) : ['Public safety hazard'],
      riskScore:
        typeof parsed.riskScore === 'number' && Number.isFinite(parsed.riskScore)
          ? Math.min(100, Math.max(0, Math.round(parsed.riskScore)))
          : 75,
      isDemoMode: false,
      provider: 'gemini-vision',
      fallbackReason: null,
    };
  } catch (error) {
    const reason = classifyGeminiError(error);
    console.warn(`Gemini Vision fallback (${reason}):`, error instanceof Error ? error.message : error);
    return { ...getFallbackAIAnalysis(hintText, filePath), fallbackReason: reason };
  }
}

export function getFallbackAIAnalysis(hintText?: string, filePath?: string): AIAnalysisResult {
  const hint = `${hintText || ''} ${filePath || ''}`.toLowerCase();

  const presets: Record<string, Omit<AIAnalysisResult, 'isDemoMode' | 'provider' | 'confidence'>> = {
    pothole: {
      issueType: 'Potholes and Damaged Roads',
      title: 'Deep Asphalt Pothole on Carriageway',
      severity: 'HIGH',
      description: 'Severe surface asphalt disintegration with exposed sub-base depression (~85cm wide, 11cm deep) along an active traffic lane.',
      visibleDamage: ['Exposed aggregate sub-base', 'Raveled bitumen perimeter', 'Depression pooling water'],
      department: 'Public Works Department (PWD)',
      recommendedAction: 'Hot-mix asphalt patch fill with edge squaring, tack coat, and mechanical compaction.',
      riskFactors: ['High two-wheeler balance-loss risk', 'Tyre/axle damage hazard', 'Rainwater infiltration eroding roadbed'],
      riskScore: 84,
    },
    drain: {
      issueType: 'Drainage Problems',
      title: 'Blocked Stormwater Drain Gully',
      severity: 'CRITICAL',
      description: 'Choked stormwater catch pit with accumulated silt and plastic waste causing runoff spillover onto pedestrian walkway.',
      visibleDamage: ['Obstructed grate inlet', 'Silt accumulation', 'Foul runoff spillover'],
      department: 'Stormwater & Drainage Board',
      recommendedAction: 'Deploy hydraulic suction jetting machine and clear inlet trash screen immediately.',
      riskFactors: ['Contaminated runoff health hazard', 'Pedestrian slip danger', 'Localized road flooding risk'],
      riskScore: 90,
    },
    waterlog: {
      issueType: 'Waterlogging',
      title: 'Roadway Waterlogging & Standing Runoff',
      severity: 'CRITICAL',
      description: 'Deep standing water (~25cm) covering carriageway lane indicating downstream culvert blockage or pump failure.',
      visibleDamage: ['Submerged road surface', 'Obscured curb edge', 'Stagnant pooling'],
      department: 'Disaster & Flood Response Cell',
      recommendedAction: 'Deploy mobile dewatering pump and clear downstream outfall screen.',
      riskFactors: ['Vehicle engine stalling', 'Traffic corridor bottleneck', 'Hidden open manhole danger'],
      riskScore: 92,
    },
    light: {
      issueType: 'Damaged Streetlights',
      title: 'Non-Functional Streetlight Luminaire',
      severity: 'HIGH',
      description: 'Outage on arterial LED luminaire pole creating a dark crossing corridor for nighttime pedestrians and motorists.',
      visibleDamage: ['Dark luminaire fixture', 'Suspected driver/relay failure'],
      department: 'Electrical Utilities Department',
      recommendedAction: 'Inspect feeder relay, replace LED driver module, and verify dusk-to-dawn photocell.',
      riskFactors: ['Nighttime pedestrian visibility hazard', 'Urban security vulnerability'],
      riskScore: 76,
    },
    garbage: {
      issueType: 'Garbage Accumulation',
      title: 'Uncollected Solid Waste Black Spot',
      severity: 'HIGH',
      description: 'Accumulated mixed municipal solid waste spilling onto footpath and adjacent stormwater gutter.',
      visibleDamage: ['Overflowing waste heap', 'Plastic litter scatter near drain'],
      department: 'Solid Waste Management Dept',
      recommendedAction: 'Clear with tipper compactor, sanitize spot, and assign scheduled pickup monitoring.',
      riskFactors: ['Vector-borne health risk', 'Drain clogging downhill during rain'],
      riskScore: 74,
    },
    manhole: {
      issueType: 'Open Manholes',
      title: 'Open / Missing Manhole Cover Hazard',
      severity: 'CRITICAL',
      description: 'Unprotected manhole opening on public right-of-way posing immediate fall and vehicle entrapment risk.',
      visibleDamage: ['Missing locking lid', 'Exposed shaft rim'],
      department: 'Stormwater & Drainage Board',
      recommendedAction: 'Place emergency reflective barricades immediately and fit locking ductile-iron cover.',
      riskFactors: ['Severe fatal fall hazard', 'Zero visibility when submerged in rain'],
      riskScore: 96,
    },
    footpath: {
      issueType: 'Broken Footpaths',
      title: 'Collapsed Footpath Concrete Slabs',
      severity: 'MEDIUM',
      description: 'Displaced and cracked sidewalk slabs disrupting safe pedestrian movement and accessibility.',
      visibleDamage: ['Cracked concrete slab', 'Uneven edge displacement'],
      department: 'Public Works Department (PWD)',
      recommendedAction: 'Replace cracked precast slabs and realign tactile accessibility tiles.',
      riskFactors: ['Pedestrian trip hazard', 'Forces pedestrians onto vehicle lane'],
      riskScore: 62,
    },
    water: {
      issueType: 'Water Supply Problems',
      title: 'Active Water Supply Pipe Leakage',
      severity: 'HIGH',
      description: 'Clean potable water leaking continuously from a pressurized roadside supply main joint.',
      visibleDamage: ['Pressurized joint seepage', 'Eroding shoulder soil'],
      department: 'Water Supply & Sewerage Board',
      recommendedAction: 'Isolate valve, repair flange collar, pressure test, and restore trench.',
      riskFactors: ['Potable water loss', 'Subgrade erosion risking road collapse'],
      riskScore: 79,
    },
  };

  let picked = presets.pothole;
  if (hint.includes('manhole')) picked = presets.manhole;
  else if (hint.includes('waterlog') || hint.includes('flood')) picked = presets.waterlog;
  else if (hint.includes('drain') || hint.includes('sewer') || hint.includes('gully')) picked = presets.drain;
  else if (hint.includes('light') || hint.includes('lamp') || hint.includes('dark')) picked = presets.light;
  else if (hint.includes('garbage') || hint.includes('waste') || hint.includes('trash')) picked = presets.garbage;
  else if (hint.includes('footpath') || hint.includes('sidewalk') || hint.includes('slab')) picked = presets.footpath;
  else if (hint.includes('pipe') || hint.includes('leak') || hint.includes('water supply')) picked = presets.water;

  return {
    ...picked,
    confidence: 0.91,
    isDemoMode: true,
    provider: 'demo-fallback',
  };
}

export interface RepairComparisonResult {
  status: 'AI_LIKELY_RESOLVED' | 'AI_INCONCLUSIVE';
  aiConfidence: number;
  aiSummary: string;
  remainingConcerns: string[];
  humanReviewRequired: boolean;
  isDemoMode: boolean;
  fallbackReason?: FallbackReason;
}

export async function compareRepairImagesWithAI(params: {
  category: IssueCategory;
  beforePath?: string;
  afterPath?: string;
  repairNotes?: string;
}): Promise<RepairComparisonResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return buildFallbackComparison(params.category, 'missing-api-key');
  }
  if (!params.afterPath || !fs.existsSync(params.afterPath)) {
    return buildFallbackComparison(params.category, 'missing-image-file');
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: MODEL_NAME });
    const parts: Array<string | { inlineData: { data: string; mimeType: string } }> = [
      `Compare the repair completion photo for a "${params.category}" municipal issue. Contractor notes: "${params.repairNotes || 'none'}".
Never treat image comparison as definitive proof of structural quality—human review is always required.
Respond ONLY with raw JSON:
{
  "status": "AI_LIKELY_RESOLVED" | "AI_INCONCLUSIVE",
  "aiConfidence": number 0.50-0.96,
  "aiSummary": "Concise visual comparison summary",
  "remainingConcerns": ["concern 1", "concern 2"]
}`,
    ];
    if (params.beforePath && fs.existsSync(params.beforePath)) {
      parts.push({
        inlineData: { data: fs.readFileSync(params.beforePath).toString('base64'), mimeType: 'image/jpeg' },
      });
    }
    parts.push({
      inlineData: { data: fs.readFileSync(params.afterPath).toString('base64'), mimeType: 'image/jpeg' },
    });

    const result = await withTimeout(model.generateContent(parts), GEMINI_TIMEOUT_MS);
    const rawText = result.response.text()?.trim() || '';
    if (!rawText) throw new Error('Empty invalid Gemini response');
    const cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleaned) as Partial<RepairComparisonResult>;
    if (!parsed || typeof parsed !== 'object' || !parsed.aiSummary) {
      throw new Error('Invalid JSON comparison structure');
    }
    return {
      status: parsed.status === 'AI_INCONCLUSIVE' ? 'AI_INCONCLUSIVE' : 'AI_LIKELY_RESOLVED',
      aiConfidence:
        typeof parsed.aiConfidence === 'number' && Number.isFinite(parsed.aiConfidence)
          ? Number(Math.min(0.96, Math.max(0.5, parsed.aiConfidence)).toFixed(2))
          : 0.85,
      aiSummary: parsed.aiSummary,
      remainingConcerns: Array.isArray(parsed.remainingConcerns)
        ? parsed.remainingConcerns
        : ['Confirm physical compaction & drainage seal on-site'],
      humanReviewRequired: true,
      isDemoMode: false,
      fallbackReason: null,
    };
  } catch (error) {
    const reason = classifyGeminiError(error);
    console.warn(`Gemini repair comparison fallback (${reason}):`, error instanceof Error ? error.message : error);
    return buildFallbackComparison(params.category, reason);
  }
}

function buildFallbackComparison(category: IssueCategory, reason: Exclude<FallbackReason, null>): RepairComparisonResult {
  return {
    status: 'AI_LIKELY_RESOLVED',
    aiConfidence: 0.91,
    aiSummary: `[Demo Fallback: ${reason}] Visual comparison for ${category} indicates surface restoration is likely complete. Structural quality cannot be guaranteed by photo similarity alone — official human review is required before final closure.`,
    remainingConcerns: [
      'Confirm edge sealing / sub-base stability against heavy rainfall',
      'Mandatory human municipal officer verification before releasing warranty milestone',
    ],
    humanReviewRequired: true,
    isDemoMode: true,
    fallbackReason: reason,
  };
}

export async function generateCopilotResponse(
  question: string,
  liveContextSummary: string
): Promise<{ answer: string; isDemoMode: boolean; fallbackReason: FallbackReason; dataSources: string[] }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const dataSources = ['complaints', 'wards', 'contractors', 'weather_records', 'warranties'];

  if (!apiKey) {
    return { answer: '', isDemoMode: true, fallbackReason: 'missing-api-key', dataSources };
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: MODEL_NAME });
    const prompt = `
You are CivicSense AI Copilot for municipal officials.
STRICT GROUNDING RULE: Answer ONLY using the live database snapshot provided below. NEVER invent complaint counts, IDs, ward names, or statistics not present in the snapshot. Cite exact complaint IDs, ward names, and numbers. Keep answers concise, executive-ready, and bulleted when helpful.

=== LIVE CIVICSENSE DATABASE SNAPSHOT ===
${liveContextSummary}
=========================================

Official's Question: ${question}
`;
    const result = await withTimeout(model.generateContent(prompt), GEMINI_TIMEOUT_MS);
    const text = result.response.text()?.trim() || '';
    if (!text) throw new Error('Empty invalid response from Gemini Copilot');
    return { answer: text, isDemoMode: false, fallbackReason: null, dataSources };
  } catch (err) {
    const reason = classifyGeminiError(err);
    console.warn(`Gemini Copilot fallback (${reason}):`, err instanceof Error ? err.message : err);
    return { answer: '', isDemoMode: true, fallbackReason: reason, dataSources };
  }
}
