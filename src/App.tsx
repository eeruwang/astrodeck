/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { Account, Column, Post } from './types';
import AccountManager from './components/AccountManager';
import Composer from './components/Composer';
import DeckDashboard from './components/DeckDashboard';
// @ts-ignore
import astrodeckLogo from './assets/images/jp_pixel_space_duck_1783423369443.jpg';
import { 
  Globe, 
  Settings, 
  Layout, 
  BookOpen, 
  Sparkles, 
  Activity, 
  CheckCircle2, 
  AlertCircle,
  Smartphone
} from 'lucide-react';

export default function App() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [columns, setColumns] = useState<Column[]>([]);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'accounts' | 'help'>('dashboard');
  
  // Composer prefill trigger for edits
  const [composerTriggerKey, setComposerTriggerKey] = useState<number>(0);
  const [editPostData, setEditPostData] = useState<Post | null>(null);

  // Load state from local storage on mount & parse login query params
  useEffect(() => {
    const savedAccountsStr = localStorage.getItem('astrodeck:accounts') || localStorage.getItem('pubdeck:accounts');
    const savedColumnsStr = localStorage.getItem('astrodeck:columns') || localStorage.getItem('pubdeck:columns');

    let loadedAccounts: Account[] = [];
    if (savedAccountsStr) {
      try {
        loadedAccounts = JSON.parse(savedAccountsStr);
        setAccounts(loadedAccounts);
      } catch (e) {
        console.error('Failed to parse accounts from localStorage:', e);
      }
    }

    if (savedColumnsStr) {
      try {
        setColumns(JSON.parse(savedColumnsStr));
      } catch (e) {
        console.error('Failed to parse columns from localStorage:', e);
      }
    }

    // Check query params for OAuth redirection login success
    const urlParams = new URLSearchParams(window.location.search);
    const loginSuccess = urlParams.get('login_success');
    if (loginSuccess === 'true') {
      const type = urlParams.get('type') as any;
      const instance = urlParams.get('instance');
      const token = urlParams.get('token');
      const username = urlParams.get('username');
      const displayName = urlParams.get('displayName');
      const avatarUrl = urlParams.get('avatarUrl');
      const acct = urlParams.get('acct');

      if (type && instance && token && username && displayName && avatarUrl && acct) {
        const id = `${type}:${instance}:${username}`;
        
        // Prevent duplicates
        const alreadyExists = loadedAccounts.some(acc => acc.id === id);
        if (!alreadyExists) {
          const newAccount: Account = {
            id,
            type,
            instanceUrl: instance,
            accessToken: token,
            username,
            displayName,
            avatarUrl,
            acct,
            active: true,
          };
          const updatedAccounts = [...loadedAccounts, newAccount];
          setAccounts(updatedAccounts);
          localStorage.setItem('astrodeck:accounts', JSON.stringify(updatedAccounts));

          // If first account or no columns, initialize default columns
          const currentColumnsStr = localStorage.getItem('astrodeck:columns') || localStorage.getItem('pubdeck:columns');
          let currentColumns: Column[] = [];
          if (currentColumnsStr) {
            try { currentColumns = JSON.parse(currentColumnsStr); } catch (_) {}
          }
          if (currentColumns.length === 0) {
            const defaultCols: Column[] = [
              {
                id: 'col-unified-home',
                title: '통합 홈 피드',
                type: 'unified_home',
                accountId: 'all',
                width: 'normal',
              },
              {
                id: 'col-unified-notif',
                title: '통합 실시간 알림',
                type: 'unified_notifications',
                accountId: 'all',
                width: 'normal',
              },
            ];
            setColumns(defaultCols);
            localStorage.setItem('astrodeck:columns', JSON.stringify(defaultCols));
          }
          
          alert(`${displayName} (@${username}) 계정이 성공적으로 추가되었습니다!`);
        } else {
          alert('이미 등록된 계정입니다.');
        }

        // Clean up url parameters from the location bar
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, []);

  // Listen for login popup postMessage success
  useEffect(() => {
    const handleOAuthMessage = (event: MessageEvent) => {
      // Validate origin is from AI Studio preview, localhost, or standard static hosting providers (Cloudflare, Github Pages, etc.)
      const origin = event.origin;
      const isAllowed = 
        origin.endsWith('.run.app') || 
        origin.includes('localhost') || 
        origin.includes('127.0.0.1') || 
        origin.includes('workers.dev') || 
        origin.includes('pages.dev') || 
        origin.includes('github.io') ||
        origin.includes('eeruwang.me');
      
      if (!isAllowed) {
        return;
      }

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS' && event.data?.login_success === 'true') {
        const type = event.data.type_param as any;
        const instance = event.data.instance;
        const token = event.data.token;
        const username = event.data.username;
        const displayName = event.data.displayName;
        const avatarUrl = event.data.avatarUrl;
        const acct = event.data.acct;

        if (type && instance && token && username && displayName && avatarUrl && acct) {
          const id = `${type}:${instance}:${username}`;
          
          setAccounts((prevAccounts) => {
            const alreadyExists = prevAccounts.some(acc => acc.id === id);
            if (alreadyExists) {
              alert('이미 등록된 계정입니다.');
              return prevAccounts;
            }

            const newAccount: Account = {
              id,
              type,
              instanceUrl: instance,
              accessToken: token,
              username,
              displayName,
              avatarUrl,
              acct,
              active: true,
            };
            const updatedAccounts = [...prevAccounts, newAccount];
            localStorage.setItem('astrodeck:accounts', JSON.stringify(updatedAccounts));

            // If first account or no columns, initialize default columns
            const currentColumnsStr = localStorage.getItem('astrodeck:columns') || localStorage.getItem('pubdeck:columns');
            let currentColumns: Column[] = [];
            if (currentColumnsStr) {
              try { currentColumns = JSON.parse(currentColumnsStr); } catch (_) {}
            }
            if (currentColumns.length === 0) {
              const defaultCols: Column[] = [
                {
                  id: 'col-unified-home',
                  title: '통합 홈 피드',
                  type: 'unified_home',
                  accountId: 'all',
                  width: 'normal',
                },
                {
                  id: 'col-unified-notif',
                  title: '통합 실시간 알림',
                  type: 'unified_notifications',
                  accountId: 'all',
                  width: 'normal',
                },
              ];
              setColumns(defaultCols);
              localStorage.setItem('astrodeck:columns', JSON.stringify(defaultCols));
            }

            alert(`${displayName} (@${username}) 계정이 성공적으로 추가되었습니다!`);
            return updatedAccounts;
          });
        }
      }
    };

    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, []);

  // Save to local storage whenever state changes
  const saveAccounts = (newAccounts: Account[]) => {
    setAccounts(newAccounts);
    localStorage.setItem('astrodeck:accounts', JSON.stringify(newAccounts));
  };

  const saveColumns = (newColumns: Column[]) => {
    setColumns(newColumns);
    localStorage.setItem('astrodeck:columns', JSON.stringify(newColumns));
  };

  // Add Account
  const handleAddAccount = (acc: Account) => {
    const updated = [...accounts, acc];
    saveAccounts(updated);

    // If first account or no columns, initialize default columns
    if (columns.length === 0) {
      const defaultCols: Column[] = [
        {
          id: 'col-unified-home',
          title: '통합 홈 피드',
          type: 'unified_home',
          accountId: 'all',
          width: 'normal',
        },
        {
          id: 'col-unified-notif',
          title: '통합 실시간 알림',
          type: 'unified_notifications',
          accountId: 'all',
          width: 'normal',
        },
      ];
      saveColumns(defaultCols);
    }
  };

  // Remove Account
  const handleRemoveAccount = (id: string) => {
    const updated = accounts.filter(acc => acc.id !== id);
    saveAccounts(updated);

    // Also clean up any columns connected to this account
    const cleanCols = columns.filter(col => col.accountId !== id);
    saveColumns(cleanCols);
  };

  // Toggle Account Active Status (for unified publishing)
  const handleToggleAccountActive = (id: string) => {
    const updated = accounts.map(acc => 
      acc.id === id ? { ...acc, active: !acc.active } : acc
    );
    saveAccounts(updated);
  };

  // Add Column
  const handleAddColumn = (col: Column) => {
    const updated = [...columns, col];
    saveColumns(updated);
  };

  // Remove Column
  const handleRemoveColumn = (id: string) => {
    const updated = columns.filter(col => col.id !== id);
    saveColumns(updated);
  };

  // Trigger post editing
  const handleEditTriggered = (post: Post) => {
    setEditPostData(post);
    // Prefill the text in draft or composer state
    alert(`수정 기능을 활성화합니다.\n에디터 영역에 기존 글이 로드됩니다. 작성 완료 시 기존 포스트는 자동으로 삭제되고 새로운 포스트로 업로드됩니다.`);
    
    // Switch tab to dashboard (where composer is) and increment trigger to refresh Composer if needed
    setActiveTab('dashboard');
    setComposerTriggerKey(prev => prev + 1);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col antialiased font-sans selection:bg-orange-500/15 selection:text-orange-900" id="app-root">
      {/* Header Bar */}
      <header className="bg-white/80 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-30 shadow-xs shadow-slate-100/50" id="app-header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          
          {/* Logo & Info */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl overflow-hidden shadow-md shadow-orange-500/10 border border-slate-200/80 flex items-center justify-center bg-white group relative">
              <img
                src={astrodeckLogo}
                alt="AstroDeck Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-orange-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-1.5 font-display">
                AstroDeck
                <span className="text-[10px] bg-gradient-to-r from-orange-500/10 to-rose-500/10 text-orange-700 border border-orange-500/20 px-1.5 py-0.5 rounded-md font-bold uppercase tracking-wider">
                  Cosmic Deck
                </span>
              </h1>
              <p className="text-[10px] text-slate-500 font-semibold font-mono">우주선처럼 빠르고 안전한 연합우주 다중 계정 통합 관제 및 동시 배포 센터</p>
            </div>
          </div>

          {/* Active Accounts quick ticker */}
          {accounts.length > 0 && (
            <div className="hidden lg:flex items-center gap-2.5 bg-white px-3 py-1.5 rounded-xl border border-slate-200/80 max-w-sm truncate shadow-3xs" id="active-accounts-ticker">
              <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse shrink-0" />
              <span className="text-[10px] font-bold text-slate-400 shrink-0 uppercase tracking-wider font-mono">Nodes:</span>
              <div className="flex items-center -space-x-1.5 overflow-hidden">
                {accounts.map(acc => (
                  <img
                    key={acc.id}
                    src={acc.avatarUrl}
                    alt={acc.displayName}
                    referrerPolicy="no-referrer"
                    className={`w-5.5 h-5.5 rounded-md object-cover border-2 ${acc.active ? 'border-orange-500' : 'border-slate-200'} ring-1 ring-white`}
                    title={`${acc.displayName} (@${acc.username}) - ${acc.active ? '통합 게시 On' : '개별 게시'}`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Navigation Controls */}
          <nav className="flex items-center gap-1 bg-slate-100/80 p-1 rounded-xl border border-slate-200/60" id="app-main-nav">
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'dashboard'
                  ? 'bg-gradient-to-r from-orange-500 to-rose-500 text-white shadow-md shadow-orange-500/10 font-bold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              id="nav-dashboard-tab"
            >
              <Layout className="w-3.5 h-3.5" />
              대시보드 덱
            </button>
            <button
              onClick={() => setActiveTab('accounts')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'accounts'
                  ? 'bg-gradient-to-r from-orange-500 to-rose-500 text-white shadow-md shadow-orange-500/10 font-bold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              id="nav-accounts-tab"
            >
              <Settings className="w-3.5 h-3.5" />
              계정 관리
              {accounts.length > 0 && (
                <span className="ml-1 bg-white text-orange-600 border border-slate-200 shadow-3xs w-4.5 h-4.5 rounded-full flex items-center justify-center text-[9px] font-bold font-mono">
                  {accounts.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('help')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'help'
                  ? 'bg-gradient-to-r from-orange-500 to-rose-500 text-white shadow-md shadow-orange-500/10 font-bold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              id="nav-help-tab"
            >
              <BookOpen className="w-3.5 h-3.5" />
              사용 안내
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col min-h-0" id="app-main-content">
        {activeTab === 'dashboard' && (
          <div className="flex-1 flex flex-col gap-6 min-h-0">
            {/* Publisher Composer panel */}
            <Composer 
              accounts={accounts} 
              onPostSuccess={(posts) => {
                // If we edited a post, delete the original one now to complete the editing flow
                if (editPostData) {
                  const targetAcc = accounts.find(a => a.id === editPostData.accountId);
                  if (targetAcc) {
                    import('./lib/api').then(({ deletePost }) => {
                      deletePost(targetAcc, editPostData.originalId)
                        .then(() => {
                          setEditPostData(null);
                        })
                        .catch(err => console.error('Failed to clean up edited post:', err));
                    });
                  }
                }
              }}
            />

            {/* Deck / Columns Panel */}
            <div className="flex-1 min-h-0">
              <DeckDashboard
                columns={columns}
                accounts={accounts}
                onAddColumn={handleAddColumn}
                onRemoveColumn={handleRemoveColumn}
                onEditTriggered={handleEditTriggered}
              />
            </div>
          </div>
        )}

        {activeTab === 'accounts' && (
          <div className="max-w-3xl mx-auto w-full">
            <AccountManager
              accounts={accounts}
              onAddAccount={handleAddAccount}
              onRemoveAccount={handleRemoveAccount}
              onToggleAccountActive={handleToggleAccountActive}
            />
          </div>
        )}

        {activeTab === 'help' && (
          <div className="max-w-2xl mx-auto w-full bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm shadow-slate-100/50 space-y-6" id="help-page">
            <div className="flex items-center gap-2.5 pb-4 border-b border-slate-200">
              <div className="p-2 bg-gradient-to-br from-orange-500/10 to-rose-500/10 border border-orange-500/20 rounded-xl">
                <Sparkles className="w-5 h-5 text-orange-600 animate-pulse" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 tracking-tight font-display">PubDeck Edge 사용 설명서</h2>
                <p className="text-xs text-slate-500">초고속 Cloudflare Workers 네트워크를 통해 연합우주 소셜 계정을 안전하고 완벽하게 멀티 퍼블리싱하세요.</p>
              </div>
            </div>

            <div className="space-y-5 text-xs leading-relaxed text-slate-600">
              <div className="space-y-1.5 p-3.5 rounded-xl bg-slate-50/50 border border-slate-200/60">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5 font-display">
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                  1. 안전한 API 키 및 로그인 방식
                </h3>
                <p>
                  기존의 수동 로그인이나 제3자 웹 프록시 대신, 인스턴스의 <b>공식 액세스 토큰(Access Token)</b>만 사용하여 인증합니다. 입력된 토큰은 외부 중개 서버에 저장되지 않으며 오직 사용자의 브라우저 내 로컬 데이터에만 직접 기록됩니다. 해킹 및 로그인 유출 염려 없이 절대적으로 안전합니다.
                </p>
              </div>

              <div className="space-y-1.5 p-3.5 rounded-xl bg-slate-50/50 border border-slate-200/60">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5 font-display">
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                  2. 다중 동시 포스팅 & 게시 모드
                </h3>
                <p>
                  작성기 하단에 연결된 모든 활성 계정의 아이콘이 바둑판 배열로 표시됩니다. 각 버튼을 누르거나 활성 토글함으로써 이번 글을 어디로 송신할지 1초 만에 체크할 수 있습니다. 마스토돈과 미스키에 완벽히 동시 업로드되며 진행 단계와 결과를 실시간으로 보고합니다.
                </p>
              </div>

              <div className="space-y-1.5 p-3.5 rounded-xl bg-slate-50/50 border border-slate-200/60">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5 font-display">
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                  3. 실시간 알림 피드 및 멀티 컬럼 구성
                </h3>
                <p>
                  가로 스크롤형 멀티 덱 레이아웃을 통해 원하는 만큼 홈 피드, 로컬 피드, 알림 피드 컬럼을 병렬로 무제한 확장할 수 있습니다. 각 컬럼은 90초마다 자동으로 동기화되며 실시간 피드를 즉시 갱신합니다. 원치 않는 창은 '닫기'를 눌러 자유롭게 편집하세요.
                </p>
              </div>

              <div className="space-y-1.5 p-3.5 rounded-xl bg-slate-50/50 border border-slate-200/60">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5 font-display">
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                  4. 마스토돈에서 미스키 리액션 확인하기
                </h3>
                <p>
                  미스키의 하이라이트 기능인 이모티콘 리액션을 마스토돈 환경에서도 경험할 수 있도록 통합 설계했습니다. 마스토돈 글 하단에서도 리액션 버튼(+)을 누르면 8가지 감정 이모티콘을 달 수 있으며, 다른 사용자들의 반응이 누적되어 한눈에 표기됩니다.
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-400 font-medium font-mono">
              <span>버전: 2.0.0 (Cloudflare Workers 2026 Trend Edition)</span>
              <span>개발: 연합우주 Edge 어시스턴트</span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
