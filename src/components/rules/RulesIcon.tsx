import {
  Anchor,
  Brain,
  Compass,
  Crown,
  Eye,
  Feather,
  Flame,
  Heart,
  Mountain,
  Scale,
  Shield,
  Sparkles,
  Sun,
  Moon,
  Sword,
  Target,
} from 'lucide-react';

interface RulesIconProps {
  icon: string;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

export function RulesIcon({ icon, size = 18, className, style }: RulesIconProps) {
  switch (icon) {
    case 'shield':
      return <Shield size={size} className={className} style={style} />;
    case 'flame':
      return <Flame size={size} className={className} style={style} />;
    case 'eye':
      return <Eye size={size} className={className} style={style} />;
    case 'scale':
      return <Scale size={size} className={className} style={style} />;
    case 'anchor':
      return <Anchor size={size} className={className} style={style} />;
    case 'sparkles':
      return <Sparkles size={size} className={className} style={style} />;
    case 'sword':
      return <Sword size={size} className={className} style={style} />;
    case 'brain':
      return <Brain size={size} className={className} style={style} />;
    case 'heart':
      return <Heart size={size} className={className} style={style} />;
    case 'mountain':
      return <Mountain size={size} className={className} style={style} />;
    case 'crown':
      return <Crown size={size} className={className} style={style} />;
    case 'target':
      return <Target size={size} className={className} style={style} />;
    case 'feather':
      return <Feather size={size} className={className} style={style} />;
    case 'sun':
      return <Sun size={size} className={className} style={style} />;
    case 'moon':
      return <Moon size={size} className={className} style={style} />;
    case 'compass':
    default:
      return <Compass size={size} className={className} style={style} />;
  }
}
