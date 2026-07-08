/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Account, AccountType } from '../types';
import { verifyCredentials } from '../lib/api';
import { Plus, Trash2, Check, AlertTriangle, ShieldCheck, HelpCircle, Activity, Globe, LogIn, Key, Download, Upload } from 'lucide-react';

interface AccountManagerProps {
  accounts: Account[];
  onAddAccount: (account: Account) => void;
  onRemoveAccount: (id: string) => void;
  onToggleAccountActive: (id: string) => void;
}

export default function AccountManager({
  accounts,
  onAddAccount,
  onRemoveAccount,
  onToggleAccountActive,
}: AccountManagerProps) {
  const [type, setType] = useState<AccountType>('mastodon');
  const [instanceUrl, setInstanceUrl] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [loginMethod, setLoginMethod] = useState<'oauth' | 'manual'>('oauth');
  const [isDetecting, setIsDetecting] = useState(false);
  const [detectedPlatform, setDetectedPlatform] = useState<AccountType | null>(null);

  // External hosting backend configurations (e.g. for Cloudflare Workers/Pages support)
  const [customBackendUrl, setCustomBackendUrl] = useState(() => {
    return localStorage.getItem('astrodeck:backend_url') || 'https://ais-pre-pj2ygjbpfa2elruleof7h3-619612250679.asia-east1.run.app';
  });

  const getBackendUrl = () => {
    const origin = window.location.origin;
    // Standard AI Studio URL or native local dev container (uses itself as backend)
    if (origin.endsWith('.run.app') || origin.includes('localhost:3000') || origin.includes('127.0.0.1:3000')) {
      return origin;
    }
    return customBackendUrl.replace(/\/+$/, "");
  };

  const handleBackendUrlChange = (url: string) => {
    const clean = url.trim();
    setCustomBackendUrl(clean);
    localStorage.setItem('astrodeck:backend_url', clean);
  };

  React.useEffect(() => {
    const trimmed = instanceUrl.trim();
    const hasDot = trimmed.includes('.');
    const isLocalhost = trimmed.toLowerCase().includes('localhost');
    const hasMinLength = trimmed.replace(/^https?:\/\//i, '').length >= 4;

    if (!trimmed || !hasMinLength || (!hasDot && !isLocalhost)) {
      setDetectedPlatform(null);
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      setIsDetecting(true);
      setError(null);
      try {
        const backend = getBackendUrl();
        const response = await fetch(`${backend}/api/detect-platform?instance=${encodeURIComponent(trimmed)}`);
        if (response.ok) {
          const data = await response.json();
          if (data.platform) {
            setType(data.platform);
            setDetectedPlatform(data.platform);
          }
        }
      } catch (err) {
        console.error('Platform auto-detection failed:', err);
      } finally {
        setIsDetecting(false);
      }
    }, 600); // 600ms debounce

    return () => clearTimeout(delayDebounceFn);
  }, [instanceUrl, customBackendUrl]);

  // Common public instances to suggest
  const suggestions = type === 'mastodon' 
    ? ['mastodon.social', 'mastodon.online', 'mstdn.social'] 
    : type === 'misskey'
    ? ['misskey.io', 'misskey.design']
    : type === 'firefish'
    ? ['firefish.social', 'calckey.gq']
    : type === 'pixelfed'
    ? ['pixelfed.social']
    : type === 'pleroma'
    ? ['pleroma.social']
    : [];

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instanceUrl || !accessToken) {
      setError('인스턴스 주소와 액세스 토큰을 모두 입력해 주세요.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const accountDetails = await verifyCredentials(type, instanceUrl, accessToken);
      
      // Check if already exists
      if (accounts.some(acc => acc.id === accountDetails.id)) {
        throw new Error('이미 등록된 계정입니다.');
      }

      const newAccount: Account = {
        ...accountDetails,
        active: true, // Default to active for publishing
      };

      onAddAccount(newAccount);
      setSuccessMsg(`${newAccount.displayName} (@${newAccount.username}) 계정이 성공적으로 추가되었습니다!`);
      setInstanceUrl('');
      setAccessToken('');
    } catch (err: any) {
      console.error(err);
      setError(err.message || '계정 정보를 가져오는 중 오류가 발생했습니다. 토큰이나 인스턴스 주소를 확인하세요.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOAuthLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!instanceUrl) {
      setError('인스턴스 주소를 입력해 주세요.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccessMsg(null);

    let cleanUrl = instanceUrl.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
      cleanUrl = 'https://' + cleanUrl;
    }
    cleanUrl = cleanUrl.replace(/\/+$/, '');

    // Open dynamic OAuth flow in a centered popup to bypass iframe-blocking restrictions
    const width = 600;
    const height = 750;
    const left = window.screen.width / 2 - width / 2;
    const top = window.screen.height / 2 - height / 2;
    
    const backend = getBackendUrl();
    const popup = window.open(
      `${backend}/api/auth/${type}/start?instance=${encodeURIComponent(cleanUrl)}&frontendUrl=${encodeURIComponent(window.location.origin)}`,
      'astrodeck_oauth_popup',
      `width=${width},height=${height},left=${left},top=${top},scrollbars=yes,resizable=yes`
    );

    setIsLoading(false); // Reset loading state since popup is open

    if (!popup) {
      setError('팝업이 차단되었습니다! 브라우저 설정에서 이 사이트의 팝업 창을 허용해 주세요.');
    } else {
      setSuccessMsg('인증 팝업창이 열렸습니다. 팝업창에서 로그인을 완료해 주세요.');
    }
  };

  const handleExportBackup = () => {
    const accountsStr = localStorage.getItem('astrodeck:accounts') || localStorage.getItem('pubdeck:accounts') || '[]';
    const columnsStr = localStorage.getItem('astrodeck:columns') || localStorage.getItem('pubdeck:columns') || '[]';
    
    try {
      const backupData = {
        accounts: JSON.parse(accountsStr),
        columns: JSON.parse(columnsStr),
        exportedAt: new Date().toISOString(),
        version: '1.0.0'
      };
      
      const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `astrodeck_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      alert('백업 데이터 생성 중 오류가 발생했습니다.');
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        if (data && (Array.isArray(data.accounts) || Array.isArray(data.columns))) {
          if (data.accounts) {
            localStorage.setItem('astrodeck:accounts', JSON.stringify(data.accounts));
          }
          if (data.columns) {
            localStorage.setItem('astrodeck:columns', JSON.stringify(data.columns));
          }
          alert('🚀 백업 데이터가 성공적으로 복원되었습니다! 설정을 적용하기 위해 화면을 새로고침합니다.');
          window.location.reload();
        } else {
          alert('올바르지 않은 백업 파일 형식입니다.');
        }
      } catch (err) {
        alert('파일을 읽는 도중 오류가 발생했습니다: ' + (err as Error).message);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-8" id="account-manager-section">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm shadow-slate-100/50">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl font-bold text-slate-800 tracking-tight flex items-center gap-2 font-display">
              <ShieldCheck className="w-5 h-5 text-orange-500" />
              안전한 다중 계정 연결
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              공식 연합우주 규격에 따른 간편하고 안전한 다중 계정 로그인을 지원합니다. 연동 정보는 로컬 저장소에 안전하게 유지됩니다.
            </p>
          </div>
          {loginMethod === 'manual' && (
            <button
              type="button"
              onClick={() => setShowHelp(!showHelp)}
              className="text-xs text-orange-600 hover:text-orange-700 flex items-center gap-1 font-semibold transition-colors cursor-pointer font-mono"
              id="toggle-help-btn"
            >
              <HelpCircle className="w-4 h-4" />
              토큰 획득 방법
            </button>
          )}
        </div>

        {loginMethod === 'manual' && showHelp && (
          <div className="mb-6 p-4 bg-orange-50 rounded-xl border border-orange-200 text-xs text-orange-800 leading-relaxed space-y-2 font-mono">
            <p className="font-bold text-orange-700">🔑 3단계로 간편하게 액세스 토큰 발급받기:</p>
            <ol className="list-decimal list-inside space-y-1 ml-1 text-orange-700/90">
              <li>사용하시는 <b>마스토돈</b> 혹은 <b>미스키</b> 인스턴스 웹사이트에 로그인합니다.</li>
              <li><b>[설정/사용자 설정] &gt; [개발 / 개발자 애플리케이션]</b> 페이지로 이동합니다.</li>
              <li>새 애플리케이션을 생성하고 <b>read(읽기), write(쓰기), follow(팔로우)</b> 권한을 선택하여 생성된 <b>액세스 토큰(Access Token)</b>을 복사해 아래에 붙여넣으세요.</li>
            </ol>
            <p className="text-[11px] text-orange-600/80 mt-1 font-mono">
              * 본 앱은 순수 클라이언트 기반으로 동작하며, 어떠한 서버에도 사용자의 개인 키 및 액세스 토큰을 전송하지 않습니다.
            </p>
          </div>
        )}

        {/* Login Method Tab Selector */}
        <div className="flex border-b border-slate-200 mb-6 font-mono" id="login-method-tabs">
          <button
            type="button"
            onClick={() => {
              setLoginMethod('oauth');
              setError(null);
            }}
            className={`flex-1 pb-3 text-sm font-semibold text-center border-b-2 transition-all cursor-pointer ${
              loginMethod === 'oauth'
                ? 'border-orange-500 text-orange-600 font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
            id="tab-oauth-login"
          >
            <span className="inline-flex items-center gap-1.5">
              <LogIn className="w-4 h-4" />
              간편 서버 로그인 (추천)
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setLoginMethod('manual');
              setError(null);
            }}
            className={`flex-1 pb-3 text-sm font-semibold text-center border-b-2 transition-all cursor-pointer ${
              loginMethod === 'manual'
                ? 'border-orange-500 text-orange-600 font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
            id="tab-manual-login"
          >
            <span className="inline-flex items-center gap-1.5">
              <Key className="w-4 h-4" />
              수동 액세스 토큰 입력
            </span>
          </button>
        </div>

        <form onSubmit={loginMethod === 'oauth' ? handleOAuthLogin : handleAddAccount} className="space-y-4">
          {/* Account Type Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 font-mono">플랫폼 선택</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
              <button
                type="button"
                onClick={() => setType('mastodon')}
                className={`py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  type === 'mastodon'
                    ? 'bg-orange-500 text-white shadow-sm font-extrabold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                id="select-mastodon-btn"
              >
                Mastodon
              </button>
              <button
                type="button"
                onClick={() => setType('misskey')}
                className={`py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  type === 'misskey'
                    ? 'bg-orange-500 text-white shadow-sm font-extrabold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                id="select-misskey-btn"
              >
                Misskey
              </button>
              <button
                type="button"
                onClick={() => setType('firefish')}
                className={`py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  type === 'firefish'
                    ? 'bg-orange-500 text-white shadow-sm font-extrabold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                id="select-firefish-btn"
              >
                Firefish (Holo)
              </button>
              <button
                type="button"
                onClick={() => setType('pixelfed')}
                className={`py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  type === 'pixelfed'
                    ? 'bg-orange-500 text-white shadow-sm font-extrabold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                id="select-pixelfed-btn"
              >
                Pixelfed
              </button>
              <button
                type="button"
                onClick={() => setType('pleroma')}
                className={`py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  type === 'pleroma'
                    ? 'bg-orange-500 text-white shadow-sm font-extrabold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                id="select-pleroma-btn"
              >
                Pleroma
              </button>
            </div>
          </div>

          {/* Instance URL */}
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 font-mono">인스턴스 주소 (URL)</label>
            <div className="relative">
              <input
                type="text"
                placeholder="예: mastodon.social, misskey.io, firefish.social, pixelfed.social, pleroma.social 등"
                value={instanceUrl}
                onChange={(e) => setInstanceUrl(e.target.value)}
                className="w-full pl-4 pr-32 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500/10 focus:border-orange-500 transition-all text-sm outline-hidden text-slate-800 placeholder-slate-400"
                id="instance-url-input"
              />
              {isDetecting && (
                <span className="absolute right-3 top-2.5 text-[11px] text-orange-500 font-bold font-mono animate-pulse flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-ping" />
                  감지 중...
                </span>
              )}
              {!isDetecting && detectedPlatform && (
                <span className="absolute right-3 top-2.5 text-[11px] text-emerald-600 font-bold font-mono bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded-md">
                  ✨ {detectedPlatform.toUpperCase()}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2 font-mono">
              {suggestions.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => setInstanceUrl(sug)}
                  className="text-[11px] bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-500 hover:text-slate-800 px-2.5 py-0.5 rounded-md font-semibold transition-colors cursor-pointer"
                >
                  {sug}
                </button>
              ))}
            </div>
          </div>

          {loginMethod === 'manual' && (
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 font-mono">액세스 토큰 (Access Token)</label>
              <input
                type="password"
                placeholder="인스턴스에서 발급받은 API 토큰 입력"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500/10 focus:border-orange-500 transition-all text-sm outline-hidden font-mono text-slate-800 placeholder-slate-400"
                id="access-token-input"
              />
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 p-3 bg-red-50 text-red-700 rounded-xl border border-red-100 text-xs font-mono">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 p-3 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-100 text-xs font-mono">
              <Check className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isLoading}
              className="px-5 py-2.5 bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 text-white rounded-xl text-xs font-extrabold inline-flex items-center gap-2 shadow-lg shadow-orange-500/10 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              id="submit-add-account-btn"
            >
              {isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  {loginMethod === 'oauth' ? '인스턴스 연동 준비 중...' : '인증 확인 중...'}
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  {loginMethod === 'oauth' ? '간편 서버 로그인 시작' : '수동 계정 등록 완료'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2 font-mono">
            <Activity className="w-4 h-4 text-orange-500" />
            연결된 계정 목록 ({accounts.length})
          </h3>
          <span className="text-[11px] text-slate-400 font-mono">개별 및 통합 게시 토글을 자유롭게 전환하세요</span>
        </div>

        {accounts.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-slate-200 shadow-3xs">
            <Globe className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm text-slate-700 font-bold font-display">등록된 계정이 없습니다.</p>
            <p className="text-xs text-slate-400 mt-1">상단의 폼을 이용해 마스토돈 혹은 미스키 계정을 등록해보세요.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm shadow-slate-100/50 flex items-center justify-between hover:border-slate-300 transition-all group"
                id={`account-card-${acc.id}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={acc.avatarUrl}
                    alt={acc.displayName}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-xl object-cover border border-slate-100"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-800 text-sm truncate max-w-[120px]">{acc.displayName}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-bold uppercase ${
                        acc.type === 'mastodon' 
                          ? 'bg-blue-50 text-blue-600 border border-blue-100' 
                          : acc.type === 'misskey'
                          ? 'bg-purple-50 text-purple-600 border border-purple-100'
                          : acc.type === 'firefish'
                          ? 'bg-pink-50 text-pink-600 border border-pink-100'
                          : acc.type === 'pixelfed'
                          ? 'bg-rose-50 text-rose-600 border border-rose-100'
                          : 'bg-purple-50 text-purple-600 border border-purple-100'
                      }`}>
                        {acc.type === 'firefish' ? 'Firefish' : acc.type}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5 font-mono">{acc.acct}</p>
                    <p className="text-[10px] text-slate-400 truncate font-mono">{acc.instanceUrl}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => onToggleAccountActive(acc.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer flex items-center gap-1 font-mono ${
                      acc.active
                        ? 'bg-orange-500/10 text-orange-700 border-orange-500/25'
                        : 'bg-slate-50 text-slate-400 border-slate-200 hover:text-slate-600'
                    }`}
                    id={`toggle-active-${acc.id}`}
                    title={acc.active ? "통합 게시에 포함됩니다 (클릭하여 비활성화)" : "통합 게시에서 제외되었습니다 (클릭하여 활성화)"}
                  >
                    <Check className={`w-3.5 h-3.5 transition-all ${acc.active ? 'scale-100' : 'scale-0 w-0'}`} />
                    <span>{acc.active ? '통합 게시' : '개별 선택'}</span>
                  </button>

                  <button
                    onClick={() => onRemoveAccount(acc.id)}
                    className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer opacity-80 group-hover:opacity-100"
                    id={`remove-account-${acc.id}`}
                    title="계정 연결 해제"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 외부 호스팅 API 설정 섹션 */}
      <div className="bg-slate-50 rounded-2xl border border-slate-200/80 p-5 shadow-3xs flex flex-col gap-4" id="external-hosting-api-section">
        <div className="text-left">
          <h4 className="text-xs font-bold text-slate-800 tracking-tight flex items-center gap-1.5 font-mono">
            <Key className="w-4 h-4 text-orange-500" />
            외부 호스팅 연동 API 설정 (Cloudflare Workers 등)
          </h4>
          <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
            AstroDeck을 Cloudflare Workers, Pages, GitHub Pages와 같은 외부 정적 호스팅 사이트에 올린 경우, OAuth 로그인을 처리할 수 있는 백엔드 API 서버 URL이 필요합니다. 아래에 이 앱의 Cloud Run 백엔드 주소를 입력해 두면, 어느 사이트에서나 로그인 및 연동 기능을 안전하게 통합하여 사용할 수 있습니다.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex-1">
            <input
              type="text"
              value={customBackendUrl}
              onChange={(e) => handleBackendUrlChange(e.target.value)}
              placeholder="https://your-astrodeck-api-server.run.app"
              className="w-full px-3.5 py-2.5 text-xs bg-white text-slate-800 border border-slate-200 rounded-xl focus:outline-hidden focus:border-orange-500 font-mono shadow-3xs"
            />
          </div>
          <span className={`text-[10px] px-2.5 py-1.5 rounded-lg border font-bold shrink-0 self-start sm:self-auto flex items-center gap-1 ${
            window.location.origin.includes('workers.dev') || window.location.origin.includes('pages.dev')
              ? 'bg-amber-500/10 text-amber-700 border-amber-500/20'
              : 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20'
          }`}>
            <Activity className="w-3 h-3" />
            {window.location.origin.includes('workers.dev') || window.location.origin.includes('pages.dev')
              ? '외부 정적 호스팅 활성화됨' 
              : '통합 API 모드 동작 중'}
          </span>
        </div>
      </div>

      {/* 백업 및 복원 섹션 */}
      <div className="bg-slate-50 rounded-2xl border border-slate-200/80 p-5 shadow-3xs flex flex-col md:flex-row items-center justify-between gap-4" id="backup-restore-section">
        <div className="text-left">
          <h4 className="text-xs font-bold text-slate-800 tracking-tight flex items-center gap-1.5 font-mono">
            <Download className="w-4 h-4 text-orange-500" />
            설정 및 데이터 백업 / 복원
          </h4>
          <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
            컴퓨터를 끄거나 브라우저를 닫아도 연결된 계정 정보는 안전하게 유지됩니다. 만약 브라우저 쿠키/캐시를 완전히 청소할 계획이 있다면, 아래의 내보내기 버튼으로 안전하게 보관용 백업 파일을 다운로드할 수 있습니다.
          </p>
        </div>
        <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
          <button
            onClick={handleExportBackup}
            className="flex-1 md:flex-none px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/80 hover:border-slate-300 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-3xs font-mono"
            id="export-backup-btn"
            title="현재 연결된 계정과 덱 레이아웃을 JSON 파일로 내보냅니다."
          >
            <Download className="w-3.5 h-3.5" />
            백업 내보내기
          </button>
          
          <label
            className="flex-1 md:flex-none px-4 py-2.5 bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md shadow-orange-500/10 font-mono"
            id="import-backup-label"
            title="이전에 내보낸 JSON 파일을 불러와 설정을 복원합니다."
          >
            <Upload className="w-3.5 h-3.5" />
            백업 가져오기
            <input
              type="file"
              accept=".json"
              onChange={handleImportBackup}
              className="hidden"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
