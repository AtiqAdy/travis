import useTheme  from "../../hooks/useTheme";

export const fieldCls = "mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-slate-600 dark:bg-slate-800 dark:text-white";
export const buttonCls = "w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50";

export default function AuthCard({ title, subtitle, children, footer}){
    useTheme();

    return(
        <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 dark:bg-slate-950">
            <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg dark:dark-slate-900">
                <h1 className="text-2xl font-bold text-slate-900 p-8 dark:text-white">{title}</h1>
                {subtitle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>} 
                <div className="mt-6">{children}</div>
                {footer && <div className="mt-6 space-y-2 text-center text-sm">{footer}</div>}
            </div>
        </div>
    );
}