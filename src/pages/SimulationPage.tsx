import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Send, Bot, Loader2, Play, Square, RefreshCw, Shield, Target, Award, 
  History, Trash2, X, Menu
} from 'lucide-react';
import { personalityTypes } from '../data/personalityTypes';
import { cn } from '../lib/utils';
import ReactMarkdown from 'react-markdown';
import { toast } from 'sonner';
import { generateGeminiContentStream } from '../utils/gemini';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot, updateDoc, deleteDoc, doc, setDoc, orderBy, serverTimestamp, Timestamp } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { handleFirestoreError, OperationType } from '../utils/errorHandling';
import ConfirmModal from '../components/ConfirmModal';



interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
}

import { sanitizeInput } from '../utils/security';

export default function SimulationPage() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<any[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [typeId, setTypeId] = useState(personalityTypes[0].id);
  const [isActive, setIsActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Sync sessions from Firestore
  useEffect(() => {
    if (!user) {
      setSessions([]);
      setIsInitialLoad(false);
      return;
    }

    const q = query(
      collection(db, 'simulation_sessions'),
      where('userId', '==', user.uid),
      orderBy('updatedAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        updatedAt: (doc.data().updatedAt as Timestamp)?.toMillis() || Date.now()
      }));
      setSessions(data);
      
      if (isInitialLoad) {
        setIsInitialLoad(false);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'simulation_sessions');
      setIsInitialLoad(false);
    });

    return () => unsubscribe();
  }, [user, isInitialLoad]);

  // Load current session messages
  useEffect(() => {
    const current = sessions.find(s => s.id === currentSessionId);
    if (current) {
      setMessages(current.messages || []);
      setFeedback(current.feedback || null);
      setIsActive(current.isActive || false);
      setTypeId(current.typeId || personalityTypes[0].id);
    } else if (!currentSessionId) {
      setMessages([]);
      setFeedback(null);
      setIsActive(false);
    }
  }, [currentSessionId, sessions]);

  const updateSession = (updates: any) => {
    if (!user || !currentSessionId) return;
    
    // Sanitize messages if they are being updated
    const sanitizedUpdates = { ...updates };
    if (sanitizedUpdates.messages) {
      sanitizedUpdates.messages = sanitizedUpdates.messages.map((m: any) => ({
        ...m,
        content: sanitizeInput(m.content)
      }));
    }
    if (sanitizedUpdates.feedback) {
      sanitizedUpdates.feedback = sanitizeInput(sanitizedUpdates.feedback);
    }

    updateDoc(doc(db, 'simulation_sessions', currentSessionId), {
      ...sanitizedUpdates,
      updatedAt: serverTimestamp()
    }).catch(error => {
      handleFirestoreError(error, OperationType.UPDATE, 'simulation_sessions');
    });
  };

  const deleteSession = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    deleteDoc(doc(db, 'simulation_sessions', id)).then(() => {
      if (currentSessionId === id) {
        setCurrentSessionId(null);
      }
      toast.success('Simulation deleted');
    }).catch(error => {
      handleFirestoreError(error, OperationType.DELETE, 'simulation_sessions');
    });
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const startSimulation = async () => {
    if (!user) return;
    
    setIsActive(true);
    setMessages([]);
    setFeedback(null);
    setIsLoading(true);

    try {
      const selectedType = personalityTypes.find(p => p.id === typeId);

      const systemInstruction = `You are an AI simulating a woman with the "${selectedType?.name}" (${selectedType?.id}) personality type from the EPIMETHEUS framework.
      
      Key Traits: ${selectedType?.keyTraits.join(', ')}
      What She Wants: ${selectedType?.whatSheWants}
      What to Avoid: ${selectedType?.whatToAvoid.join(', ')}
      
      Your goal is to roleplay a conversation with the user. You should act exactly like this personality type.
      CRITICAL: You are a Filipina. You MUST use occasional Tagalog/Taglish words and expressions naturally (e.g., "grabe", "talaga", "naman", "ano ba", "sobra") to make the scenario authentic to a modern Filipina context.
      Start the conversation with a typical opening message or response to a dating app match.
      Keep your responses realistic, engaging, and true to the archetype. Do not break character.`;

      const initialMessage: Message = { id: 'sys', role: 'system', content: systemInstruction };
      
      // Generate ID client-side to avoid blocking
      const newSessionRef = doc(collection(db, 'simulation_sessions'));
      const newSessionId = newSessionRef.id;
      setCurrentSessionId(newSessionId);

      // Create session in Firestore without awaiting
      setDoc(newSessionRef, {
        userId: user.uid,
        typeId,
        messages: [initialMessage],
        isActive: true,
        feedback: null,
        updatedAt: serverTimestamp(),
        createdAt: serverTimestamp()
      }).catch(error => {
        handleFirestoreError(error, OperationType.CREATE, 'simulation_sessions');
      });

      const response = await generateGeminiContentStream({
        model: 'gemini-3-flash-preview',
        contents: [{ role: 'user', parts: [{ text: 'Start the simulation.' }] }],
        config: {
          systemInstruction,
        }
      });

      const assistantMsgId = Date.now().toString();
      const initialMessages: Message[] = [
        initialMessage,
        { id: assistantMsgId, role: 'assistant', content: '' }
      ];
      setMessages(initialMessages);

      let fullContent = '';
      for await (const chunk of response) {
        const content = chunk.text || '';
        fullContent += content;
        setMessages(prev => prev.map(m => 
          m.id === assistantMsgId ? { ...m, content: fullContent } : m
        ));
      }

      // Update session with initial response
      updateDoc(newSessionRef, {
        messages: [initialMessage, { id: assistantMsgId, role: 'assistant', content: fullContent }],
        updatedAt: serverTimestamp()
      }).catch(error => {
        handleFirestoreError(error, OperationType.UPDATE, 'simulation_sessions');
      });

    } catch (error) {
      console.error("Simulation Error:", error);
      toast.error("Failed to start simulation.");
      setIsActive(false);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading || !isActive || !currentSessionId) return;

    const sanitizedInput = sanitizeInput(input);
    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: sanitizedInput };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput('');
    setIsLoading(true);

    try {
      const selectedType = personalityTypes.find(p => p.id === typeId);

      const systemInstruction = `You are playing the role of a woman with the following EPIMETHEUS personality profile:
      
      Type: ${selectedType?.name} (${selectedType?.id})
      Key Traits: ${selectedType?.keyTraits.join(', ')}
      What She Wants: ${selectedType?.whatSheWants}
      What to Avoid: ${selectedType?.whatToAvoid.join(', ')}
      
      Scenario: You are on a first date or in a social setting. 
      Your goal is to stay perfectly in character. Do not break character.
      Respond naturally, using the traits and motivations of this specific type.
      Use occasional Tagalog/Taglish words naturally (e.g., 'grabe', 'talaga', 'naman', 'ano ba').
      
      Keep responses concise (1-3 sentences) as if in a real conversation.`;

      const contents = newMessages.map(m => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }]
      }));

      const response = await generateGeminiContentStream({
        model: 'gemini-3-flash-preview',
        contents,
        config: {
          systemInstruction,
        }
      });

      const assistantMsgId = Date.now().toString();
      setMessages(prev => [...prev, { id: assistantMsgId, role: 'assistant', content: '' }]);

      let fullContent = '';
      for await (const chunk of response) {
        const content = chunk.text || '';
        fullContent += content;
        setMessages(prev => prev.map(m => 
          m.id === assistantMsgId ? { ...m, content: fullContent } : m
        ));
      }

      // Update session in Firestore
      await updateSession({
        messages: [...newMessages, { id: assistantMsgId, role: 'assistant', content: fullContent }]
      });

    } catch (error) {
      console.error("Simulation Error:", error);
      const errorMessage = error instanceof Error ? error.message : "Failed to get response.";
      toast.error(errorMessage);
      setMessages(prev => [...prev, { 
        id: 'error-' + Date.now(),
        role: 'assistant', 
        content: "I'm having trouble connecting right now. Could you repeat that?"
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const endSimulation = async () => {
    if (!currentSessionId) return;
    setIsActive(false);
    setIsLoading(true);

    try {
      const selectedType = personalityTypes.find(p => p.id === typeId);
      const conversationHistory = messages.filter(m => m.role !== 'system').map(m => `${m.role === 'user' ? 'User' : 'Target'}: ${m.content}`).join('\n');

      const feedbackInstruction = `You are an expert dating coach evaluating a roleplay simulation.
      The user was interacting with a simulated "${selectedType?.name}" (${selectedType?.id}) personality.
      
      Here is the conversation transcript:
      ${conversationHistory}
      
      Provide a concise, tactical evaluation of the user's performance.
      Format your response exactly like this:
      
      ### 📊 Performance Overview
      [Brief summary of how the user did]
      
      ### ✅ Strengths
      - [Point 1]
      - [Point 2]
      
      ### ❌ Areas for Improvement
      - [Point 1]
      - [Point 2]
      
      ### 🎯 Tactical Advice for this Type
      [Specific advice on how to better handle this personality type next time]`;

      const response = await generateGeminiContentStream({
        model: 'gemini-3-flash-preview',
        contents: [{ role: 'user', parts: [{ text: feedbackInstruction }] }],
      });

      setFeedback('');
      let fullContent = '';
      for await (const chunk of response) {
        const content = chunk.text || '';
        fullContent += content;
        setFeedback(fullContent);
      }

      // Update session in Firestore
      await updateSession({
        isActive: false,
        feedback: fullContent
      });

    } catch (error) {
      console.error("Feedback Error:", error);
      const errorMessage = error instanceof Error ? error.message : "Failed to generate feedback.";
      toast.error(errorMessage);
      setFeedback("Failed to generate feedback due to a connection error. Please try again later.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-7xl mx-auto space-y-8 min-h-[calc(100vh-12rem)] lg:h-[calc(100vh-12rem)] flex flex-col"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between border-b border-white/10 pb-6 shrink-0">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <button 
              onClick={() => setIsSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="w-2 h-2 bg-accent-primary rounded-full animate-pulse" />
            <span className="text-xs font-mono text-accent-primary tracking-widest uppercase">Tactical Training</span>
          </div>
          <h1 className="text-4xl md:text-6xl font-black tracking-tighter text-white uppercase">
            Simulation Matrix
          </h1>
        </div>
        <div className="mt-4 md:mt-0 flex flex-col sm:flex-row items-start sm:items-center gap-4 w-full md:w-auto">
          {!isActive && !feedback && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
              <label htmlFor="simulation-type-select" className="sr-only">Select target personality type</label>
              <select
                id="simulation-type-select"
                name="simulation-type-select"
                value={typeId}
                onChange={e => setTypeId(e.target.value as any)}
                className="w-full sm:w-auto bg-mystic-900 border border-white/10 rounded-xl py-2 px-4 text-slate-200 focus:outline-none focus:border-accent-primary/50 transition-all text-sm font-mono"
              >
                {personalityTypes.map(pt => (
                  <option key={pt.id} value={pt.id}>{pt.id}</option>
                ))}
              </select>
              <button
                onClick={startSimulation}
                disabled={isLoading}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2 rounded-xl accent-gradient text-white text-sm font-bold shadow-lg shadow-accent-primary/20 hover:scale-105 active:scale-95 transition-all disabled:opacity-50"
              >
                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                Initialize
              </button>
            </div>
          )}
          {isActive && (
            <button
              onClick={endSimulation}
              disabled={isLoading}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2 rounded-xl bg-red-500/20 text-red-400 border border-red-500/30 text-sm font-bold hover:bg-red-500 hover:text-white transition-all disabled:opacity-50"
            >
              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Square className="w-4 h-4" />}
              Terminate & Evaluate
            </button>
          )}
          {feedback && (
            <button
              onClick={() => { setFeedback(null); setMessages([]); }}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2 rounded-xl bg-white/5 text-slate-300 border border-white/10 text-sm font-bold hover:bg-white/10 hover:text-white transition-all"
            >
              <RefreshCw className="w-4 h-4" />
              Reset Matrix
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-6">
        {/* Left Sidebar - Session History */}
        <div className="hidden lg:flex flex-col gap-4 w-64 shrink-0">
          <div className="flex-1 p-5 rounded-2xl bg-mystic-900 border border-white/5 shadow-2xl flex flex-col min-h-0">
            <div className="flex items-center gap-2 mb-4 border-b border-white/5 pb-2">
              <History className="w-4 h-4 text-accent-primary" />
              <h3 className="text-xs font-mono text-slate-400 uppercase tracking-widest">
                History
              </h3>
            </div>
            <div className="space-y-2 flex-1 overflow-y-auto pr-2 custom-scrollbar" data-lenis-prevent>
              {sessions.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">No recent simulations</p>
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
                      <div className="text-xs font-bold text-white mb-1 flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-accent-primary/20 text-accent-primary text-[8px] font-mono uppercase">
                          {session.typeId}
                        </span>
                        <span className="truncate">Session {session.id.substring(0, 4)}</span>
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
        <div className={cn(
          "flex flex-col bg-mystic-950 rounded-2xl border border-white/10 shadow-2xl overflow-hidden relative transition-all duration-500",
          "w-full min-w-0 h-[60vh] lg:h-auto lg:flex-1"
        )}>
          {/* Grid Background */}
          <div className="absolute inset-0 pointer-events-none opacity-20" style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, rgba(255,255,255,0.15) 1px, transparent 0)', backgroundSize: '24px 24px' }} />
          
          <div className="flex-1 overflow-y-auto p-6 space-y-6 relative z-10 scrollbar-hide" data-lenis-prevent>
            {!isActive && messages.length === 0 && !feedback ? (
              <div className="h-full flex flex-col items-center justify-center text-center opacity-50">
                <Target className="w-16 h-16 text-slate-600 mb-4" />
                <h3 className="text-xl font-bold text-slate-400 mb-2">Matrix Offline</h3>
                <p className="text-sm text-slate-500 max-w-sm">
                  Select a target personality type and initialize the simulation to begin tactical roleplay training.
                </p>
              </div>
            ) : (
              messages.filter(m => m.role !== 'system').map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "flex w-full",
                    msg.role === 'user' ? "justify-end" : "justify-start"
                  )}
                >
                  <div className={cn(
                    "max-w-[80%] rounded-2xl p-4",
                    msg.role === 'user' 
                      ? "bg-accent-primary/20 border border-accent-primary/30 text-white rounded-br-none" 
                      : "bg-mystic-900 border border-white/10 text-slate-300 rounded-bl-none"
                  )}>
                    <div className="flex items-center gap-2 mb-2 opacity-50">
                      {msg.role === 'user' ? <Shield className="w-3 h-3" /> : <Bot className="w-3 h-3" />}
                      <span className="text-[10px] font-mono uppercase tracking-widest">
                        {msg.role === 'user' ? 'Operative' : 'Target'}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  </div>
                </div>
              ))
            )}
            {isLoading && isActive && (
              <div className="flex justify-start">
                <div className="bg-mystic-900 border border-white/10 rounded-2xl rounded-bl-none p-4 flex items-center gap-3">
                  <Loader2 className="w-4 h-4 text-accent-primary animate-spin" />
                  <span className="text-xs font-mono text-slate-500 uppercase tracking-widest">Target typing...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <div className="p-4 bg-mystic-900 border-t border-white/5 relative z-10 shrink-0">
            <form onSubmit={handleSendMessage} className="flex gap-4">
              <label htmlFor="simulation-chat-input" className="sr-only">Enter your response</label>
              <input
                id="simulation-chat-input"
                name="simulation-chat-input"
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                disabled={!isActive || isLoading}
                placeholder={isActive ? "Enter your response..." : "Simulation offline"}
                className="flex-1 bg-mystic-950 border border-white/10 rounded-xl py-3 px-4 text-slate-200 focus:outline-none focus:border-accent-primary/50 transition-all font-mono text-sm disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!isActive || isLoading || !input.trim()}
                className="px-6 py-3 rounded-xl accent-gradient text-white font-bold shadow-lg shadow-accent-primary/20 hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
              >
                <Send className="w-5 h-5" />
              </button>
            </form>
          </div>
        </div>

        {/* Feedback Panel */}
        {feedback && (
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="w-full lg:w-[400px] xl:w-[450px] shrink-0 bg-mystic-900 rounded-2xl border border-accent-primary/20 shadow-2xl overflow-hidden flex flex-col h-[60vh] lg:h-auto"
          >
            <div className="p-4 border-b border-white/5 bg-accent-primary/5 flex items-center gap-3 shrink-0">
              <Award className="w-5 h-5 text-accent-primary" />
              <h3 className="font-bold text-white uppercase tracking-widest text-sm">Post-Action Report</h3>
            </div>
            <div className="flex-1 overflow-y-auto p-6 scrollbar-hide" data-lenis-prevent>
              <div className="markdown-body text-slate-300 text-sm">
                <ReactMarkdown>{feedback}</ReactMarkdown>
              </div>
            </div>
          </motion.div>
        )}
      </div>

      {/* Mobile Sidebar Overlay */}
      <ConfirmModal
        isOpen={!!confirmDeleteId}
        onClose={() => setConfirmDeleteId(null)}
        onConfirm={() => confirmDeleteId && deleteSession(confirmDeleteId)}
        title="Delete Simulation"
        message="Are you sure you want to delete this simulation record? This action cannot be undone."
        confirmText="Delete"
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
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-accent-primary" />
                  <h2 className="text-sm font-bold text-white uppercase tracking-widest">History</h2>
                </div>
                <button 
                  onClick={() => setIsSidebarOpen(false)}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 custom-scrollbar pr-2" data-lenis-prevent>
                {sessions.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-4">No recent simulations</p>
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
                        <div className="text-xs font-bold text-white mb-1 flex items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-accent-primary/20 text-accent-primary text-[8px] font-mono uppercase">
                            {session.typeId}
                          </span>
                          <span className="truncate">Session {session.id.substring(0, 4)}</span>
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
