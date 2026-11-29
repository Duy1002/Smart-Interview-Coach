import React, { createContext, useContext, useEffect } from 'react';

export type StudioTheme = 'obsidian';

interface ThemeContextType {
  theme: StudioTheme;
  setTheme: (theme: StudioTheme) => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'obsidian',
  setTheme: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'obsidian');
  }, []);

  return (
    <ThemeContext.Provider value={{ theme: 'obsidian', setTheme: () => {} }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useStudioTheme = () => useContext(ThemeContext);
