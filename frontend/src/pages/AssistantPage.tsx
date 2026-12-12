import { useState, useRef, useEffect } from 'react'
import {
  Send, Bot, User, Info, AlertTriangle, Languages,
  Phone, ExternalLink, RefreshCw
} from 'lucide-react'
import { useWeather } from '@/hooks/useWeather'
import { computeFloodRisk, computeHeatRisk } from '@/services/riskEngine'
import { cn, formatTemperature, formatPrecipitation } from '@/lib/utils'
import { DEFAULT_CITY, SUPPORTED_LANGUAGES } from '@/lib/constants'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  language: string
}

// ── Grounded rule-based assistant ────────────────────────────────────────────
// This is a deterministic assistant that answers from known platform data
// without hallucinating. The LLM integration (Phase 6) will replace this core
// but the safety constraints and human handoff will remain.

function getGroundedResponse(query: string, lang: string, context: {
  temp?: number
  rain?: number
  floodLevel?: string
  heatLevel?: string
}): string {
  const q = query.toLowerCase().trim()

  const TRANSLATIONS: Record<string, Record<string, string>> = {
    greeting: {
      en: `Hello! I am CLIMAGUARD's citizen assistant. I can help you understand local climate risk, find essential facilities, guide you through reporting an incident, or explain the platform's advisories.\n\nWhat can I help you with today?\n\n*I am an AI assistant. For life-threatening emergencies, call 112 immediately.*`,
      hi: `नमस्ते! मैं CLIMAGUARD का नागरिक सहायक हूँ। मैं आपको स्थानीय जलवायु जोखिम, आवश्यक सुविधाएँ, या घटना रिपोर्ट करने में मदद कर सकता हूँ।\n\n*आपातकालीन स्थिति में 112 पर कॉल करें।*`,
      as: `নমস্কাৰ! মই CLIMAGUARD-ৰ নাগৰিক সহায়ক। মই আপোনাক স্থানীয় জলবায়ু আপদ, আৱশ্যকীয় সুবিধা বিচাৰি পোৱা, বা ঘটনা প্ৰতিবেদন কৰাত সহায় কৰিব পাৰো।\n\n*জৰুৰী অৱস্থাত 112 নম্বৰত ফোন কৰক।*`,
    },
    flood: {
      en: `**Current Flood Risk (Mumbai)**\nRisk level: ${context.floodLevel ?? 'Loading…'}\nRainfall (1h): ${context.rain != null ? formatPrecipitation(context.rain) : '—'}\n\nThis is a **prototype estimate** using live rainfall data combined with a placeholder vulnerability score. It is not an official government flood warning.\n\nIf you see active flooding:\n• Move to higher ground immediately\n• Do not walk or drive through floodwater\n• Call emergency services: 112\n• Report the incident on the CLIMAGUARD portal`,
      hi: `**वर्तमान बाढ़ जोखिम (मुंबई)**\nजोखिम स्तर: ${context.floodLevel ?? 'लोड हो रहा है…'}\nवर्षा (1 घंटा): ${context.rain != null ? formatPrecipitation(context.rain) : '—'}\n\nयह एक **प्रोटोटाइप अनुमान** है। यह कोई आधिकारिक बाढ़ चेतावनी नहीं है।\n\nआपातकाल में: 112 पर कॉल करें।`,
      as: `**বৰ্তমান বানপানীৰ আপদ (মুম্বাই)**\nআপদৰ স্তৰ: ${context.floodLevel ?? 'লোড হৈ আছে…'}\n\nএইটো এটা **প্ৰোটোটাইপ অনুমান**। এইটো চৰকাৰী বানপানী সতৰ্কবাৰ্তা নহয়।\n\nজৰুৰী অৱস্থাত 112 নম্বৰত ফোন কৰক।`,
    },
    heat: {
      en: `**Current Heat Risk (Mumbai)**\nRisk level: ${context.heatLevel ?? 'Loading…'}\nTemperature: ${context.temp != null ? formatTemperature(context.temp) : '—'}\n\nThis is a **prototype estimate**. It is not an official heat health warning.\n\nIn extreme heat:\n• Stay indoors during peak hours (12pm–4pm)\n• Drink water regularly\n• Seek cooling centres if available\n• Check on elderly and vulnerable neighbours\n• If feeling unwell, seek medical help`,
      hi: `**वर्तमान गर्मी जोखिम (मुंबई)**\nजोखिम स्तर: ${context.heatLevel ?? 'लोड हो रहा है…'}\nतापमान: ${context.temp != null ? formatTemperature(context.temp) : '—'}\n\nआपातकाल में: 112 पर कॉल करें।`,
      as: `**বৰ্তমান তাপৰ আপদ (মুম্বাই)**\nআপদৰ স্তৰ: ${context.heatLevel ?? 'লোড হৈ আছে…'}\n\nজৰুৰী অৱস্থাত 112 নম্বৰত ফোন কৰক।`,
    },
    shelter: {
      en: `**Finding Emergency Shelters**\n\nTo find shelters near you:\n1. Open the **Facilities** page in CLIMAGUARD\n2. Filter by type: Emergency Shelter\n3. Allow location access for nearest results\n\n⚠️ All facility records are **sample data** and may not be operational. Always confirm with local BMC or authorities before travelling.\n\nBMC helpline: 1916\nNational emergency: 112`,
      hi: `**आपातकालीन आश्रय खोजना**\n\nशरण खोजने के लिए:\n1. CLIMAGUARD पर सुविधाएँ पेज खोलें\n2. प्रकार: आपातकालीन आश्रय फ़िल्टर करें\n\n⚠️ सभी रिकॉर्ड **नमूना डेटा** हैं।\n\nBMC हेल्पलाइन: 1916 | आपातकाल: 112`,
      as: `**জৰুৰী আশ্ৰয় বিচাৰিছেন**\n\nসুবিধা পৃষ্ঠাত জৰুৰী আশ্ৰয়ৰ বাবে ফিল্টাৰ কৰক।\n\nজৰুৰী অৱস্থাত 112 নম্বৰত ফোন কৰক।`,
    },
    report: {
      en: `**Submitting an Incident Report**\n\nYou can report flooding, waterlogging, fallen trees, medical emergencies and other hazards.\n\n**Steps:**\n1. Go to the **Citizen Portal** → Submit Report\n2. Select incident category\n3. Describe what you're seeing\n4. Optionally share your location (with your consent)\n5. Submit — you'll receive a reference code\n\nUse your reference code to track your report at any time.\n\n*No account required.*`,
      hi: `**घटना रिपोर्ट कैसे करें**\n\n1. नागरिक पोर्टल पर जाएं\n2. घटना श्रेणी चुनें\n3. विवरण भरें\n4. सबमिट करें — आपको एक संदर्भ कोड मिलेगा\n\n*कोई खाता आवश्यक नहीं।*`,
      as: `**ঘটনা প্ৰতিবেদন কিদৰে দিব**\n\n1. নাগৰিক পৰ্টেলত যাওক\n2. ঘটনাৰ শ্ৰেণী বাছক\n3. বিৱৰণ দিয়ক\n4. জমা দিয়ক — আপুনি এটা ৰেফাৰেন্স ক'ড পাব`,
    },
    track: {
      en: `**Tracking Your Report**\n\nIf you submitted an incident report, you received a reference code (format: CG-XXXXXXXX).\n\nTo check status:\n1. Go to the **Citizen Portal**\n2. Enter your reference code in the "Track Your Report" box\n3. See the current status\n\nStatus meanings:\n• **Submitted** — Received, awaiting review\n• **Assigned** — Responder assigned, awaiting acceptance\n• **Accepted** — Responder confirmed and attending\n• **In Progress** — Actively being addressed\n• **Resolved** — Incident closed`,
      hi: `**अपनी रिपोर्ट ट्रैक करें**\n\nनागरिक पोर्टल पर जाएं और अपना संदर्भ कोड दर्ज करें।`,
      as: `**আপোনাৰ প্ৰতিবেদন ট্ৰেক কৰক**\n\nনাগৰিক পৰ্টেলত আপোনাৰ ৰেফাৰেন্স ক'ড দিয়ক।`,
    },
    emergency: {
      en: `**Emergency Contacts — India**\n\n🚨 **112** — National Emergency (Police, Fire, Ambulance)\n🚑 **102** — Ambulance\n🔥 **101** — Fire\n👮 **100** — Police\n🏥 **1916** — BMC (Mumbai Municipal) Helpline\n\n**CLIMAGUARD is not an emergency dispatch system.** For life-threatening situations, always call official emergency services immediately.\n\nDo not wait for a platform response in an emergency.`,
      hi: `**आपातकालीन नंबर**\n\n🚨 **112** — राष्ट्रीय आपातकाल\n🚑 **102** — एम्बुलेंस\n🔥 **101** — अग्निशमन\n👮 **100** — पुलिस\n🏥 **1916** — BMC हेल्पलाइन`,
      as: `**জৰুৰী নম্বৰসমূহ**\n\n🚨 **112** — ৰাষ্ট্ৰীয় জৰুৰী\n🚑 **102** — এম্বুলেন্স\n🔥 **101** — অগ্নিশমন\n👮 **100** — আৰক্ষী\n🏥 **1916** — BMC`,
    },
    human: {
      en: `**Connecting to Human Assistance**\n\nIf you need human support:\n• **BMC 24×7 Control Room**: 1916\n• **National Emergency**: 112\n• **Submit an incident report** via the citizen portal — an authority will review it\n\nI am an AI assistant and cannot dispatch responders directly. For immediate emergencies, please call official services.`,
      hi: `**मानव सहायता**\n\nBMC नियंत्रण कक्ष: 1916\nराष्ट्रीय आपातकाल: 112\n\nमैं एक AI सहायक हूँ और सीधे कोई प्रतिक्रिया नहीं भेज सकता।`,
      as: `**মানৱ সহায়তা**\n\nBMC নিয়ন্ত্ৰণ কক্ষ: 1916\nৰাষ্ট্ৰীয় জৰুৰী: 112`,
    },
  }

  const l = lang as keyof typeof TRANSLATIONS.greeting
  const t = (key: keyof typeof TRANSLATIONS) => TRANSLATIONS[key][l] ?? TRANSLATIONS[key]['en']

  if (q.match(/^(hi|hello|helo|नमस्ते|নমস্কাৰ|start|help|menu)/))    return t('greeting')
  if (q.match(/(flood|baarish|बाढ़|বানপানী|waterlog|rain|precipitation)/)) return t('flood')
  if (q.match(/(heat|hot|garm|garmi|गर्मी|তাপ|temperature|temp)/))    return t('heat')
  if (q.match(/(shelter|aashray|आश्रय|আশ্ৰয়|refuge|camp|stay)/))      return t('shelter')
  if (q.match(/(report|submit|ghata|घटना|ঘটনা|incident|event)/))       return t('report')
  if (q.match(/(track|status|reference|code|cg-|follow)/))              return t('track')
  if (q.match(/(emergency|112|ambulance|fire|police|help|urgent)/))     return t('emergency')
  if (q.match(/(human|person|talk|agent|officer|connect|call)/))        return t('human')

  // Fallback
  const fallbacks: Record<string, string> = {
    en: `I can help with: **flood risk**, **heat risk**, **finding shelters**, **submitting a report**, **tracking your report**, or **emergency contacts**.\n\nWhat would you like to know?\n\n*I am an AI assistant grounded in CLIMAGUARD platform data. I cannot invent information not in the system.*`,
    hi: `मैं इनमें मदद कर सकता हूँ: बाढ़ जोखिम, गर्मी जोखिम, आश्रय, रिपोर्ट। कृपया अपना प्रश्न स्पष्ट करें।`,
    as: `মই সহায় কৰিব পাৰো: বানপানীৰ আপদ, তাপৰ আপদ, আশ্ৰয়, প্ৰতিবেদন। অনুগ্ৰহ কৰি আপোনাৰ প্ৰশ্নটো স্পষ্ট কৰক।`,
  }
  return fallbacks[l] ?? fallbacks['en']
}

// Unique, monotonically increasing message ids (Date.now() can collide within 1 ms).
let messageSeq = 0
function nextMessageId(): string {
  messageSeq += 1
  return `${Date.now()}-${messageSeq}`
}

export function AssistantPage() {
  const [language, setLanguage] = useState('en')
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [isTyping, setIsTyping] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  const { data: weatherData } = useWeather({ lat: DEFAULT_CITY.coordinates.lat, lng: DEFAULT_CITY.coordinates.lng })
  const observation = weatherData?.observation ?? null
  const floodRisk = observation ? computeFloodRisk('mumbai-city', 'Mumbai', observation) : null
  const heatRisk  = observation ? computeHeatRisk('mumbai-city', 'Mumbai', observation)  : null

  const context = {
    temp:       observation?.temperature,
    rain:       observation?.precipitation,
    floodLevel: floodRisk?.overallRisk.level,
    heatLevel:  heatRisk?.overallRisk.level,
  }

  // Send greeting on first open. The ref guard makes this idempotent: React
  // StrictMode intentionally re-runs mount effects in development, which
  // previously produced two greetings with colliding ids (duplicate React keys).
  const greetedRef = useRef(false)
  useEffect(() => {
    if (greetedRef.current) return
    greetedRef.current = true
    if (messages.length === 0) sendMessage('hello', true)
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isTyping])

  async function sendMessage(text: string, silent = false) {
    const trimmed = text.trim()
    if (!trimmed) return

    if (!silent) {
      const userMsg: Message = {
        id: nextMessageId(),
        role: 'user',
        content: trimmed,
        timestamp: new Date().toISOString(),
        language,
      }
      setMessages(prev => [...prev, userMsg])
      setInput('')
    }

    setIsTyping(true)

    // Simulate a small delay so it feels like a response is being generated
    await new Promise(r => setTimeout(r, 400))

    const response = getGroundedResponse(trimmed, language, context)
    const assistantMsg: Message = {
      id: nextMessageId(),
      role: 'assistant',
      content: response,
      timestamp: new Date().toISOString(),
      language,
    }

    setIsTyping(false)
    setMessages(prev => [...prev, assistantMsg])
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(input)
    }
  }

  function resetChat() {
    setMessages([])
    setTimeout(() => sendMessage('hello', true), 50)
  }

  const QUICK_PROMPTS: Record<string, string[]> = {
    en: ['Flood risk today', 'Find shelters', 'Submit a report', 'Emergency contacts', 'Heat risk', 'Talk to a person'],
    hi: ['आज बाढ़ जोखिम', 'आश्रय खोजें', 'रिपोर्ट करें', 'आपातकाल नंबर'],
    as: ['বানপানীৰ আপদ', 'আশ্ৰয় বিচাৰক', 'প্ৰতিবেদন দিয়ক', 'জৰুৰী নম্বৰ'],
  }
  const prompts = QUICK_PROMPTS[language] ?? QUICK_PROMPTS['en']

  return (
    <div className="flex flex-col h-full max-h-[calc(100vh-4rem)]">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-navy-700/50 flex-shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-cyan-400/10 border border-cyan-400/30 flex items-center justify-center">
            <Bot className="w-4 h-4 text-cyan-400" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">CLIMAGUARD Assistant</p>
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse-soft" />
              <span className="text-2xs text-[var(--text-muted)]">AI · Grounded in platform data</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Language selector */}
          <div className="flex items-center gap-1.5">
            <Languages className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <select
              value={language}
              onChange={e => { setLanguage(e.target.value); resetChat() }}
              className="bg-navy-800 border border-navy-600/40 rounded px-2 py-1 text-xs text-[var(--text-secondary)] focus:outline-none focus:border-cyan-400/50"
            >
              {SUPPORTED_LANGUAGES.map(l => (
                <option key={l.code} value={l.code}>{l.nativeName}</option>
              ))}
            </select>
          </div>
          <button onClick={resetChat} className="p-1.5 rounded text-[var(--text-muted)] hover:text-cyan-400 transition-colors" title="Reset chat">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Disclaimer banner */}
      <div className="px-4 py-2 bg-navy-800/40 border-b border-navy-700/30 flex-shrink-0">
        <p className="text-2xs text-[var(--text-muted)] flex items-center gap-1.5">
          <Info className="w-3 h-3 flex-shrink-0" />
          AI assistant using platform data only. Not a substitute for emergency services. LLM integration planned for Phase 6.
        </p>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.map(msg => (
          <div key={msg.id} className={cn('flex gap-3', msg.role === 'user' && 'flex-row-reverse')}>
            {/* Avatar */}
            <div className={cn(
              'w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5',
              msg.role === 'assistant' ? 'bg-cyan-400/10 border border-cyan-400/30' : 'bg-navy-700 border border-navy-600'
            )}>
              {msg.role === 'assistant' ? <Bot className="w-3.5 h-3.5 text-cyan-400" /> : <User className="w-3.5 h-3.5 text-[var(--text-muted)]" />}
            </div>
            {/* Bubble */}
            <div className={cn(
              'max-w-[80%] rounded-xl px-4 py-3 text-sm leading-relaxed',
              msg.role === 'assistant'
                ? 'bg-navy-800 border border-navy-600/40 text-[var(--text-secondary)]'
                : 'bg-cyan-400/10 border border-cyan-400/20 text-[var(--text-primary)]'
            )}>
              <FormattedMessage content={msg.content} />
            </div>
          </div>
        ))}

        {isTyping && (
          <div className="flex gap-3">
            <div className="w-7 h-7 rounded-full bg-cyan-400/10 border border-cyan-400/30 flex items-center justify-center flex-shrink-0">
              <Bot className="w-3.5 h-3.5 text-cyan-400" />
            </div>
            <div className="card-dark px-4 py-3 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400/60 animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400/60 animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400/60 animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick prompts */}
      <div className="px-4 pb-2 flex gap-2 overflow-x-auto flex-shrink-0">
        {prompts.map(p => (
          <button key={p} onClick={() => sendMessage(p)}
            className="text-xs whitespace-nowrap px-3 py-1.5 rounded-full border border-navy-600/40 bg-navy-800/60 text-[var(--text-secondary)] hover:border-cyan-400/40 hover:text-cyan-400 transition-all flex-shrink-0">
            {p}
          </button>
        ))}
      </div>

      {/* Emergency shortcut */}
      <div className="px-4 pb-2 flex-shrink-0">
        <button onClick={() => sendMessage('emergency contacts')}
          className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-danger-400/10 border border-danger-400/20 text-xs text-danger-400 font-semibold hover:bg-danger-400/15 transition-all">
          <Phone className="w-3.5 h-3.5" />
          Emergency Contacts
        </button>
      </div>

      {/* Input */}
      <div className="px-4 py-3 border-t border-navy-700/50 flex-shrink-0">
        <div className="flex gap-2">
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder={language === 'hi' ? 'अपना प्रश्न लिखें…' : language === 'as' ? 'আপোনাৰ প্ৰশ্ন লিখক…' : 'Ask about risk, facilities, reporting…'}
            className="flex-1 bg-navy-800/60 border border-navy-600/40 rounded-xl px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-cyan-400/50 resize-none"
          />
          <button
            onClick={() => sendMessage(input)}
            disabled={!input.trim() || isTyping}
            className="p-2.5 rounded-xl bg-cyan-400 text-navy-900 hover:bg-cyan-300 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        <p className="text-2xs text-[var(--text-muted)] mt-1.5 text-center">
          CLIMAGUARD AI · Not an emergency service · <strong>Life-threatening? Call 112</strong>
        </p>
      </div>
    </div>
  )
}

// Render **bold** and newlines in messages
function FormattedMessage({ content }: { content: string }) {
  const parts = content.split('\n').map((line, i) => {
    const bold = line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    const italic = bold.replace(/\*(.*?)\*/g, '<em>$1</em>')
    return <p key={i} className={line === '' ? 'h-2' : ''} dangerouslySetInnerHTML={{ __html: italic }} />
  })
  return <>{parts}</>
}
