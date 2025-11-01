"use client";
import { useEffect, useMemo, useRef, useState } from 'react';

// Simple WebAudio engine with brown noise + streamed audio with fade
class AudioEngine {
  private audioCtx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private mediaElement: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private currentType: 'brown' | 'stream' | null = null;

  async ensureContext(): Promise<AudioContext> {
    if (this.audioCtx) return this.audioCtx;
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    this.audioCtx = ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);
    this.gain = gain;
    return ctx;
  }

  async fadeTo(target: number, seconds: number) {
    const ctx = await this.ensureContext();
    if (!this.gain) return;
    const now = ctx.currentTime;
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setValueAtTime(this.gain.gain.value, now);
    this.gain.gain.linearRampToValueAtTime(target, now + Math.max(0.05, seconds));
  }

  async playBrownNoise() {
    const ctx = await this.ensureContext();
    this.stop();
    this.currentType = 'brown';

    // Brown noise generation
    const bufferSize = 2 * ctx.sampleRate;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let lastOut = 0.0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      output[i] = (lastOut + (0.02 * white)) / 1.02;
      lastOut = output[i];
      output[i] *= 3.5; // gain
    }
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    source.connect(this.gain!);
    source.start(0);
    this.sourceNode = source;
  }

  async playStream(url: string) {
    const ctx = await this.ensureContext();
    this.stop();
    this.currentType = 'stream';

    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.src = url;
    audio.loop = true;
    await audio.play().catch(() => {/* will start once faded in */});

    const source = ctx.createMediaElementSource(audio);
    source.connect(this.gain!);
    this.mediaElement = audio;
    this.mediaSource = source;
  }

  async play(type: 'brown' | 'stream', url?: string) {
    if (type === 'brown') await this.playBrownNoise();
    else if (type === 'stream' && url) await this.playStream(url);
  }

  stop() {
    try {
      if (this.sourceNode) {
        this.sourceNode.stop();
        this.sourceNode.disconnect();
        this.sourceNode = null;
      }
    } catch {}
    try {
      if (this.mediaElement) {
        this.mediaElement.pause();
        this.mediaElement.src = '';
        this.mediaElement.load();
        this.mediaElement = null;
      }
      if (this.mediaSource) {
        this.mediaSource.disconnect();
        this.mediaSource = null;
      }
    } catch {}
    this.currentType = null;
  }

  async destroy() {
    this.stop();
    if (this.audioCtx) {
      await this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.gain = null;
    }
  }
}

const DEFAULT_RAIN = 'https://cdn.pixabay.com/download/audio/2022/03/15/audio_89771a4e57.mp3?filename=rain-and-thunder-ambient-110448.mp3';
const DEFAULT_LOFI = 'https://cdn.pixabay.com/download/audio/2023/04/06/audio_2d507205b3.mp3?filename=lofi-study-143154.mp3';

type FocusMode = 'Off' | 'Work' | 'Study' | 'Sleep' | 'Custom';
type SoundKind = 'Brown Noise' | 'Rain' | 'Lo-fi' | 'Playlist URL';

export default function Page() {
  const engineRef = useRef<AudioEngine>();
  if (!engineRef.current) engineRef.current = new AudioEngine();

  const [open, setOpen] = useState(true);
  const [isPlaying, setPlaying] = useState(false);
  const [focusMode, setFocusMode] = useState<FocusMode>('Off');
  const [followFocus, setFollowFocus] = useState(true);
  const [sound, setSound] = useState<SoundKind>('Brown Noise');
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [volume, setVolume] = useState(0.7);
  const [fadeSec, setFadeSec] = useState(2);

  const streamUrl = useMemo(() => {
    if (sound === 'Rain') return DEFAULT_RAIN;
    if (sound === 'Lo-fi') return DEFAULT_LOFI;
    if (sound === 'Playlist URL' && playlistUrl.trim()) return playlistUrl.trim();
    return '';
  }, [sound, playlistUrl]);

  useEffect(() => {
    return () => { engineRef.current?.destroy(); };
  }, []);

  const start = async () => {
    const engine = engineRef.current!;
    if (sound === 'Brown Noise') await engine.play('brown');
    else if (streamUrl) await engine.play('stream', streamUrl);
    await engine.fadeTo(volume, fadeSec);
    setPlaying(true);
  };

  const stop = async () => {
    const engine = engineRef.current!;
    await engine.fadeTo(0, fadeSec);
    // allow fade out tail before stop
    setTimeout(() => engine.stop(), Math.max(50, fadeSec * 1000 + 100));
    setPlaying(false);
  };

  const toggle = async () => {
    if (isPlaying) await stop(); else await start();
  };

  useEffect(() => {
    if (!isPlaying) return;
    engineRef.current?.fadeTo(volume, 0.2);
  }, [volume, isPlaying]);

  // Simulate following Focus: when Focus becomes Off, fade out; non-Off, fade in
  useEffect(() => {
    if (!followFocus) return;
    if (focusMode === 'Off') { if (isPlaying) void stop(); }
    else { if (!isPlaying) void start(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusMode, followFocus]);

  return (
    <main>
      <div className="menu-bar">
        <button aria-label="Zone" className="menu-icon" onClick={() => setOpen(o => !o)}>
          <WaveIcon />
        </button>
        {open && (
          <div className="popover">
            <div className="popover-arch">
              <div className="arch-overlay" />
              <div className="bubble" />
            </div>
            <div className="content">
              <div className="header">
                <div className="title">
                  <h1>Zone</h1>
                  <span className="mode">{focusMode === 'Off' ? 'Idle' : `${focusMode} Focus`}</span>
                </div>
                <button className="play" onClick={toggle} aria-label={isPlaying ? 'Pause' : 'Play'}>
                  {isPlaying ? <PauseIcon/> : <PlayIcon/>}
                </button>
              </div>

              <div className="row">
                <span className="label">Focus Mode</span>
                <select className="select" value={focusMode} onChange={(e) => setFocusMode(e.target.value as FocusMode)}>
                  <option>Off</option>
                  <option>Work</option>
                  <option>Study</option>
                  <option>Sleep</option>
                  <option>Custom</option>
                </select>
              </div>

              <div className="row">
                <span className="label">Sound</span>
                <select className="select" value={sound} onChange={(e) => setSound(e.target.value as SoundKind)}>
                  <option>Brown Noise</option>
                  <option>Rain</option>
                  <option>Lo-fi</option>
                  <option>Playlist URL</option>
                </select>
              </div>

              {sound === 'Playlist URL' && (
                <div className="row">
                  <span className="label">Playlist or stream URL</span>
                  <input className="text" placeholder="https://?" value={playlistUrl} onChange={e => setPlaylistUrl(e.target.value)} />
                </div>
              )}

              <div className="range-row" style={{ margin: '12px 0' }}>
                <div>
                  <div className="label">Volume</div>
                  <input className="slider" type="range" min={0} max={1} step={0.01} value={volume} onChange={(e) => setVolume(parseFloat(e.target.value))} />
                </div>
                <div className="small">{Math.round(volume * 100)}%</div>
              </div>

              <div className="range-row" style={{ margin: '12px 0' }}>
                <div>
                  <div className="label">Fade Duration</div>
                  <input className="slider" type="range" min={0} max={8} step={0.5} value={fadeSec} onChange={(e) => setFadeSec(parseFloat(e.target.value))} />
                </div>
                <div className="small">{fadeSec.toFixed(1)}s</div>
              </div>

              <div className="row" style={{ alignItems: 'center' }}>
                <span className="label">Follow Focus</span>
                <label className="switch">
                  <input type="checkbox" checked={followFocus} onChange={(e) => setFollowFocus(e.target.checked)} />
                  <span className="track"><span className="thumb" /></span>
                </label>
              </div>

              <div className="hr" />
              <div className="footer">
                <span>Seamless, sonic, calm</span>
                <a href="https://vercel.com" target="_blank" rel="noreferrer" className="brand">ZONE</a>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

function WaveIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 12c2-4 4-4 6 0s4 4 6 0 4-4 4 0" stroke="url(#g)" strokeWidth="2" strokeLinecap="round"/>
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4b7cff"/>
          <stop offset="1" stopColor="#ff7cc2"/>
        </linearGradient>
      </defs>
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="11" stroke="rgba(255,255,255,0.35)"/>
      <path d="M10 8l6 4-6 4V8z" fill="url(#p)"/>
      <defs>
        <linearGradient id="p" x1="8" y1="6" x2="18" y2="18" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4b7cff"/>
          <stop offset="1" stopColor="#ff7cc2"/>
        </linearGradient>
      </defs>
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="11" stroke="rgba(255,255,255,0.35)"/>
      <rect x="9" y="8" width="2.8" height="8" rx="1" fill="url(#q)"/>
      <rect x="12.2" y="8" width="2.8" height="8" rx="1" fill="url(#q)"/>
      <defs>
        <linearGradient id="q" x1="8" y1="6" x2="18" y2="18" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4b7cff"/>
          <stop offset="1" stopColor="#ff7cc2"/>
        </linearGradient>
      </defs>
    </svg>
  );
}
