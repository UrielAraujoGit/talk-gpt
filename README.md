# Talk-GPT

A voice-first chat app for talking with Claude or Gemini. Tap to talk (or press Space), and replies are read aloud with your browser's text-to-speech.

Built with React, TypeScript, Vite and Tailwind CSS.

```sh
npm install
npm run talk   # web app + local Kokoro voice server
npm run dev    # web app only (browser voices)
```

## Voices

Pick the **Voice engine** in Voice settings:

- **Web (browser voices):** uses your browser's built-in text-to-speech. Nothing to install.
- **Local (Kokoro server):** natural-sounding voices from the [Kokoro](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) model, running on your machine. Start the app with `npm run talk`, which runs the web app and the voice server together. Stopping it (Ctrl+C) stops both.

The first run downloads the model (about 325 MB) into `.cache/models`. After that it loads in about a second. Kokoro voices speak English only (American and British).

You can also run the voice server on its own with `npm run tts`. It listens on `http://127.0.0.1:8880` (change with `KOKORO_PORT`). Its API has the same shape as Kokoro-FastAPI, so you can point the Server URL setting at a Kokoro-FastAPI instance instead.

If `npm install` fails while building `sharp` on Linux with a system libvips, run it as `SHARP_IGNORE_GLOBAL_LIBVIPS=1 npm install`.

## AI provider and API keys

Talk-GPT can answer with **Claude (Anthropic)** or **Gemini (Google)**. Pick one under **Provider** in Voice settings (bottom of the sidebar) and paste that provider's key there, or put the keys in `.env.local`:

```
VITE_ANTHROPIC_API_KEY=sk-ant-...
VITE_GEMINI_API_KEY=AIza...
```

Restart the app after editing `.env.local`. A key pasted in settings takes priority over the file.

- Anthropic keys: Claude Console (console.anthropic.com) → API Keys.
- Gemini keys: Google AI Studio (aistudio.google.com) → Get API key.

With Gemini selected, the model list is fetched live from Google using your key.

The app calls these APIs directly from the browser, so the keys are visible to anyone who uses the page. That's fine for local use. Don't deploy it publicly without a backend proxy.

## Browser support

- Speech recognition (talking) uses the Web Speech API: Chrome, Edge and Safari. Firefox doesn't support it, but typing still works there.
- Browser text-to-speech works in all modern browsers. The available voices depend on your OS and browser.
