import { useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldAlert, Search, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { personalityTypes } from '../data/personalityTypes';

interface ShitTest {
  id: string;
  category: 'Compliance' | 'Congruence' | 'Fitness' | 'Frame';
  trigger: string;
  example: string;
  meaning: string;
  howToPass: string;
  howToFail: string;
  bestForTypes: string[];
}

const shitTestsDatabase: ShitTest[] = [
  {
    id: '1',
    category: 'Compliance',
    trigger: 'Asking for a favor early on',
    example: '"Can you hold my drink for a second?" or "Buy me a drink."',
    meaning: 'She is testing to see if you are eager to please or if you value your own time and status.',
    howToPass: 'Agree conditionally or playfully refuse. "Only if you hold my jacket." or "I don\'t buy drinks for girls I just met, but I\'ll let you buy me one."',
    howToFail: 'Immediately complying without hesitation, showing you are easily controlled.',
    bestForTypes: ['TDI', 'TJI', 'TDR', 'TJR'] // Testers
  },
  {
    id: '2',
    category: 'Congruence',
    trigger: 'Calling out a perceived flaw or insecurity',
    example: '"Are you a player?" or "You seem arrogant."',
    meaning: 'She is checking if your confident exterior matches your internal state. Will you get defensive?',
    howToPass: 'Amplify and agree, or misinterpret playfully. "Huge player. I\'m actually dating three girls in this room right now." or "Arrogant? I prefer the term \'aggressively confident\'."',
    howToFail: 'Getting defensive, explaining yourself, or getting visibly upset.',
    bestForTypes: ['TDI', 'TJI', 'TDR', 'TJR'] // Testers
  },
  {
    id: '3',
    category: 'Fitness',
    trigger: 'Challenging your competence or knowledge',
    example: '"You probably don\'t even know how to fix a tire." or "Are you sure you know where we are going?"',
    meaning: 'She wants to know if you are capable and reliable, especially in stressful situations.',
    howToPass: 'Stay calm, don\'t over-explain. "Relax, I\'ve got it." or "Just sit back and enjoy the ride."',
    howToFail: 'Getting flustered, over-explaining your credentials, or actually failing the task while panicking.',
    bestForTypes: ['IDI', 'IJI', 'IDR', 'IJR'] // Investors (especially Realists)
  },
  {
    id: '4',
    category: 'Frame',
    trigger: 'Attempting to change the plan or lead the interaction',
    example: '"Let\'s sit over there instead." or "I don\'t want to go to that bar, let\'s go here."',
    meaning: 'She is testing who is leading the interaction. Will you bend to her will easily?',
    howToPass: 'If her idea is genuinely better, agree but own the decision. "Good call, let\'s do that." If it\'s a test, hold your frame. "No, I like this spot. We\'ll stay here for a bit."',
    howToFail: 'Immediately deferring to her every suggestion, losing your leadership role.',
    bestForTypes: ['TDI', 'TJI', 'TDR', 'TJR'] // Testers
  },
  {
    id: '5',
    category: 'Congruence',
    trigger: 'The "Boyfriend" Drop',
    example: '"My boyfriend wouldn\'t like that." (When you know she\'s single or she\'s showing high interest)',
    meaning: 'She is testing your reaction to an obstacle. Are you easily discouraged?',
    howToPass: 'Ignore it completely and continue the conversation, or playfully misinterpret. "Good thing I\'m not trying to date your boyfriend."',
    howToFail: 'Getting visibly disappointed, apologizing, or immediately backing off.',
    bestForTypes: ['TDI', 'TJI', 'TDR', 'TJR'] // Testers
  },
  {
    id: '6',
    category: 'Compliance',
    trigger: 'The "Entertain Me" Test',
    example: '"I\'m bored. Tell me a joke." or "Dance for me."',
    meaning: 'She is testing if you are her dancing monkey. Will you perform on command?',
    howToPass: 'Refuse playfully. "I only dance for money." or "I\'m not your court jester. Tell me something interesting about you instead."',
    howToFail: 'Actually trying to tell a joke or perform to win her approval.',
    bestForTypes: ['TDI', 'TJI', 'TDR', 'TJR'] // Testers
  }
];

export default function TestsDatabasePage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<string | null>(null);

  const filteredTests = shitTestsDatabase.filter(test => {
    const matchesSearch = test.trigger.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          test.example.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = !selectedCategory || test.category === selectedCategory;
    const matchesType = !selectedType || test.bestForTypes.includes(selectedType);
    
    return matchesSearch && matchesCategory && matchesType;
  });

  const categories = Array.from(new Set(shitTestsDatabase.map(t => t.category)));

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-7xl mx-auto space-y-8"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between border-b border-white/10 pb-6 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
            <span className="text-xs font-mono text-red-500 tracking-widest uppercase">The Crucible</span>
          </div>
          <h1 className="text-4xl md:text-6xl font-black tracking-tighter text-white uppercase">
            Test Database
          </h1>
        </div>
        <div className="text-left md:text-right mt-4 md:mt-0">
          <p className="text-xs font-mono text-slate-500 uppercase tracking-widest">
            Known Tests: {shitTestsDatabase.length}
          </p>
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-4 mb-8">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
          <label htmlFor="test-search-input" className="sr-only">Search tests</label>
          <input
            id="test-search-input"
            name="test-search-input"
            type="text"
            placeholder="Search triggers or examples..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-mystic-900 border border-white/10 rounded-2xl py-3 pl-12 pr-4 text-slate-200 focus:outline-none focus:border-red-500/50 transition-all text-sm font-mono shadow-inner"
          />
        </div>
        
        <div className="relative">
          <label htmlFor="test-category-select" className="sr-only">Filter by category</label>
          <select
            id="test-category-select"
            name="test-category-select"
            value={selectedCategory || ''}
            onChange={(e) => setSelectedCategory(e.target.value || null)}
            className="bg-mystic-900 border border-white/10 rounded-2xl py-3 px-4 text-slate-200 focus:outline-none focus:border-red-500/50 transition-all text-sm font-mono appearance-none min-w-[150px] w-full"
          >
            <option value="">All Categories</option>
            {categories.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="relative">
          <label htmlFor="test-type-select" className="sr-only">Filter by personality type</label>
          <select
            id="test-type-select"
            name="test-type-select"
            value={selectedType || ''}
            onChange={(e) => setSelectedType(e.target.value || null)}
            className="bg-mystic-900 border border-white/10 rounded-2xl py-3 px-4 text-slate-200 focus:outline-none focus:border-red-500/50 transition-all text-sm font-mono appearance-none min-w-[150px] w-full"
          >
            <option value="">All Types</option>
            {personalityTypes.map(pt => (
              <option key={pt.id} value={pt.id}>{pt.id}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filteredTests.map((test) => (
          <div key={test.id} className="p-6 rounded-2xl bg-mystic-900 border border-white/5 shadow-2xl relative group hover:border-red-500/30 transition-all flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <span className="px-3 py-1 rounded-lg bg-red-500/10 text-red-400 text-xs font-bold uppercase tracking-widest border border-red-500/20">
                {test.category}
              </span>
              <div className="flex gap-1">
                {test.bestForTypes.slice(0, 3).map(type => (
                  <span key={type} className="text-[10px] font-mono text-slate-500 bg-white/5 px-1.5 py-0.5 rounded">
                    {type}
                  </span>
                ))}
                {test.bestForTypes.length > 3 && (
                  <span className="text-[10px] font-mono text-slate-500 bg-white/5 px-1.5 py-0.5 rounded">+{test.bestForTypes.length - 3}</span>
                )}
              </div>
            </div>

            <div className="space-y-4 flex-1">
              <div>
                <h3 className="text-lg font-bold text-white mb-1 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-500" />
                  {test.trigger}
                </h3>
                <p className="text-sm text-slate-400 italic">"{test.example}"</p>
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-1">Subtext / Meaning</span>
                <p className="text-sm text-slate-300">{test.meaning}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-auto pt-4">
                <div className="space-y-2">
                  <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-500 uppercase tracking-widest">
                    <CheckCircle2 className="w-3 h-3" /> How to Pass
                  </span>
                  <p className="text-xs text-slate-300 leading-relaxed">{test.howToPass}</p>
                </div>
                <div className="space-y-2">
                  <span className="flex items-center gap-1 text-[10px] font-bold text-red-500 uppercase tracking-widest">
                    <XCircle className="w-3 h-3" /> How to Fail
                  </span>
                  <p className="text-xs text-slate-400 leading-relaxed">{test.howToFail}</p>
                </div>
              </div>
            </div>
          </div>
        ))}

        {filteredTests.length === 0 && (
          <div className="col-span-full text-center py-20 bg-mystic-900 rounded-2xl border border-white/5">
            <AlertTriangle className="w-12 h-12 text-slate-600 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-white mb-2">No Tests Found</h3>
            <p className="text-slate-500">Try adjusting your search or filters.</p>
          </div>
        )}
      </div>
    </motion.div>
  );
}
