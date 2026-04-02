import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip
} from 'recharts';
import { PersonalityProfile } from '../types';

interface ProfileRadarChartProps {
  profile: PersonalityProfile;
}

const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-mystic-900/95 border border-white/10 p-3 rounded-xl shadow-xl backdrop-blur-sm">
        <p className="text-sm font-medium text-slate-300 mb-1">{payload[0].payload.subject}</p>
        <p className="text-sm font-bold text-accent-primary">
          {payload[0].name} : {payload[0].value}
        </p>
      </div>
    );
  }
  return null;
};

export default function ProfileRadarChart({ profile }: ProfileRadarChartProps) {
  const isTester = profile.combination.includes('Tester');
  const isJustifier = profile.combination.includes('Justifier');
  const isRealist = profile.combination.includes('Realist');

  const data = [
    {
      subject: 'Independence',
      A: isTester ? 90 : 40,
      fullMark: 100,
    },
    {
      subject: 'Spontaneity',
      A: isJustifier ? 90 : 35,
      fullMark: 100,
    },
    {
      subject: 'Pragmatism',
      A: isRealist ? 90 : 30,
      fullMark: 100,
    },
    {
      subject: 'Romanticism',
      A: !isRealist ? 90 : 40,
      fullMark: 100,
    },
    {
      subject: 'Caution',
      A: !isJustifier ? 90 : 30,
      fullMark: 100,
    },
    {
      subject: 'Investment',
      A: !isTester ? 90 : 35,
      fullMark: 100,
    },
  ];

  return (
    <div className="w-full h-64 md:h-80">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart cx="50%" cy="50%" outerRadius="70%" data={data}>
          <PolarGrid stroke="rgba(255,255,255,0.1)" />
          <PolarAngleAxis 
            dataKey="subject" 
            tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }} 
          />
          <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
          <Radar
            name={profile.name}
            dataKey="A"
            stroke="#38bdf8"
            strokeWidth={2}
            fill="#38bdf8"
            fillOpacity={0.4}
          />
          <Tooltip 
            content={CustomTooltip} 
            allowEscapeViewBox={{ x: true, y: true }}
            wrapperStyle={{ zIndex: 100 }}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
