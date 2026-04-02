import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, MicOff, Loader2, AlertCircle, Volume2, Activity } from 'lucide-react';
import { LiveServerMessage, Modality } from "@google/genai";
import { toast } from 'sonner';
import { cn } from '../lib/utils';
import { connectGeminiLive } from '../utils/gemini';

interface TranscriptItem {
  id: string;
  role: 'user' | 'model';
  text: string;
  isFinal: boolean;
}

export default function LiveWingman() {
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [transcripts, setTranscripts] = useState<TranscriptItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  
  const sessionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const playbackQueueRef = useRef<Float32Array[]>([]);
  const isPlayingRef = useRef(false);
  const nextPlayTimeRef = useRef(0);
  const transcriptIdCounter = useRef(0);

  const connect = async () => {
    setIsConnecting(true);
    setError(null);
    setTranscripts([]);

    try {
      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          channelCount: 1,
          sampleRate: 16000,
        } 
      });
      mediaStreamRef.current = stream;

      // Setup AudioContext for recording and playback
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 16000,
      });

      // Setup recording
      sourceRef.current = audioContextRef.current.createMediaStreamSource(stream);
      processorRef.current = audioContextRef.current.createScriptProcessor(4096, 1, 1);
      
      sourceRef.current.connect(processorRef.current);
      processorRef.current.connect(audioContextRef.current.destination);

      const sessionPromise = connectGeminiLive({
        model: "gemini-3.1-flash-live-preview",
        callbacks: {
          onopen: () => {
            setIsConnected(true);
            setIsConnecting(false);
            toast.success("Connected to Live Wingman");

            // Start sending audio
            processorRef.current!.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              // Convert Float32Array to Int16Array (PCM)
              const pcmData = new Int16Array(inputData.length);
              for (let i = 0; i < inputData.length; i++) {
                const s = Math.max(-1, Math.min(1, inputData[i]));
                pcmData[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
              }
              
              // Convert to base64
              const buffer = new ArrayBuffer(pcmData.length * 2);
              const view = new DataView(buffer);
              for (let i = 0; i < pcmData.length; i++) {
                view.setInt16(i * 2, pcmData[i], true); // true for little-endian
              }
              const base64Data = btoa(String.fromCharCode(...new Uint8Array(buffer)));

              sessionPromise.then((session) => {
                session.sendRealtimeInput({
                  audio: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
                });
              });
            };
          },
          onmessage: async (message: LiveServerMessage) => {
            // Handle audio output
            const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (base64Audio) {
              playAudioChunk(base64Audio);
            }

            // Handle interruption
            if (message.serverContent?.interrupted) {
              playbackQueueRef.current = [];
              isPlayingRef.current = false;
            }

            // Handle transcription
            const modelTranscription = message.serverContent?.modelTurn?.parts[0]?.text;
            if (modelTranscription) {
              addTranscript('model', modelTranscription, true);
            }

            // Handle user transcription (if enabled in config)
            // Note: The Live API might send user transcription differently or not at all depending on config
            // We'll rely on the config below.
          },
          onerror: (err) => {
            console.error("Live API Error:", err);
            setError("Connection error occurred.");
            disconnect();
          },
          onclose: () => {
            disconnect();
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Fenrir" } },
          },
          systemInstruction: "You are an expert dating wingman. Provide concise, actionable advice based on the user's situation. Keep responses short and punchy.",
        },
      });

      sessionRef.current = sessionPromise;

    } catch (err: any) {
      console.error("Failed to connect:", err);
      setError(err.message || "Failed to connect to microphone or API.");
      setIsConnecting(false);
      disconnect();
    }
  };

  const playAudioChunk = (base64Data: string) => {
    if (!audioContextRef.current) return;

    // Decode base64 PCM data
    const binaryString = atob(base64Data);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    
    // Convert Int16 to Float32
    const int16Array = new Int16Array(bytes.buffer);
    const float32Array = new Float32Array(int16Array.length);
    for (let i = 0; i < int16Array.length; i++) {
        float32Array[i] = int16Array[i] / 32768.0;
    }

    playbackQueueRef.current.push(float32Array);
    scheduleNextPlayback();
  };

  const scheduleNextPlayback = () => {
    if (isPlayingRef.current || playbackQueueRef.current.length === 0 || !audioContextRef.current) return;

    isPlayingRef.current = true;
    const audioData = playbackQueueRef.current.shift()!;
    
    const audioBuffer = audioContextRef.current.createBuffer(1, audioData.length, 24000); // Output sample rate is usually 24kHz
    audioBuffer.getChannelData(0).set(audioData);

    const source = audioContextRef.current.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(audioContextRef.current.destination);

    const currentTime = audioContextRef.current.currentTime;
    const startTime = Math.max(currentTime, nextPlayTimeRef.current);
    
    source.start(startTime);
    nextPlayTimeRef.current = startTime + audioBuffer.duration;

    source.onended = () => {
      isPlayingRef.current = false;
      scheduleNextPlayback();
    };
  };

  const disconnect = () => {
    if (sessionRef.current) {
      sessionRef.current.then((session: any) => {
        if (session && typeof session.close === 'function') {
          session.close();
        }
      }).catch(console.error);
      sessionRef.current = null;
    }

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }

    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }

    playbackQueueRef.current = [];
    isPlayingRef.current = false;
    nextPlayTimeRef.current = 0;
    
    setIsConnected(false);
    setIsConnecting(false);
  };

  const addTranscript = (role: 'user' | 'model', text: string, isFinal: boolean) => {
    setTranscripts(prev => {
      const newId = `msg-${transcriptIdCounter.current++}`;
      return [...prev, { id: newId, role, text, isFinal }];
    });
  };

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, []);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Activity className="w-6 h-6 text-accent-primary" />
            Live Audio Transcription
          </h2>
          <p className="text-slate-400 text-sm">Real-time voice interaction with your Wingman.</p>
        </div>
        
        <button
          onClick={isConnected ? disconnect : connect}
          disabled={isConnecting}
          className={cn(
            "px-6 py-3 rounded-xl font-bold flex items-center gap-2 transition-all",
            isConnected 
              ? "bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/30" 
              : "accent-gradient text-white shadow-lg shadow-accent-primary/20 hover:scale-[1.02]",
            isConnecting && "opacity-50 cursor-not-allowed"
          )}
        >
          {isConnecting ? (
            <><Loader2 className="w-5 h-5 animate-spin" /> Connecting...</>
          ) : isConnected ? (
            <><MicOff className="w-5 h-5" /> Disconnect</>
          ) : (
            <><Mic className="w-5 h-5" /> Start Live Session</>
          )}
        </button>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-xl mb-6 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      <div className="flex-1 glass-card rounded-2xl overflow-hidden flex flex-col min-h-[400px]">
        {isConnected ? (
          <div className="flex-1 p-6 overflow-y-auto space-y-4" data-lenis-prevent>
            {transcripts.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-500 space-y-4">
                <div className="relative">
                  <div className="w-16 h-16 rounded-full bg-accent-primary/20 flex items-center justify-center">
                    <Mic className="w-8 h-8 text-accent-primary animate-pulse" />
                  </div>
                  <div className="absolute inset-0 rounded-full border-2 border-accent-primary/30 animate-ping" />
                </div>
                <p>Listening... speak into your microphone.</p>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {transcripts.map((t) => (
                  <motion.div
                    key={t.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={cn(
                      "max-w-[80%] rounded-2xl p-4",
                      t.role === 'user' 
                        ? "bg-accent-primary/20 text-white ml-auto border border-accent-primary/30" 
                        : "bg-mystic-900 text-slate-200 border border-white/5"
                    )}
                  >
                    <div className="flex items-center gap-2 mb-1 opacity-50 text-xs uppercase tracking-wider font-bold">
                      {t.role === 'user' ? (
                        <><Mic className="w-3 h-3" /> You</>
                      ) : (
                        <><Volume2 className="w-3 h-3" /> Wingman</>
                      )}
                    </div>
                    <p>{t.text}</p>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-500 p-8 text-center">
            <Activity className="w-16 h-16 mb-4 opacity-20" />
            <h3 className="text-xl font-bold text-white mb-2">Live Audio Mode</h3>
            <p className="max-w-md">
              Connect to start a real-time voice conversation with your Wingman. 
              Speak naturally, and the AI will respond with audio and live transcription.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
