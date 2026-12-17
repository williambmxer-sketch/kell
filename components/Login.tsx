
import React, { useState } from 'react';
import { Lock, Mail, AlertCircle, Loader2, Building2, CheckCircle } from 'lucide-react';
import { signIn, signUp } from '../services/supabase';

interface LoginProps {
    onSuccess: () => void;
}

const Login: React.FC<LoginProps> = ({ onSuccess }) => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [registering, setRegistering] = useState(false);
    const [workshopName, setWorkshopName] = useState('');
    const [passwordConfirmation, setPasswordConfirmation] = useState('');
    const [confirmation, setConfirmation] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setIsLoading(true);

        try {
            if (registering) {
                if (password !== passwordConfirmation) { setError('As senhas não coincidem.'); return; }
                if (workshopName.trim().length < 2) { setError('Informe o nome da empresa.'); return; }
                const result = await signUp(email.trim(), password, workshopName);
                if (result.session) onSuccess();
                else setConfirmation(true);
            } else {
                await signIn(email.trim(), password);
                onSuccess();
            }
        } catch (err: any) {
            console.error('Login error:', err);
            setError(err.message || 'Não foi possível continuar. Verifique os dados.');
        } finally {
            setIsLoading(false);
        }
    };

    const companyName = 'Oficina Master Pro';

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-900 to-slate-900 flex items-center justify-center p-4">
            <div className="w-full max-w-md">
                {/* Logo / Header */}
                <div className="text-center mb-8">
                    <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-xl shadow-indigo-500/30">
                        <Lock className="w-8 h-8 text-white" />
                    </div>
                    <h1 className="text-2xl font-black text-white tracking-tight">{companyName}</h1>
                    <p className="text-indigo-300 text-sm mt-1">{registering ? 'Cadastre sua oficina' : 'Faça login para acessar o sistema'}</p>
                </div>

                {/* Login Card */}
                <div className="bg-white rounded-3xl shadow-2xl p-8">
                    {confirmation ? <div className="space-y-4 text-center text-slate-700">
                        <CheckCircle className="mx-auto h-9 w-9 text-emerald-600" />
                        <h2 className="font-bold">Confira seu e-mail</h2>
                        <p className="text-sm">Abra o link de confirmação enviado para {email} e entre para concluir o cadastro da oficina.</p>
                        <button type="button" className="text-sm font-bold text-indigo-700" onClick={() => { setConfirmation(false); setRegistering(false); setError(null); }}>Voltar ao login</button>
                    </div> : <><form onSubmit={handleSubmit} className="space-y-5">
                        {registering && <div>
                            <label htmlFor="workshop-name" className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2 block">Nome da empresa</label>
                            <div className="relative">
                                <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                                <input id="workshop-name" required minLength={2} maxLength={120} autoFocus value={workshopName}
                                    onChange={e => setWorkshopName(e.target.value)} placeholder="Nome da empresa"
                                    className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500" />
                            </div>
                        </div>}
                        {/* Email */}
                        <div>
                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2 block">E-mail</label>
                            <div className="relative">
                                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                                <input
                                    type="email"
                                    required
                                    autoComplete="email"
                                    autoFocus={!registering}
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="admin@exemplo.com"
                                    className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all placeholder:text-slate-400"
                                />
                            </div>
                        </div>
                        {/* Password */}
                        <div>
                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2 block">Senha</label>
                            <div className="relative">
                                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                                <input
                                    type="password"
                                    required
                                    minLength={registering ? 8 : undefined}
                                    autoComplete={registering ? 'new-password' : 'current-password'}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all placeholder:text-slate-400"
                                />
                            </div>
                        </div>

                        {registering && <div>
                            <label htmlFor="confirm-password" className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2 block">Confirmar senha</label>
                            <input id="confirm-password" type="password" required minLength={8} autoComplete="new-password" value={passwordConfirmation} onChange={e => setPasswordConfirmation(e.target.value)} placeholder="Repita a senha" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500" />
                        </div>}

                        {/* Error Message */}
                        {error && (
                            <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-100 rounded-xl text-red-600 text-sm">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                <span>{error}</span>
                            </div>
                        )}

                        {/* Submit Button */}
                        <button
                            type="submit"
                            disabled={isLoading}
                            className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white py-3 rounded-xl font-bold text-sm uppercase tracking-wider shadow-lg shadow-indigo-200 transition-all flex items-center justify-center gap-2"
                        >
                            {isLoading ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Entrando...
                                </>
                            ) : (
                                registering ? 'Criar conta' : 'Entrar no Sistema'
                            )}
                        </button>
                    </form>
                    <button type="button" disabled={isLoading} className="mt-5 w-full text-center text-sm font-bold text-indigo-700 hover:underline" onClick={() => { setRegistering(!registering); setError(null); }}>
                        {registering ? 'Já tenho uma conta · Entrar' : 'Cadastrar minha oficina'}
                    </button></>}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-center gap-2 mt-8">
                    <img src="/WOLVES_TRANSPARENT.png" alt="Wolves Tecnologia" className="w-20 h-auto object-contain" />
                    <div className="flex flex-col items-start leading-tight">
                        <span className="text-white text-xs font-bold tracking-widest uppercase text-opacity-80">WOLVES tecnologia</span>
                        <span className="text-slate-400 text-[10px] flex items-center gap-2">
                            © 2026 <span className="text-[6px]">•</span> todos direitos reservados
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Login;
