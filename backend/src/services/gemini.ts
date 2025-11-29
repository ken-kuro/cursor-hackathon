import { CreateIncidentInput, UrgencyWeight, SupplyNeeds } from '../types/index.js';

/**
 * Gemini API configuration
 */
const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

/**
 * Parsed message result from Gemini
 */
export interface ParsedMessage {
  isEmergency: boolean;
  isDuplicate: boolean;
  duplicateOf?: string;
  incident?: Partial<CreateIncidentInput>;
  summary: string;
  confidence: number;
  rawCategories: {
    food: boolean;
    water: boolean;
    medical: boolean;
    shelter: boolean;
    rescue: boolean;
  };
}

/**
 * The system prompt for Gemini to parse emergency messages
 */
const SYSTEM_PROMPT = `You are an AI triage assistant for disaster relief coordination. Your job is to parse incoming emergency messages and extract structured information.

For each message, analyze and extract:
1. Is this a genuine emergency request? (not spam, not general inquiry)
2. Location information (place name, landmarks, coordinates if mentioned)
3. Type of needs: food, water, medical, shelter, rescue
4. Urgency level (1-5): 1=low, 2=moderate, 3=elevated, 4=high, 5=critical/life-threatening
5. Estimated population affected
6. Accessibility hints (is the area flooded? roads blocked?)

Respond ONLY with valid JSON in this exact format:
{
  "isEmergency": boolean,
  "locationName": "string or null",
  "coordinates": { "lat": number, "lng": number } | null,
  "needs": {
    "food": number (estimated meals needed, 0 if not mentioned),
    "water": number (estimated liters needed, 0 if not mentioned),
    "medical": number (treatment kits needed, 0 if not mentioned),
    "shelter": number (people needing shelter, 0 if not mentioned),
    "rescue": number (people needing extraction, 0 if not mentioned)
  },
  "urgencyWeight": number (1-5),
  "populationAffected": number,
  "accessibilityScore": number (0-1, 1=easily accessible, 0=very difficult),
  "summary": "brief summary of the situation",
  "confidence": number (0-1, how confident you are in this analysis)
}

If the message is not an emergency or is unclear, still respond with JSON but set isEmergency to false.`;

/**
 * Parse an emergency message using Gemini AI
 */
export async function parseEmergencyMessage(
  message: string,
  existingIncidents?: Array<{ id: string; locationName: string; summary?: string }>
): Promise<ParsedMessage> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    console.warn('GEMINI_API_KEY not set, using fallback parsing');
    return fallbackParse(message);
  }

  try {
    // Build context about existing incidents to detect duplicates
    let duplicateContext = '';
    if (existingIncidents && existingIncidents.length > 0) {
      duplicateContext = `\n\nExisting incidents for duplicate detection:\n${existingIncidents
        .map((i) => `- ID: ${i.id}, Location: ${i.locationName}`)
        .join('\n')}`;
    }

    const response = await fetch(`${GEMINI_API_URL}?key=${apiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `${SYSTEM_PROMPT}${duplicateContext}\n\nMessage to analyze:\n"${message}"`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          topK: 40,
          topP: 0.95,
          maxOutputTokens: 1024,
        },
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      console.error('Gemini API error:', error);
      return fallbackParse(message);
    }

    const data = await response.json();
    const textContent = data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!textContent) {
      console.error('No content in Gemini response');
      return fallbackParse(message);
    }

    // Extract JSON from response (handle markdown code blocks)
    const jsonMatch = textContent.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error('No JSON found in Gemini response:', textContent);
      return fallbackParse(message);
    }

    const parsed = JSON.parse(jsonMatch[0]);

    return {
      isEmergency: parsed.isEmergency ?? false,
      isDuplicate: false, // TODO: Implement duplicate detection
      incident: parsed.isEmergency
        ? {
            coordinates: parsed.coordinates || { lat: 10.78, lng: 106.69 }, // Default to Ho Chi Minh City
            locationName: parsed.locationName || 'Unknown Location',
            accessibilityScore: parsed.accessibilityScore ?? 0.5,
            needs: {
              food: parsed.needs?.food ?? 0,
              water: parsed.needs?.water ?? 0,
              medical: parsed.needs?.medical ?? 0,
              shelter: parsed.needs?.shelter ?? 0,
              rescue: parsed.needs?.rescue ?? 0,
            },
            urgencyWeight: Math.min(5, Math.max(1, parsed.urgencyWeight ?? 3)) as UrgencyWeight,
            populationAffected: parsed.populationAffected ?? 10,
            source: 'ai_parsed' as const,
            viralityScore: 0.1,
          }
        : undefined,
      summary: parsed.summary || 'Unable to parse message',
      confidence: parsed.confidence ?? 0.5,
      rawCategories: {
        food: (parsed.needs?.food ?? 0) > 0,
        water: (parsed.needs?.water ?? 0) > 0,
        medical: (parsed.needs?.medical ?? 0) > 0,
        shelter: (parsed.needs?.shelter ?? 0) > 0,
        rescue: (parsed.needs?.rescue ?? 0) > 0,
      },
    };
  } catch (error) {
    console.error('Error calling Gemini API:', error);
    return fallbackParse(message);
  }
}

/**
 * Fallback parsing when Gemini is not available
 * Uses simple keyword matching
 */
function fallbackParse(message: string): ParsedMessage {
  const lowerMessage = message.toLowerCase();

  // Check for emergency keywords
  const emergencyKeywords = [
    'help', 'emergency', 'urgent', 'flood', 'stuck', 'trapped',
    'need', 'rescue', 'water', 'food', 'medicine', 'medical',
    'stranded', 'disaster', 'sos', 'please'
  ];

  const isEmergency = emergencyKeywords.some((kw) => lowerMessage.includes(kw));

  // Detect categories
  const hasFood = /food|hungry|eat|meal|rice|starv/i.test(message);
  const hasWater = /water|drink|thirst|dehydrat/i.test(message);
  const hasMedical = /medic|doctor|injur|sick|medicine|hospital|health/i.test(message);
  const hasShelter = /shelter|homeless|house|roof|sleep|tent/i.test(message);
  const hasRescue = /rescue|trapped|stuck|stranded|boat|helicopter|extract/i.test(message);

  // Estimate urgency based on keywords
  let urgency: UrgencyWeight = 3;
  if (/dying|critical|emergency|sos|immediate/i.test(message)) urgency = 5;
  else if (/urgent|serious|bad|trapped/i.test(message)) urgency = 4;
  else if (/need|help|please/i.test(message)) urgency = 3;
  else if (/running low|soon/i.test(message)) urgency = 2;

  // Try to extract numbers for population
  const numberMatch = message.match(/(\d+)\s*(people|person|family|families|villager)/i);
  const population = numberMatch ? parseInt(numberMatch[1]) : 10;

  // Try to extract location
  const locationMatch = message.match(/(?:at|in|near|village|area|district|road)\s+([A-Za-z\s]+)/i);
  const locationName = locationMatch ? locationMatch[1].trim() : 'Unknown Location';

  return {
    isEmergency,
    isDuplicate: false,
    incident: isEmergency
      ? {
          coordinates: { lat: 10.78 + (Math.random() - 0.5) * 0.05, lng: 106.69 + (Math.random() - 0.5) * 0.05 },
          locationName,
          accessibilityScore: hasRescue ? 0.3 : 0.6,
          needs: {
            food: hasFood ? population * 3 : 0,
            water: hasWater ? population * 5 : 0,
            medical: hasMedical ? Math.ceil(population * 0.3) : 0,
            shelter: hasShelter ? population : 0,
            rescue: hasRescue ? Math.ceil(population * 0.5) : 0,
          },
          urgencyWeight: urgency,
          populationAffected: population,
          source: 'ai_parsed' as const,
          viralityScore: 0,
        }
      : undefined,
    summary: isEmergency
      ? `Detected emergency request with ${[
          hasFood && 'food',
          hasWater && 'water',
          hasMedical && 'medical',
          hasShelter && 'shelter',
          hasRescue && 'rescue',
        ]
          .filter(Boolean)
          .join(', ')} needs`
      : 'No emergency detected',
    confidence: 0.4,
    rawCategories: {
      food: hasFood,
      water: hasWater,
      medical: hasMedical,
      shelter: hasShelter,
      rescue: hasRescue,
    },
  };
}

/**
 * Batch parse multiple messages
 */
export async function parseMultipleMessages(
  messages: string[]
): Promise<ParsedMessage[]> {
  const results: ParsedMessage[] = [];

  for (const message of messages) {
    const result = await parseEmergencyMessage(message);
    results.push(result);
    // Small delay to avoid rate limiting
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  return results;
}

