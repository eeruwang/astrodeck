/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { Account, Post } from '../types';
import { publishPost, isMastodonFamily, isMisskeyFamily } from '../lib/api';
import { Send, CheckCircle2, AlertCircle, RefreshCw, FileText, ChevronDown, CheckSquare, Square } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ComposerProps {
  accounts: Account[];
  onPostSuccess?: (posts: Post[]) => void;
}

interface PublishResult {
  accountId: string;
  accountName: string;
  status: 'pending' | 'success' | 'failed';
  error?: string;
  post?: Post;
}

export default function Composer({ accounts, onPostSuccess }: ComposerProps) {
  const [text, setText] = useState('');
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [isPosting, setIsPosting] = useState(false);
  const [results, setResults] = useState<PublishResult[]>([]);
  const [showResults, setShowResults] = useState(false);

  // Set default selected accounts based on accounts' 'active' state
  useEffect(() => {
    const activeIds = accounts.filter(acc => acc.active).map(acc => acc.id);
    setSelectedAccountIds(activeIds);
  }, [accounts]);

  const handleToggleAccount = (id: string) => {
    setSelectedAccountIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedAccountIds.length === accounts.length) {
      setSelectedAccountIds([]);
    } else {
      setSelectedAccountIds(accounts.map(acc => acc.id));
    }
  };

  const handlePost = async () => {
    if (!text.trim() || selectedAccountIds.length === 0) return;

    setIsPosting(true);
    setShowResults(true);
    
    // Initialize results state
    const initialResults: PublishResult[] = selectedAccountIds.map(id => {
      const acc = accounts.find(a => a.id === id);
      return {
        accountId: id,
        accountName: acc ? `${acc.displayName} (@${acc.username})` : '알 수 없는 계정',
        status: 'pending',
      };
    });
    setResults(initialResults);

    const publishPromises = selectedAccountIds.map(async (id) => {
      const acc = accounts.find(a => a.id === id);
      if (!acc) return;

      try {
        const post = await publishPost(acc, text);
        setResults(prev =>
          prev.map(r => r.accountId === id ? { ...r, status: 'success', post } : r)
        );
        return post;
      } catch (err: any) {
        console.error(err);
        setResults(prev =>
          prev.map(r => r.accountId === id ? { ...r, status: 'failed', error: err.message || '업로드 실패' } : r)
        );
      }
    });

    const finishedPosts = await Promise.all(publishPromises);
    const validPosts = finishedPosts.filter((p): p is Post => !!p);
    
    if (validPosts.length > 0 && onPostSuccess) {
      onPostSuccess(validPosts);
    }

    setIsPosting(false);

    // If everything is successful, clear text after a short delay
    const allSuccess = finishedPosts.every(p => !!p);
    if (allSuccess) {
      setTimeout(() => {
        setText('');
        setShowResults(false);
        setResults([]);
      }, 3000);
    }
  };

  // Character limit calculations
  const textLength = text.length;
  const hasMastodonSelected = selectedAccountIds.some(id => {
    const acc = accounts.find(a => a.id === id);
    return acc && isMastodonFamily(acc.type);
  });
  const hasMisskeySelected = selectedAccountIds.some(id => {
    const acc = accounts.find(a => a.id === id);
    return acc && isMisskeyFamily(acc.type);
  });
  
  // Dynamic warning based on types selected
  const overLimit = hasMastodonSelected && textLength > 500;

  if (accounts.length === 0) {
    return (
      <div className="bg-orange-50 border border-orange-200 rounded-2xl p-5 text-center text-xs text-orange-600 font-mono">
        <AlertCircle className="w-5 h-5 text-orange-500 mx-auto mb-2" />
        글을 게시하려면 먼저 하나 이상의 계정을 <b>계정 관리</b> 탭에서 등록해 주세요.
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm shadow-slate-100/50" id="composer-card">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider font-mono">게시 계정 선택</span>
          <button
            type="button"
            onClick={handleSelectAll}
            className="text-[11px] text-orange-600 hover:text-orange-700 font-semibold cursor-pointer font-mono"
            id="composer-select-all-btn"
          >
            {selectedAccountIds.length === accounts.length ? '[전체 해제]' : '[전체 선택]'}
          </button>
        </div>
        
        <div className="flex items-center gap-1.5 font-mono">
          {hasMastodonSelected && (
            <span className="text-[10px] bg-blue-50 text-blue-600 border border-blue-100 px-2 py-0.5 rounded-md font-bold">Mastodon: 500자</span>
          )}
          {hasMisskeySelected && (
            <span className="text-[10px] bg-purple-50 text-purple-600 border border-purple-100 px-2 py-0.5 rounded-md font-bold">Misskey: 3000자</span>
          )}
        </div>
      </div>

      {/* Account Checklist */}
      <div className="flex flex-wrap gap-2 mb-4">
        {accounts.map(acc => {
          const isSelected = selectedAccountIds.includes(acc.id);
          return (
            <button
              key={acc.id}
              onClick={() => handleToggleAccount(acc.id)}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                isSelected
                  ? 'bg-orange-500/10 border-orange-500/30 text-orange-700 font-bold ring-2 ring-orange-500/5'
                  : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-800'
              }`}
              id={`composer-account-select-${acc.id}`}
            >
              <img
                src={acc.avatarUrl}
                alt={acc.displayName}
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-md object-cover border border-slate-200"
              />
              <span className="truncate max-w-[100px]">{acc.displayName}</span>
              <span className={`text-[9px] px-1 rounded-sm uppercase font-extrabold ${
                acc.type === 'mastodon' 
                  ? 'bg-blue-100 text-blue-700' 
                  : acc.type === 'misskey'
                  ? 'bg-purple-100 text-purple-700'
                  : acc.type === 'firefish'
                  ? 'bg-pink-100 text-pink-700'
                  : acc.type === 'pixelfed'
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-purple-100 text-purple-700'
              }`}>
                {acc.type === 'mastodon' ? 'M' : acc.type === 'misskey' ? 'K' : acc.type === 'firefish' ? 'F' : acc.type === 'pixelfed' ? 'PX' : 'PL'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Text Area */}
      <div className="relative">
        <textarea
          placeholder="지금 어떤 일이 일어나고 있나요? 여러 계정에 한 번에 이야기를 공유해보세요."
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={isPosting}
          className="w-full h-32 px-4 py-3 bg-slate-50 border border-slate-200/80 rounded-2xl focus:bg-white focus:ring-2 focus:ring-orange-500/10 focus:border-orange-500 transition-all text-sm outline-hidden resize-none leading-relaxed text-slate-900 placeholder-slate-400"
          id="composer-textarea"
        />
        
        <div className="absolute bottom-3 right-3 flex items-center gap-3">
          <span className={`text-[11px] font-mono font-medium ${overLimit ? 'text-red-500 font-bold' : 'text-slate-400'}`}>
            {textLength} / {hasMastodonSelected ? 500 : 3000}자
          </span>
        </div>
      </div>

      {/* Upload and Publish Controls */}
      <div className="flex items-center justify-between mt-4">
        <span className="text-xs text-slate-500 font-semibold font-mono">
          {selectedAccountIds.length}개 노드 동시 배포 대기 중
        </span>

        <button
          onClick={handlePost}
          disabled={isPosting || !text.trim() || selectedAccountIds.length === 0 || overLimit}
          className="px-5 py-2.5 bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 disabled:from-slate-100 disabled:to-slate-100 disabled:text-slate-400 disabled:border-slate-200 border border-transparent text-white font-extrabold rounded-xl text-xs inline-flex items-center gap-2 shadow-lg shadow-orange-500/10 transition-all cursor-pointer disabled:cursor-not-allowed"
          id="composer-publish-btn"
        >
          {isPosting ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              에지 배포 중...
            </>
          ) : (
            <>
              <Send className="w-4 h-4" />
              배포 게시하기
            </>
          )}
        </button>
      </div>

      {/* Publish Progress & Results Overlay */}
      <AnimatePresence>
        {showResults && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="mt-4 p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2.5"
            id="composer-results-overlay"
          >
            <div className="flex items-center justify-between font-bold text-slate-500 font-mono">
              <span>동시 전송 진행 현황</span>
              <button
                onClick={() => setShowResults(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                [닫기]
              </button>
            </div>
            
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {results.map((res) => (
                <div key={res.accountId} className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200/80 shadow-3xs">
                  <span className="font-semibold text-slate-700 truncate max-w-[200px]">{res.accountName}</span>
                  <div className="flex items-center gap-1.5 font-mono text-[11px]">
                    {res.status === 'pending' && (
                      <span className="text-orange-500 font-bold flex items-center gap-1">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        전송 중
                      </span>
                    )}
                    {res.status === 'success' && (
                      <span className="text-emerald-600 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        완료
                      </span>
                    )}
                    {res.status === 'failed' && (
                      <span className="text-red-600 font-bold flex items-center gap-1" title={res.error}>
                        <AlertCircle className="w-3.5 h-3.5" />
                        실패
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
