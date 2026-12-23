import { useEffect, useRef } from 'react'
import type { KokoroStatus, KokoroVoice } from '../hooks/useKokoro'
import { CLAUDE_MODELS } from '../lib/ai'
import type { GeminiModel } from '../lib/ai/gemini'
import type { ModelId, Provider, Settings, TtsEngine } from '../types'
import { formatRate } from '../lib/format'
import { Toggle } from './Toggle'

const RATES = [0.75, 1, 1.25, 1.5, 2]

const LANGUAGES: Record<string, string> = { 'en-us': 'American English', 'en-gb': 'British English' }

function groupByLanguage(voices: KokoroVoice[]) {
  const groups = new Map<string, KokoroVoice[]>()
  for (const v of voices) {
    const key = v.language ?? 'Voices'
    groups.set(key, [...(groups.get(key) ?? []), v])
  }
  return [...groups]
}

const STATUS: Record<KokoroStatus, { color: string; text: string }> = {
  checking: { color: 'bg-muted', text: 'Checking the local voice server…' },
  offline: { color: 'bg-[#ff7a93]', text: 'Not running. Start the app with “npm run talk”.' },
  loading: { color: 'bg-[#f5c86b]', text: 'Server is up, loading the voice model…' },
  ready: { color: 'bg-[#7ee0a1]', text: 'Connected' },
  error: { color: 'bg-[#ff7a93]', text: 'The server failed to load the model. Check its terminal output.' },
}

function KokoroStatusLine({ status, url }: { status: KokoroStatus; url: string }) {
  const { color, text } = STATUS[status]
  return (
    <p className="flex items-start gap-2 rounded-[10px] border border-[#302a3c] bg-[#1c1924] px-3 py-2 text-[11px] leading-4 text-soft" aria-live="polite">
      <span className={`mt-[4px] size-2 shrink-0 rounded-full ${color}`} />
      <span>
        {text}
        <span className="block text-muted">{url}</span>
      </span>
    </p>
  )
}

type Props = {
  open: boolean
  onClose: () => void
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
  voices: SpeechSynthesisVoice[]
  kokoro: { status: KokoroStatus; voices: KokoroVoice[] }
  geminiModels: { models: GeminiModel[]; error: string | null }
  onPreview: () => void
}

const fieldClass =
  'w-full rounded-[10px] border border-[#3d344a] bg-[#1c1924] px-3 py-2 text-sm text-ink outline-none focus:border-[#5a4d6c]'

export function SettingsDialog({ open, onClose, settings, onChange, voices, kokoro, geminiModels, onPreview }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(440px,calc(100vw-32px))] rounded-2xl border border-[#302a3c] bg-panel p-0 text-ink backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-5 p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg leading-6 font-semibold">Settings</h2>
          <button type="button" onClick={onClose} className="text-sm text-muted hover:text-ink">
            Done
          </button>
        </div>

        <section className="flex flex-col gap-3">
          <h3 className="text-[10px] leading-4 font-semibold tracking-[1.35px] text-muted">VOICE</h3>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-soft">
            Voice engine
            <select
              value={settings.ttsEngine}
              onChange={(e) => onChange({ ttsEngine: e.target.value as TtsEngine })}
              className={fieldClass}
            >
              <option value="browser">Web (browser voices)</option>
              <option value="kokoro">Local (Kokoro server)</option>
            </select>
          </label>

          {settings.ttsEngine === 'kokoro' && (
            <>
              <KokoroStatusLine status={kokoro.status} url={settings.kokoroUrl} />
              <label className="flex flex-col gap-1.5 text-xs font-medium text-soft">
                Server URL
                <input
                  value={settings.kokoroUrl}
                  onChange={(e) => onChange({ kokoroUrl: e.target.value.trim().replace(/\/+$/, '') })}
                  placeholder="http://127.0.0.1:8880"
                  className={fieldClass}
                />
              </label>
            </>
          )}

          <label className="flex flex-col gap-1.5 text-xs font-medium text-soft">
            Voice
            <div className="flex gap-2">
              {settings.ttsEngine === 'kokoro' ? (
                <select
                  value={settings.kokoroVoice}
                  onChange={(e) => onChange({ kokoroVoice: e.target.value })}
                  disabled={kokoro.voices.length === 0}
                  className={fieldClass}
                >
                  {kokoro.voices.length === 0 && <option value={settings.kokoroVoice}>{settings.kokoroVoice}</option>}
                  {groupByLanguage(kokoro.voices).map(([language, list]) => (
                    <optgroup key={language} label={LANGUAGES[language] ?? language}>
                      {list.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                          {v.gender ? ` · ${v.gender}` : ''}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              ) : (
                <select
                  value={settings.voiceURI}
                  onChange={(e) => onChange({ voiceURI: e.target.value })}
                  className={fieldClass}
                >
                  <option value="">Browser default</option>
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={onPreview}
                disabled={settings.ttsEngine === 'kokoro' && kokoro.status !== 'ready'}
                className="shrink-0 rounded-[10px] bg-accent px-3 text-xs font-semibold text-accent-ink disabled:opacity-50"
              >
                Preview
              </button>
            </div>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-soft">
            Speed
            <select
              value={settings.rate}
              onChange={(e) => onChange({ rate: Number(e.target.value) })}
              className={fieldClass}
            >
              {RATES.map((r) => (
                <option key={r} value={r}>
                  {formatRate(r)}
                </option>
              ))}
            </select>
          </label>
          <SwitchRow
            label="Read replies aloud"
            on={settings.readAloud}
            onChange={(readAloud) => onChange({ readAloud })}
          />
          <SwitchRow
            label="Listen again after each reply"
            description="Hands-free: the mic turns back on when Talk-GPT finishes talking."
            on={settings.autoListen}
            onChange={(autoListen) => onChange({ autoListen })}
          />
        </section>

        <section className="flex flex-col gap-3">
          <h3 className="text-[10px] leading-4 font-semibold tracking-[1.35px] text-muted">MODEL</h3>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-soft">
            Provider
            <select
              value={settings.provider}
              onChange={(e) => onChange({ provider: e.target.value as Provider })}
              className={fieldClass}
            >
              <option value="anthropic">Claude (Anthropic)</option>
              <option value="gemini">Gemini (Google)</option>
            </select>
          </label>

          {settings.provider === 'anthropic' ? (
            <>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-soft">
                Anthropic API key
                <input
                  type="password"
                  value={settings.apiKey}
                  onChange={(e) => onChange({ apiKey: e.target.value.trim() })}
                  placeholder="sk-ant-…"
                  autoComplete="off"
                  className={fieldClass}
                />
                <span className="font-normal text-muted">
                  Stored only in this browser and sent straight to the Anthropic API.
                </span>
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-soft">
                Model
                <select
                  value={settings.model}
                  onChange={(e) => onChange({ model: e.target.value as ModelId })}
                  className={fieldClass}
                >
                  {CLAUDE_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-soft">
                Gemini API key
                <input
                  type="password"
                  value={settings.geminiApiKey}
                  onChange={(e) => onChange({ geminiApiKey: e.target.value.trim() })}
                  placeholder="AIza…"
                  autoComplete="off"
                  className={fieldClass}
                />
                <span className="font-normal text-muted">
                  Stored only in this browser and sent straight to the Gemini API.
                </span>
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-soft">
                Model
                <select
                  value={settings.geminiModel}
                  onChange={(e) => onChange({ geminiModel: e.target.value })}
                  className={fieldClass}
                >
                  {!geminiModels.models.some((m) => m.id === settings.geminiModel) && (
                    <option value={settings.geminiModel}>{settings.geminiModel}</option>
                  )}
                  {geminiModels.models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                {geminiModels.error && <span className="font-normal text-[#ff9fb2]">{geminiModels.error}</span>}
              </label>
            </>
          )}
        </section>
      </div>
    </dialog>
  )
}

function SwitchRow({
  label,
  description,
  on,
  onChange,
}: {
  label: string
  description?: string
  on: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex items-center justify-between gap-4 text-left"
    >
      <span className="flex flex-col gap-0.5">
        <span className="text-xs font-medium text-soft">{label}</span>
        {description && <span className="text-[11px] text-muted">{description}</span>}
      </span>
      <Toggle on={on} />
    </button>
  )
}
