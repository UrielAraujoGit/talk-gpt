import chevronRight from '../assets/icons/chevron-right.svg'
import { CLAUDE_MODELS, modelLabel } from '../lib/ai'
import type { GeminiModel } from '../lib/ai/gemini'
import type { ModelId, Provider, Settings } from '../types'

type Props = {
  settings: Settings
  geminiModels: GeminiModel[]
  onChange: (patch: Partial<Settings>) => void
}

/** Header pill to switch the answering model, across providers. */
export function ModelPicker({ settings, geminiModels, onChange }: Props) {
  const current = settings.provider === 'gemini' ? settings.geminiModel : settings.model
  const value = `${settings.provider}:${current}`

  // A provider shows up once it has a key; the current model always does.
  const showClaude = settings.provider === 'anthropic' || Boolean(settings.apiKey)
  const showGemini = settings.provider === 'gemini' || Boolean(settings.geminiApiKey)
  const gemini = geminiModels.some((m) => m.id === settings.geminiModel)
    ? geminiModels
    : [{ id: settings.geminiModel, name: settings.geminiModel }, ...geminiModels]

  const select = (raw: string) => {
    const [provider, ...rest] = raw.split(':')
    const model = rest.join(':')
    if (provider === 'gemini') onChange({ provider: 'gemini' as Provider, geminiModel: model })
    else onChange({ provider: 'anthropic' as Provider, model: model as ModelId })
  }

  return (
    <label className="relative flex min-w-0 shrink items-center rounded-3xl border border-[#322d40] bg-[#231d2f] transition-colors hover:bg-[#2a2338]">
      <span className="sr-only">Model</span>
      {/* The visible label; the transparent native select on top handles input. */}
      <span className="flex min-w-0 items-center gap-1.5 py-[7px] pr-2 pl-3 text-xs leading-[18px] font-semibold text-accent">
        <span className="truncate">{modelLabel(settings, geminiModels)}</span>
        <img src={chevronRight} width={14} height={14} alt="" className="shrink-0 rotate-90" />
      </span>
      <select
        value={value}
        onChange={(e) => select(e.target.value)}
        className="absolute inset-0 cursor-pointer appearance-none opacity-0"
      >
        {showClaude && (
          <optgroup label="Claude">
            {CLAUDE_MODELS.map((m) => (
              <option key={m.id} value={`anthropic:${m.id}`}>
                {m.label}
              </option>
            ))}
          </optgroup>
        )}
        {showGemini && (
          <optgroup label="Gemini">
            {gemini.map((m) => (
              <option key={m.id} value={`gemini:${m.id}`}>
                {m.name}
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </label>
  )
}
