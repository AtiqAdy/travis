import { useState, useEffect } from "react";
import { Menu, Sun, Moon } from "lucide-react";

export function BarHeader({ isDark, onToggleTheme, menuOpen, onToggleMenu }) {
    const [now, setNow] = useState(new Date());

    useEffect(() => {
        const interval = setInterval(() => {
            setNow(new Date());
        }, 1000);

        return () => {
            clearInterval(interval);
        };
    }, []);

    return (
        <header className="sticky top-0 z-50 flex items-center justify-between bg-white dark:bg-gray-900 p-4 shadow-md">
            <div className="flex items-center gap-3">
                <button
                    type="button"
                    onClick={onToggleMenu}
                    aria-label="Toggle Menu"
                    aria-expanded={menuOpen}
                    className="rounded-lg p-2 text-slate-700 transition-colors hover:bg-gray-200 dark:hover:bg-gray-800"
                >
                    <Menu size={24} />
                </button>
                <div>
                    <h1 className="text-2xl font-bold leading-tight text-slate-900 dark:text-white">TRAVIS</h1>
                    <p className="text-sm text-gray-600 dark:text-gray-400">Admin Console</p>
                </div>
            </div>
            <div className="flex items-center gap-4">
                <div className="flex flex-col items-end">
                    <span className="text-xl font-semibold text-gray-600 dark:text-gray-400">{now.toLocaleTimeString()}</span>
                    <span className="text-sm text-slate-500 dark:text-slate-400">{now.toLocaleDateString()}</span>   
                </div>
                <button
                    type="button"
                    onClick={onToggleTheme}
                    aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
                    title={`Switch to ${isDark ? "light" : "dark"} mode`}
                    className="rounded-full border border-slate-300 p-2 text-slate-700 transition hover:bg-slate-200 dark:hover:bg-slate-800"
                >
                    {isDark ? <Sun size={20} /> : <Moon size={20} />}
                </button>
            </div>
        </header>
    );
}
export default function PageHeader({ title, subtitle, children }) {
    return (
        <div className="mb-6 flex items-start justify-between gap-4">
            <div>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{title}</h2>
                {subtitle && <p className="text-lg text-gray-600 dark:text-gray-400">{subtitle}</p>}
            </div>
            {children}
        </div>
    );
}       
