import React, { useState } from 'react';
import { Search, Sparkles, Loader2 } from 'lucide-react';
import { generateGeminiContent } from '../utils/gemini';
import { personalityTypes } from '../data/personalityTypes';
import { toast } from 'sonner';

export default function SemanticSearch({ onSelect }: { onSelect: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setIsSearching(true);
    try {
      const typesContext = personalityTypes.map(p => `${p.id}: ${p.name} - ${p.tagline}. ${p.overview}`).join('\n');
      
      const prompt = `
        Based on the following personality types, which one best matches this description: "${query}"?
        
        Personality Types:
        ${typesContext}
        
        Return ONLY the exact ID of the best matching personality type (e.g., "the-innocent", "the-siren"). Do not include any other text, punctuation, or explanation.
      `;

      const response = await generateGeminiContent({
        model: 'gemini-3-flash-preview',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          temperature: 0.1,
        }
      });

      const matchedId = response.text?.trim();
      
      if (matchedId && personalityTypes.some(p => p.id === matchedId)) {
        onSelect(matchedId);
        toast.success(`Found match: ${personalityTypes.find(p => p.id === matchedId)?.name}`);
      } else {
        toast.error("Couldn't find a confident match. Try being more specific.");
      }
    } catch (error: any) {
      console.error("Semantic search failed:", error);
      toast.error(error.message || "Search failed. Please try again.");
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <form onSubmit={handleSearch} className="relative mb-6">
      <label htmlFor="semantic-search" className="sr-only">Describe her to find a match</label>
      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
        <Sparkles className="h-4 w-4 text-accent-primary" />
      </div>
      <input
        id="semantic-search"
        name="semantic-search"
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Describe her (e.g., 'quiet but intense')..."
        className="block w-full pl-10 pr-12 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-accent-primary/50 focus:border-transparent transition-all"
      />
      <button
        type="submit"
        disabled={isSearching || !query.trim()}
        className="absolute inset-y-1 right-1 px-3 bg-accent-primary/10 text-accent-primary rounded-lg hover:bg-accent-primary hover:text-mystic-950 transition-colors disabled:opacity-50 flex items-center justify-center"
      >
        {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
      </button>
    </form>
  );
}
