import React, { useState } from 'react';
import {
  Play,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Eye,
  EyeOff,
  Check,
  Loader2,
  Lock,
  Unlock,
  X
} from 'lucide-react';
import CollabEditor from './CollabEditor';
import { getFontCss } from '../themes';

const VERDICT_BADGE = {
  AC: { label: 'AC', bg: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30', Icon: CheckCircle2 },
  WA: { label: 'WA', bg: 'bg-rose-500/15 text-rose-300 border-rose-500/30', Icon: XCircle },
  TLE: { label: 'TLE', bg: 'bg-amber-500/15 text-amber-300 border-amber-500/30', Icon: Clock },
  RE: { label: 'RE', bg: 'bg-orange-500/15 text-orange-300 border-orange-500/30', Icon: AlertTriangle }
};

export default function RightPanel({
  activeTab,
  setActiveTab,
  testCases,
  onAddTestCase,
  onUpdateTestCase,
  onDeleteTestCase,
  onRunAllTests,
  testResults,
  isRunningTests,
  compileResult,
  customInput,
  setCustomInput,
  onRunCustom,
  customResult,
  isRunningCustom,
  notesList,
  activeNoteId,
  activeNoteYText,
  onSelectNote,
  onAddNote,
  onDeleteNote,
  onToggleNoteLock,
  awareness,
  settings,
  onToggleShowAnnotations,
  annotations,
  activeAnnotationId,
  onJumpToAnnotation,
  onToggleResolveAnnotation,
  onDeleteAnnotation,
  questions,
  activeQuestionId,
  onJumpToQuestion,
  onToggleResolveQuestion,
  onDeleteQuestion,
  onReplyQuestion,
  accountId,
  userRole,
  readOnly
}) {
  const [outputTab, setOutputTab] = useState('stdout');
  const [expandedCase, setExpandedCase] = useState(null);
  const [replyDrafts, setReplyDrafts] = useState({});

  const fontCss = getFontCss(settings.fontFamily);
  const passedCount = testResults ? testResults.filter((r) => r.verdict === 'AC').length : 0;
  const totalCount = testResults ? testResults.length : testCases.length;
  const passPct = totalCount > 0 && testResults ? Math.round((passedCount / totalCount) * 100) : 0;
  const unresolvedAnnCount = annotations.filter((a) => !a.resolved).length;
  const unresolvedQCount = questions.filter((q) => !q.resolved).length;

  return (
    <div className="lumen-surface flex h-full flex-col overflow-hidden rounded-[14px]">
      {/* Lumen Header + Segmented Pill Tabs */}
      <div
        className="flex shrink-0 items-center justify-between gap-2 border-b px-3.5 py-2.5"
        style={{ borderColor: 'var(--border-color)' }}
      >
        <div
          className="inline-flex rounded-lg border p-0.5"
          style={{
            borderColor: 'var(--border-color)',
            backgroundColor: 'rgba(0, 0, 0, 0.22)'
          }}
        >
          {[
            { id: 'tests', label: '測資' },
            { id: 'custom', label: '輸出' },
            {
              id: 'annotations',
              label: `註解 ${unresolvedAnnCount > 0 ? unresolvedAnnCount : ''}`.trim()
            },
            {
              id: 'questions',
              label: `${userRole === 'teacher' ? '學生提問' : '提問'} ${unresolvedQCount > 0 ? unresolvedQCount : ''}`.trim()
            },
            { id: 'notes', label: '筆記' }
          ].map(({ id, label }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`rounded-[6px] px-3 py-1 text-xs font-medium transition ${
                  active ? 'lumen-horizon shadow-sm' : 'opacity-65 hover:opacity-100'
                }`}
                style={{
                  backgroundColor: active ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
                  color: active ? 'var(--text-bright)' : 'var(--text-primary)'
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        <span className="font-label hidden text-[10px] sm:inline" style={{ color: 'var(--text-muted)' }}>
          {activeTab === 'tests'
            ? 'SPECIMENS'
            : activeTab === 'custom'
              ? 'STDOUT'
              : activeTab === 'annotations'
                ? 'SIGNALS'
                : activeTab === 'questions'
                  ? 'QUESTIONS'
                  : 'NOTES'}
        </span>
      </div>

      {/* Tab 1: Test Cases */}
      {activeTab === 'tests' && (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Progress & Actions Bar (inspired by Horizon Panel) */}
          <div
            className="shrink-0 space-y-2.5 border-b px-4 py-3"
            style={{ borderColor: 'var(--border-color)' }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-label text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  PASS RATE
                </span>
                <span className="font-mono text-xs font-semibold" style={{ color: 'var(--text-bright)' }}>
                  {testResults && compileResult?.ok ? `${passedCount} / ${totalCount}` : `${testCases.length} CASES`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={onAddTestCase}
                  disabled={readOnly}
                  className="lumen-btn-ghost flex items-center gap-1 rounded-[7px] px-2.5 py-1 text-xs disabled:opacity-35"
                >
                  <Plus className="h-3.5 w-3.5" />
                  新增
                </button>
                <button
                  onClick={onRunAllTests}
                  disabled={isRunningTests || testCases.length === 0}
                  className="lumen-btn-primary flex items-center gap-1.5 rounded-[7px] px-3 py-1 text-xs font-medium disabled:opacity-45"
                >
                  {isRunningTests ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                  執行測試
                </button>
              </div>
            </div>

            {/* Minimalist Lumen Progress Bar */}
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${testResults && compileResult?.ok ? passPct : 0}%`,
                  background:
                    passPct === 100
                      ? 'linear-gradient(90deg, #94a3b8, #f8fafc)'
                      : 'linear-gradient(90deg, #f43f5e, #fb7185)'
                }}
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3.5">
            {compileResult && !compileResult.ok && (
              <div className="rounded-[10px] border border-rose-500/30 bg-rose-500/10 p-3">
                <div className="font-label mb-1.5 text-[10px] font-semibold text-rose-300">
                  COMPILE ERROR · {compileResult.timeMs}ms
                </div>
                <pre
                  className="max-h-48 overflow-auto whitespace-pre-wrap text-xs text-rose-200/90"
                  style={{ fontFamily: fontCss }}
                >
                  {compileResult.stderr}
                </pre>
              </div>
            )}

            {testCases.map((tc, index) => {
              const res = testResults?.find((r) => r.id === tc.id);
              const badge = res ? VERDICT_BADGE[res.verdict] : null;
              const isExpanded = expandedCase === tc.id || (res && res.verdict !== 'AC');
              const isTeacherOwned = tc.createdByRole === 'teacher';
              const tcLocked = readOnly || (userRole === 'student' && isTeacherOwned);

              return (
                <div key={tc.id} className="lumen-card overflow-hidden rounded-[12px]">
                  <div
                    className="flex items-center justify-between border-b px-3.5 py-2"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={tc.name}
                        disabled={tcLocked}
                        onChange={(e) => onUpdateTestCase(index, { ...tc, name: e.target.value })}
                        className="w-24 bg-transparent text-xs font-medium outline-none disabled:opacity-80"
                        style={{ color: 'var(--text-bright)' }}
                      />
                      {isTeacherOwned && (
                        <span
                          className="font-label rounded border px-1.5 py-0.5 text-[9px]"
                          style={{ borderColor: 'var(--border-color)', color: 'var(--text-muted)' }}
                        >
                          TEACHER
                        </span>
                      )}
                      {badge && (
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${badge.bg}`}
                        >
                          <badge.Icon className="h-3 w-3" />
                          {badge.label} · {res.timeMs}ms
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {res && (
                        <button
                          onClick={() => setExpandedCase(isExpanded ? null : tc.id)}
                          className="text-[11px] opacity-65 transition hover:opacity-100"
                        >
                          {isExpanded ? '收合' : '輸出'}
                        </button>
                      )}
                      {!tcLocked && (
                        <button
                          onClick={() => onDeleteTestCase(index)}
                          className="rounded p-1 opacity-55 transition hover:bg-rose-500/15 hover:text-rose-300 hover:opacity-100"
                          title="刪除測資"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 p-3">
                    <div>
                      <div className="font-label mb-1 text-[9px]" style={{ color: 'var(--text-muted)' }}>
                        INPUT
                      </div>
                      <textarea
                        rows={2}
                        value={tc.input}
                        disabled={tcLocked}
                        onChange={(e) => onUpdateTestCase(index, { ...tc, input: e.target.value })}
                        className="w-full resize-y rounded-[7px] border px-2.5 py-1.5 text-xs outline-none disabled:opacity-60"
                        style={{
                          fontFamily: fontCss,
                          backgroundColor: 'rgba(0, 0, 0, 0.25)',
                          borderColor: 'var(--border-color)',
                          color: 'var(--text-bright)'
                        }}
                      />
                    </div>
                    <div>
                      <div className="font-label mb-1 text-[9px]" style={{ color: 'var(--text-muted)' }}>
                        EXPECTED
                      </div>
                      <textarea
                        rows={2}
                        value={tc.expectedOutput}
                        disabled={tcLocked}
                        onChange={(e) =>
                          onUpdateTestCase(index, { ...tc, expectedOutput: e.target.value })
                        }
                        className="w-full resize-y rounded-[7px] border px-2.5 py-1.5 text-xs outline-none disabled:opacity-60"
                        style={{
                          fontFamily: fontCss,
                          backgroundColor: 'rgba(0, 0, 0, 0.25)',
                          borderColor: 'var(--border-color)',
                          color: 'var(--text-bright)'
                        }}
                      />
                    </div>
                  </div>

                  {res && isExpanded && (
                    <div
                      className="border-t px-3 py-2"
                      style={{ borderColor: 'var(--border-color)' }}
                    >
                      <div className="font-label mb-1 text-[9px]" style={{ color: 'var(--text-muted)' }}>
                        ACTUAL OUTPUT
                      </div>
                      <pre
                        className="max-h-28 overflow-auto rounded-[7px] border px-2.5 py-1.5 text-xs whitespace-pre-wrap"
                        style={{
                          fontFamily: fontCss,
                          backgroundColor: 'rgba(0, 0, 0, 0.3)',
                          borderColor: 'var(--border-color)',
                          color: res.verdict === 'AC' ? '#86efac' : '#fda4af'
                        }}
                      >
                        {res.stdout || (res.stderr ? `[stderr]\n${res.stderr}` : '(無輸出)')}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 2: Custom Input */}
      {activeTab === 'custom' && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-col border-b p-3.5" style={{ borderColor: 'var(--border-color)' }}>
            <div className="mb-2 flex items-center justify-between">
              <span className="font-label text-[10px]" style={{ color: 'var(--text-muted)' }}>
                STANDARD INPUT
              </span>
              <button
                onClick={onRunCustom}
                disabled={isRunningCustom}
                className="lumen-btn-primary flex items-center gap-1.5 rounded-[7px] px-3 py-1 text-xs font-medium disabled:opacity-45"
              >
                {isRunningCustom ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3 w-3" />
                )}
                執行程式
              </button>
            </div>
            <textarea
              rows={5}
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="在此輸入測試資料..."
              className="w-full resize-y rounded-[9px] border p-2.5 text-xs outline-none"
              style={{
                fontFamily: fontCss,
                backgroundColor: 'rgba(0, 0, 0, 0.25)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-bright)'
              }}
            />
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <div
              className="flex items-center justify-between border-b px-3.5 py-2"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <div className="flex gap-3 text-xs">
                {[
                  { id: 'stdout', label: 'stdout' },
                  { id: 'stderr', label: 'stderr' },
                  { id: 'compile', label: '編譯訊息' }
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setOutputTab(t.id)}
                    className={`pb-0.5 font-mono text-xs transition ${
                      outputTab === t.id ? 'lumen-horizon font-semibold' : 'opacity-55 hover:opacity-100'
                    }`}
                    style={{ color: outputTab === t.id ? 'var(--text-bright)' : 'var(--text-primary)' }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {customResult?.execute && (
                <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {customResult.execute.verdict} · {customResult.execute.timeMs}ms
                </span>
              )}
            </div>

            <pre
              className="min-h-0 flex-1 overflow-auto p-3.5 text-xs whitespace-pre-wrap"
              style={{
                fontFamily: fontCss,
                backgroundColor: 'rgba(0, 0, 0, 0.18)',
                color: 'var(--text-bright)'
              }}
            >
              {outputTab === 'compile'
                ? customResult?.compile?.stderr || '(無編譯警告或錯誤)'
                : outputTab === 'stderr'
                  ? customResult?.execute?.stderr || '(無 stderr)'
                  : customResult?.compile && !customResult.compile.ok
                    ? `編譯失敗:\n${customResult.compile.stderr}`
                    : customResult?.execute?.stdout || '(尚未執行或無輸出)'}
            </pre>
          </div>
        </div>
      )}

      {/* Tab 3: Inline Code Annotations */}
      {activeTab === 'annotations' && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            className="flex shrink-0 items-center justify-between border-b px-3.5 py-2.5 text-xs"
            style={{ borderColor: 'var(--border-color)' }}
          >
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              圈選左側程式碼即可新增註解
            </span>
            <button
              onClick={onToggleShowAnnotations}
              className="lumen-btn-ghost flex items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-xs"
            >
              {settings.showAnnotations ? (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span>顯示標記</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>已隱藏</span>
                </>
              )}
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3.5">
            {annotations.length === 0 ? (
              <div
                className="lumen-card rounded-[12px] p-6 text-center text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                尚無程式碼註解。在左側編輯器圈選程式碼即可標註重點。
              </div>
            ) : (
              annotations.map((ann) => {
                const isActive = activeAnnotationId === ann.id;
                const isTeacherAnn = ann.createdByRole === 'teacher';
                const canDeleteAnn = !readOnly && !(userRole === 'student' && isTeacherAnn);
                return (
                  <div
                    key={ann.id}
                    onClick={() => onJumpToAnnotation(ann)}
                    className={`lumen-card cursor-pointer rounded-[12px] p-3 transition ${
                      ann.resolved ? 'opacity-55' : ''
                    }`}
                    style={isActive ? { borderColor: 'rgba(250, 204, 21, 0.55)' } : undefined}
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs">
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: ann.authorColor || '#f59e0b' }}
                        />
                        <span className="font-medium" style={{ color: 'var(--text-bright)' }}>
                          {ann.author}
                        </span>
                        {isTeacherAnn && (
                          <span
                            className="font-label rounded border px-1.5 py-0.5 text-[9px]"
                            style={{ borderColor: 'var(--border-color)', color: 'var(--text-muted)' }}
                          >
                            TEACHER
                          </span>
                        )}
                        <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          L{ann.line}
                        </span>
                      </div>

                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => onToggleResolveAnnotation(ann.id)}
                          className="rounded p-1 opacity-65 transition hover:bg-white/10 hover:opacity-100"
                          title={ann.resolved ? '標記為未讀' : '打勾標記為已看懂 / 已讀'}
                        >
                          <Check
                            className={`h-3.5 w-3.5 ${ann.resolved ? 'text-emerald-400' : ''}`}
                          />
                        </button>
                        {canDeleteAnn && (
                          <button
                            onClick={() => onDeleteAnnotation(ann.id)}
                            className="rounded p-1 opacity-65 transition hover:bg-rose-500/15 hover:text-rose-300 hover:opacity-100"
                            title="刪除註解"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {ann.quote && (
                      <pre
                        className="mb-2 truncate rounded-[6px] border px-2 py-1 text-[11px]"
                        style={{
                          fontFamily: fontCss,
                          backgroundColor: 'rgba(0, 0, 0, 0.25)',
                          borderColor: 'var(--border-color)',
                          color: 'var(--text-muted)'
                        }}
                      >
                        {ann.quote}
                      </pre>
                    )}

                    <div
                      className="whitespace-pre-wrap text-xs leading-relaxed"
                      style={{ color: 'var(--text-bright)' }}
                    >
                      {ann.text}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Tab 3.5: Student Questions (學生提問 / 提問) */}
      {activeTab === 'questions' && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            className="flex shrink-0 items-center justify-between border-b px-3.5 py-2.5 text-xs"
            style={{ borderColor: 'var(--border-color)' }}
          >
            <span style={{ color: 'var(--text-muted)' }}>
              {userRole === 'teacher'
                ? '學生圈選程式碼後送出的問題會即時顯示於此'
                : '在左側圈選不懂的程式碼，即可點擊「針對選取程式碼提問」'}
            </span>
          </div>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3.5">
            {questions.length === 0 ? (
              <div
                className="lumen-card rounded-[12px] p-6 text-center text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                {userRole === 'teacher'
                  ? '目前尚無學生提問。'
                  : '目前尚無提問。圈選左側程式碼即可發起提問！'}
              </div>
            ) : (
              questions.map((q) => {
                const isActive = activeQuestionId === q.id;
                const canDelete = userRole === 'teacher' || q.accountId === accountId;
                const canResolve = userRole === 'teacher' || q.accountId === accountId;
                return (
                  <div
                    key={q.id}
                    onClick={() => onJumpToQuestion(q)}
                    className={`lumen-card cursor-pointer rounded-[12px] p-3 transition ${
                      q.resolved ? 'opacity-55' : ''
                    }`}
                    style={isActive ? { borderColor: 'rgba(56, 189, 248, 0.55)' } : undefined}
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs">
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: q.authorColor || '#38bdf8' }}
                        />
                        <span className="font-medium" style={{ color: 'var(--text-bright)' }}>
                          {q.author}
                        </span>
                        <span
                          className="font-label rounded border border-sky-400/30 bg-sky-400/10 px-1.5 py-0.5 text-[9px] text-sky-300"
                        >
                          {q.resolved ? '已解答' : '提問中'}
                        </span>
                        <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          L{q.line}
                        </span>
                      </div>

                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        {canResolve && (
                          <button
                            onClick={() => onToggleResolveQuestion(q.id)}
                            className="rounded p-1 opacity-65 transition hover:bg-white/10 hover:opacity-100"
                            title={q.resolved ? '標記為未解答' : '標記為已解答'}
                          >
                            <Check
                              className={`h-3.5 w-3.5 ${q.resolved ? 'text-emerald-400' : ''}`}
                            />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            onClick={() => onDeleteQuestion(q.id)}
                            className="rounded p-1 opacity-65 transition hover:bg-rose-500/15 hover:text-rose-300 hover:opacity-100"
                            title="刪除提問"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {q.quote && (
                      <pre
                        className="mb-2 truncate rounded-[6px] border px-2 py-1 text-[11px]"
                        style={{
                          fontFamily: fontCss,
                          backgroundColor: 'rgba(0, 0, 0, 0.25)',
                          borderColor: 'var(--border-color)',
                          color: 'var(--text-muted)'
                        }}
                      >
                        {q.quote}
                      </pre>
                    )}

                    <div
                      className="whitespace-pre-wrap text-xs leading-relaxed"
                      style={{ color: 'var(--text-bright)' }}
                    >
                      {q.text}
                    </div>

                    {q.reply && (
                      <div
                        className="mt-2 rounded-[7px] border border-amber-400/25 bg-amber-400/5 px-2.5 py-1.5 text-xs"
                        style={{ color: 'var(--text-bright)' }}
                      >
                        <span className="font-label mr-1.5 text-[9px] text-amber-300">教師回覆</span>
                        {q.reply}
                      </div>
                    )}

                    {userRole === 'teacher' && (
                      <form
                        className="mt-2 flex gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                        onSubmit={(e) => {
                          e.preventDefault();
                          const val = (replyDrafts[q.id] || '').trim();
                          if (!val) return;
                          onReplyQuestion(q.id, val);
                          setReplyDrafts((prev) => ({ ...prev, [q.id]: '' }));
                        }}
                      >
                        <input
                          type="text"
                          value={replyDrafts[q.id] ?? ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          placeholder="輸入回覆給學生..."
                          className="min-w-0 flex-1 rounded-[6px] border px-2 py-1 text-[11px] outline-none"
                          style={{
                            backgroundColor: 'rgba(0, 0, 0, 0.25)',
                            borderColor: 'var(--border-color)',
                            color: 'var(--text-bright)'
                          }}
                        />
                        <button
                          type="submit"
                          className="lumen-btn-ghost rounded-[6px] px-2.5 py-1 text-[11px]"
                        >
                          回覆
                        </button>
                      </form>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Multi-Note Tabs with Per-Note Lock */}
      {activeTab === 'notes' && (() => {
        const activeNote = notesList.find((n) => n.id === activeNoteId) || notesList[0];
        const isNoteLocked = Boolean(activeNote?.locked);
        const notesReadOnly = userRole === 'student' && isNoteLocked;
        return (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Note Tabs + Top-Right Per-Note Lock Icon */}
            <div
              className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
                {notesList.map((note, idx) => {
                  const isActive = note.id === activeNote?.id;
                  const isTeacherNote = note.createdByRole === 'teacher';
                  const canDelete =
                    notesList.length > 1 &&
                    !(userRole === 'student' && isTeacherNote) &&
                    !(userRole === 'student' && note.locked);

                  return (
                    <div
                      key={note.id}
                      onClick={() => onSelectNote(note.id)}
                      className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-xs font-medium transition ${
                        isActive ? 'lumen-horizon border border-white/15 bg-white/8' : 'opacity-60 hover:bg-white/5 hover:opacity-95'
                      }`}
                      style={{ color: isActive ? 'var(--text-bright)' : 'var(--text-primary)' }}
                    >
                      {note.locked && <Lock className="h-3 w-3 text-amber-300" />}
                      <span className="max-w-[110px] truncate">{note.title}</span>
                      {canDelete && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteNote(note.id, idx);
                          }}
                          className="rounded p-0.5 opacity-60 hover:bg-rose-500/20 hover:text-rose-300 hover:opacity-100"
                          title="刪除筆記"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  onClick={onAddNote}
                  className="ml-0.5 flex shrink-0 items-center gap-1 rounded-[7px] px-2 py-1 text-xs opacity-60 transition hover:bg-white/5 hover:opacity-100"
                  style={{ color: 'var(--text-primary)' }}
                  title="新增筆記"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Per-Note Lock Button (Top-Right Corner) */}
              {activeNote && (
                <button
                  onClick={() => userRole === 'teacher' && onToggleNoteLock(activeNote.id)}
                  disabled={userRole !== 'teacher'}
                  className={`flex shrink-0 items-center gap-1.5 rounded-[7px] border px-2.5 py-1 text-xs transition ${
                    isNoteLocked
                      ? 'border-amber-400/35 bg-amber-400/10 text-amber-200'
                      : 'lumen-btn-ghost'
                  } ${userRole !== 'teacher' ? 'cursor-default opacity-80' : ''}`}
                  title={
                    userRole === 'teacher'
                      ? isNoteLocked
                        ? '目前鎖定（僅教師可編輯），點擊解鎖給學生共用'
                        : '目前開放（師生皆可編輯），點擊鎖定為僅教師可用'
                      : isNoteLocked
                        ? '教師已鎖定此筆記（僅教師可編輯）'
                        : '教師已開放此筆記（師生皆可編輯）'
                  }
                >
                  {isNoteLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{isNoteLocked ? '僅教師' : '師生共用'}</span>
                </button>
              )}
            </div>

            {notesReadOnly && (
              <div className="flex items-center justify-center border-b border-amber-500/20 bg-amber-500/10 py-1 text-[11px] font-medium text-amber-200">
                此筆記已上鎖 · 目前僅教師可編輯
              </div>
            )}

            <div className="min-h-0 flex-1">
              <CollabEditor
                yText={activeNoteYText}
                awareness={awareness}
                theme={settings.theme}
                fontFamily={settings.fontFamily}
                fontSize={settings.fontSize}
                tabSize={settings.tabSize}
                vimMode={false}
                readOnly={notesReadOnly}
                isCpp={false}
              />
            </div>
          </div>
        );
      })()}
    </div>
  );
}
