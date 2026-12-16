import { Lock, LogIn, User } from 'lucide-react';
import { useId, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const ADMIN_EMAIL =
  (import.meta.env.VITE_ADMIN_EMAIL as string | undefined) ||
  'admin@tasklog.local';

export function LoginPage() {
  const formId = useId();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !isSupabaseConfigured) {
      setError('Chưa cấu hình kết nối Supabase.');
      return;
    }
    const raw = username.trim();
    if (!raw || !password) {
      setError('Vui lòng nhập tài khoản và mật khẩu.');
      return;
    }

    // Cho phép nhập "admin" hoặc email đầy đủ
    const emailToUse = raw.includes('@')
      ? raw
      : raw.toLowerCase() === 'admin'
        ? ADMIN_EMAIL
        : `${raw}@tasklog.local`;

    setLoading(true);
    setError('');

    try {
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: emailToUse,
        password,
      });
      if (signInErr) {
        if (signInErr.message.toLowerCase().includes('invalid login')) {
          throw new Error('Sai tài khoản hoặc mật khẩu.');
        }
        throw signInErr;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl p-6 space-y-6">
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            TaskLog<span className="text-amber-400">.</span>
          </h1>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
            Quản lý Công việc &amp; Học tập
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-300 pt-1">
            Đăng nhập tài khoản cá nhân để tiếp tục
          </p>
        </div>

        <form noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label
              htmlFor={`${formId}-user`}
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Tài khoản
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id={`${formId}-user`}
                type="text"
                autoFocus
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError('');
                }}
                placeholder="admin hoặc admin2"
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={`${formId}-pass`}
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Mật khẩu
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id={`${formId}-pass`}
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Nhập mật khẩu"
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {error && <p className="text-xs text-red-500">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>
        </form>
      </div>
    </div>
  );
}
