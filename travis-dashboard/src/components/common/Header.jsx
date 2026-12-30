import { useState, useEffect } from "react";
import { Sun, Moon } from "lucide-react"
function Header({ isDark, onToggleTheme}){
    const [now, setNow] = useState(new Date()); 
    useEffect(() =>{
        const interval = setInterval(() =>{
            setNow(new Date());
        }, 1000);
        // React clean up the function and stop interval
        return () =>{
            clearInterval(interval);
        };
    }, []);

    return (
        <header className="sticky top-0 z-50 flex items-center justify-between bg-white dark:bg-gray-900 p-4 shadow-md"> 
        <div className="flex items-center gap-3">
            {/* System Name */}
            <div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white">TRAVIS</h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">Real-Time Traffic Flow Visualization &amp; Patterns</p>
            </div>
        </div> 
        <div className="flex items-center gap-4">
            <div className="flex items-center gap-4">
                 {/* Time and data*/}
                <div className="flex flex-col items-end">
                <span className="text-xl font-semibold">
                    {now.toLocaleTimeString()}
                </span>
                <span className="text-sm text-gray-500">
                    {now.toLocaleDateString()}
                </span>
            </div>
            {/* Theme Toggle */}
                <button 
                    type="button" 
                    onClick={onToggleTheme} 
                    aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
                    title={`Switch to ${isDark ? "light" : "dark"} mode`}
                    className="rounded-full border border-slate-300 p-2 text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                    {isDark ? <Sun size={20} /> : <Moon size={20} />}
                </button>
            </div>
        </div>
        </header>
    );
}

export default Header;