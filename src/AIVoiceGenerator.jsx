import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  AudioLines,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import './AIVoiceGenerator.css';

const MAX_CHARACTERS = 10000;
const CHUNK_SIZE = 220;

function splitText(text) {
  const sentences = text.match(/[^.!?。！？]+[.!?。！？]?/g) || [text];
  const chunks = [];
  let current = '';

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;

    if (trimmed.length > CHUNK_SIZE) {
      if (current) {
        chunks.push(current);
        current = '';
      }

      const words = trimmed.split(/\s+/);
      let part = '';

      for (const word of words) {
        if (`${part} ${word}`.trim().length > CHUNK_SIZE && part) {
          chunks.push(part);
          part = word;
        } else {
          part = `${part} ${word}`.trim();
        }
      }

      if (part) chunks.push(part);
      continue;
    }

    if (`${current} ${trimmed}`.trim().length > CHUNK_SIZE && current) {
      chunks.push(current);
      current = trimmed;
    } else {
      current = `${current} ${trimmed}`.trim();
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

export default function AIVoiceGenerator({ onBack }) {
  const [text, setText] = useState('');
  const [voices, setVoices] = useState([]);
  const [selectedVoice, setSelectedVoice] = useState('');
  const [rate, setRate] = useState(1);
  const [pitch, setPitch] = useState(1);
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState('Ready to speak');
  const [error, setError] = useState('');

  const chunksRef = useRef([]);
  const chunkIndexRef = useRef(0);
  const activeRef = useRef(false);
  const voiceRef = useRef(null);

  const loadVoices = useCallback(() => {
    if (!('speechSynthesis' in window)) return;

    const available = window.speechSynthesis.getVoices();
    setVoices(available);

    setSelectedVoice((current) => {
      if (current && available.some((voice) => voice.voiceURI === current)) {
        return current;
      }

      const preferred =
        available.find((voice) => voice.lang?.toLowerCase().startsWith('sw')) ||
        available.find((voice) => voice.default) ||
        available[0];

      return preferred?.voiceURI || '';
    });
  }, []);

  useEffect(() => {
    if (!('speechSynthesis' in window)) {
      setError('Your browser does not support speech playback. Try a recent version of Chrome, Chromium, or Firefox.');
      return undefined;
    }

    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);

    // Some browsers only populate voices after a short delay.
    const timer = window.setTimeout(loadVoices, 500);

    return () => {
      window.clearTimeout(timer);
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      window.speechSynthesis.cancel();
      activeRef.current = false;
    };
  }, [loadVoices]);

  const stopSpeech = useCallback((message = 'Playback stopped') => {
    activeRef.current = false;
    chunksRef.current = [];
    chunkIndexRef.current = 0;

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    setSpeaking(false);
    setPaused(false);
    setStatus(message);
  }, []);

  const speakNextChunk = useCallback(() => {
    if (!activeRef.current || !('speechSynthesis' in window)) return;

    const index = chunkIndexRef.current;

    if (index >= chunksRef.current.length) {
      activeRef.current = false;
      setSpeaking(false);
      setPaused(false);
      setStatus('Finished speaking');
      return;
    }

    const utterance = new SpeechSynthesisUtterance(chunksRef.current[index]);
    const chosenVoice = voices.find(
      (voice) => voice.voiceURI === selectedVoice
    );

    if (chosenVoice) utterance.voice = chosenVoice;

    utterance.rate = rate;
    utterance.pitch = pitch;

    utterance.onstart = () => {
      setStatus(`Speaking section ${index + 1} of ${chunksRef.current.length}`);
    };

    utterance.onend = () => {
      if (!activeRef.current) return;
      chunkIndexRef.current += 1;
      speakNextChunk();
    };

    utterance.onerror = (event) => {
      if (!activeRef.current || event.error === 'canceled') return;
      activeRef.current = false;
      setSpeaking(false);
      setPaused(false);
      setError(`Speech playback stopped: ${event.error || 'unknown error'}`);
      setStatus('Playback error');
    };

    voiceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  }, [voices, selectedVoice, rate, pitch]);

  const handlePlay = () => {
    setError('');

    if (!text.trim()) {
      setError('Enter some text before starting playback.');
      return;
    }

    if (!('speechSynthesis' in window)) {
      setError('Speech playback is not supported in this browser.');
      return;
    }

    stopSpeech('Preparing speech');
    chunksRef.current = splitText(text.trim());
    chunkIndexRef.current = 0;
    activeRef.current = true;
    setSpeaking(true);
    setPaused(false);

    // Give cancel() a moment to clear any previous utterance.
    window.setTimeout(() => {
      if (activeRef.current) speakNextChunk();
    }, 80);
  };

  const handlePause = () => {
    if (!('speechSynthesis' in window)) return;

    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setPaused(false);
      setStatus('Resuming speech');
    } else {
      window.speechSynthesis.pause();
      setPaused(true);
      setStatus('Speech paused');
    }
  };

  const handleReset = () => {
    stopSpeech('Ready to speak');
    setText('');
    setError('');
  };

  const languages = [...new Set(voices.map((voice) => voice.lang))].sort();

  return (
    <div className="av-page">
      <button className="av-back" onClick={onBack}>
        <ArrowLeft size={18} /> Back to tools
      </button>

      <header className="av-header">
        <div className="av-icon">
          <AudioLines size={30} />
        </div>
        <div>
          <span className="av-eyebrow">FREE BROWSER TOOL</span>
          <h1>AI Voice Generator</h1>
          <p>Turn your text into spoken audio using voices available on your device.</p>
        </div>
      </header>

      <div className="av-notice">
        <Volume2 size={18} />
        <span>
          Your text is processed locally by your browser. No API key or upload is required.
          Available voices depend on your device.
        </span>
      </div>

      <div className="av-layout">
        <section className="av-card av-editor">
          <div className="av-card-heading">
            <div>
              <h2>Your script</h2>
              <p>Enter or paste the text you want to hear.</p>
            </div>
            <span className="av-counter">
              {text.length.toLocaleString()} / {MAX_CHARACTERS.toLocaleString()}
            </span>
          </div>

          <textarea
            className="av-textarea"
            value={text}
            onChange={(event) => setText(event.target.value.slice(0, MAX_CHARACTERS))}
            placeholder="Type or paste your text here..."
            maxLength={MAX_CHARACTERS}
          />

          <div className="av-editor-footer">
            <span>{splitText(text).length} speech sections</span>
            <button className="av-text-button" onClick={handleReset} disabled={!text && !speaking}>
              <RotateCcw size={15} /> Clear
            </button>
          </div>

          {error && <div className="av-error" role="alert">{error}</div>}
        </section>

        <aside className="av-card av-settings">
          <h2>Voice settings</h2>

          <label className="av-label" htmlFor="av-voice">
            Choose a voice
          </label>
          <select
            id="av-voice"
            className="av-select"
            value={selectedVoice}
            onChange={(event) => setSelectedVoice(event.target.value)}
            disabled={speaking}
          >
            {voices.length === 0 && <option value="">Loading available voices...</option>}
            {voices.map((voice) => (
              <option key={voice.voiceURI} value={voice.voiceURI}>
                {voice.name} — {voice.lang}{voice.default ? ' (Default)' : ''}
              </option>
            ))}
          </select>

          <div className="av-voice-info">
            {voices.length
              ? `${voices.length} voices available on this device`
              : 'No voices detected yet. Your browser may still be loading them.'}
          </div>

          <div className="av-control">
            <div className="av-control-heading">
              <label htmlFor="av-rate">Speaking speed</label>
              <strong>{rate.toFixed(1)}x</strong>
            </div>
            <input
              id="av-rate"
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              value={rate}
              onChange={(event) => setRate(Number(event.target.value))}
              disabled={speaking}
            />
            <div className="av-range-labels"><span>Slow</span><span>Fast</span></div>
          </div>

          <div className="av-control">
            <div className="av-control-heading">
              <label htmlFor="av-pitch">Voice pitch</label>
              <strong>{pitch.toFixed(1)}</strong>
            </div>
            <input
              id="av-pitch"
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              value={pitch}
              onChange={(event) => setPitch(Number(event.target.value))}
              disabled={speaking}
            />
            <div className="av-range-labels"><span>Low</span><span>High</span></div>
          </div>

          <div className="av-language-box">
            <strong>Available languages</strong>
            <p>{languages.length ? languages.join(', ') : 'Waiting for browser voices...'}</p>
          </div>
        </aside>
      </div>

      <section className="av-player">
        <div className="av-player-status">
          <span className={`av-status-dot ${speaking ? 'active' : ''}`} />
          <div>
            <strong>{status}</strong>
            <small>{speaking ? 'Keep this tab open during playback.' : 'Ready when you are.'}</small>
          </div>
        </div>

        <div className="av-player-actions">
          {!speaking ? (
            <button className="av-play-button" onClick={handlePlay} disabled={!text.trim()}>
              <Play size={18} fill="currentColor" /> Generate speech
            </button>
          ) : (
            <>
              <button className="av-play-button" onClick={handlePause}>
                {paused ? <Play size={18} fill="currentColor" /> : <Pause size={18} />}
                {paused ? 'Resume' : 'Pause'}
              </button>
              <button className="av-stop-button" onClick={() => stopSpeech()}>
                <Square size={16} fill="currentColor" /> Stop
              </button>
            </>
          )}
        </div>
      </section>

      <p className="av-disclaimer">
        This free version plays speech through your browser. It does not create or download MP3 files.
      </p>
    </div>
  );
}
