import React, { createContext, useContext, useEffect, useState } from 'react';
import { fetchSettings, updateSettings } from '../services/supabase';

type Theme = 'light' | 'dark';
type SidebarMode = 'automatic' | 'fixed-open' | 'fixed-closed';

interface ThemeProviderProps {
    children: React.ReactNode;
    initialTheme?: Theme;
    initialSidebarMode?: SidebarMode;
}

interface ThemeContextType {
    theme: Theme;
    toggleTheme: () => void;
    sidebarMode: SidebarMode;
    setSidebarMode: (mode: SidebarMode) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

/** Provides database-backed theme and sidebar mode state without localStorage persistence. */
export const ThemeProvider: React.FC<ThemeProviderProps> = ({
    children,
    initialTheme,
    initialSidebarMode
}) => {
    const [theme, setTheme] = useState<Theme>(initialTheme ?? 'light');
    const [sidebarMode, setSidebarModeState] = useState<SidebarMode>(initialSidebarMode ?? 'automatic');

    // Sync from DB on mount when initial values are not supplied by the parent
    useEffect(() => {
        if (initialTheme !== undefined && initialSidebarMode !== undefined) return;

        let isMounted = true;
        const loadSettings = async () => {
            try {
                const settings = await fetchSettings();
                if (!isMounted || !settings) return;
                if (settings.theme) setTheme(settings.theme);
                if (settings.sidebarMode) setSidebarModeState(settings.sidebarMode);
            } catch (error) {
                console.error('Failed to load theme settings:', error);
            }
        };
        loadSettings();

        return () => {
            isMounted = false;
        };
    }, [initialTheme, initialSidebarMode]);

    // Apply theme class to document root
    useEffect(() => {
        const root = window.document.documentElement;
        if (theme === 'dark') {
            root.classList.add('dark');
        } else {
            root.classList.remove('dark');
        }
    }, [theme]);

    const toggleTheme = () => {
        const nextTheme: Theme = theme === 'light' ? 'dark' : 'light';
        setTheme(nextTheme);
        updateSettings({ theme: nextTheme }).catch(err =>
            console.error('Failed to save theme:', err)
        );
    };

    const setSidebarMode = (mode: SidebarMode) => {
        setSidebarModeState(mode);
        updateSettings({ sidebarMode: mode }).catch(err =>
            console.error('Failed to save sidebar mode:', err)
        );
    };

    return (
        <ThemeContext.Provider value={{ theme, toggleTheme, sidebarMode, setSidebarMode }}>
            {children}
        </ThemeContext.Provider>
    );
};

export const useTheme = () => {
    const context = useContext(ThemeContext);
    if (context === undefined) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
};
