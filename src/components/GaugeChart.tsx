interface GaugeChartProps {
  value: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  label?: string;
}

export default function GaugeChart({ 
  value, 
  size = 120, 
  strokeWidth = 12, 
  color = '#38bdf8',
  label
}: GaugeChartProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * Math.PI; // Half circle
  const offset = circumference - (value / 100) * circumference;

  return (
    <div className="relative flex flex-col items-center justify-center" style={{ width: size, height: size / 2 + strokeWidth }}>
      <svg width={size} height={size / 2 + strokeWidth} className="overflow-visible">
        <path
          className="text-white/10"
          strokeWidth={strokeWidth}
          stroke="currentColor"
          fill="transparent"
          d={`M ${strokeWidth / 2} ${size / 2} A ${radius} ${radius} 0 0 1 ${size - strokeWidth / 2} ${size / 2}`}
        />
        <path
          className="transition-all duration-1000 ease-out"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          stroke={color}
          fill="transparent"
          d={`M ${strokeWidth / 2} ${size / 2} A ${radius} ${radius} 0 0 1 ${size - strokeWidth / 2} ${size / 2}`}
        />
      </svg>
      <div className="absolute bottom-0 flex flex-col items-center justify-center translate-y-2">
        <span className="text-3xl font-black italic" style={{ color }}>
          {value}%
        </span>
        {label && (
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mt-1">
            {label}
          </span>
        )}
      </div>
    </div>
  );
}
