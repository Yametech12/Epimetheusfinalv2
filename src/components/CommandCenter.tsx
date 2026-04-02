import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Search, Command, ArrowRight, User, 
  Target, Map, BookA, 
  Zap, Sparkles, Users, CheckSquare,
  MessageSquare, Activity, Crosshair, Brain,
  Star, PieChart, ShieldAlert, GitCompare,
  Home, BookOpen, Compass
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { personalityTypes } from '../data/personalityTypes';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';

interface SearchResult {
  id: string;
  title: string;
  description: string;
  type: 'profile' | 'page' | 'report' | 'term';
  path: string;
  icon: any;
}

export default function CommandCenter() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const navigate = useNavigate();
  const { userData } = useAuth();

  const toggle = useCallback(() => setIsOpen(prev => !prev), []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        toggle();
      }
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggle]);

  const pages = [
    { title: 'Home', path: '/', icon: Home, desc: 'The Oracle System entry point' },
    { title: 'Dashboard', path: '/dashboard', icon: Activity, desc: 'Your strategic progress' },
    { title: 'Wingman', path: '/wingman', icon: MessageSquare, desc: 'AI Strategic Intelligence' },
    { title: 'Dossiers', path: '/dossiers', icon: Users, desc: 'Manage target CRM' },
    { title: 'Tasks', path: '/tasks', icon: CheckSquare, desc: 'Strategic task engine' },
    { title: 'Profiles', path: '/profiles', icon: User, desc: 'Browse all archetypes' },
    { title: 'Encyclopedia', path: '/encyclopedia', icon: BookOpen, desc: 'Deep-dive into types' },
    { title: 'Calibration', path: '/calibration', icon: Target, desc: 'The Oracle & Practice' },
    { title: 'Field Guide', path: '/field-guide', icon: Map, desc: 'Scenarios & Reports' },
    { title: 'Profiler', path: '/profiler', icon: Crosshair, desc: 'Identify her type' },
    { title: 'Assessment', path: '/assessment', icon: Target, desc: 'Subject analysis' },
    { title: 'Decryptor', path: '/decryptor', icon: MessageSquare, desc: 'Analyze text subtext' },
    { title: 'Simulation', path: '/simulation', icon: Activity, desc: 'Roleplay trainer' },
    { title: 'Quiz', path: '/quiz', icon: Brain, desc: 'Test your mastery' },
    { title: 'Compare', path: '/compare', icon: GitCompare, desc: 'Type comparison' },
    { title: 'Insights', path: '/insights', icon: PieChart, desc: 'System analytics' },
    { title: 'Favorites', path: '/favorites', icon: Star, desc: 'Saved profiles' },
    { title: 'Tests', path: '/tests', icon: ShieldAlert, desc: 'Tests database' },
    { title: 'Guide', path: '/guide', icon: Compass, desc: 'System overview' },
    { title: 'Glossary', path: '/glossary', icon: BookA, desc: 'System terminology' },
    { title: 'Quick Reference', path: '/quick-reference', icon: Zap, desc: 'Cheat sheets' },
    ...(userData?.role === 'admin' ? [{ title: 'Admin', path: '/admin', icon: ShieldAlert, desc: 'System administration' }] : [])
  ];

  const results: SearchResult[] = [
    {
      id: 'quick-profile',
      title: 'Quick Profile',
      description: 'Start a new profiling session immediately',
      type: 'term' as const,
      path: '/profiler',
      icon: Crosshair
    },
    {
      id: 'new-dossier',
      title: 'New Dossier',
      description: 'Create a new subject entry in the CRM',
      type: 'term' as const,
      path: '/dossiers?action=new',
      icon: Users
    },
    ...pages.map(p => ({
      id: p.path,
      title: p.title,
      description: p.desc,
      type: 'page' as const,
      path: p.path,
      icon: p.icon
    })),
    ...personalityTypes.map(p => ({
      id: p.id,
      title: `${p.id}: ${p.name}`,
      description: p.tagline,
      type: 'profile' as const,
      path: `/encyclopedia?type=${p.id}`,
      icon: User
    }))
  ].filter(item => 
    item.title.toLowerCase().includes(query.toLowerCase()) ||
    item.description.toLowerCase().includes(query.toLowerCase())
  );

  if (query.trim().length > 0) {
    results.push({
      id: 'ask-oracle',
      title: `Ask Oracle: "${query}"`,
      description: 'Use AI to analyze your query',
      type: 'term',
      path: `/wingman?query=${encodeURIComponent(query)}`,
      icon: Sparkles
    });
  }

  const handleSelect = (path: string) => {
    navigate(path);
    setIsOpen(false);
    setQuery('');
  };

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      if (results[selectedIndex]) {
        handleSelect(results[selectedIndex].path);
      }
    }
  };

  return (
    <>
      <button 
        onClick={toggle}
        className="fixed bottom-8 right-8 z-[100] w-14 h-14 rounded-full accent-gradient text-white shadow-2xl shadow-accent-primary/40 flex items-center justify-center hover:scale-110 active:scale-95 transition-all group"
        title="Command Center (Cmd+K)"
      >
        <Command className="w-6 h-6 group-hover:rotate-12 transition-transform" />
      </button>

      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-[200] flex items-start justify-center pt-[15vh] px-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-mystic-950/80 backdrop-blur-md"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="w-full max-w-2xl bg-mystic-900 border border-white/10 rounded-2xl shadow-[0_0_50px_rgba(0,0,0,0.5)] overflow-hidden relative z-10 group"
            >
              <div className="hud-corner hud-corner-tl" />
              <div className="hud-corner hud-corner-tr" />
              <div className="hud-corner hud-corner-bl" />
              <div className="hud-corner hud-corner-br" />
              
              <div className="p-4 border-b border-white/10 flex items-center gap-4">
              <label htmlFor="command-search" className="sr-only">Search system</label>
              <Search className="w-5 h-5 text-slate-400" />
              <input
                id="command-search"
                name="command-search"
                autoFocus
                type="text"
                placeholder="Search types, tools, or navigation..."
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                className="flex-1 bg-transparent border-none text-white placeholder:text-slate-600 focus:outline-none text-lg"
              />
              <div className="flex items-center gap-1 px-2 py-1 rounded bg-white/5 border border-white/10 text-[10px] font-bold text-slate-400">
                <span className="text-xs">ESC</span>
              </div>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2 custom-scrollbar" data-lenis-prevent>
              {results.length > 0 ? (
                <div className="space-y-1">
                  {results.map((result, index) => (
                    <button
                      key={result.id}
                      onClick={() => handleSelect(result.path)}
                      onMouseEnter={() => setSelectedIndex(index)}
                      className={cn(
                        "w-full flex items-center gap-4 p-3 rounded-xl transition-all text-left group",
                        selectedIndex === index ? "bg-accent-primary/10 border-accent-primary/20" : "bg-transparent border-transparent"
                      )}
                    >
                      <div className={cn(
                        "w-10 h-10 rounded-lg flex items-center justify-center shrink-0",
                        selectedIndex === index ? "bg-accent-primary text-white" : "bg-white/5 text-slate-400"
                      )}>
                        <result.icon className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={cn(
                            "font-bold transition-colors",
                            selectedIndex === index ? "text-white" : "text-slate-300"
                          )}>
                            {result.title}
                          </span>
                          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 bg-white/5 px-1.5 py-0.5 rounded">
                            {result.type}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 truncate">{result.description}</p>
                      </div>
                      {selectedIndex === index && (
                        <ArrowRight className="w-4 h-4 text-accent-primary animate-pulse" />
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="p-12 text-center space-y-4">
                  <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mx-auto">
                    <Search className="w-8 h-8 text-slate-700" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-white font-bold">No results found</p>
                    <p className="text-sm text-slate-400">Try searching for "TDI", "Wingman", or "ETS"</p>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-white/10 bg-white/5 flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono">
              <div className="flex gap-4">
                <span className="flex items-center gap-1"><span className="bg-white/10 px-1 rounded text-white font-mono">↑↓</span> to navigate</span>
                <span className="flex items-center gap-1"><span className="bg-white/10 px-1 rounded text-white font-mono">ENTER</span> to select</span>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-3 h-3 text-accent-primary" />
                  Epimetheus Command
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  </>
);
}
