import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Send, Bot, User, 
  MessageSquare,
  Volume2, Pause, Loader2, Image as ImageIcon, X, Trash2, Mic, MicOff, Menu, Activity
} from 'lucide-react';
import LiveWingman from '../components/LiveWingman';
import { personalityTypes } from '../data/personalityTypes';
import { cn } from '../lib/utils';
import ReactMarkdown from 'react-markdown';
import { toast } from 'sonner';
import imageCompression from 'browser-image-compression';
import { generateGeminiContent, generateGeminiContentStream } from '../utils/gemini';
import { motion, AnimatePresence } from 'framer-motion';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot, addDoc, updateDoc, deleteDoc, doc, orderBy, serverTimestamp, Timestamp } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { handleFirestoreError, OperationType } from '../utils/errorHandling';
import ConfirmModal from '../components/ConfirmModal';



interface Message {
  id: string;
  role: 'user' | 'model';
  content: string;
  isStreaming?: boolean;
  imageUrls?: string[];
}

interface ChatSession {
  id: string;
  title: string;
  updatedAt: number;
  messages: Message[];
}

const INITIAL_MESSAGE: Message = { 
  id: 'initial',
  role: 'model', 
  content: "I'm your live EPIMETHEUS Wingman. Describe the situation, what she just said, or how she's acting, and I'll give you the next move based on her likely personality type." 
};

import { sanitizeInput } from '../utils/security';

export default function WingmanPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('query') || '';
  
  const [sessions, setSessions] = React.useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = React.useState<string | null>(null);
  const [localMessages, setLocalMessages] = React.useState<Message[]>([INITIAL_MESSAGE]);
  const [isInitialLoad, setIsInitialLoad] = React.useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = React.useState(false);

  // Sync sessions from Firestore
  React.useEffect(() => {
    if (!user) {
      setSessions([]);
      setIsInitialLoad(false);
      return;
    }

    const q = query(
      collection(db, 'wingman_sessions'),
      where('userId', '==', user.uid),
      orderBy('updatedAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => {
        const d = doc.data();
        return {
          id: doc.id,
          ...d,
          updatedAt: d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : Date.now()
        };
      }) as ChatSession[];
      setSessions(data);
      
      if (isInitialLoad) {
        if (data.length > 0) {
          setCurrentSessionId(data[0].id);
        }
        setIsInitialLoad(false);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'wingman_sessions');
      setIsInitialLoad(false);
    });

    return () => unsubscribe();
  }, [user, isInitialLoad]);

  // Sync local messages when session changes
  React.useEffect(() => {
    if (currentSessionId) {
      const session = sessions.find(s => s.id === currentSessionId);
      if (session) {
        // Only update if not currently streaming to avoid overwriting
        if (!localMessages.some(m => m.isStreaming)) {
          setLocalMessages(session.messages);
        }
      }
    } else {
      setLocalMessages([INITIAL_MESSAGE]);
    }
  }, [currentSessionId, sessions]);

  // Migration from localStorage
  React.useEffect(() => {
    if (!user || !isInitialLoad) return;

    const migrate = async () => {
      const saved = localStorage.getItem('wingman_sessions');
      if (saved) {
        try {
          const parsed = JSON.parse(saved) as ChatSession[];
          for (const session of parsed) {
            if (sessions.length === 0) {
              await addDoc(collection(db, 'wingman_sessions'), {
                userId: user.uid,
                title: session.title,
                messages: session.messages,
                updatedAt: serverTimestamp(),
                createdAt: serverTimestamp()
              });
            }
          }
          localStorage.removeItem('wingman_sessions');
          localStorage.removeItem('wingman_chat_history');
        } catch (e) {
          console.error("Migration failed", e);
        }
      }
    };

    if (sessions.length === 0 && !isInitialLoad) {
      migrate();
    }
  }, [user, sessions.length, isInitialLoad]);

  const syncToFirestore = async (messagesToSync: Message[], sessionId: string | null) => {
    if (!user) return sessionId;

    const messagesToSave = messagesToSync.map(m => ({
      id: m.id,
      role: m.role,
      content: sanitizeInput(m.content),
      isStreaming: false
    }));

    if (!sessionId) {
      const firstUserMsg = messagesToSync.find(m => m.role === 'user');
      const title = firstUserMsg 
        ? (firstUserMsg.content.length > 30 ? sanitizeInput(firstUserMsg.content.substring(0, 30)) + '...' : sanitizeInput(firstUserMsg.content))
        : 'New Chat';

      try {
        const docRef = await addDoc(collection(db, 'wingman_sessions'), {
          userId: user.uid,
          title,
          messages: messagesToSave,
          updatedAt: serverTimestamp(),
          createdAt: serverTimestamp()
        });
        return docRef.id;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, 'wingman_sessions');
        return null;
      }
    } else {
      try {
        const docRef = doc(db, 'wingman_sessions', sessionId);
        await updateDoc(docRef, {
          messages: messagesToSave,
          updatedAt: serverTimestamp()
        });
        return sessionId;
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, 'wingman_sessions');
        return sessionId;
      }
    }
  };

  const createNewChat = () => {
    setCurrentSessionId(null);
    setLocalMessages([INITIAL_MESSAGE]);
    setIsSidebarOpen(false);
  };

  const deleteSession = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    deleteDoc(doc(db, 'wingman_sessions', id)).then(() => {
      if (currentSessionId === id) {
        setCurrentSessionId(null);
      }
      toast.success('Chat deleted');
    }).catch(error => {
      handleFirestoreError(error, OperationType.DELETE, 'wingman_sessions');
      toast.error('Failed to delete chat');
    });
  };

  const [input, setInput] = React.useState(initialQuery);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isSpeaking, setIsSpeaking] = React.useState<string | null>(null);
  const [isListening, setIsListening] = React.useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = React.useState(false);
  const [mode, setMode] = React.useState<'chat' | 'live'>('chat');
  const [selectedImages, setSelectedImages] = React.useState<string[]>([]);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const audioContextRef = React.useRef<AudioContext | null>(null);
  const currentSourceRef = React.useRef<AudioBufferSourceNode | null>(null);
  const bottomRef = React.useRef<HTMLDivElement>(null);
  const streamingMessageRef = React.useRef<HTMLDivElement>(null);
  const recognitionRef = React.useRef<any>(null);

  React.useEffect(() => {
    if (initialQuery) {
      setSearchParams({}, { replace: true });
    }
  }, [initialQuery, setSearchParams]);

  React.useEffect(() => {
    if ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window) {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;

      recognitionRef.current.onresult = (event: any) => {
        let finalTranscript = '';
        let interimTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }

        if (finalTranscript) {
          setInput(prev => prev + (prev && !prev.endsWith(' ') ? ' ' : '') + finalTranscript);
        }
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error("Speech recognition error", event.error);
        setIsListening(false);
        if (event.error === 'not-allowed') {
          toast.error("Microphone access denied.");
        }
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      toast.error("Speech recognition is not supported in this browser.");
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
        toast.info("Listening...");
      } catch (e) {
        console.error("Failed to start listening", e);
      }
    }
  };

  const playVoice = async (text: string, messageId: string) => {
    if (isSpeaking === messageId) {
      currentSourceRef.current?.stop();
      setIsSpeaking(null);
      return;
    }

    setIsSpeaking(messageId);
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error("Gemini API Key missing for TTS");
      }
      const response = await generateGeminiContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: `Say in a mysterious, deep, professional male voice: ${text}` }] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Fenrir' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        if (!audioContextRef.current) {
          audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
        
        const audioData = Uint8Array.from(atob(base64Audio), c => c.charCodeAt(0)).buffer;
        const audioBuffer = await audioContextRef.current.decodeAudioData(audioData);
        
        const source = audioContextRef.current.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(audioContextRef.current.destination);
        
        source.onended = () => setIsSpeaking(null);
        currentSourceRef.current = source;
        source.start(0);
      } else {
        throw new Error("No audio data received");
      }
    } catch (error) {
      console.error("TTS Error:", error);
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.onend = () => setIsSpeaking(null);
      window.speechSynthesis.speak(utterance);
    }
  };

  const prevMessagesLengthRef = React.useRef(localMessages.length);

  React.useEffect(() => {
    if (scrollRef.current) {
      const isNewMessage = localMessages.length > prevMessagesLengthRef.current;
      const isStreaming = localMessages.some(m => m.isStreaming);
      prevMessagesLengthRef.current = localMessages.length;

      if ((isNewMessage || isStreaming) && bottomRef.current) {
        bottomRef.current.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [localMessages]);

  const clearHistory = () => {
    if (currentSessionId) {
      setConfirmClearHistory(true);
    } else {
      toast.error('No active session to clear');
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const options = {
      maxSizeMB: 0.5,
      maxWidthOrHeight: 1024,
      useWebWorker: true,
    };

    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) {
        toast.error('Please select valid image files');
        continue;
      }

      if (file.size > 5 * 1024 * 1024) {
        toast.error(`Skipped ${file.name}: Image must be smaller than 5MB.`);
        continue;
      }

      try {
        const compressedFile = await imageCompression(file, options);
        const reader = new FileReader();
        reader.onload = (event) => {
          const result = event.target?.result as string;
          if (result) {
            setSelectedImages(prev => [...prev, result]);
          }
        };
        reader.readAsDataURL(compressedFile);
      } catch (error) {
        console.error("Error compressing image:", error);
        toast.error('Failed to process image');
      }
    }
    
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removeImage = (index: number) => {
    setSelectedImages(prev => prev.filter((_, i) => i !== index));
  };

  const handleSend = async () => {
    if ((!input.trim() && selectedImages.length === 0) || isLoading) return;

    const userMessage = input.trim();
    const userMsgId = Date.now().toString();
    const newUserMessage: Message = { 
      id: userMsgId, 
      role: 'user', 
      content: userMessage,
      imageUrls: selectedImages.length > 0 ? [...selectedImages] : undefined
    };
    
    setInput('');
    setSelectedImages([]);
    
    const newMessages = [...localMessages, newUserMessage];
    setLocalMessages(newMessages);
    setIsLoading(true);

    setTimeout(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: 'smooth'
        });
      }
    }, 50);

    let activeSessionId = currentSessionId;
    if (!activeSessionId) {
      activeSessionId = await syncToFirestore(newMessages, null);
      if (activeSessionId) setCurrentSessionId(activeSessionId);
    } else {
      syncToFirestore(newMessages, activeSessionId);
    }

    try {
      const systemInstruction = `You are the "EPIMETHEUS Wingman", an expert in the EPIMETHEUS personality profiling system for women. 
      Your goal is to provide strategic, high-level advice for men navigating dating and social dynamics.
      
      Context:
      - The system identifies 8 types: TDI (Playette), TJI (Social Butterfly), NDI (Hopeful Romantic), NJI (Cinderella), TDR (Private Dancer), TJR (Seductress), NDR (Connoisseur), NJR (Modern Woman).
      - Use the "Emotional Tension Sequence" (ETS) for each type: Intrigue, Arousal, Comfort, Devotion.
      - Focus on "What She Wants" and "What to Avoid".
      - Tone: Mysterious, professional, insightful, and slightly provocative. Not like a typical AI.
      - Avoid excessive bolding. Use natural punctuation.
      - If the user doesn't specify a type, try to infer it from their description of her behavior.
      
      Personality Data:
      ${JSON.stringify(personalityTypes.map(p => ({
        id: p.id,
        name: p.name,
        wants: p.whatSheWants,
        avoid: p.whatToAvoid,
        ets: p.ets,
        strategy: p.strategy,
        relationshipAdvice: p.relationshipAdvice,
        freakDynamics: p.freakDynamics
      })))}`;

      const contents: any[] = localMessages.filter(m => m.id !== 'initial').map(m => {
        const parts: any[] = [{ text: m.content }];
        if (m.imageUrls && m.imageUrls.length > 0) {
          m.imageUrls.forEach(url => {
            const base64Data = url.split(',')[1];
            if (base64Data) {
              parts.push({ inlineData: { data: base64Data, mimeType: "image/jpeg" } });
            }
          });
        }
        return {
          role: m.role === 'user' ? 'user' : 'model',
          parts
        };
      });

      const newUserParts: any[] = [{ text: userMessage || "Analyze these images." }];
      if (newUserMessage.imageUrls && newUserMessage.imageUrls.length > 0) {
        newUserMessage.imageUrls.forEach(url => {
          const base64Data = url.split(',')[1];
          if (base64Data) {
            newUserParts.push({ inlineData: { data: base64Data, mimeType: "image/jpeg" } });
          }
        });
      }
      contents.push({ role: 'user', parts: newUserParts });

      const response = await generateGeminiContentStream({
        model: 'gemini-3-flash-preview',
        contents,
        config: {
          systemInstruction,
        }
      });

      const assistantMsgId = (Date.now() + 1).toString();
      setLocalMessages(prev => [...prev, { id: assistantMsgId, role: 'model', content: '', isStreaming: true }]);

      let fullContent = '';

      for await (const chunk of response) {
        const content = chunk.text || '';
        fullContent += content;
        setLocalMessages(prev => prev.map(m => 
          m.id === assistantMsgId ? { ...m, content: fullContent } : m
        ));
      }

      const finalMessages: Message[] = [...newMessages, { id: assistantMsgId, role: 'model', content: fullContent, isStreaming: false }];
      setLocalMessages(finalMessages);
      
      if (activeSessionId) {
        syncToFirestore(finalMessages, activeSessionId);
      }

    } catch (error) {
      console.error("Wingman Error:", error);
      const errorMessage = error instanceof Error ? error.message : "There was a disturbance in the connection. Please try again.";
      toast.error(errorMessage);
      
      const errorMessages: Message[] = [...newMessages, { 
        id: 'error-' + Date.now(),
        role: 'model', 
        content: errorMessage,
        isStreaming: false
      }];
      setLocalMessages(errorMessages);
      
      if (activeSessionId) {
        syncToFirestore(errorMessages, activeSessionId);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-7xl mx-auto space-y-6 px-4 md:px-8 min-h-[calc(100vh-12rem)] lg:h-[calc(100vh-12rem)] flex flex-col"
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between border-b border-white/10 pb-6 shrink-0">
        <div>
          <h1 className="text-4xl md:text-6xl font-black tracking-tighter text-white uppercase">
            Live Wingman
          </h1>
        </div>
        <div className="text-left md:text-right mt-4 md:mt-0">
          <p className="text-xs font-mono text-slate-500 uppercase tracking-widest">
            Neural Analysis Engine v2.0
          </p>
          <p className="text-xs font-mono text-slate-500 uppercase tracking-widest mt-1">
            Encrypted Connection
          </p>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-6">
        {/* Left Sidebar - Chat History */}
        <div className="hidden lg:flex flex-col gap-4 w-64 shrink-0">
          <button
            onClick={createNewChat}
            className="w-full p-4 rounded-2xl bg-accent-primary text-black font-bold uppercase tracking-widest text-sm hover:bg-white transition-colors flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(242,125,38,0.3)]"
          >
            <MessageSquare className="w-4 h-4" />
            New Chat
          </button>

          <div className="flex-1 p-5 rounded-2xl bg-mystic-900 border border-white/5 shadow-2xl flex flex-col min-h-0">
            <h3 className="text-xs font-mono text-slate-400 uppercase tracking-widest mb-4 border-b border-white/5 pb-2">
              Recent Sessions
            </h3>
            <div className="space-y-2 flex-1 overflow-y-auto pr-2 custom-scrollbar" data-lenis-prevent>
              {sessions.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">No recent sessions</p>
              ) : (
                sessions.map(session => (
                  <div
                    key={session.id}
                    onClick={() => setCurrentSessionId(session.id)}
                    className={cn(
                      "w-full p-3 rounded-xl border transition-all text-left group flex items-start justify-between gap-2 cursor-pointer",
                      currentSessionId === session.id
                        ? "bg-white/10 border-white/20"
                        : "bg-white/5 border-transparent hover:border-white/10 hover:bg-white/10"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-white mb-1 truncate">
                        {session.title}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {new Date(session.updatedAt).toLocaleDateString()}
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(session.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-red-500/20 hover:text-red-400 rounded-lg transition-all text-slate-400 shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Main Chat Area */}
        <div className="flex-1 flex flex-col rounded-2xl bg-mystic-950 border border-white/10 shadow-2xl overflow-hidden relative min-w-0">
          {/* Grid Background */}
          <div className="absolute inset-0 pointer-events-none opacity-20" style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, rgba(255,255,255,0.15) 1px, transparent 0)', backgroundSize: '24px 24px' }} />
          
          {/* Chat Header */}
          <div className="relative z-10 p-4 border-b border-white/10 bg-mystic-900 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <button 
                onClick={() => setIsSidebarOpen(true)}
                className="lg:hidden p-2 -ml-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="w-8 h-8 rounded-lg bg-accent-primary/20 border border-accent-primary/50 flex items-center justify-center">
                <Bot className="w-4 h-4 text-accent-primary" />
              </div>
              <div>
                <span className="text-sm font-bold text-white block">Wingman Interface</span>
                <span className="text-[10px] text-accent-primary font-mono uppercase tracking-widest">Awaiting Input...</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex bg-mystic-900 p-1 rounded-xl border border-white/5 mr-2">
                <button
                  onClick={() => setMode('chat')}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all flex items-center gap-1.5",
                    mode === 'chat' ? "bg-accent-primary/20 text-accent-primary shadow-sm" : "text-slate-400 hover:text-slate-200"
                  )}
                >
                  <MessageSquare className="w-3 h-3" /> Chat
                </button>
                <button
                  onClick={() => setMode('live')}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all flex items-center gap-1.5",
                    mode === 'live' ? "bg-accent-primary/20 text-accent-primary shadow-sm" : "text-slate-400 hover:text-slate-200"
                  )}
                >
                  <Activity className="w-3 h-3" /> Live
                </button>
              </div>
              <div className="px-2 py-1 rounded bg-white/5 border border-white/10 text-[10px] font-mono text-slate-400 hidden sm:block">
                SESSION_ID: {currentSessionId || 'NEW'}
              </div>
              <button 
                onClick={clearHistory}
                className="p-2 rounded-lg bg-white/5 border border-white/10 text-slate-400 hover:text-red-400 hover:bg-red-500/10 hover:border-red-500/20 transition-all"
                title="Clear History"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {mode === 'live' ? (
            <div className="flex-1 p-4 md:p-8 overflow-y-auto relative z-10">
              <LiveWingman />
            </div>
          ) : (
            <>
              {/* Messages */}
              <div 
                ref={scrollRef}
                className="relative z-10 flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 scrollbar-hide" data-lenis-prevent
              >
            {localMessages.map((msg) => (
              <div
                key={msg.id}
                ref={msg.isStreaming ? streamingMessageRef : null}
                className={cn(
                  "flex gap-3 sm:gap-4 max-w-[95%] sm:max-w-[85%] animate-in fade-in slide-in-from-bottom-2",
                  msg.role === 'user' ? "ml-auto flex-row-reverse" : ""
                )}
              >
                <div className={cn(
                  "w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border mt-1",
                  msg.role === 'user' 
                    ? "bg-mystic-800 border-white/20" 
                    : "bg-accent-primary/20 border-accent-primary/50"
                )}>
                  {msg.role === 'user' ? <User className="w-4 h-4 text-slate-300" /> : <Bot className="w-4 h-4 text-accent-primary" />}
                </div>
                <div className="space-y-1 flex-1 min-w-0">
                  <div className={cn(
                    "text-[10px] uppercase tracking-widest font-mono text-slate-500 mb-1",
                    msg.role === 'user' ? "text-right" : "text-left"
                  )}>
                    {msg.role === 'user' ? 'Subject' : 'Wingman'}
                  </div>
                  <div className={cn(
                    "p-3 sm:p-4 rounded-xl text-sm leading-relaxed relative group/msg",
                    msg.role === 'user' 
                      ? "bg-mystic-800 text-slate-200 border border-white/10 text-left" 
                      : "bg-accent-primary/5 border border-accent-primary/20 text-slate-300 markdown-body text-left"
                  )}>
                    {msg.imageUrls && msg.imageUrls.length > 0 && (
                      <div className="mb-3 flex flex-wrap gap-2">
                        {msg.imageUrls.map((url, i) => (
                          <div key={i} className="rounded-lg overflow-hidden border border-white/10">
                            <img src={url} alt="Uploaded content" className="max-w-full h-auto max-h-[200px] object-contain bg-black/50" />
                          </div>
                        ))}
                      </div>
                    )}
                    <ReactMarkdown>{msg.content + (msg.isStreaming ? ' ▌' : '')}</ReactMarkdown>

                    {msg.role === 'model' && !msg.isStreaming && msg.content && (
                      <button
                        onClick={() => playVoice(msg.content, msg.id)}
                        className={cn(
                          "absolute -right-2 sm:-right-10 top-2 p-2 rounded-lg bg-mystic-900 border border-white/10 text-slate-500 hover:text-accent-primary hover:border-accent-primary/50 transition-all opacity-0 group-hover/msg:opacity-100",
                          isSpeaking === msg.id && "opacity-100 text-accent-primary border-accent-primary/50"
                        )}
                        title="Listen to Wingman"
                      >
                        {isSpeaking === msg.id ? <Pause className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {isLoading && !localMessages.some(m => m.isStreaming) && (
              <div className="flex gap-3 sm:gap-4 max-w-[85%] animate-pulse">
                <div className="w-8 h-8 rounded-lg bg-accent-primary/20 border border-accent-primary/50 flex items-center justify-center shrink-0 mt-1">
                  <Bot className="w-4 h-4 text-accent-primary" />
                </div>
                <div className="space-y-1 flex-1">
                  <div className="text-[10px] uppercase tracking-widest font-mono text-slate-500 mb-1">Wingman</div>
                  <div className="p-4 rounded-xl bg-accent-primary/5 border border-accent-primary/20 flex gap-3 items-center">
                    <Loader2 className="w-4 h-4 text-accent-primary animate-spin" />
                    <span className="text-xs font-mono text-accent-primary uppercase tracking-widest">Processing...</span>
                  </div>
                </div>
              </div>
            )}
            <div ref={bottomRef} className="h-px w-full" />
          </div>

          {/* Input Area */}
          <div className="relative z-10 p-4 border-t border-white/10 bg-mystic-900 shrink-0">
            {selectedImages.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2">
                {selectedImages.map((url, i) => (
                  <div key={i} className="relative rounded-lg overflow-hidden border border-white/20">
                    <img src={url} alt="Selected" className="h-16 w-auto object-cover" />
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                      <button 
                        onClick={() => removeImage(i)}
                        className="p-1 bg-red-500 text-white rounded hover:bg-red-600 transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2">
              <label htmlFor="wingman-image-upload" className="sr-only">Upload images</label>
              <input
                id="wingman-image-upload"
                name="wingman-image-upload"
                type="file"
                accept="image/*"
                multiple
                ref={fileInputRef}
                onChange={handleImageUpload}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="p-3 rounded-xl bg-white/5 border border-white/10 text-slate-400 hover:text-white hover:bg-white/10 transition-all shrink-0"
                title="Upload Images"
              >
                <ImageIcon className="w-5 h-5" />
              </button>
              <button
                onClick={toggleListening}
                className={cn(
                  "p-3 rounded-xl border transition-all shrink-0",
                  isListening 
                    ? "bg-red-500/20 border-red-500/50 text-red-500 animate-pulse" 
                    : "bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10"
                )}
                title={isListening ? "Stop Listening" : "Start Voice Wingman"}
              >
                {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
              <div className="relative flex-1">
                <label htmlFor="wingman-chat-input" className="sr-only">Enter query parameters</label>
                <input
                  id="wingman-chat-input"
                  name="wingman-chat-input"
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  placeholder="Enter query parameters..."
                  className="w-full bg-mystic-950 border border-white/10 rounded-xl py-3 px-4 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-accent-primary/50 transition-all text-sm font-mono"
                />
              </div>
              <button
                onClick={handleSend}
                disabled={isLoading || (!input.trim() && selectedImages.length === 0)}
                className="p-3 rounded-xl bg-accent-primary text-white disabled:opacity-50 disabled:cursor-not-allowed transition-all hover:bg-accent-primary/90 shrink-0"
              >
                <Send className="w-5 h-5" />
              </button>
            </div>
          </div>
            </>
          )}
        </div>
      </div>

      {/* Mobile Sidebar Overlay */}
      <ConfirmModal
        isOpen={!!confirmDeleteId}
        onClose={() => setConfirmDeleteId(null)}
        onConfirm={() => confirmDeleteId && deleteSession(confirmDeleteId)}
        title="Delete Chat"
        message="Are you sure you want to delete this chat session? This action cannot be undone."
        confirmText="Delete"
        variant="danger"
      />

      <ConfirmModal
        isOpen={confirmClearHistory}
        onClose={() => setConfirmClearHistory(false)}
        onConfirm={() => currentSessionId && deleteSession(currentSessionId)}
        title="Clear History"
        message="Are you sure you want to clear this conversation? This will delete the current session."
        confirmText="Clear"
        variant="danger"
      />

      <AnimatePresence>
        {isSidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSidebarOpen(false)}
              className="fixed inset-0 bg-black/80 backdrop-blur-sm z-40 lg:hidden"
            />
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed inset-y-0 left-0 w-72 bg-mystic-900 border-r border-white/10 z-50 lg:hidden flex flex-col p-4"
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-sm font-bold text-white uppercase tracking-widest">Chat History</h2>
                <button 
                  onClick={() => setIsSidebarOpen(false)}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <button
                onClick={() => {
                  createNewChat();
                  setIsSidebarOpen(false);
                }}
                className="w-full p-4 rounded-2xl bg-accent-primary text-black font-bold uppercase tracking-widest text-sm hover:bg-white transition-colors flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(242,125,38,0.3)] mb-6 shrink-0"
              >
                <MessageSquare className="w-4 h-4" />
                New Chat
              </button>

              <div className="flex-1 overflow-y-auto space-y-2 custom-scrollbar pr-2">
                {sessions.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-4">No recent sessions</p>
                ) : (
                  sessions.map(session => (
                    <div
                      key={session.id}
                      onClick={() => {
                        setCurrentSessionId(session.id);
                        setIsSidebarOpen(false);
                      }}
                      className={cn(
                        "w-full p-3 rounded-xl border transition-all text-left group flex items-start justify-between gap-2 cursor-pointer",
                        currentSessionId === session.id
                          ? "bg-white/10 border-white/20"
                          : "bg-white/5 border-transparent hover:border-white/10 hover:bg-white/10"
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white mb-1 truncate">
                          {session.title}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {new Date(session.updatedAt).toLocaleDateString()}
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(session.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-red-500/20 hover:text-red-400 rounded-lg transition-all text-slate-400 shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
