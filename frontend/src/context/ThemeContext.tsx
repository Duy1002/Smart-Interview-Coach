import React, { createContext, useContext, useEffect, useState } from 'react';

export type StudioTheme = 'obsidian' | 'nordic' | 'warm-editorial' | 'tokyo-cyber';

export interface ThemeOption {
  id: StudioTheme;
  name: string;
  badge: string;
  color: string;
  icon: string;
  description: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'obsidian',
    name: 'Obsidian',
    badge: 'Pro Dark',
    color: '#3B82F6',
    icon: '🌌',
    description: 'Chế độ tối than chì, ánh sapphire xanh công nghệ cao.',
  },
  {
    id: 'nordic',
    name: 'Nordic Frost',
    badge: 'Clean Light',
    color: '#0284C7',
    icon: '❄️',
    description: 'Bản sáng Bắc Âu tinh tế, nền giấy tuyết và mực cobalt.',
  },
  {
    id: 'warm-editorial',
    name: 'Warm Editorial',
    badge: 'Luxury Brass',
    color: '#D4AF37',
    icon: '📜',
    description: 'Màu gỗ mun espresso, vàng champagne đĩnh đạc.',
  },
  {
    id: 'tokyo-cyber',
    name: 'Tokyo Cyber',
    badge: 'Matrix HUD',
    color: '#10B981',
    icon: '⚡',
    description: 'Đen tuyệt đối OLED với xanh lân quang terminal.',
  },
];

interface ThemeContextType {
  theme: StudioTheme;
  setTheme: (theme: StudioTheme) => void;
  options: ThemeOption[];
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'obsidian',
  setTheme: () => {},
  options: THEME_OPTIONS,
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<StudioTheme>(() => {
    return (localStorage.getItem('studio_theme') as StudioTheme) || 'obsidian';
  });

  const setTheme = (t: StudioTheme) => {
    setThemeState(t);
    localStorage.setItem('studio_theme', t);
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, options: THEME_OPTIONS }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useStudioTheme = () => useContext(ThemeContext);
