import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { signIn, signUp } from '../api';

interface AuthScreenProps {
  onSignedIn: (username: string) => void;
  onGuest: () => void;
}

export function AuthScreen({ onSignedIn, onGuest }: AuthScreenProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const isSignUp = mode === 'signup';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const name = await (isSignUp ? signUp : signIn)(username.trim(), password);
      onSignedIn(name);
    } catch (err) {
      setError(err instanceof Error ? err.message : '發生未知錯誤');
    } finally {
      setLoading(false);
    }
  };

  const switchMode = () => {
    setMode(isSignUp ? 'signin' : 'signup');
    setError('');
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50 to-amber-100 flex flex-col items-center justify-center p-8">
      <h1 className="text-4xl mb-8 text-amber-900 text-center">🏴‍☠️ Treasure Hunt Game 🏴‍☠️</h1>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full p-6 bg-amber-200/80 rounded-xl shadow-lg border-2 border-amber-400"
        style={{ maxWidth: '24rem' }}
      >
        <h2 className="text-2xl mb-4 text-amber-900 text-center">{isSignUp ? '註冊新帳號' : '登入'}</h2>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="username" className="text-amber-900">帳號</Label>
            <Input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              placeholder="3–20 個英數字或底線"
              required
              style={{ backgroundColor: 'white' }}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="password" className="text-amber-900">密碼</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              placeholder={isSignUp ? '至少 6 個字元' : ''}
              required
              style={{ backgroundColor: 'white' }}
            />
          </div>

          {error && (
            <p className="text-sm p-2 rounded-lg bg-red-100 text-red-800 border border-red-300">{error}</p>
          )}

          <Button type="submit" disabled={loading} className="bg-amber-600 hover:bg-amber-700 text-white">
            {loading ? '處理中…' : isSignUp ? '註冊並開始遊戲' : '登入'}
          </Button>
        </form>

        <p className="text-sm text-amber-800 text-center mt-4">
          {isSignUp ? '已經有帳號？' : '還沒有帳號？'}
          <button type="button" onClick={switchMode} className="underline text-amber-900 ml-1">
            {isSignUp ? '登入' : '註冊'}
          </button>
        </p>
      </motion.div>

      <div className="text-center" style={{ marginTop: '1.5rem' }}>
        <Button variant="outline" onClick={onGuest} className="border-amber-400 text-amber-900">
          以訪客身分遊玩
        </Button>
        <p className="text-amber-700 text-sm mt-2">訪客模式不會儲存任何分數</p>
      </div>
    </div>
  );
}
