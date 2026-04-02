export default function LoadingScreen() {
  return (
    <div className="fixed inset-0 bg-mystic-950 flex flex-col items-center justify-center z-[9999] overflow-hidden">
      {/* Background Grid */}
      <div className="absolute inset-0 opacity-10 pointer-events-none" 
           style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, rgba(56, 189, 248, 0.2) 1px, transparent 0)', backgroundSize: '32px 32px' }} />
      
      <div className="relative">
        <div className="relative w-32 h-32 flex items-center justify-center">
          {/* Scanning line */}
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-accent-primary/40 to-transparent h-full w-full animate-scan z-20" />
          
          <img 
            src="/favicon.svg" 
            alt="Loading Logo" 
            className="w-full h-full object-contain relative z-10 animate-pulse drop-shadow-md" 
          />
        </div>
      </div>
    </div>
  );
}
