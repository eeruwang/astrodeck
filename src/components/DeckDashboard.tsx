/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Column, Account, Post } from '../types';
import ColumnView from './ColumnView';
import { Plus, LayoutGrid, Layers, Settings, ChevronRight, MessageSquare, Bell, Compass } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface DeckDashboardProps {
  columns: Column[];
  accounts: Account[];
  onAddColumn: (column: Column) => void;
  onRemoveColumn: (id: string) => void;
  onPostDeleted?: (id: string) => void;
  onPostUpdated?: (updatedPost: Post) => void;
  onEditTriggered?: (post: Post) => void;
}

export default function DeckDashboard({
  columns,
  accounts,
  onAddColumn,
  onRemoveColumn,
  onPostDeleted,
  onPostUpdated,
  onEditTriggered,
}: DeckDashboardProps) {
  const [showCreator, setShowCreator] = useState(false);
  const [colType, setColType] = useState<
    | 'unified_home'
    | 'unified_notifications'
    | 'unified_direct'
    | 'home'
    | 'local'
    | 'direct'
    | 'notifications'
  >('unified_home');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [colWidth, setColWidth] = useState<'normal' | 'wide' | 'narrow'>('normal');

  // Set default selected account if available
  if (accounts.length > 0 && !selectedAccountId) {
    setSelectedAccountId(accounts[0].id);
  }

  const handleCreateColumn = (e: React.FormEvent) => {
    e.preventDefault();

    let title = '새 컬럼';
    let targetAccountId = 'all';

    if (colType === 'unified_home') title = '통합 홈 피드';
    else if (colType === 'unified_notifications') title = '통합 실시간 알림';
    else if (colType === 'unified_direct') title = '통합 다이렉트 메시지 (DM)';
    else {
      targetAccountId = selectedAccountId;
      const acc = accounts.find(a => a.id === selectedAccountId);
      const host = acc ? new URL(acc.instanceUrl).hostname : '알 수 없음';
      const name = acc ? acc.displayName : '계정';
      
      if (colType === 'home') title = `${name} | 홈 피드`;
      else if (colType === 'local') title = `${name} | 로컬 피드`;
      else if (colType === 'direct') title = `${name} | DM`;
      else if (colType === 'notifications') title = `${name} | 알림`;
    }

    const newCol: Column = {
      id: `col-${Date.now()}`,
      title,
      type: colType,
      accountId: targetAccountId,
      width: colWidth,
    };

    onAddColumn(newCol);
    setShowCreator(false);
  };

  const isUnified = colType === 'unified_home' || colType === 'unified_notifications' || colType === 'unified_direct';

  return (
    <div className="h-full flex flex-col" id="deck-dashboard-container">
      {/* Deck Toolbar */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <LayoutGrid className="w-4 h-4 text-orange-500" />
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider font-mono">
            멀티 컬럼 덱 ({columns.length})
          </span>
        </div>

        <button
          onClick={() => setShowCreator(!showCreator)}
          disabled={accounts.length === 0}
          className="px-4 py-1.5 bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 disabled:from-slate-100 disabled:to-slate-100 disabled:text-slate-400 text-white rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-md shadow-orange-500/10"
          id="toggle-column-creator-btn"
        >
          <Plus className="w-3.5 h-3.5" />
          컬럼 추가
        </button>
      </div>

      {/* Dynamic Column Creator Modal / Form */}
      <AnimatePresence>
        {showCreator && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden mb-5"
          >
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm shadow-slate-100/50">
              <h3 className="font-bold text-slate-900 text-sm mb-4 font-display">새로운 컬럼을 덱에 추가</h3>
              
              <form onSubmit={handleCreateColumn} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                {/* Column Type Select */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 font-mono">컬럼 타입</label>
                  <select
                    value={colType}
                    onChange={(e) => setColType(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500/10 focus:border-orange-500 transition-all text-xs outline-hidden text-slate-800 font-mono"
                    id="creator-col-type"
                  >
                    <option value="unified_home">통합 홈 피드 (모든 활성 계정)</option>
                    <option value="unified_notifications">통합 실시간 알림 (모든 활성 계정)</option>
                    <option value="unified_direct">통합 다이렉트 메시지 / DM (모든 활성 계정)</option>
                    <option value="home">개별 홈 피드</option>
                    <option value="local">개별 로컬 타임라인</option>
                    <option value="direct">개별 DM (다이렉트 메시지)</option>
                    <option value="notifications">개별 알림 피드</option>
                  </select>
                </div>

                {/* Account Select (Visible only for non-unified) */}
                {!isUnified && (
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 font-mono">대상 계정 선택</label>
                    <select
                      value={selectedAccountId}
                      onChange={(e) => setSelectedAccountId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-500/10 focus:border-orange-500 transition-all text-xs outline-hidden text-slate-800"
                      id="creator-account-select"
                    >
                      {accounts.map(acc => (
                        <option key={acc.id} value={acc.id}>
                          {acc.displayName} (@{acc.username})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Width selection */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 font-mono">너비 조절</label>
                  <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 border border-slate-200/80 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setColWidth('narrow')}
                      className={`py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer ${
                        colWidth === 'narrow' ? 'bg-orange-500 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      좁게
                    </button>
                    <button
                      type="button"
                      onClick={() => setColWidth('normal')}
                      className={`py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer ${
                        colWidth === 'normal' ? 'bg-orange-500 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      보통
                    </button>
                    <button
                      type="button"
                      onClick={() => setColWidth('wide')}
                      className={`py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer ${
                        colWidth === 'wide' ? 'bg-orange-500 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      넓게
                    </button>
                  </div>
                </div>

                {/* Submit Controls */}
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2 bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/10 transition-colors cursor-pointer"
                    id="submit-create-column"
                  >
                    컬럼 만들기
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreator(false)}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer border border-slate-200"
                  >
                    취소
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main columns list container */}
      {accounts.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center py-20 text-center bg-white rounded-3xl border border-dashed border-slate-200 shadow-3xs">
          <Layers className="w-12 h-12 text-slate-300 mb-3" />
          <p className="text-sm font-bold text-slate-800 font-display">대시보드를 활성화하려면 로그인하세요.</p>
          <p className="text-xs text-slate-500 mt-1">계정 관리 탭에서 계정을 등록하면 자동으로 타임라인 컬럼들이 개설됩니다.</p>
        </div>
      ) : columns.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center py-20 text-center bg-white rounded-3xl border border-dashed border-slate-200 shadow-3xs">
          <LayoutGrid className="w-12 h-12 text-slate-300 mb-3" />
          <p className="text-sm font-bold text-slate-800 font-display">열려있는 컬럼이 없습니다.</p>
          <p className="text-xs text-slate-500 mt-1">상단의 '+ 컬럼 추가' 버튼을 눌러 나만의 액티비티펍 덱을 꾸며 보세요!</p>
        </div>
      ) : (
        <div className="flex-1 overflow-x-auto min-h-0" id="columns-horizontal-scroll-container">
          <div className="flex flex-row items-stretch gap-4 h-[calc(100vh-320px)] min-h-[500px]">
            {columns.map((col) => (
              <ColumnView
                key={col.id}
                column={col}
                accounts={accounts}
                onRemoveColumn={onRemoveColumn}
                onPostDeleted={onPostDeleted}
                onPostUpdated={onPostUpdated}
                onEditTriggered={onEditTriggered}
              />
            ))}
            
            {/* Quick configuration hint card inside deck */}
            <div className="w-64 border border-dashed border-slate-200 rounded-2xl p-5 flex flex-col items-center justify-center text-center shrink-0 bg-white shadow-3xs">
              <Plus className="w-6 h-6 text-slate-300 mb-2" />
              <p className="text-xs font-bold text-slate-500 font-display">컬럼 더 추가하기</p>
              <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">
                로컬 피드나 타사 알림창을 자유롭게 연결하여 한 화면에서 종합 관리하세요.
              </p>
              <button
                onClick={() => setShowCreator(true)}
                className="mt-4 text-[10px] bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer shadow-3xs"
              >
                추가 팝업 열기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
