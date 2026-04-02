import React from 'react';
import { createPortal } from 'react-dom';
import { 
  Target, Loader2, AlertCircle, Sparkles, 
  MessageSquare, UserCheck, Brain, Info, 
  CheckCircle2, Zap, Shield, HandMetal,
  History, PlayCircle, ChevronRight, ArrowRight, RotateCcw,
  Clock, Filter, ArrowUpDown, CheckSquare, Square, ListTodo, Copy, Check, Flame, Search, X, Image as ImageIcon, Upload
} from 'lucide-react';
import imageCompression from 'browser-image-compression';
import { safeParseJSON } from '../utils/json';
import { LogoIcon } from '../components/Logo';
import { personalityTypes } from '../data/personalityTypes';
import { cn } from '../lib/utils';
import html2canvas from 'html2canvas';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import FavoriteButton from '../components/FavoriteButton';
import Tooltip from '../components/Tooltip';
import { glossaryTerms } from '../components/GlossaryText';
import { db } from '../lib/firebase';
import { collection, addDoc, serverTimestamp, query, where, getDocs, doc, updateDoc, getDoc, deleteDoc, orderBy, setDoc } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../utils/errorHandling';
import ProfileRadarChart from '../components/ProfileRadarChart';
import GaugeChart from '../components/GaugeChart';

import { toast } from 'sonner';
import { generateGeminiContent } from '../utils/gemini';
import { Type } from "@google/genai";
import { motion, AnimatePresence } from 'framer-motion';

interface Task {
  id: string;
  text: string;
  priority: 'low' | 'medium' | 'high';
  dueDate: string;
  completed: boolean;
  category: 'communication' | 'physical' | 'logistics' | 'psychology';
}

interface AnalysisResult {
  primaryType: string;
  confidence: number;
  secondaryType: string | null;
  reasoning: string;
  indicators: string[];
  tasks: Task[];
  coldReader: string;
  howSheGetsWhatSheWants: string;
  whatToAvoid: string[];
  relationshipAdvice: {
    vision: string;
    investment: string;
    potential: string;
  };
  freakDynamics: {
    kink: string;
    threesomes: string;
    worship: string;
  };
  darkMindBreakdown: string;
  behavioralBlueprint: string;
  interactionStrategy: string;
}

interface AnalysisHistory extends AnalysisResult {
  id: string;
  date: string;
  scenarioSummary: string;
}

const practiceScenarios = [
  {
    id: 1,
    text: "She's wearing a modest but elegant dress. When you talk to her, she's polite but keeps her answers short and looks around the room a lot. She doesn't seem impressed when you compliment her outfit.",
    correctType: "TDI",
    explanation: "Modest dress and looking around (Observer) points to Denier. Unaffected by compliments and short attention span points to Tester. The elegant/modest combo often aligns with Idealist."
  },
  {
    id: 2,
    text: "She's the life of the party, talking to everyone. She has a visible tattoo and playfully punches your arm when you tease her. She gets bored quickly if the conversation gets too deep.",
    correctType: "TJI",
    explanation: "High energy, short attention span (Tester). Tattoos and aggressive touch (Justifier). Focus on fun over deep connection (Idealist)."
  },
  {
    id: 3,
    text: "She asks you a lot of questions about your career and goals. She's dressed very practically and insists on splitting the bill. She seems a bit guarded when you try to flirt.",
    correctType: "NDR",
    explanation: "Focus on goals/career and splitting bill (Realist). Guarded about flirting (Denier). Asking deep questions and focusing on you (Investor)."
  },
  {
    id: 4,
    text: "She's wearing a very expensive designer outfit and constantly checks her phone. She mentions her 'ex' who was a famous athlete and expects you to open every door for her.",
    correctType: "NJI",
    explanation: "High maintenance/spoiled (Idealist). Focus on status/ex (Justifier). Expects investment/pampering (Investor)."
  },
  {
    id: 5,
    text: "She's quiet and observant at the bar. She's wearing a simple black dress. When you approach, she listens intently but doesn't reveal much about herself. She seems to be analyzing your every move.",
    correctType: "TDR",
    explanation: "Quiet/Observant (Denier). Analyzing/Logical (Realist). Testing your approach by staying cold (Tester)."
  },
  {
    id: 6,
    text: "She's wearing a leather jacket and has several piercings. She's drinking whiskey neat and challenges your opinions on everything. She seems to enjoy the friction.",
    correctType: "TJR",
    explanation: "Rebellious/Edgy (Justifier). Challenging/Testing (Tester). Practical/Direct (Realist)."
  },
  {
    id: 7,
    text: "She's very sweet and accommodating, always making sure you're comfortable. She talks a lot about her family and wants to know about yours. She dresses modestly and seems a bit shy.",
    correctType: "NDI",
    explanation: "Sweet/Accommodating and family-focused (Idealist). Modest/Shy (Denier). Wants to invest in you and your family (Investor)."
  },
  {
    id: 8,
    text: "She's highly ambitious and talks mostly about her startup. She wears a sharp business suit and is very direct about what she wants in a partner. She doesn't have time for games.",
    correctType: "NJR",
    explanation: "Ambitious/Direct (Realist). Sharp/Business-focused (Justifier). Wants a serious partner/No games (Investor)."
  }
];

import { sanitizeInput } from '../utils/security';

export default function CalibrationPage() {
  const [searchParams] = useSearchParams();
  const analysisId = searchParams.get('id');
  const [mode, setMode] = React.useState<'ai' | 'manual' | 'history' | 'practice'>('ai');
  const [inputMode, setInputMode] = React.useState<'structured' | 'quick' | 'image'>('quick');
  const [imagePreview, setImagePreview] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  
  // AI Oracle State
  const [quickInput, setQuickInput] = React.useState('');
  const [structuredInput, setStructuredInput] = React.useState({
    eyeContact: '',
    conversationTopic: '',
    bodyLanguage: '',
    clothingStyle: '',
    datingVenue: '',
    additionalNotes: ''
  });

  const clearForm = () => {
    setStructuredInput({
      eyeContact: '',
      conversationTopic: '',
      bodyLanguage: '',
      clothingStyle: '',
      datingVenue: '',
      additionalNotes: ''
    });
    setQuickInput('');
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setAnalysis(null);
    setError(null);
    // Scroll to top of form
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const [analysis, setAnalysis] = React.useState<AnalysisHistory | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isScanning, setIsScanning] = React.useState(false);

  React.useEffect(() => {
    if (isScanning) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isScanning]);
  const [isCapturing, setIsCapturing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const analysisRef = React.useRef<HTMLDivElement>(null);

  // Task Filtering & Sorting State
  const [taskFilter, setTaskFilter] = React.useState<'all' | 'completed' | 'pending'>('all');
  const [taskSort, setTaskSort] = React.useState<'priority' | 'dueDate' | 'category'>('priority');
  const [taskCategory, setTaskCategory] = React.useState<'all' | 'communication' | 'physical' | 'logistics' | 'psychology'>('all');

  const [taskSearch, setTaskSearch] = React.useState('');
  const [copiedText, setCopiedText] = React.useState<string | null>(null);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopiedText(null), 2000);
  };

  const filteredTasks = React.useMemo(() => {
    if (!analysis) return [];
    const tasks = analysis.tasks || [];
    return tasks.filter(task => {
      const statusMatch = taskFilter === 'all' || 
                        (taskFilter === 'completed' && task.completed) || 
                        (taskFilter === 'pending' && !task.completed);
      const categoryMatch = taskCategory === 'all' || task.category === taskCategory;
      const searchMatch = (task.text || '').toLowerCase().includes(taskSearch.toLowerCase());
      return statusMatch && categoryMatch && searchMatch;
    }).sort((a, b) => {
      if (taskSort === 'priority') {
        const pMap = { high: 3, medium: 2, low: 1 };
        return pMap[b.priority] - pMap[a.priority];
      }
      if (taskSort === 'category') {
        return a.category.localeCompare(b.category);
      }
      return a.dueDate.localeCompare(b.dueDate);
    });
  }, [analysis, taskFilter, taskSort, taskCategory]);

  const toggleTask = (taskId: string) => {
    const currentAnalysisId = analysis?.id;
    if (!currentAnalysisId || !analysis) return;
    
    // Compute updated tasks synchronously using the current analysis state
    // This is safe enough for single clicks, and we'll use functional updates for the state
    const updatedTasks = analysis.tasks.map(t => 
      t.id === taskId ? { ...t, completed: !t.completed } : t
    );
    
    setAnalysis(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        tasks: prev.tasks.map(t => 
          t.id === taskId ? { ...t, completed: !t.completed } : t
        )
      };
    });
    
    // Update history
    setHistory(prev => prev.map(item => {
      if (item.id === currentAnalysisId) {
        return {
          ...item,
          tasks: item.tasks.map(t => 
            t.id === taskId ? { ...t, completed: !t.completed } : t
          )
        };
      }
      return item;
    }));

    // Update Firestore if user is logged in
    if (user && currentAnalysisId) {
      const docRef = doc(db, 'oracle_analyses', currentAnalysisId);
      updateDoc(docRef, {
        'result.tasks': updatedTasks
      }).catch(err => {
        handleFirestoreError(err, OperationType.UPDATE, `oracle_analyses/${currentAnalysisId}`);
        toast.error("Failed to update task. Please try again.");
      });
    }
  };

  const toggleAllTasks = (completed: boolean) => {
    const currentAnalysisId = analysis?.id;
    if (!currentAnalysisId || !analysis) return;
    
    const updatedTasks = analysis.tasks.map(t => ({ ...t, completed }));
    
    setAnalysis(prev => {
      if (!prev) return prev;
      return { ...prev, tasks: prev.tasks.map(t => ({ ...t, completed })) };
    });
    
    setHistory(prev => prev.map(item => {
      if (item.id === currentAnalysisId) {
        return { ...item, tasks: item.tasks.map(t => ({ ...t, completed })) };
      }
      return item;
    }));

    if (user && currentAnalysisId) {
      const docRef = doc(db, 'oracle_analyses', currentAnalysisId);
      updateDoc(docRef, {
        'result.tasks': updatedTasks
      }).then(() => {
        toast.success(completed ? "All tasks marked as complete" : "All tasks marked as pending");
      }).catch(err => {
        handleFirestoreError(err, OperationType.UPDATE, `oracle_analyses/${currentAnalysisId}`);
        toast.error("Failed to update tasks. Please try again.");
      });
    }
  };

  const handleSaveImage = async () => {
    if (!analysisRef.current) return;
    setIsCapturing(true);
    try {
      const canvas = await html2canvas(analysisRef.current, {
        backgroundColor: '#020617',
        scale: 2,
        logging: false,
        useCORS: true,
      });
      const link = document.createElement('a');
      link.download = `epimetheus-analysis-${analysis?.primaryType}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error('Failed to capture screenshot:', err);
    } finally {
      setIsCapturing(false);
    }
  };
  
  // History State
  const { user } = useAuth();
  const [history, setHistory] = React.useState<AnalysisHistory[]>([]);
  const [historySearchQuery, setHistorySearchQuery] = React.useState('');

  React.useEffect(() => {
    async function fetchAnalysisById() {
      if (!analysisId || !user) return;
      
      try {
        const docRef = doc(db, 'oracle_analyses', analysisId);
        const docSnap = await getDoc(docRef);
        
        if (docSnap.exists()) {
          const data = docSnap.data();
          
          let tasks = data.result?.tasks || [];
          if (Array.isArray(tasks)) {
            tasks = tasks.map((t: any, i: number) => ({
              ...t,
              id: t.id && !t.id.startsWith('task-') ? `task-${docSnap.id}-${i}` : (t.id || `task-${docSnap.id}-${i}`)
            }));
          }

          setAnalysis({
            ...data.result,
            tasks,
            id: docSnap.id,
            date: data.timestamp?.toDate().toLocaleDateString() || new Date().toLocaleDateString(),
            scenarioSummary: data.scenarioSummary
          });
          setMode('ai');
        } else {
          toast.error("Analysis not found");
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `oracle_analyses/${analysisId}`);
      }
    }
    fetchAnalysisById();
  }, [analysisId, user]);

  React.useEffect(() => {
    async function fetchHistory() {
      if (!user) return;
      try {
        const q = query(
          collection(db, 'oracle_analyses'),
          where('userId', '==', user.uid),
          orderBy('timestamp', 'desc')
        );
        const querySnapshot = await getDocs(q);
        const fetchedHistory: AnalysisHistory[] = [];
        querySnapshot.forEach((doc) => {
          const data = doc.data();
          
          // Ensure tasks have unique IDs for older data
          let tasks = data.result?.tasks || [];
          if (Array.isArray(tasks)) {
            tasks = tasks.map((t: any, i: number) => ({
              ...t,
              id: t.id && !t.id.startsWith('task-') ? `task-${doc.id}-${i}` : (t.id || `task-${doc.id}-${i}`)
            }));
          }

          fetchedHistory.push({
            ...data.result,
            tasks,
            id: doc.id,
            date: data.timestamp?.toDate().toLocaleDateString() || new Date().toLocaleDateString(),
            scenarioSummary: data.scenarioSummary
          });
        });
        
        setHistory(fetchedHistory);
      } catch (error) {
        if (error instanceof Error && error.message.includes('offline')) {
          console.warn("Firestore is offline. Could not fetch history.");
          // Fallback to local storage if offline
          const saved = localStorage.getItem('oracleHistory');
          if (saved) setHistory(JSON.parse(saved));
        } else {
          handleFirestoreError(error, OperationType.LIST, 'oracle_analyses');
        }
      }
    }
    fetchHistory();
  }, [user]);

  // Practice State
  const [currentScenarioIdx, setCurrentScenarioIdx] = React.useState(0);
  const [selectedType, setSelectedType] = React.useState('');
  const [showPracticeResult, setShowPracticeResult] = React.useState(false);
  const [isGeneratingScenario, setIsGeneratingScenario] = React.useState(false);
  const [dynamicScenario, setDynamicScenario] = React.useState<{text: string, correctType: string, explanation: string} | null>(null);
  
  // Practice Mode Stats
  const [practiceStats, setPracticeStats] = React.useState({ score: 0, streak: 0, total: 0 });

  // Load practice stats from Firestore
  React.useEffect(() => {
    async function fetchStats() {
      if (!user) return;
      try {
        const docRef = doc(db, 'user_stats', user.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data.practice) {
            setPracticeStats(data.practice);
          }
        } else {
          // Check local storage for migration
          const saved = localStorage.getItem('epimetheus_practice_stats');
          if (saved) {
            const parsed = JSON.parse(saved);
            setPracticeStats(parsed);
            // Save to Firestore
            await setDoc(docRef, { practice: parsed, updatedAt: serverTimestamp() });
            localStorage.removeItem('epimetheus_practice_stats');
          }
        }
      } catch (error) {
        console.error("Error fetching stats:", error);
      }
    }
    fetchStats();
  }, [user]);

  // Save practice stats to Firestore
  const updatePracticeStats = (newStats: { score: number, streak: number, total: number }) => {
    setPracticeStats(newStats);
    if (user) {
      const docRef = doc(db, 'user_stats', user.uid);
      setDoc(docRef, { practice: newStats, updatedAt: serverTimestamp() }, { merge: true }).catch(error => {
        console.error("Error updating stats:", error);
      });
    } else {
      localStorage.setItem('epimetheus_practice_stats', JSON.stringify(newStats));
    }
  };

  const handlePracticeAnswer = (type: string, isCorrect: boolean) => {
    setSelectedType(type);
    setShowPracticeResult(true);
    const newStats = {
      score: isCorrect ? practiceStats.score + 1 : practiceStats.score,
      streak: isCorrect ? practiceStats.streak + 1 : 0,
      total: practiceStats.total + 1
    };
    updatePracticeStats(newStats);
  };

  const generateDynamicScenario = async () => {
    setIsGeneratingScenario(true);
    setShowPracticeResult(false);
    setSelectedType('');
    try {
      const response = await generateGeminiContent({
        model: 'gemini-3-flash-preview',
        contents: [{ role: 'user', parts: [{ text: "Generate a realistic social scenario for a modern Filipina woman that fits one of the 8 EPIMETHEUS types (TDI, TJI, TDR, TJR, NDI, NJI, NDR, NJR). CRITICAL: You MUST use occasional Tagalog/Taglish words naturally in the scenario text (e.g., 'grabe', 'talaga', 'naman', 'ano ba', 'sobra'). Provide the scenario text, the correct type, and a brief explanation of why it fits that type based on the 3 axes (Time, Sex, Relationship). Use this JSON schema: { \"text\": \"string\", \"correctType\": \"string\", \"explanation\": \"string\" }" }] }],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              text: { type: Type.STRING },
              correctType: { type: Type.STRING },
              explanation: { type: Type.STRING }
            },
            required: ["text", "correctType", "explanation"]
          }
        }
      });
      
      const jsonStr = response.text.trim();
      const result = safeParseJSON(jsonStr, null);
      if (!result) throw new Error("The Oracle returned an unreadable response. Please try again.");
      setDynamicScenario(result);
    } catch (err) {
      console.error("Failed to generate scenario:", err);
    } finally {
      setIsGeneratingScenario(false);
    }
  };

  React.useEffect(() => {
    localStorage.setItem('oracleHistory', JSON.stringify(history));
  }, [history]);

  const deleteHistoryItem = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!user) return;
    
    deleteDoc(doc(db, 'oracle_analyses', id)).then(() => {
      setHistory(prev => prev.filter(item => item.id !== id));
      toast.success("Analysis deleted from history");
      if (analysis?.id === id) {
        setAnalysis(null);
      }
    }).catch(err => {
      handleFirestoreError(err, OperationType.DELETE, `oracle_analyses/${id}`);
      toast.error("Failed to delete analysis");
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image is too large. Please upload an image smaller than 5MB.');
      return;
    }

    try {
      const options = {
        maxSizeMB: 1,
        maxWidthOrHeight: 1024,
        useWebWorker: true,
      };
      const compressedFile = await imageCompression(file, options);
      
      const reader = new FileReader();
      reader.onload = (event) => {
        setImagePreview(event.target?.result as string);
      };
      reader.readAsDataURL(compressedFile);
    } catch (error) {
      console.error("Error compressing image:", error);
      toast.error('Failed to process image.');
    }
  };

  const handleAnalyze = async () => {
    if (inputMode === 'structured') {
      const hasInput = Object.values(structuredInput).some(val => typeof val === 'string' && val.trim() !== '');
      if (!hasInput) {
        setError("Please provide at least some details about the scenario.");
        return;
      }
    } else if (inputMode === 'image') {
      if (!imagePreview) {
        setError("Please upload an image to analyze.");
        return;
      }
    } else {
      if (!quickInput.trim()) {
        setError("Please describe the scenario.");
        return;
      }
    }
    
    setIsLoading(true);
    setIsScanning(true);
    setError(null);

    // Sanitize inputs
    const sanitizedQuickInput = sanitizeInput(quickInput);
    const sanitizedStructuredInput = {
      eyeContact: sanitizeInput(structuredInput.eyeContact),
      conversationTopic: sanitizeInput(structuredInput.conversationTopic),
      bodyLanguage: sanitizeInput(structuredInput.bodyLanguage),
      clothingStyle: sanitizeInput(structuredInput.clothingStyle),
      datingVenue: sanitizeInput(structuredInput.datingVenue),
      additionalNotes: sanitizeInput(structuredInput.additionalNotes)
    };

    const fullScenario = inputMode === 'structured' ? `
      Eye Contact: ${sanitizedStructuredInput.eyeContact || 'Not specified'}
      ConversationTopic: ${sanitizedStructuredInput.conversationTopic || 'Not specified'}
      Body Language: ${sanitizedStructuredInput.bodyLanguage || 'Not specified'}
      Clothing Style: ${sanitizedStructuredInput.clothingStyle || 'Not specified'}
      Dating Venue: ${sanitizedStructuredInput.datingVenue || 'Not specified'}
      Additional Notes: ${sanitizedStructuredInput.additionalNotes || 'None'}
    ` : inputMode === 'image' ? (sanitizedQuickInput || "Analyze this dating profile or photo.") : sanitizedQuickInput;

    try {
      const systemInstruction = `You are the EPIMETHEUS Oracle, a master of female psychology and behavioral profiling. Analyze social scenarios using the EPIMETHEUS system.
      
      TYPES:
      - TDI (The Playette): Tester, Denier, Idealist.
      - TJI (The Social Butterfly): Tester, Justifier, Idealist.
      - TDR (The Private Dancer): Tester, Denier, Realist.
      - TJR (The Seductress): Tester, Justifier, Realist.
      - NDI (The Hopeful Romantic): Investor, Denier, Idealist.
      - NJI (The Cinderella): Investor, Justifier, Idealist.
      - NDR (The Connoisseur): Investor, Denier, Realist.
      - NJR (The Modern Woman): Investor, Justifier, Realist.

      REQUIREMENTS (JSON):
      1. "primaryType": One of the 8 IDs.
      2. "confidence": 0-100.
      3. "secondaryType": ID or null.
      4. "reasoning": Detailed explanation.
      5. "indicators": 3-5 behavioral indicators.
      6. "coldReader": 2-3 sentence profound "mind-reading" statement.
      7. "howSheGetsWhatSheWants": Blunt insight into her tactics.
      8. "tasks": 5-7 actionable steps (text, priority, due date, category).
      9. "whatToAvoid": 3-5 specific things to avoid.
      10. "relationshipAdvice": Object with "vision", "investment", "potential" string keys.
      11. "freakDynamics": Object with "kink", "threesomes", "worship" string keys.
      12. "darkMindBreakdown": Deep psychological dive into fears/shadow.
      13. "behavioralBlueprint": 4-step tactical plan.
      14. "interactionStrategy": Concise next-step strategy.

      TONE: Mysterious, authoritative, clinical yet evocative. Respond ONLY with valid JSON.`;

      const contents: any[] = [];
      
      if (inputMode === 'image' && imagePreview) {
        const base64Data = imagePreview.split(',')[1];
        contents.push({
          role: "user",
          parts: [
            { text: `Scenario Details:\n${fullScenario}` },
            { inlineData: { data: base64Data, mimeType: "image/jpeg" } }
          ]
        });
      } else {
        contents.push({
          role: "user",
          parts: [{ text: `Scenario Details:\n${fullScenario}` }]
        });
      }

      const startTime = Date.now();
      const response = await generateGeminiContent({
        model: 'gemini-3-flash-preview',
        contents,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              primaryType: { type: Type.STRING },
              confidence: { type: Type.NUMBER },
              secondaryType: { type: Type.STRING, nullable: true },
              reasoning: { type: Type.STRING },
              indicators: { type: Type.ARRAY, items: { type: Type.STRING } },
              coldReader: { type: Type.STRING },
              howSheGetsWhatSheWants: { type: Type.STRING },
              tasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    text: { type: Type.STRING },
                    priority: { type: Type.STRING, enum: ['low', 'medium', 'high'] },
                    dueDate: { type: Type.STRING },
                    category: { type: Type.STRING, enum: ['communication', 'physical', 'logistics', 'psychology'] }
                  },
                  required: ["text", "priority", "dueDate", "category"]
                }
              },
              whatToAvoid: { type: Type.ARRAY, items: { type: Type.STRING } },
              relationshipAdvice: {
                type: Type.OBJECT,
                properties: {
                  vision: { type: Type.STRING },
                  investment: { type: Type.STRING },
                  potential: { type: Type.STRING }
                }
              },
              freakDynamics: {
                type: Type.OBJECT,
                properties: {
                  kink: { type: Type.STRING },
                  threesomes: { type: Type.STRING },
                  worship: { type: Type.STRING }
                }
              },
              darkMindBreakdown: { type: Type.STRING },
              behavioralBlueprint: { type: Type.STRING },
              interactionStrategy: { type: Type.STRING }
            },
            required: ["primaryType", "confidence", "reasoning", "indicators", "tasks", "coldReader", "howSheGetsWhatSheWants", "whatToAvoid", "relationshipAdvice", "freakDynamics", "darkMindBreakdown", "behavioralBlueprint", "interactionStrategy"]
          }
        }
      });

      const jsonStr = response.text?.trim() || '';
      const data = safeParseJSON(jsonStr, null);
      if (!data) throw new Error("The Oracle returned an unreadable response. Please try again.");
      
      // Ensure tasks have unique IDs
      if (data.tasks && Array.isArray(data.tasks)) {
        data.tasks = data.tasks.map((t: any, i: number) => ({
          ...t,
          id: `task-${Date.now()}-${i}`
        }));
      }
      
      const scenarioSummary = inputMode === 'image' ? 'Profile Image Analysis' : (structuredInput.additionalNotes.slice(0, 50) || structuredInput.clothingStyle || 'Guided Analysis');
      
      const newHistoryItem: AnalysisHistory = {
        ...data,
        id: Date.now().toString(), // Temporary ID
        date: new Date().toLocaleDateString(),
        scenarioSummary
      };
      
      setAnalysis(newHistoryItem);
      setHistory([newHistoryItem, ...history]);
      
      // Ensure the fast scanning animation plays for at least 2.5 seconds for a better UX
      const elapsedTime = Date.now() - startTime;
      if (elapsedTime < 2500) {
        await new Promise(resolve => setTimeout(resolve, 2500 - elapsedTime));
      }
      
      if (user) {
        addDoc(collection(db, 'oracle_analyses'), {
          userId: user.uid,
          input: structuredInput,
          result: data,
          typeId: data.primaryType,
          scenarioSummary,
          timestamp: serverTimestamp()
        }).then(docRef => {
          // Update the history item with the real Firestore ID
          setHistory(prev => prev.map(item => 
            item.id === newHistoryItem.id ? { ...item, id: docRef.id } : item
          ));
          setAnalysis(prev => prev?.id === newHistoryItem.id ? { ...prev, id: docRef.id } : prev);
        }).catch(dbErr => {
          if (dbErr instanceof Error && dbErr.message.includes('offline')) {
            console.warn("Firestore is offline. Could not save analysis to cloud.");
          } else {
            console.error("Failed to save analysis to cloud:", dbErr);
          }
        });
      }
      
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('The Oracle is currently unavailable. Please check your API key or try again later.');
      }
      console.error(err);
    } finally {
      setIsLoading(false);
      setIsScanning(false);
    }
  };

  // Manual Mode State
  const [manualSelections, setManualSelections] = React.useState<{
    time: 'T' | 'N' | null;
    sex: 'D' | 'J' | null;
    relationship: 'R' | 'I' | null;
  }>({ time: null, sex: null, relationship: null });

  const calculatedManualType = React.useMemo(() => {
    if (manualSelections.time && manualSelections.sex && manualSelections.relationship) {
      return `${manualSelections.time}${manualSelections.sex}${manualSelections.relationship}`;
    }
    return null;
  }, [manualSelections]);

  const manualClues = [
    {
      axis: 'Time Line',
      options: [
        { label: 'Tester (T)', clues: ['Shorter attention span', 'Multitasking/Texting', 'Unaffected by compliments', 'Surrounded by male friends', 'Changes topics rapidly'] },
        { label: 'Investor (N)', clues: ['Takes compliments seriously', 'Needs focused attention', 'Responds with deep eye contact', 'Asks about your future/goals'] }
      ]
    },
    {
      axis: 'Sex Line',
      options: [
        { label: 'Denier (D)', clues: ['Careful with health/safety', 'Religious/Conservative background', 'Shy about sex talk', 'Consistent with upbringing', 'Avoids aggressive touch'] },
        { label: 'Justifier (J)', clues: ['Has tattoos', 'Takes risks with safety', 'Talks about sex openly', 'Comfortable with aggressive touch', 'Rebels against upbringing'] }
      ]
    },
    {
      axis: 'Relationship Line',
      options: [
        { label: 'Realist (R)', clues: ['Career/Studies priority', 'Believes women are equals', 'Takes care of others', 'Flakes because of work', 'Had weaker male figures'] },
        { label: 'Idealist (I)', clues: ['Affluent/Spoiled upbringing', 'Plans wedding early', 'Expects to be pampered', 'Flakes to hang out with guys', 'Vivid imagination'] }
      ]
    }
  ];

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="max-w-4xl mx-auto space-y-12"
    >
      {/* Scanning Overlay */}
      {isScanning && createPortal(
        <AnimatePresence>
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] bg-mystic-950 flex flex-col items-center justify-start sm:justify-center p-4 sm:p-8 overflow-y-auto custom-scrollbar"
            data-lenis-prevent
          >
            {/* Subtle Ambient Glow */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-accent-primary/10 blur-[120px] rounded-full animate-pulse" />
              <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-accent-secondary/10 blur-[120px] rounded-full animate-pulse" style={{ animationDelay: '1s' }} />
            </div>

            {/* Clean Grid Background */}
            <div className="absolute inset-0 pointer-events-none opacity-[0.03]" 
              style={{ 
                backgroundImage: `linear-gradient(to right, var(--theme-white) 1px, transparent 1px), linear-gradient(to bottom, var(--theme-white) 1px, transparent 1px)`,
                backgroundSize: '40px 40px'
              }} 
            />
            
            <div className="relative z-10 flex flex-col items-center w-full max-w-3xl mx-auto py-8 sm:py-0">
              {/* Central Scanning Core */}
              <div className="relative w-48 h-48 sm:w-64 sm:h-64 flex items-center justify-center shrink-0">
                {/* Minimal Rotating Rings */}
                <motion.div 
                  animate={{ rotate: 360 }}
                  transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
                  className="absolute inset-0 rounded-full border border-accent-primary/20 border-t-accent-primary/60"
                />
                <motion.div 
                  animate={{ rotate: -360 }}
                  transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
                  className="absolute inset-8 rounded-full border border-white/5 border-b-white/20"
                />

                {/* Neural Core Animation */}
                <motion.div 
                  animate={{ 
                    scale: [1, 1.05, 1],
                    opacity: [0.8, 1, 0.8]
                  }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                  className="relative z-20 flex flex-col items-center gap-4"
                >
                  <div className="relative p-8 rounded-full bg-white/5 backdrop-blur-sm border border-white/10 shadow-2xl">
                    <Brain className="w-16 h-16 sm:w-24 sm:h-24 text-accent-primary glow-accent" strokeWidth={1.5} />
                  </div>
                </motion.div>
                
                {/* Scanning Laser Line - Minimalist */}
                <motion.div 
                  animate={{ top: ['10%', '90%', '10%'] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                  className="absolute left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-accent-primary to-transparent shadow-[0_0_10px_rgba(0,242,255,0.5)] z-30"
                />
              </div>
            </div>
          </motion.div>
        </AnimatePresence>,
        document.body
      )}

      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-accent-primary/10 border border-accent-primary/20 text-accent-primary text-sm font-medium">
          <Sparkles className="w-4 h-4" />
          Calibration Lab
        </div>
        <h1 className="text-4xl md:text-6xl font-bold">The Oracle</h1>
        <p className="text-slate-300 text-lg max-w-2xl mx-auto">
          Advanced personality analysis and type calibration. Use the AI Oracle, practice your skills, or review past analyses.
        </p>
      </div>

      <div className="flex flex-wrap justify-center gap-4">
        <button
          onClick={() => setMode('ai')}
          className={cn(
            "px-6 py-2 rounded-full font-bold transition-all border flex items-center gap-2",
            mode === 'ai' ? "accent-gradient text-white border-transparent" : "bg-white/5 text-slate-300 border-white/10"
          )}
        >
          <Brain className="w-4 h-4" /> AI Oracle
        </button>
        <button
          onClick={() => setMode('manual')}
          className={cn(
            "px-6 py-2 rounded-full font-bold transition-all border flex items-center gap-2",
            mode === 'manual' ? "accent-gradient text-white border-transparent" : "bg-white/5 text-slate-400 border-white/10"
          )}
        >
          <UserCheck className="w-4 h-4" /> Manual
        </button>
        <button
          onClick={() => setMode('practice')}
          className={cn(
            "px-6 py-2 rounded-full font-bold transition-all border flex items-center gap-2",
            mode === 'practice' ? "accent-gradient text-white border-transparent" : "bg-white/5 text-slate-400 border-white/10"
          )}
        >
          <PlayCircle className="w-4 h-4" /> Practice
        </button>
        <button
          onClick={() => setMode('history')}
          className={cn(
            "px-6 py-2 rounded-full font-bold transition-all border flex items-center gap-2",
            mode === 'history' ? "accent-gradient text-white border-transparent" : "bg-white/5 text-slate-400 border-white/10"
          )}
        >
          <History className="w-4 h-4" /> History
        </button>
      </div>

      {mode === 'ai' && (
        <div className="space-y-6">
          {!analysis && (
            <div className="glass-card p-6 space-y-6 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-accent-primary/5 blur-3xl rounded-full pointer-events-none" />
              
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-2">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <Target className="w-5 h-5 text-accent-primary" />
                    Scenario Parameters
                  </h3>
                  <p className="text-sm text-slate-400">Provide details about the interaction for the Oracle to analyze.</p>
                </div>
                
                <div className="flex bg-mystic-900 p-1 rounded-xl border border-white/5 self-start">
                  <button
                    onClick={() => setInputMode('quick')}
                    className={cn(
                      "px-4 py-2 rounded-lg text-sm font-bold transition-all",
                      inputMode === 'quick' 
                        ? "bg-accent-primary/20 text-accent-primary shadow-sm" 
                        : "text-slate-400 hover:text-slate-200"
                    )}
                  >
                    Quick Scan
                  </button>
                  <button
                    onClick={() => setInputMode('structured')}
                    className={cn(
                      "px-4 py-2 rounded-lg text-sm font-bold transition-all",
                      inputMode === 'structured' 
                        ? "bg-accent-primary/20 text-accent-primary shadow-sm" 
                        : "text-slate-400 hover:text-slate-200"
                    )}
                  >
                    Structured
                  </button>
                  <button
                    onClick={() => setInputMode('image')}
                    className={cn(
                      "px-4 py-2 rounded-lg text-sm font-bold transition-all",
                      inputMode === 'image' 
                        ? "bg-accent-primary/20 text-accent-primary shadow-sm" 
                        : "text-slate-400 hover:text-slate-200"
                    )}
                  >
                    Image Scan
                  </button>
                </div>
              </div>

              {inputMode === 'image' ? (
                <div className="space-y-4">
                  <label htmlFor="image-upload" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                    <ImageIcon className="w-3 h-3" />
                    Profile Image / Screenshot
                  </label>
                  
                  <div 
                    className={cn(
                      "w-full border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center transition-all cursor-pointer",
                      imagePreview ? "border-accent-primary/50 bg-accent-primary/5" : "border-white/10 bg-mystic-900 hover:border-white/30 hover:bg-white/5"
                    )}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <input 
                      id="image-upload"
                      name="image"
                      type="file" 
                      ref={fileInputRef} 
                      className="hidden" 
                      accept="image/*" 
                      onChange={handleImageUpload} 
                    />
                    
                    {imagePreview ? (
                      <div className="relative w-full max-w-md mx-auto">
                        <img src={imagePreview} alt="Preview" className="w-full h-auto rounded-lg shadow-lg" />
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            setImagePreview(null);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          className="absolute -top-3 -right-3 p-1.5 bg-red-500 text-white rounded-full shadow-lg hover:bg-red-600 transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="text-center space-y-4">
                        <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mx-auto">
                          <Upload className="w-8 h-8 text-slate-400" />
                        </div>
                        <div>
                          <p className="text-white font-bold">Click to upload image</p>
                          <p className="text-xs text-slate-500 mt-1">Supports JPG, PNG (Max 5MB)</p>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-2">
                    <label htmlFor="image-context" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2 mb-2">
                      <MessageSquare className="w-3 h-3" />
                      Additional Context (Optional)
                    </label>
                    <textarea
                      id="image-context"
                      name="imageContext"
                      value={quickInput}
                      onChange={(e) => setQuickInput(e.target.value)}
                      placeholder="Any context about this profile or photo? (e.g., 'Her bio says she loves hiking', 'This is from her Instagram')"
                      className="w-full h-24 bg-mystic-900 border border-white/10 rounded-xl p-4 text-white placeholder:text-slate-600 focus:outline-none focus:border-accent-primary/50 focus:ring-1 focus:ring-accent-primary/50 transition-all resize-none"
                    />
                  </div>
                </div>
              ) : inputMode === 'quick' ? (
                <div className="space-y-4">
                  <label htmlFor="scenario-description" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                    <MessageSquare className="w-3 h-3" />
                    Scenario Description
                  </label>
                  <textarea
                    id="scenario-description"
                    name="scenario"
                    value={quickInput}
                    onChange={(e) => setQuickInput(e.target.value)}
                    placeholder="Describe the interaction, her behavior, what she said, how she acted... The more details, the better the Oracle can calibrate."
                    className="w-full h-48 bg-mystic-900 border border-white/10 rounded-xl p-4 text-white placeholder:text-slate-600 focus:outline-none focus:border-accent-primary/50 focus:ring-1 focus:ring-accent-primary/50 transition-all resize-none"
                  />
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="flex justify-end">
                    <button 
                      onClick={clearForm}
                      className="text-xs font-bold text-slate-500 hover:text-accent-primary transition-colors uppercase tracking-widest"
                    >
                      Clear Form
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="eye-contact" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                        <Info className="w-3 h-3" />
                        Eye Contact
                      </label>
                      <select 
                        id="eye-contact"
                        name="eyeContact"
                        value={structuredInput.eyeContact}
                        onChange={(e) => setStructuredInput({...structuredInput, eyeContact: e.target.value})}
                        className="custom-select w-full"
                      >
                        <option value="" className="bg-mystic-900">Select...</option>
                        <option value="Intense / Holding gaze" className="bg-mystic-900">Intense / Holding gaze</option>
                        <option value="Shy / Looking down" className="bg-mystic-900">Shy / Looking down</option>
                        <option value="Avoiding / Looking around room" className="bg-mystic-900">Avoiding / Looking around room</option>
                        <option value="Normal / Conversational" className="bg-mystic-900">Normal / Conversational</option>
                        <option value="Rapid blinking / Nervous" className="bg-mystic-900">Rapid blinking / Nervous</option>
                        <option value="Squinting / Skeptical" className="bg-mystic-900">Squinting / Skeptical</option>
                      </select>
                    </div>
                    
                    <div className="space-y-1.5">
                      <label htmlFor="conversation-topic" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                        <MessageSquare className="w-3 h-3" />
                        Conversation Topic
                      </label>
                      <select 
                        id="conversation-topic"
                        name="conversationTopic"
                        value={structuredInput.conversationTopic}
                        onChange={(e) => setStructuredInput({...structuredInput, conversationTopic: e.target.value})}
                        className="custom-select w-full"
                      >
                        <option value="" className="bg-mystic-900">Select...</option>
                        <option value="Work / Career / Goals" className="bg-mystic-900">Work / Career / Goals</option>
                        <option value="Family / Friends / Relationships" className="bg-mystic-900">Family / Friends / Relationships</option>
                        <option value="Hobbies / Fun / Travel" className="bg-mystic-900">Hobbies / Fun / Travel</option>
                        <option value="Deep / Philosophical" className="bg-mystic-900">Deep / Philosophical</option>
                        <option value="Small Talk / Surface Level" className="bg-mystic-900">Small Talk / Surface Level</option>
                        <option value="Complaining / Negative" className="bg-mystic-900">Complaining / Negative</option>
                        <option value="Boasting / Self-centered" className="bg-mystic-900">Boasting / Self-centered</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="body-language" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                        <UserCheck className="w-3 h-3" />
                        Body Language
                      </label>
                      <select 
                        id="body-language"
                        name="bodyLanguage"
                        value={structuredInput.bodyLanguage}
                        onChange={(e) => setStructuredInput({...structuredInput, bodyLanguage: e.target.value})}
                        className="custom-select w-full"
                      >
                        <option value="" className="bg-mystic-900">Select...</option>
                        <option value="Open / Relaxed / Leaning in" className="bg-mystic-900">Open / Relaxed / Leaning in</option>
                        <option value="Closed / Guarded / Arms crossed" className="bg-mystic-900">Closed / Guarded / Arms crossed</option>
                        <option value="Fidgety / Distracted / Restless" className="bg-mystic-900">Fidgety / Distracted / Restless</option>
                        <option value="Touchy / Flirty / Playful" className="bg-mystic-900">Touchy / Flirty / Playful</option>
                        <option value="Mirroring your movements" className="bg-mystic-900">Mirroring your movements</option>
                        <option value="Rigid / Professional / Stiff" className="bg-mystic-900">Rigid / Professional / Stiff</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="clothing-style" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                        <Zap className="w-3 h-3" />
                        Clothing Style
                      </label>
                      <select 
                        id="clothing-style"
                        name="clothingStyle"
                        value={structuredInput.clothingStyle}
                        onChange={(e) => setStructuredInput({...structuredInput, clothingStyle: e.target.value})}
                        className="custom-select w-full"
                      >
                        <option value="" className="bg-mystic-900">Select...</option>
                        <option value="Modest / Conservative" className="bg-mystic-900">Modest / Conservative</option>
                        <option value="Trendy / Fashionable" className="bg-mystic-900">Trendy / Fashionable</option>
                        <option value="Classy / Elegant" className="bg-mystic-900">Classy / Elegant</option>
                        <option value="Casual / Practical / Tomboy" className="bg-mystic-900">Casual / Practical / Tomboy</option>
                        <option value="Revealing / Sexy / Edgy" className="bg-mystic-900">Revealing / Sexy / Edgy</option>
                        <option value="Artistic / Eccentric / Unique" className="bg-mystic-900">Artistic / Eccentric / Unique</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="dating-venue" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                        <Filter className="w-3 h-3" />
                        Dating Venue
                      </label>
                      <select 
                        id="dating-venue"
                        name="datingVenue"
                        value={structuredInput.datingVenue}
                        onChange={(e) => setStructuredInput({...structuredInput, datingVenue: e.target.value})}
                        className="custom-select w-full"
                      >
                        <option value="" className="bg-mystic-900">Select...</option>
                        <option value="Loud Club / Bar" className="bg-mystic-900">Loud Club / Bar</option>
                        <option value="Quiet Lounge / Cafe" className="bg-mystic-900">Quiet Lounge / Cafe</option>
                        <option value="Outdoor / Park / Beach" className="bg-mystic-900">Outdoor / Park / Beach</option>
                        <option value="Formal Restaurant" className="bg-mystic-900">Formal Restaurant</option>
                        <option value="Activity Based (Bowling, etc)" className="bg-mystic-900">Activity Based (Bowling, etc)</option>
                        <option value="Private / Home" className="bg-mystic-900">Private / Home</option>
                        <option value="Professional / Office" className="bg-mystic-900">Professional / Office</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="additional-notes" className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Additional Notes (Optional)</label>
                    <textarea
                      id="additional-notes"
                      name="additionalNotes"
                      value={structuredInput.additionalNotes}
                      onChange={(e) => setStructuredInput({...structuredInput, additionalNotes: e.target.value})}
                      placeholder="Any other specific behaviors, quotes, or context..."
                      className="w-full h-20 bg-white/5 border border-white/10 rounded-lg p-3 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-accent-primary/50 transition-all resize-none"
                    />
                  </div>
                </div>
              )}

              <button
                onClick={handleAnalyze}
                disabled={isLoading}
                className="w-full py-4 rounded-xl accent-gradient text-white font-bold shadow-xl shadow-accent-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 disabled:hover:scale-100 flex items-center justify-center gap-3"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Extracting Behavioral Matrix...
                  </>
                ) : (
                  <>
                    <Brain className="w-5 h-5" />
                    Extract Profile
                  </>
                )}
              </button>
            </div>
          )}

          {error && (
            <div
              className="p-6 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center gap-4"
            >
              <AlertCircle className="w-6 h-6 shrink-0" />
              {error}
            </div>
          )}

          {analysis && (
            <div
              className="space-y-8"
            >
              <div className="flex flex-wrap justify-between items-center gap-4">
                <div className="flex items-center gap-4">
                  <button
                    onClick={clearForm}
                    className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-slate-400 text-xs font-bold hover:bg-white/10 transition-all flex items-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    New Analysis
                  </button>
                  <FavoriteButton 
                    contentId={analysis.id} 
                    contentType="calibration" 
                    title={`Analysis: ${analysis.primaryType} - ${analysis.scenarioSummary}`} 
                    className="bg-white/5 border border-white/10"
                  />
                </div>
                <button
                  onClick={handleSaveImage}
                  disabled={isCapturing}
                  className="px-4 py-2 rounded-xl bg-accent-primary/10 border border-accent-primary/20 text-accent-primary text-xs font-bold hover:bg-accent-primary/20 transition-all flex items-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  {isCapturing ? 'Capturing...' : 'Save Analysis as Image'}
                </button>
              </div>

              <div ref={analysisRef} className="space-y-8 p-6 sm:p-8 bg-mystic-950 rounded-3xl border border-white/5 shadow-2xl">
                <div className="text-center pb-6 border-b border-white/10">
                  <h2 className="text-2xl font-black tracking-tight text-gradient uppercase">EPIMETHEUS ORACLE</h2>
                  <p className="text-slate-500 text-sm mt-2">Analysis Report • {new Date().toLocaleDateString()}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="glass-card p-8 text-center space-y-2 flex flex-col items-center justify-center">
                    <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-2">Primary Type</h4>
                    <div className="text-5xl font-black text-accent-primary italic">{analysis.primaryType}</div>
                  </div>
                  <div className="glass-card p-8 flex items-center justify-center">
                    <GaugeChart value={analysis.confidence} label="Confidence" />
                  </div>
                  <div className="glass-card p-8 text-center space-y-2 flex flex-col items-center justify-center">
                    <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-2">Secondary Type</h4>
                    <div className="text-5xl font-black text-slate-500 italic">{analysis.secondaryType || 'N/A'}</div>
                  </div>
                </div>

              <div className="glass-card p-8 space-y-6">
                <h3 className="text-2xl font-bold flex items-center gap-3">
                  <Info className="w-6 h-6 text-accent-primary" />
                  Oracle's Reasoning
                </h3>
                <p className="text-slate-300 leading-relaxed text-lg">
                  {analysis.reasoning}
                </p>
              </div>

              {(() => {
                const typeData = personalityTypes.find(t => t.id === analysis.primaryType);
                if (typeData) {
                  return (
                    <div className="glass-card p-8 space-y-6">
                      <h3 className="text-2xl font-bold flex items-center gap-3 text-accent-primary">
                        <Target className="w-6 h-6" />
                        Psychological Profile
                      </h3>
                      <ProfileRadarChart profile={typeData} />
                    </div>
                  );
                }
                return null;
              })()}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="glass-card p-8 space-y-6">
                  <h3 className="text-2xl font-bold flex items-center gap-3 text-accent-primary">
                    <LogoIcon className="w-6 h-6" />
                    Cold Reader
                  </h3>
                  <div className="space-y-4">
                    <div>
                      <span className="text-[10px] uppercase tracking-widest font-bold text-accent-primary/60 mb-2 block">AI Generated Insight</span>
                      <div className="relative group">
                        <p className="text-lg text-slate-300 leading-relaxed italic border-l-2 border-accent-primary pl-4 pr-10">
                          "{analysis.coldReader}"
                        </p>
                        <button
                          onClick={() => handleCopy(analysis.coldReader)}
                          className="absolute right-0 top-0 p-2 text-slate-500 hover:text-accent-primary transition-colors opacity-0 group-hover:opacity-100"
                          title="Copy to clipboard"
                        >
                          {copiedText === analysis.coldReader ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    
                    {(() => {
                      const typeData = personalityTypes.find(t => t.id === analysis.primaryType);
                      if (typeData?.coldReads) {
                        return (
                          <div className="pt-4 border-t border-white/5">
                            <span className="text-[10px] uppercase tracking-widest font-bold text-slate-500 mb-3 block">Standard Type Reads</span>
                            <div className="space-y-4">
                              {typeData.coldReads.slice(0, 2).map((read, i) => (
                                <div key={i} className="relative group">
                                  <p className="text-sm text-slate-400 italic pr-8">
                                    "{read}"
                                  </p>
                                  <button
                                    onClick={() => handleCopy(read)}
                                    className="absolute right-0 top-1/2 -translate-y-1/2 p-1.5 text-slate-600 hover:text-accent-primary transition-colors opacity-0 group-hover:opacity-100"
                                    title="Copy to clipboard"
                                  >
                                    {copiedText === read ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                </div>
                <div className="glass-card p-8 space-y-6">
                  <h3 className="text-2xl font-bold flex items-center gap-3 text-amber-400">
                    <Zap className="w-6 h-6" />
                    How She Gets What She Wants
                  </h3>
                  <p className="text-slate-300 leading-relaxed">
                    {analysis.howSheGetsWhatSheWants}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="glass-card p-8 space-y-4">
                  <h4 className="text-xl font-bold flex items-center gap-3">
                    <Target className="w-5 h-5 text-accent-primary" />
                    Key Indicators Found
                  </h4>
                  <ul className="space-y-3">
                    {analysis.indicators.map((indicator, i) => (
                      <li key={i} className="flex items-start gap-3 text-slate-400">
                        <CheckCircle2 className="w-5 h-5 text-accent-primary shrink-0 mt-0.5" />
                        {indicator}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="glass-card p-8 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <h4 className="text-xl font-bold flex items-center gap-3">
                      <ListTodo className="w-5 h-5 text-accent-primary" />
                      Actionable Tasks
                    </h4>
                    
                    {analysis.tasks && analysis.tasks.length > 0 && (
                      <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                        <div 
                          style={{ width: `${(analysis.tasks.filter(t => t.completed).length / analysis.tasks.length) * 100}%` }}
                          className="h-full bg-accent-primary shadow-[0_0_10px_rgba(0,242,255,0.5)]"
                        />
                      </div>
                    )}
                    
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative flex-1 min-w-[200px]">
                        <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-500" />
                        <label htmlFor="task-search" className="sr-only">Search tasks</label>
                        <input 
                          id="task-search"
                          name="taskSearch"
                          type="text"
                          value={taskSearch}
                          onChange={(e) => setTaskSearch(e.target.value)}
                          placeholder="Search tasks..."
                          className="w-full bg-white/5 border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:ring-1 focus:ring-accent-primary placeholder:text-slate-600"
                        />
                      </div>

                      <label htmlFor="task-filter" className="sr-only">Filter by status</label>
                      <select 
                        id="task-filter"
                        name="taskFilter"
                        value={taskFilter}
                        onChange={(e) => setTaskFilter(e.target.value as any)}
                        className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:ring-1 focus:ring-accent-primary"
                      >
                        <option value="all" className="bg-mystic-900">All Status</option>
                        <option value="pending" className="bg-mystic-900">Pending</option>
                        <option value="completed" className="bg-mystic-900">Completed</option>
                      </select>

                      <label htmlFor="task-category-filter" className="sr-only">Filter by category</label>
                      <select 
                        id="task-category-filter"
                        name="taskCategory"
                        value={taskCategory}
                        onChange={(e) => setTaskCategory(e.target.value as any)}
                        className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:ring-1 focus:ring-accent-primary"
                      >
                        <option value="all" className="bg-mystic-900">All Categories</option>
                        <option value="communication" className="bg-mystic-900">Communication</option>
                        <option value="physical" className="bg-mystic-900">Physical</option>
                        <option value="logistics" className="bg-mystic-900">Logistics</option>
                        <option value="psychology" className="bg-mystic-900">Psychology</option>
                      </select>

                      <button
                        onClick={() => setTaskSort(taskSort === 'priority' ? 'dueDate' : 'priority')}
                        className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-slate-300 flex items-center gap-2 hover:bg-white/10 transition-colors"
                      >
                        <ArrowUpDown className="w-3 h-3" />
                        {taskSort === 'priority' ? 'Sort by Priority' : 'Sort by Due Date'}
                      </button>

                      <div className="flex items-center gap-2 ml-auto">
                        <button 
                          onClick={() => toggleAllTasks(true)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-bold text-emerald-400 hover:bg-emerald-500/20 transition-all uppercase tracking-widest"
                        >
                          Mark All Complete
                        </button>
                        <button 
                          onClick={() => toggleAllTasks(false)}
                          className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[10px] font-bold text-slate-400 hover:text-accent-primary hover:bg-white/10 transition-all uppercase tracking-widest"
                        >
                          Reset All
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {filteredTasks.length === 0 ? (
                      <div className="text-center py-8 text-slate-500 text-sm italic">
                        No tasks match your current filters.
                      </div>
                    ) : (
                      filteredTasks.map((task) => (
                        <div 
                          key={task.id}
                          onClick={() => toggleTask(task.id)}
                          className={cn(
                            "group flex items-start gap-4 p-4 rounded-xl border transition-all cursor-pointer",
                            task.completed 
                              ? "bg-emerald-500/5 border-emerald-500/10 opacity-60" 
                              : "bg-white/5 border-white/10 hover:bg-white/10"
                          )}
                        >
                          <button 
                            className="mt-0.5 shrink-0 transition-transform active:scale-90"
                          >
                            {task.completed ? (
                              <CheckSquare className="w-5 h-5 text-emerald-500" />
                            ) : (
                              <Square className="w-5 h-5 text-slate-500 group-hover:text-accent-primary" />
                            )}
                          </button>
                          
                          <div className="flex-1 space-y-1">
                            <p className={cn(
                              "text-sm font-medium transition-all",
                              task.completed ? "text-slate-500 line-through" : "text-slate-200"
                            )}>
                              {task.text}
                            </p>
                            <div className="flex flex-wrap items-center gap-3 text-[10px] uppercase tracking-wider font-bold">
                              <span className={cn(
                                "px-2 py-0.5 rounded-full border",
                                task.priority === 'high' ? "bg-red-500/10 border-red-500/20 text-red-400" :
                                task.priority === 'medium' ? "bg-amber-500/10 border-amber-500/20 text-amber-400" :
                                "bg-blue-500/10 border-blue-500/20 text-blue-400"
                              )}>
                                {task.priority}
                              </span>
                              <span className="text-slate-500 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {task.dueDate}
                              </span>
                              <span className="text-slate-500">
                                {task.category}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                <div className="glass-card p-8 space-y-4">
                  <h4 className="text-xl font-bold flex items-center gap-3 text-red-400">
                    <AlertCircle className="w-5 h-5" />
                    What to Avoid
                  </h4>
                  <ul className="space-y-3">
                    {analysis.whatToAvoid.map((avoid, i) => (
                      <li key={i} className="flex items-start gap-3 text-slate-400">
                        <CheckCircle2 className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                        {avoid}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="glass-card p-8 space-y-6">
                <h3 className="text-2xl font-bold flex items-center gap-3 text-accent-primary">
                  <Shield className="w-6 h-6" />
                  Relationship Strategy: Total Devotion
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  {typeof analysis.relationshipAdvice === 'string' ? (
                    <div className="col-span-3 space-y-2">
                      <p className="text-sm text-slate-300 leading-relaxed">{analysis.relationshipAdvice}</p>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Vision</h4>
                        <p className="text-sm text-slate-300 leading-relaxed">{analysis.relationshipAdvice?.vision || 'Not specified'}</p>
                      </div>
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Investment</h4>
                        <p className="text-sm text-slate-300 leading-relaxed">{analysis.relationshipAdvice?.investment || 'Not specified'}</p>
                      </div>
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Potential</h4>
                        <p className="text-sm text-slate-300 leading-relaxed">{analysis.relationshipAdvice?.potential || 'Not specified'}</p>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="glass-card p-8 space-y-6">
                <h3 className="text-2xl font-bold flex items-center gap-3 text-purple-400">
                  <HandMetal className="w-6 h-6" />
                  Freak Dynamics: Bring Out the Freak
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  {typeof analysis.freakDynamics === 'string' ? (
                    <div className="col-span-3 space-y-2">
                      <p className="text-sm text-slate-300 leading-relaxed">{analysis.freakDynamics}</p>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Kink & Novelty</h4>
                        <p className="text-sm text-slate-300 leading-relaxed">{analysis.freakDynamics?.kink || 'Not specified'}</p>
                      </div>
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Threesomes</h4>
                        <p className="text-sm text-slate-300 leading-relaxed">{analysis.freakDynamics?.threesomes || 'Not specified'}</p>
                      </div>
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Worship</h4>
                        <p className="text-sm text-slate-300 leading-relaxed">{analysis.freakDynamics?.worship || 'Not specified'}</p>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="glass-card p-8 space-y-6">
                <h3 className="text-2xl font-bold flex items-center gap-3 text-red-400">
                  <Brain className="w-6 h-6" />
                  Dark Mind Breakdown
                </h3>
                <p className="text-lg text-slate-300 leading-relaxed">
                  {analysis.darkMindBreakdown}
                </p>
              </div>

              <div className="glass-card p-8 space-y-6">
                <h3 className="text-2xl font-bold flex items-center gap-3 text-accent-primary">
                  <Zap className="w-6 h-6" />
                  Interaction Strategy
                </h3>
                <p className="text-lg text-slate-300 leading-relaxed italic">
                  "{analysis.interactionStrategy}"
                </p>
              </div>

              <div className="glass-card p-8 space-y-6">
                <h3 className="text-2xl font-bold flex items-center gap-3 text-accent-primary">
                  <Target className="w-6 h-6" />
                  Behavioral Blueprint
                </h3>
                <div className="space-y-4">
                  {(() => {
                    const blueprint = Array.isArray(analysis.behavioralBlueprint) 
                      ? analysis.behavioralBlueprint.join('\n') 
                      : (typeof analysis.behavioralBlueprint === 'string' ? analysis.behavioralBlueprint : '');
                    
                    return blueprint.split(/\d+\.\s+/).filter(Boolean).map((step, i) => {
                      const parts = step.split(/:\s*/);
                      if (parts.length >= 2) {
                        const title = parts[0].replace(/\*\*/g, '').trim();
                        const content = parts.slice(1).join(': ').trim();
                        return (
                          <div key={i} className="p-4 rounded-xl bg-white/5 border border-white/10">
                            <h4 className="font-bold text-accent-primary mb-2">{title}</h4>
                            <p className="text-slate-300">{content}</p>
                          </div>
                        );
                      }
                      return (
                        <div key={i} className="p-4 rounded-xl bg-white/5 border border-white/10">
                          <p className="text-slate-300">{step.trim()}</p>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
              </div>
            </div>
          )}
        </div>
      )}

      {mode === 'manual' && (
        <div className="space-y-8">
          <div className="text-center space-y-2 mb-8">
            <h2 className="text-2xl font-bold text-white">Manual Calibration Matrix</h2>
            <p className="text-slate-400 text-sm max-w-xl mx-auto">
              Select the dominant traits you observe on each axis to calculate her EPIMETHEUS type.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {manualClues.map((axis) => {
              const axisKey = axis.axis === 'Time Line' ? 'time' : axis.axis === 'Sex Line' ? 'sex' : 'relationship';
              
              return (
                <div key={axis.axis} className="space-y-6">
                  <h3 className="text-xl font-bold text-accent-primary border-b border-white/10 pb-2 flex items-center justify-between">
                    {axis.axis}
                    {manualSelections[axisKey] && (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    )}
                  </h3>
                  {axis.options.map((option) => {
                    const letter = option.label.match(/\(([A-Z])\)/)?.[1] as any;
                    const isSelected = manualSelections[axisKey] === letter;
                    
                    const glossaryMatch = glossaryTerms.find(t => 
                      (option.label || '').toLowerCase().includes((t.term || '').toLowerCase())
                    );
                    
                    return (
                      <button 
                        key={option.label} 
                        onClick={() => setManualSelections(prev => ({ ...prev, [axisKey]: letter }))}
                        className={cn(
                          "w-full text-left p-6 space-y-4 rounded-2xl transition-all duration-300 border relative overflow-hidden group",
                          isSelected 
                            ? "bg-accent-primary/10 border-accent-primary shadow-[0_0_20px_rgba(255,75,107,0.15)]" 
                            : "bg-mystic-900 border-white/5 hover:border-white/20 hover:bg-white/5"
                        )}
                      >
                        {isSelected && (
                          <div className="absolute top-0 right-0 w-16 h-16 bg-accent-primary/20 blur-2xl rounded-full" />
                        )}
                        <div className="flex items-center justify-between relative z-10">
                          <h4 className={cn(
                            "font-bold text-lg transition-colors",
                            isSelected ? "text-accent-primary" : "text-white group-hover:text-slate-200"
                          )}>
                            {glossaryMatch ? (
                              <Tooltip term={glossaryMatch.term} definition={glossaryMatch.definition}>
                                {option.label}
                              </Tooltip>
                            ) : (
                              option.label
                            )}
                          </h4>
                          <div className={cn(
                            "w-5 h-5 rounded-full border flex items-center justify-center transition-colors",
                            isSelected ? "border-accent-primary bg-accent-primary text-white" : "border-slate-600"
                          )}>
                            {isSelected && <Check className="w-3 h-3" />}
                          </div>
                        </div>
                        <ul className="space-y-2 relative z-10">
                          {option.clues.map((clue, i) => (
                            <li key={i} className={cn(
                              "flex items-start gap-3 text-sm transition-colors",
                              isSelected ? "text-slate-300" : "text-slate-500 group-hover:text-slate-400"
                            )}>
                              <div className={cn(
                                "w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 transition-colors",
                                isSelected ? "bg-accent-primary" : "bg-slate-700 group-hover:bg-slate-500"
                              )} />
                              {clue}
                            </li>
                          ))}
                        </ul>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>

          <AnimatePresence>
            {calculatedManualType && (
              <motion.div 
                initial={{ opacity: 0, y: 20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -20, scale: 0.95 }}
                className="mt-12 p-8 rounded-3xl bg-mystic-950 border border-accent-primary/30 shadow-[0_0_40px_rgba(255,75,107,0.15)] text-center relative overflow-hidden"
              >
                <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-5 mix-blend-overlay pointer-events-none" />
                <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4">Calculated Profile</h3>
                <div className="text-6xl md:text-8xl font-black text-accent-primary italic mb-6 drop-shadow-[0_0_15px_rgba(255,75,107,0.5)]">
                  {calculatedManualType}
                </div>
                
                {(() => {
                  const typeData = personalityTypes.find(t => t.id === calculatedManualType);
                  if (typeData) {
                    return (
                      <div className="space-y-6 max-w-2xl mx-auto">
                        <p className="text-xl text-slate-300 font-medium">"{typeData.name}"</p>
                        <p className="text-slate-400 leading-relaxed">{typeData.overview}</p>
                        <div className="pt-6 flex justify-center gap-4">
                          <button 
                            onClick={() => setManualSelections({ time: null, sex: null, relationship: null })}
                            className="px-6 py-3 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10 transition-all font-bold"
                          >
                            Reset Matrix
                          </button>
                          <a 
                            href={`/encyclopedia?type=${calculatedManualType}`}
                            className="px-6 py-3 rounded-xl accent-gradient text-white font-bold shadow-lg shadow-accent-primary/20 hover:scale-105 transition-all flex items-center gap-2"
                          >
                            View Full Dossier <ArrowRight className="w-4 h-4" />
                          </a>
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {mode === 'history' && (
        <div className="space-y-6">
          <div className="flex items-center gap-4 bg-mystic-950/50 p-4 rounded-2xl border border-white/5">
            <Search className="w-5 h-5 text-slate-500" />
            <label htmlFor="history-search" className="sr-only">Search history</label>
            <input 
              id="history-search"
              name="historySearch"
              type="text"
              placeholder="Search history by type, scenario, or date..."
              value={historySearchQuery}
              onChange={(e) => setHistorySearchQuery(e.target.value)}
              className="bg-transparent border-none outline-none text-white w-full placeholder:text-slate-600"
            />
            {historySearchQuery && (
              <button onClick={() => setHistorySearchQuery('')} className="text-slate-500 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {history.length === 0 ? (
              <div className="md:col-span-2 glass-card p-12 text-center space-y-4">
                <History className="w-12 h-12 text-slate-600 mx-auto" />
                <h3 className="text-xl font-bold text-white">No History Yet</h3>
                <p className="text-slate-400">Use the AI Oracle to analyze scenarios and they will be saved here.</p>
              </div>
            ) : (
              history
                .filter(item => 
                  item.primaryType.toLowerCase().includes(historySearchQuery.toLowerCase()) ||
                  item.scenarioSummary.toLowerCase().includes(historySearchQuery.toLowerCase()) ||
                  item.date.toLowerCase().includes(historySearchQuery.toLowerCase()) ||
                  (item.secondaryType && item.secondaryType.toLowerCase().includes(historySearchQuery.toLowerCase()))
                )
                .map((item) => (
                <div 
                  key={item.id} 
                  className="group glass-card p-6 space-y-4 cursor-pointer hover:bg-white/5 transition-all duration-300 border-white/5 hover:border-accent-primary/30 relative overflow-hidden" 
                  onClick={() => {
                    setAnalysis(item);
                    setMode('ai');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  {/* Background Glow */}
                  <div className="absolute -right-10 -top-10 w-32 h-32 bg-accent-primary/5 rounded-full blur-3xl group-hover:bg-accent-primary/10 transition-all" />
                  
                  <div className="flex items-start justify-between relative z-10">
                    <div className="space-y-1">
                      <div className="flex items-center gap-3">
                        <span className="text-3xl font-black text-accent-primary italic tracking-tighter">{item.primaryType}</span>
                        <div className="h-4 w-px bg-white/10" />
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{item.date}</span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-200 line-clamp-1 group-hover:text-accent-primary transition-colors">
                        {item.scenarioSummary}
                      </h4>
                    </div>
                    <button
                      onClick={(e) => deleteHistoryItem(e, item.id)}
                      className="p-2 rounded-lg bg-red-500/0 hover:bg-red-500/10 text-slate-600 hover:text-red-400 transition-all opacity-0 group-hover:opacity-100"
                      title="Delete analysis"
                    >
                      <RotateCcw className="w-4 h-4 rotate-45" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-white/5 relative z-10">
                    <div className="flex items-center gap-4">
                      <div className="space-y-0.5">
                        <div className="text-[8px] font-bold text-slate-500 uppercase tracking-widest">Confidence</div>
                        <div className="text-sm font-bold text-white">{item.confidence}%</div>
                      </div>
                      {item.secondaryType && (
                        <div className="space-y-0.5">
                          <div className="text-[8px] font-bold text-slate-500 uppercase tracking-widest">Secondary</div>
                          <div className="text-sm font-bold text-slate-400">{item.secondaryType}</div>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-accent-primary font-bold text-xs group-hover:translate-x-1 transition-transform">
                      View Report
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              ))
            )}
            {history.length > 0 && history.filter(item => 
              item.primaryType.toLowerCase().includes(historySearchQuery.toLowerCase()) ||
              item.scenarioSummary.toLowerCase().includes(historySearchQuery.toLowerCase()) ||
              item.date.toLowerCase().includes(historySearchQuery.toLowerCase()) ||
              (item.secondaryType && item.secondaryType.toLowerCase().includes(historySearchQuery.toLowerCase()))
            ).length === 0 && (
              <div className="md:col-span-2 glass-card p-12 text-center space-y-4">
                <Search className="w-12 h-12 text-slate-600 mx-auto" />
                <h3 className="text-xl font-bold text-white">No Results Found</h3>
                <p className="text-slate-400">Try adjusting your search query.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {mode === 'practice' && (
        <div className="space-y-8">
          {/* Practice Stats Header */}
          <div className="grid grid-cols-3 gap-4 mb-8">
            <div className="glass-card p-4 flex flex-col items-center justify-center text-center">
              <div className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-1">Score</div>
              <div className="text-3xl font-black text-white">{practiceStats.score} <span className="text-lg text-slate-500">/ {practiceStats.total}</span></div>
            </div>
            <div className="glass-card p-4 flex flex-col items-center justify-center text-center relative overflow-hidden">
              <div className="absolute inset-0 bg-accent-primary/5" />
              <div className="text-sm font-bold text-accent-primary uppercase tracking-widest mb-1 relative z-10">Streak</div>
              <div className="text-3xl font-black text-accent-primary italic relative z-10 flex items-center gap-2">
                <Flame className={cn("w-6 h-6", practiceStats.streak > 2 ? "animate-pulse text-orange-500" : "text-accent-primary/50")} />
                {practiceStats.streak}
              </div>
            </div>
            <div className="glass-card p-4 flex flex-col items-center justify-center text-center">
              <div className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-1">Accuracy</div>
              <div className="text-3xl font-black text-white">
                {practiceStats.total > 0 ? Math.round((practiceStats.score / practiceStats.total) * 100) : 0}%
              </div>
            </div>
          </div>

          <div className="flex justify-center gap-4">
            <button
              onClick={() => {
                setDynamicScenario(null);
                setCurrentScenarioIdx(0);
                setShowPracticeResult(false);
                setSelectedType('');
              }}
              className={cn(
                "px-6 py-2 rounded-full font-bold transition-all border",
                !dynamicScenario ? "accent-gradient text-white border-transparent" : "bg-white/5 text-slate-400 border-white/10"
              )}
            >
              Static Scenarios
            </button>
            <button
              onClick={generateDynamicScenario}
              disabled={isGeneratingScenario}
              className={cn(
                "px-6 py-2 rounded-full font-bold transition-all border flex items-center gap-2",
                dynamicScenario ? "accent-gradient text-white border-transparent" : "bg-white/5 text-slate-400 border-white/10"
              )}
            >
              {isGeneratingScenario ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              AI Dynamic Scenario
            </button>
          </div>

          <div className="glass-card p-8 space-y-8">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="text-2xl font-bold flex items-center gap-3">
                <Target className="w-6 h-6 text-accent-primary" />
                {dynamicScenario ? 'AI Generated Scenario' : `Scenario ${currentScenarioIdx + 1} of ${practiceScenarios.length}`}
              </h3>
              {!dynamicScenario && (
                <div className="text-slate-400 font-mono">
                  {currentScenarioIdx + 1} / {practiceScenarios.length}
                </div>
              )}
            </div>

            <p className="text-xl text-slate-300 leading-relaxed italic">
              "{dynamicScenario ? dynamicScenario.text : practiceScenarios[currentScenarioIdx].text}"
            </p>

            {!showPracticeResult ? (
              <div className="space-y-6">
                <h4 className="font-bold text-slate-400 uppercase tracking-widest text-sm">Select her type:</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {personalityTypes.map(pt => (
                    <button
                      key={pt.id}
                      onClick={() => setSelectedType(pt.id)}
                      className={cn(
                        "p-4 rounded-xl border text-center transition-all font-bold",
                        selectedType === pt.id 
                          ? "bg-accent-primary/20 border-accent-primary text-accent-primary" 
                          : "bg-white/5 border-white/10 text-slate-400 hover:bg-white/10"
                      )}
                    >
                      {pt.id}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => {
                    const correctType = dynamicScenario ? dynamicScenario.correctType : practiceScenarios[currentScenarioIdx].correctType;
                    handlePracticeAnswer(selectedType, selectedType === correctType);
                  }}
                  disabled={!selectedType}
                  className="w-full py-4 rounded-xl accent-gradient text-white font-bold disabled:opacity-50 transition-all"
                >
                  Submit Answer
                </button>
              </div>
            ) : (
              <div 
                className="space-y-6"
              >
                {(() => {
                  const correctType = dynamicScenario ? dynamicScenario.correctType : practiceScenarios[currentScenarioIdx].correctType;
                  const explanation = dynamicScenario ? dynamicScenario.explanation : practiceScenarios[currentScenarioIdx].explanation;
                  const isCorrect = selectedType === correctType;

                  return (
                    <>
                      <div className={cn(
                        "p-6 rounded-2xl border flex items-start gap-4",
                        isCorrect
                          ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                          : "bg-red-500/10 border-red-500/20 text-red-400"
                      )}>
                        {isCorrect ? (
                          <CheckCircle2 className="w-6 h-6 shrink-0" />
                        ) : (
                          <AlertCircle className="w-6 h-6 shrink-0" />
                        )}
                        <div>
                          <h4 className="font-bold text-lg mb-2">
                            {isCorrect ? "Correct!" : `Incorrect. The correct type is ${correctType}.`}
                          </h4>
                          <p className="text-sm opacity-80 leading-relaxed">
                            {explanation}
                          </p>
                        </div>
                      </div>

                      <div className="flex gap-4">
                        {dynamicScenario ? (
                          <button
                            onClick={generateDynamicScenario}
                            className="flex-1 py-4 rounded-xl bg-white/5 border border-white/10 text-white font-bold hover:bg-white/10 transition-all flex items-center justify-center gap-2"
                          >
                            <RotateCcw className="w-4 h-4" />
                            New AI Scenario
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              if (currentScenarioIdx < practiceScenarios.length - 1) {
                                setCurrentScenarioIdx(prev => prev + 1);
                                setSelectedType('');
                                setShowPracticeResult(false);
                              } else {
                                setCurrentScenarioIdx(0);
                                setSelectedType('');
                                setShowPracticeResult(false);
                              }
                            }}
                            className="flex-1 py-4 rounded-xl bg-white/5 border border-white/10 text-white font-bold hover:bg-white/10 transition-all flex items-center justify-center gap-2"
                          >
                            {currentScenarioIdx < practiceScenarios.length - 1 ? (
                              <>Next Scenario <ArrowRight className="w-4 h-4" /></>
                            ) : (
                              <>Restart Practice <RotateCcw className="w-4 h-4" /></>
                            )}
                          </button>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      )}
    </motion.div>
  );
}

