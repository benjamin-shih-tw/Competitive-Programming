import React, { useState } from 'react';
import { X, Palette, Type, Terminal, User, FileCode2, RotateCcw, MessageSquare } from 'lucide-react';
import { FONT_OPTIONS, THEME_GROUPS, THEMES, getFontCss } from '../themes';

export const SYSTEM_DEFAULT_TEMPLATE = `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    long long a, b;
    if (cin >> a >> b) {
        cout << a + b << "\\n";
    }
    return 0;
}
`;

export default function SettingsModal({
  isOpen,
  onClose,
  accountId,
  onOpenAccountModal,
  settings,
  onUpdateSettings,
  compilerFlags,
  onUpdateCompilerFlags,
  isLocked
}) {
  const [activeTab, setActiveTab] = useState('appearance');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        className="lumen-surface flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[14px] shadow-2xl"
        style={{ color: 'var(--text-bright)' }}
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div>
            <span className="font-label block text-[10px]" style={{ color: 'var(--text-muted)' }}>
              SYSTEM PREFERENCES
            </span>
            <h2 className="font-display text-base font-bold">IDE 與個人化設定</h2>
          </div>
          <button
            onClick={onClose}
            className="lumen-btn-ghost rounded-lg p-1.5"
            aria-label="關閉設定"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div
          className="flex shrink-0 border-b px-5 py-2.5"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div
            className="inline-flex rounded-lg border p-0.5 text-xs font-medium"
            style={{
              borderColor: 'var(--border-color)',
              backgroundColor: 'rgba(0, 0, 0, 0.22)'
            }}
          >
            {[
              { id: 'appearance', label: '外觀與字體' },
              { id: 'editor', label: '編輯與教學設定' },
              { id: 'template', label: '預設 C++ 模板' }
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-[6px] px-3.5 py-1.5 transition ${
                    active ? 'lumen-horizon' : 'opacity-65 hover:opacity-100'
                  }`}
                  style={{
                    backgroundColor: active ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
                    color: active ? 'var(--text-bright)' : 'var(--text-primary)'
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 text-sm">
          {activeTab === 'appearance' && (
            <>
              <div>
                <label className="mb-2.5 flex items-center gap-2 text-xs font-medium">
                  <Palette className="h-4 w-4 opacity-70" />
                  編輯器主題（共 {THEMES.length} 款）
                </label>
                <div className="space-y-4">
                  {THEME_GROUPS.map((group) => (
                    <div key={group}>
                      <div
                        className="font-label mb-1.5 text-[10px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {group}
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {THEMES.filter((t) => t.group === group).map((t) => {
                          const selected = settings.theme === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => onUpdateSettings({ theme: t.id })}
                              className={`flex items-center gap-2 rounded-[8px] border px-2.5 py-2 text-left text-xs transition ${
                                selected ? 'lumen-btn-primary' : 'lumen-btn-ghost'
                              }`}
                            >
                              <span
                                className="inline-block h-3 w-3 shrink-0 rounded-full border border-white/25"
                                style={{ backgroundColor: t.editorSpec.bg }}
                              />
                              <span className="truncate">{t.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 flex items-center gap-2 text-xs font-medium">
                    <Type className="h-4 w-4 opacity-70" />
                    字型（共 {FONT_OPTIONS.length} 款）
                  </label>
                  <select
                    value={settings.fontFamily}
                    onChange={(e) => onUpdateSettings({ fontFamily: e.target.value })}
                    className="w-full rounded-[8px] border px-3 py-2 text-xs outline-none"
                    style={{
                      backgroundColor: 'rgba(0, 0, 0, 0.28)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-bright)'
                    }}
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                  <div
                    className="mt-2 rounded-[8px] border px-3 py-2 text-xs"
                    style={{
                      fontFamily: getFontCss(settings.fontFamily),
                      backgroundColor: 'rgba(0, 0, 0, 0.22)',
                      borderColor: 'var(--border-color)'
                    }}
                  >
                    {'int main() { return 0; } // 0O 1lI != =>'}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 flex items-center justify-between text-xs font-medium">
                    <span>字體大小 (Font Size)</span>
                    <span className="font-mono text-xs opacity-80">{settings.fontSize}px</span>
                  </label>
                  <input
                    type="range"
                    min={12}
                    max={26}
                    step={1}
                    value={settings.fontSize}
                    onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
                    className="mt-2 w-full accent-slate-200"
                  />
                </div>
              </div>
            </>
          )}

          {activeTab === 'editor' && (
            <>
              <div>
                <label className="mb-1.5 flex items-center gap-2 text-xs font-medium">
                  <User className="h-4 w-4 opacity-70" />
                  顯示名稱（協作游標與留言名稱）
                </label>
                <input
                  type="text"
                  value={settings.userName}
                  onChange={(e) => onUpdateSettings({ userName: e.target.value })}
                  placeholder="輸入你的名稱..."
                  className="w-full rounded-[8px] border px-3 py-2 text-xs outline-none"
                  style={{
                    backgroundColor: 'rgba(0, 0, 0, 0.28)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-bright)'
                  }}
                />
              </div>

              <div className="lumen-card flex items-center justify-between rounded-[10px] p-3.5">
                <div className="flex items-center gap-2.5">
                  <MessageSquare className="h-4 w-4 opacity-75" />
                  <div>
                    <div className="text-xs font-medium">顯示程式碼註解留言</div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      關閉後會隱藏編輯器內的標記底線
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ showAnnotations: !settings.showAnnotations })}
                  className={settings.showAnnotations ? 'lumen-btn-primary rounded-[7px] px-3 py-1 text-xs' : 'lumen-btn-ghost rounded-[7px] px-3 py-1 text-xs'}
                >
                  {settings.showAnnotations ? '顯示中' : '已隱藏'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium">縮排空格 (Tab Size)</label>
                  <div className="flex gap-2">
                    {[2, 4].map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => onUpdateSettings({ tabSize: size })}
                        className={`flex-1 rounded-[8px] py-1.5 font-mono text-xs ${
                          settings.tabSize === size ? 'lumen-btn-primary' : 'lumen-btn-ghost'
                        }`}
                      >
                        {size} 格
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium">編輯模式 (Keymap)</label>
                  <div className="flex gap-2">
                    {[
                      { id: false, label: 'Normal' },
                      { id: true, label: 'Vim' }
                    ].map((m) => (
                      <button
                        key={String(m.id)}
                        type="button"
                        onClick={() => onUpdateSettings({ vimMode: m.id })}
                        className={`flex-1 rounded-[8px] py-1.5 text-xs ${
                          settings.vimMode === m.id ? 'lumen-btn-primary' : 'lumen-btn-ghost'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-2 text-xs font-medium">
                  <Terminal className="h-4 w-4 opacity-70" />
                  C++ 編譯參數（房間同步）
                </label>
                <input
                  type="text"
                  value={compilerFlags}
                  disabled={isLocked}
                  onChange={(e) => onUpdateCompilerFlags(e.target.value)}
                  placeholder="-std=c++20 -O2 -Wall -Wextra"
                  className="w-full rounded-[8px] border px-3 py-2 font-mono text-xs outline-none disabled:opacity-50"
                  style={{
                    backgroundColor: 'rgba(0, 0, 0, 0.28)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-bright)'
                  }}
                />
              </div>
            </>
          )}

          {activeTab === 'template' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-medium">
                  <FileCode2 className="h-4 w-4 opacity-70" />
                  帳號 <span className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[11px]">@{accountId}</span> 的預設 C++ 模板
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAccountModal?.();
                    }}
                    className="lumen-btn-ghost rounded-[7px] px-2.5 py-1 text-xs"
                  >
                    切換帳號
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ customTemplate: SYSTEM_DEFAULT_TEMPLATE })}
                    className="lumen-btn-ghost flex items-center gap-1 rounded-[7px] px-2.5 py-1 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    重設預設
                  </button>
                </div>
              </div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                每個帳號擁有獨立的預設模板並自動儲存。開新房間、新增檔案或套用模板時會使用此模板。
              </p>
              <textarea
                rows={13}
                value={settings.customTemplate}
                onChange={(e) => onUpdateSettings({ customTemplate: e.target.value })}
                className="w-full rounded-[10px] border p-3 text-xs outline-none"
                style={{
                  fontFamily: getFontCss(settings.fontFamily),
                  backgroundColor: 'rgba(0, 0, 0, 0.28)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-bright)'
                }}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex shrink-0 justify-end border-t px-5 py-3"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <button
            onClick={onClose}
            className="lumen-btn-primary rounded-[8px] px-4 py-1.5 text-xs font-medium"
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
}
