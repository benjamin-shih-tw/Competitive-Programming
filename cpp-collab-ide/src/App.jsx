import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import {
  Play,
  FlaskConical,
  Share2,
  Check,
  Settings,
  Lock,
  Unlock,
  PlusCircle,
  Users,
  Code2,
  Wifi,
  WifiOff,
  Search,
  FileCode2,
  MessageSquarePlus,
  Eye,
  EyeOff,
  X,
  Plus,
  Columns2,
  GraduationCap,
  ShieldCheck,
  ChevronDown,
  Triangle,
  HelpCircle
} from 'lucide-react';
import CollabEditor from './components/CollabEditor';
import RightPanel from './components/RightPanel';
import SettingsModal, { SYSTEM_DEFAULT_TEMPLATE } from './components/SettingsModal';
import { getThemeMeta } from './themes';

const CURSOR_COLORS = [
  { color: '#3b82f6', light: '#3b82f633' },
  { color: '#10b981', light: '#10b98133' },
  { color: '#f59e0b', light: '#f59e0b33' },
  { color: '#ec4899', light: '#ec489933' },
  { color: '#8b5cf6', light: '#8b5cf633' },
  { color: '#06b6d4', light: '#06b6d433' }
];

function randomId(len = 8) {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function getInitialUrlState() {
  const params = new URLSearchParams(window.location.search);
  let room = params.get('room');
  if (!room) {
    const pathMatch = window.location.pathname.match(/^\/room\/([a-zA-Z0-9_-]+)/);
    room = pathMatch ? pathMatch[1] : null;
  }
  const token = params.get('t') || '';
  const accountParam = params.get('account');
  const isEmbed = params.get('embed') === '1';
  return { room, token, accountParam, isEmbed };
}

const DEFAULT_SETTINGS = {
  theme: 'dark-modern',
  fontFamily: 'JetBrains Mono',
  fontSize: 15,
  tabSize: 4,
  vimMode: false,
  showAnnotations: true,
  customTemplate: SYSTEM_DEFAULT_TEMPLATE,
  userName: ''
};

function loadSettings(role) {
  try {
    const saved = localStorage.getItem(`cpp-collab-ide-settings-${role}`);
    const parsed = saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : { ...DEFAULT_SETTINGS };
    if (!parsed.userName) {
      parsed.userName = role === 'teacher' ? `老師-${randomId(3).toUpperCase()}` : `學生-${randomId(3).toUpperCase()}`;
    }
    return parsed;
  } catch {
    return {
      ...DEFAULT_SETTINGS,
      userName: role === 'teacher' ? `老師-${randomId(3).toUpperCase()}` : `學生-${randomId(3).toUpperCase()}`
    };
  }
}

function computeLineNumber(text, offset) {
  let line = 1;
  const max = Math.min(offset, text.length);
  for (let i = 0; i < max; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

export default function App() {
  const initialUrl = useMemo(getInitialUrlState, []);
  const [roomId, setRoomId] = useState(() => initialUrl.room || randomId(8));
  const [teacherToken, setTeacherToken] = useState(initialUrl.token);
  const [userRole, setUserRole] = useState('student');
  const isEmbed = initialUrl.isEmbed;

  const [accountId, setAccountId] = useState(() => {
    if (initialUrl.accountParam) return initialUrl.accountParam.toLowerCase();
    return localStorage.getItem('cpp-collab-ide-account') || 'user';
  });

  // Cryptographically verify teacher token with server (never trust URL ?role=teacher)
  useEffect(() => {
    let alive = true;
    if (!initialUrl.room && !teacherToken) {
      // Fresh visit with no room: create a new room & receive signed teacherToken
      fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId,
          initialCode: settings.customTemplate || SYSTEM_DEFAULT_TEMPLATE
        })
      })
        .then((r) => r.json())
        .then((data) => {
          if (!alive || !data?.teacherToken) return;
          setTeacherToken(data.teacherToken);
          setUserRole('teacher');
          const params = new URLSearchParams(window.location.search);
          params.set('room', data.roomId);
          params.set('t', data.teacherToken);
          params.delete('role');
          window.history.replaceState(null, '', `?${params.toString()}`);
        })
        .catch(() => {});
    } else {
      fetch(`/api/rooms/${encodeURIComponent(roomId)}/role?t=${encodeURIComponent(teacherToken)}`)
        .then((r) => r.json())
        .then((data) => {
          if (!alive) return;
          setUserRole(data?.role === 'teacher' ? 'teacher' : 'student');
        })
        .catch(() => {
          if (alive) setUserRole('student');
        });
    }
    return () => {
      alive = false;
    };
  }, [roomId, teacherToken]);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountDraft, setAccountDraft] = useState('');

  const [dualTestMode, setDualTestMode] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const [settings, setSettings] = useState(() => loadSettings('student'));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [connected, setConnected] = useState(false);
  const [peers, setPeers] = useState([]);

  // Multi-file & Multi-note state
  const [files, setFiles] = useState([{ id: 'main', name: 'main.cpp', createdByRole: 'teacher', locked: false }]);
  const [activeFileId, setActiveFileId] = useState('main');
  const [newFileModalOpen, setNewFileModalOpen] = useState(false);
  const [newFileName, setNewFileName] = useState('');

  const [notesList, setNotesList] = useState([{ id: 'note-1', title: '課堂筆記 1', createdByRole: 'teacher', locked: false }]);
  const [activeNoteId, setActiveNoteId] = useState('note-1');

  // Shared room state
  const [testCases, setTestCases] = useState([]);
  const [rawAnnotations, setRawAnnotations] = useState([]);
  const [rawQuestions, setRawQuestions] = useState([]);
  const [codeSnapshot, setCodeSnapshot] = useState('');
  const [compilerFlags, setCompilerFlags] = useState('-std=c++20 -O2 -Wall -Wextra');

  // Selection & Annotation / Question composer
  const editorRef = useRef(null);
  const [selection, setSelection] = useState({ from: 0, to: 0, text: '' });
  const [annotationDraftOpen, setAnnotationDraftOpen] = useState(false);
  const [annotationDraftText, setAnnotationDraftText] = useState('');
  const [activeAnnotationId, setActiveAnnotationId] = useState(null);

  const [questionDraftOpen, setQuestionDraftOpen] = useState(false);
  const [questionDraftText, setQuestionDraftText] = useState('');
  const [activeQuestionId, setActiveQuestionId] = useState(null);

  // Execution state
  const [rightTab, setRightTab] = useState('tests');
  const [customInput, setCustomInput] = useState('3 5\n');
  const [customResult, setCustomResult] = useState(null);
  const [isRunningCustom, setIsRunningCustom] = useState(false);

  const [testResults, setTestResults] = useState(null);
  const [compileResult, setCompileResult] = useState(null);
  const [isRunningTests, setIsRunningTests] = useState(false);

  // Resizable split pane
  const [leftWidthPct, setLeftWidthPct] = useState(55);
  const draggingRef = useRef(false);

  const myColor = useMemo(
    () =>
      userRole === 'teacher'
        ? { color: '#f59e0b', light: '#f59e0b33' }
        : CURSOR_COLORS[Math.floor(Math.random() * CURSOR_COLORS.length)],
    [userRole]
  );

  // Yjs doc & provider per room
  const yjsBundle = useMemo(() => {
    const doc = new Y.Doc();
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProtocol}//${window.location.host}/yjs`;
    const provider = new WebsocketProvider(wsUrl, roomId, doc);
    return {
      doc,
      provider,
      filesArray: doc.getArray('files'),
      notesListArray: doc.getArray('notesList'),
      tcArray: doc.getArray('testcases'),
      annotationsArray: doc.getArray('annotations'),
      questionsArray: doc.getArray('questions'),
      metaMap: doc.getMap('meta')
    };
  }, [roomId]);

  const activeFileYText = useMemo(() => {
    return yjsBundle.doc.getText(`file:${activeFileId}`);
  }, [yjsBundle, activeFileId]);

  const activeNoteYText = useMemo(() => {
    return yjsBundle.doc.getText(`note:${activeNoteId}`);
  }, [yjsBundle, activeNoteId]);

  useEffect(() => {
    const { doc, provider, filesArray, notesListArray, tcArray, annotationsArray, questionsArray, metaMap } = yjsBundle;

    provider.awareness.setLocalStateField('user', {
      name: settings.userName,
      role: userRole,
      color: myColor.color,
      colorLight: myColor.light
    });

    const onStatus = ({ status }) => {
      setConnected(status === 'connected');
    };
    provider.on('status', onStatus);

    const syncAwareness = () => {
      const states = Array.from(provider.awareness.getStates().entries()).map(([id, st]) => ({
        id,
        name: st.user?.name || '匿名使用者',
        role: st.user?.role || 'student',
        color: st.user?.color || '#3b82f6'
      }));
      setPeers(states);
    };
    provider.awareness.on('change', syncAwareness);
    syncAwareness();

    const syncFiles = () => {
      const list = filesArray.toArray();
      if (list.length > 0) {
        setFiles(list);
        setActiveFileId((prev) => (list.some((f) => f.id === prev) ? prev : list[0].id));
      }
    };
    filesArray.observe(syncFiles);
    syncFiles();

    const syncNotesList = () => {
      const list = notesListArray.toArray();
      if (list.length > 0) {
        setNotesList(list);
        setActiveNoteId((prev) => (list.some((n) => n.id === prev) ? prev : list[0].id));
      }
    };
    notesListArray.observe(syncNotesList);
    syncNotesList();

    const syncTestCases = () => setTestCases(tcArray.toArray());
    tcArray.observe(syncTestCases);
    syncTestCases();

    const syncAnnotations = () => setRawAnnotations(annotationsArray.toArray());
    annotationsArray.observe(syncAnnotations);
    syncAnnotations();

    const syncQuestions = () => setRawQuestions(questionsArray.toArray());
    questionsArray.observe(syncQuestions);
    syncQuestions();

    const syncMeta = () => {
      const flags = metaMap.get('compilerFlags');
      if (typeof flags === 'string') setCompilerFlags(flags);
    };
    metaMap.observe(syncMeta);
    syncMeta();

    return () => {
      provider.off('status', onStatus);
      provider.awareness.off('change', syncAwareness);
      filesArray.unobserve(syncFiles);
      notesListArray.unobserve(syncNotesList);
      tcArray.unobserve(syncTestCases);
      annotationsArray.unobserve(syncAnnotations);
      questionsArray.unobserve(syncQuestions);
      metaMap.unobserve(syncMeta);
      provider.destroy();
      doc.destroy();
    };
  }, [yjsBundle]);

  // Observe currently active file text for line-number calculation
  useEffect(() => {
    const syncCode = () => setCodeSnapshot(activeFileYText.toString());
    activeFileYText.observe(syncCode);
    syncCode();
    return () => activeFileYText.unobserve(syncCode);
  }, [activeFileYText]);

  // Resolve Yjs relative positions to current absolute offsets (filtered by activeFileId)
  const resolveAnchoredItems = (items, activeId) => {
    const { doc } = yjsBundle;
    return items
      .filter((item) => (item.fileId || 'main') === activeFileId)
      .map((item) => {
        let from = item.fallbackFrom ?? 0;
        let to = item.fallbackTo ?? 0;
        try {
          if (item.fromRel && item.toRel) {
            const fromRelPos = Y.decodeRelativePosition(new Uint8Array(item.fromRel));
            const toRelPos = Y.decodeRelativePosition(new Uint8Array(item.toRel));
            const absFrom = Y.createAbsolutePositionFromRelativePosition(fromRelPos, doc);
            const absTo = Y.createAbsolutePositionFromRelativePosition(toRelPos, doc);
            if (absFrom && absTo) {
              from = absFrom.index;
              to = absTo.index;
            }
          }
        } catch {
          // fallback
        }
        return {
          ...item,
          from,
          to,
          line: computeLineNumber(codeSnapshot, from),
          active: activeId === item.id
        };
      });
  };

  const resolvedAnnotations = useMemo(
    () => resolveAnchoredItems(rawAnnotations, activeAnnotationId),
    [rawAnnotations, activeFileId, codeSnapshot, yjsBundle, activeAnnotationId]
  );

  const resolvedQuestions = useMemo(
    () => resolveAnchoredItems(rawQuestions, activeQuestionId),
    [rawQuestions, activeFileId, codeSnapshot, yjsBundle, activeQuestionId]
  );

  // Update awareness username live
  useEffect(() => {
    const current = yjsBundle.provider.awareness.getLocalState()?.user;
    if (current) {
      yjsBundle.provider.awareness.setLocalStateField('user', {
        ...current,
        name: settings.userName,
        role: userRole
      });
    }
  }, [settings.userName, userRole, yjsBundle]);

  // Load per-account profile & custom template from server
  useEffect(() => {
    let alive = true;
    fetch(`/api/accounts/${encodeURIComponent(accountId)}`)
      .then((r) => r.json())
      .then((profile) => {
        if (!alive || !profile) return;
        setSettings((prev) => {
          const next = {
            ...prev,
            ...(profile.theme ? { theme: profile.theme } : {}),
            ...(profile.fontFamily ? { fontFamily: profile.fontFamily } : {}),
            ...(profile.fontSize ? { fontSize: profile.fontSize } : {}),
            ...(profile.tabSize ? { tabSize: profile.tabSize } : {}),
            ...(typeof profile.vimMode === 'boolean' ? { vimMode: profile.vimMode } : {}),
            ...(typeof profile.showAnnotations === 'boolean'
              ? { showAnnotations: profile.showAnnotations }
              : {}),
            ...(profile.userName ? { userName: profile.userName } : {}),
            customTemplate:
              typeof profile.customTemplate === 'string' && profile.customTemplate.length > 0
                ? profile.customTemplate
                : SYSTEM_DEFAULT_TEMPLATE
          };
          localStorage.setItem(`cpp-collab-ide-settings-${userRole}-${accountId}`, JSON.stringify(next));
          return next;
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [accountId, userRole]);

  const saveAccountTimerRef = useRef(null);
  const updateSettings = (patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(`cpp-collab-ide-settings-${userRole}-${accountId}`, JSON.stringify(next));
      clearTimeout(saveAccountTimerRef.current);
      saveAccountTimerRef.current = setTimeout(() => {
        fetch(`/api/accounts/${encodeURIComponent(accountId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            theme: next.theme,
            fontFamily: next.fontFamily,
            fontSize: next.fontSize,
            tabSize: next.tabSize,
            vimMode: next.vimMode,
            showAnnotations: next.showAnnotations,
            userName: next.userName,
            customTemplate: next.customTemplate
          })
        }).catch(() => {});
      }, 250);
      return next;
    });
  };

  const handleSwitchAccount = (e) => {
    e.preventDefault();
    const cleaned = accountDraft.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!cleaned) return;
    localStorage.setItem(`cpp-collab-ide-account-${userRole}`, cleaned);
    setAccountId(cleaned);
    setAccountDraft('');
    setAccountModalOpen(false);
  };

  // Per-file lock: student is read-only ONLY if the currently active file is locked
  const activeFile = useMemo(
    () => files.find((f) => f.id === activeFileId) || files[0],
    [files, activeFileId]
  );
  const isEditorReadOnly = userRole === 'student' && Boolean(activeFile?.locked);

  const handleToggleFileLock = (fileId) => {
    if (userRole !== 'teacher') return;
    const arr = yjsBundle.filesArray.toArray();
    const idx = arr.findIndex((f) => f.id === fileId);
    if (idx === -1) return;
    const item = arr[idx];
    yjsBundle.doc.transact(() => {
      yjsBundle.filesArray.delete(idx, 1);
      yjsBundle.filesArray.insert(idx, [{ ...item, locked: !item.locked }]);
    });
  };

  // Multi-note operations & per-note lock
  const handleAddNote = () => {
    const id = `note-${Date.now()}-${randomId(3)}`;
    const title = `筆記 ${yjsBundle.notesListArray.length + 1}`;
    yjsBundle.doc.transact(() => {
      yjsBundle.notesListArray.push([{ id, title, createdByRole: userRole, locked: false }]);
      yjsBundle.doc.getText(`note:${id}`).insert(0, `# ${title}\n\n`);
    });
    setActiveNoteId(id);
  };

  const handleDeleteNote = (noteId, index) => {
    const arr = yjsBundle.notesListArray.toArray();
    if (arr.length <= 1) return;
    const item = arr[index];
    if (userRole === 'student' && (item?.createdByRole === 'teacher' || item?.locked)) return;
    yjsBundle.notesListArray.delete(index, 1);
    if (activeNoteId === noteId) {
      const remaining = yjsBundle.notesListArray.toArray();
      if (remaining.length > 0) setActiveNoteId(remaining[0].id);
    }
  };

  const handleToggleNoteLock = (noteId) => {
    if (userRole !== 'teacher') return;
    const arr = yjsBundle.notesListArray.toArray();
    const idx = arr.findIndex((n) => n.id === noteId);
    if (idx === -1) return;
    const item = arr[idx];
    yjsBundle.doc.transact(() => {
      yjsBundle.notesListArray.delete(idx, 1);
      yjsBundle.notesListArray.insert(idx, [{ ...item, locked: !item.locked }]);
    });
  };

  const updateCompilerFlags = (flags) => {
    if (userRole !== 'teacher') return;
    yjsBundle.metaMap.set('compilerFlags', flags);
  };

  const handleApplyTemplate = () => {
    if (isEditorReadOnly) return;
    const tpl = settings.customTemplate || SYSTEM_DEFAULT_TEMPLATE;
    yjsBundle.doc.transact(() => {
      activeFileYText.delete(0, activeFileYText.length);
      activeFileYText.insert(0, tpl);
    });
  };

  // Multi-file operations
  const handleCreateFile = (e) => {
    e.preventDefault();
    let name = newFileName.trim();
    if (!name) name = `file${files.length + 1}.cpp`;
    if (!name.endsWith('.cpp') && !name.endsWith('.h') && !name.endsWith('.hpp')) {
      name += '.cpp';
    }
    const id = `f-${Date.now()}-${randomId(3)}`;
    yjsBundle.doc.transact(() => {
      yjsBundle.filesArray.push([{ id, name, createdByRole: userRole, locked: false }]);
      yjsBundle.doc
        .getText(`file:${id}`)
        .insert(0, settings.customTemplate || SYSTEM_DEFAULT_TEMPLATE);
    });
    setActiveFileId(id);
    setNewFileName('');
    setNewFileModalOpen(false);
  };

  const handleDeleteFile = (file, index, e) => {
    e.stopPropagation();
    if (files.length <= 1) return;
    if (isEditorReadOnly) return;
    if (userRole === 'student' && file.createdByRole === 'teacher') return;

    yjsBundle.filesArray.delete(index, 1);
    if (activeFileId === file.id) {
      const remaining = yjsBundle.filesArray.toArray();
      if (remaining.length > 0) setActiveFileId(remaining[0].id);
    }
  };

  // Annotations
  const handleCreateAnnotation = (e) => {
    e.preventDefault();
    if (isEditorReadOnly) return;
    const trimmed = annotationDraftText.trim();
    if (!trimmed) return;
    const sel = editorRef.current?.getSelection() || selection;
    if (sel.from >= sel.to) return;

    const fromRel = Array.from(
      Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(activeFileYText, sel.from))
    );
    const toRel = Array.from(
      Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(activeFileYText, sel.to))
    );

    const newAnn = {
      id: `ann-${Date.now()}-${randomId(4)}`,
      fileId: activeFileId,
      fromRel,
      toRel,
      fallbackFrom: sel.from,
      fallbackTo: sel.to,
      quote: sel.text.slice(0, 120),
      text: trimmed,
      author: settings.userName,
      authorColor: myColor.color,
      createdByRole: userRole,
      createdAt: Date.now(),
      resolved: false
    };

    yjsBundle.annotationsArray.push([newAnn]);
    setAnnotationDraftText('');
    setAnnotationDraftOpen(false);
    setActiveAnnotationId(newAnn.id);
    setRightTab('annotations');
    if (!settings.showAnnotations) {
      updateSettings({ showAnnotations: true });
    }
  };

  const handleToggleResolveAnnotation = (annId) => {
    const arr = yjsBundle.annotationsArray.toArray();
    const idx = arr.findIndex((a) => a.id === annId);
    if (idx === -1) return;
    const item = arr[idx];

    yjsBundle.doc.transact(() => {
      yjsBundle.annotationsArray.delete(idx, 1);
      yjsBundle.annotationsArray.insert(idx, [{ ...item, resolved: !item.resolved }]);
    });
  };

  const handleDeleteAnnotation = (annId) => {
    const arr = yjsBundle.annotationsArray.toArray();
    const idx = arr.findIndex((a) => a.id === annId);
    if (idx === -1) return;
    const item = arr[idx];
    if (userRole === 'student' && item.createdByRole === 'teacher') return;

    yjsBundle.annotationsArray.delete(idx, 1);
    if (activeAnnotationId === annId) setActiveAnnotationId(null);
  };

  const handleJumpToAnnotation = (ann) => {
    setActiveAnnotationId(ann.id);
    setActiveQuestionId(null);
    editorRef.current?.focusRange(ann.from, ann.to);
  };

  // Student Questions (學生提問 / 提問)
  const handleCreateQuestion = (e) => {
    e.preventDefault();
    const trimmed = questionDraftText.trim();
    if (!trimmed) return;
    const sel = editorRef.current?.getSelection() || selection;
    if (sel.from >= sel.to) return;

    const fromRel = Array.from(
      Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(activeFileYText, sel.from))
    );
    const toRel = Array.from(
      Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(activeFileYText, sel.to))
    );

    const newQ = {
      id: `q-${Date.now()}-${randomId(4)}`,
      fileId: activeFileId,
      fromRel,
      toRel,
      fallbackFrom: sel.from,
      fallbackTo: sel.to,
      quote: sel.text.slice(0, 120),
      text: trimmed,
      author: settings.userName,
      authorColor: '#38bdf8',
      accountId,
      createdAt: Date.now(),
      resolved: false,
      reply: ''
    };

    yjsBundle.questionsArray.push([newQ]);
    setQuestionDraftText('');
    setQuestionDraftOpen(false);
    setActiveQuestionId(newQ.id);
    setActiveAnnotationId(null);
    setRightTab('questions');
  };

  const handleToggleResolveQuestion = (qId) => {
    const arr = yjsBundle.questionsArray.toArray();
    const idx = arr.findIndex((q) => q.id === qId);
    if (idx === -1) return;
    const item = arr[idx];
    if (userRole === 'student' && item.accountId !== accountId) return;

    yjsBundle.doc.transact(() => {
      yjsBundle.questionsArray.delete(idx, 1);
      yjsBundle.questionsArray.insert(idx, [{ ...item, resolved: !item.resolved }]);
    });
  };

  const handleDeleteQuestion = (qId) => {
    const arr = yjsBundle.questionsArray.toArray();
    const idx = arr.findIndex((q) => q.id === qId);
    if (idx === -1) return;
    const item = arr[idx];
    if (userRole === 'student' && item.accountId !== accountId) return;

    yjsBundle.questionsArray.delete(idx, 1);
    if (activeQuestionId === qId) setActiveQuestionId(null);
  };

  const handleReplyQuestion = (qId, replyText) => {
    if (userRole !== 'teacher') return;
    const arr = yjsBundle.questionsArray.toArray();
    const idx = arr.findIndex((q) => q.id === qId);
    if (idx === -1) return;
    const item = arr[idx];
    yjsBundle.doc.transact(() => {
      yjsBundle.questionsArray.delete(idx, 1);
      yjsBundle.questionsArray.insert(idx, [{ ...item, reply: replyText, resolved: true }]);
    });
  };

  const handleJumpToQuestion = (q) => {
    setActiveQuestionId(q.id);
    setActiveAnnotationId(null);
    editorRef.current?.focusRange(q.from, q.to);
  };

  // Test cases
  const handleAddTestCase = () => {
    if (isEditorReadOnly) return;
    const id = `tc-${Date.now()}-${randomId(3)}`;
    yjsBundle.tcArray.push([
      {
        id,
        name: `測資 ${yjsBundle.tcArray.length + 1}`,
        input: '',
        expectedOutput: '',
        createdByRole: userRole
      }
    ]);
  };

  const handleUpdateTestCase = (index, updated) => {
    if (isEditorReadOnly) return;
    const existing = yjsBundle.tcArray.get(index);
    if (userRole === 'student' && existing?.createdByRole === 'teacher') return;
    yjsBundle.doc.transact(() => {
      yjsBundle.tcArray.delete(index, 1);
      yjsBundle.tcArray.insert(index, [updated]);
    });
  };

  const handleDeleteTestCase = (index) => {
    if (isEditorReadOnly) return;
    const existing = yjsBundle.tcArray.get(index);
    if (userRole === 'student' && existing?.createdByRole === 'teacher') return;
    yjsBundle.tcArray.delete(index, 1);
  };

  const handleRunAllTests = async () => {
    setRightTab('tests');
    setIsRunningTests(true);
    setCompileResult(null);
    try {
      const resp = await fetch('/api/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: activeFileYText.toString(),
          testCases: yjsBundle.tcArray.toArray(),
          compilerFlags
        })
      });
      const data = await resp.json();
      setCompileResult(data.compile);
      setTestResults(data.results || []);
    } catch (err) {
      setCompileResult({ ok: false, stderr: String(err), timeMs: 0 });
    } finally {
      setIsRunningTests(false);
    }
  };

  const handleRunCustom = async () => {
    setRightTab('custom');
    setIsRunningCustom(true);
    try {
      const resp = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: activeFileYText.toString(),
          input: customInput,
          compilerFlags
        })
      });
      const data = await resp.json();
      setCustomResult(data);
    } catch (err) {
      setCustomResult({
        compile: { ok: false, stderr: String(err), timeMs: 0 },
        execute: null
      });
    } finally {
      setIsRunningCustom(false);
    }
  };

  const handleShareStudentLink = async () => {
    // Never include teacher token `t` in student invite link
    const url = `${window.location.origin}${window.location.pathname}?room=${roomId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      alert(`請複製以下學生端連結：\n${url}`);
    }
  };

  const handleNewRoom = async () => {
    const nextRoom = randomId(8);
    let nextToken = '';
    try {
      const resp = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: nextRoom,
          initialCode: settings.customTemplate || SYSTEM_DEFAULT_TEMPLATE
        })
      });
      const data = await resp.json();
      nextToken = data?.teacherToken || '';
    } catch {
      // ignore
    }
    const params = new URLSearchParams(window.location.search);
    params.set('room', nextRoom);
    params.delete('role');
    if (nextToken) params.set('t', nextToken);
    else params.delete('t');
    window.history.pushState(null, '', `?${params.toString()}`);
    setTeacherToken(nextToken);
    setRoomId(nextRoom);
    setActiveFileId('main');
    setTestResults(null);
    setCompileResult(null);
    setCustomResult(null);
    setActiveAnnotationId(null);
  };

  // Drag split handle
  useEffect(() => {
    const onMove = (e) => {
      if (!draggingRef.current) return;
      const pct = (e.clientX / window.innerWidth) * 100;
      setLeftWidthPct(Math.min(Math.max(pct, 25), 75));
    };
    const onUp = () => {
      draggingRef.current = false;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const themeMeta = getThemeMeta(settings.theme);

  // Dual-Pane Teacher vs Student Test Mode (Teacher only)
  if (dualTestMode && userRole === 'teacher' && teacherToken) {
    const teacherUrl = `${window.location.pathname}?room=${roomId}&t=${encodeURIComponent(teacherToken)}&account=teacher&embed=1`;
    const studentUrl = `${window.location.pathname}?room=${roomId}&account=student&embed=1`;
    return (
      <div
        className="lumen-bg-grid flex h-full flex-col"
        style={{
          ...themeMeta.uiVars,
          backgroundColor: 'var(--bg-primary)',
          color: 'var(--text-primary)'
        }}
      >
        <div
          className="flex shrink-0 items-center justify-between border-b px-5 py-2.5"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="flex items-center gap-3">
            <Columns2 className="h-4 w-4 opacity-80" />
            <span className="font-display text-sm font-bold" style={{ color: 'var(--text-bright)' }}>
              雙端即時測試模式
            </span>
            <span className="font-label text-[10px]" style={{ color: 'var(--text-muted)' }}>
              ROOM · {roomId}
            </span>
          </div>
          <button
            onClick={() => setDualTestMode(false)}
            className="lumen-btn-primary flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium"
          >
            <X className="h-3.5 w-3.5" />
            退出雙端測試
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 lg:grid-cols-2">
          <div className="lumen-surface flex min-h-0 flex-col overflow-hidden rounded-[14px]">
            <div
              className="flex items-center justify-between border-b px-4 py-2 text-xs"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <span className="flex items-center gap-2 font-medium text-amber-200">
                <ShieldCheck className="h-3.5 w-3.5" />
                教師端 (Teacher)
              </span>
              <span className="font-label text-[10px]" style={{ color: 'var(--text-muted)' }}>
                FULL CONTROL
              </span>
            </div>
            <iframe src={teacherUrl} title="Teacher View" className="min-h-0 flex-1 border-0" />
          </div>

          <div className="lumen-surface flex min-h-0 flex-col overflow-hidden rounded-[14px]">
            <div
              className="flex items-center justify-between border-b px-4 py-2 text-xs"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <span className="flex items-center gap-2 font-medium text-sky-200">
                <GraduationCap className="h-3.5 w-3.5" />
                學生端 (Student)
              </span>
              <span className="font-label text-[10px]" style={{ color: 'var(--text-muted)' }}>
                PROTECTED
              </span>
            </div>
            <iframe src={studentUrl} title="Student View" className="min-h-0 flex-1 border-0" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="lumen-bg-grid flex h-full flex-col"
      style={{
        ...themeMeta.uiVars,
        backgroundColor: 'var(--bg-primary)',
        color: 'var(--text-primary)'
      }}
    >
      {/* Minimalist Lumen Edge Navbar */}
      <header
        className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2.5"
        style={{ borderColor: 'var(--border-color)' }}
      >
        {/* Left: Brand & Status */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="lumen-card flex h-7 w-7 items-center justify-center rounded-[8px]">
              <Triangle className="h-3.5 w-3.5 text-slate-100" />
            </div>
            <span className="font-label text-xs font-semibold tracking-[0.18em]" style={{ color: 'var(--text-bright)' }}>
              LUMEN IDE
            </span>
          </div>

          <div className="hidden items-center gap-2.5 md:flex">
            <span className="h-3 w-px bg-white/10" />
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connected ? 'bg-slate-200 shadow-[0_0_8px_rgba(226,232,240,0.9)]' : 'bg-amber-400'
                }`}
              />
              {connected ? 'SYNCED' : 'CONNECTING'}
            </span>
            <span className="font-label text-[10px]" style={{ color: 'var(--text-muted)' }}>
              · {roomId}
            </span>
          </div>
        </div>

        {/* Center: Primary Actions */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleRunAllTests}
            disabled={isRunningTests}
            className="lumen-btn-primary flex items-center gap-1.5 rounded-[8px] px-3.5 py-1.5 text-xs font-medium disabled:opacity-45"
            title="執行全部測資 (Ctrl+Enter)"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            <span>測試測資</span>
          </button>

          <button
            onClick={handleRunCustom}
            disabled={isRunningCustom}
            className="lumen-btn-ghost flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium disabled:opacity-45"
          >
            <Play className="h-3 w-3" />
            <span className="hidden sm:inline">執行</span>
          </button>

          <button
            onClick={() => editorRef.current?.openSearch()}
            className="lumen-btn-ghost flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-xs font-medium"
            title="搜尋與取代 (Ctrl+F / Cmd+F)"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">搜尋</span>
          </button>
        </div>

        {/* Right: Account/Role Pill + Organized Dropdown Menu + Settings */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setAccountDraft(accountId);
              setAccountModalOpen(true);
            }}
            className="lumen-btn-ghost hidden items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-xs sm:inline-flex"
            title="點擊切換帳號"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                userRole === 'teacher' ? 'bg-amber-300' : 'bg-sky-300'
              }`}
            />
            <span className="font-label text-[10px]" style={{ color: 'var(--text-muted)' }}>
              {userRole === 'teacher' ? 'TEACHER' : 'STUDENT'}
            </span>
            <span className="font-mono text-xs" style={{ color: 'var(--text-bright)' }}>
              @{accountId}
            </span>
          </button>

          <span
            className="font-label hidden items-center gap-1 text-[10px] xl:inline-flex"
            style={{ color: 'var(--text-muted)' }}
            title={peers.map((p) => p.name).join(', ')}
          >
            <Users className="h-3 w-3" />
            {peers.length}
          </span>

          {/* Organized Dropdown Menu */}
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className="lumen-btn-ghost flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium"
            >
              <span>功能選單</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
            </button>

            {menuOpen && (
              <div
                className="lumen-surface absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-[12px] p-1.5 shadow-2xl"
                style={{ backgroundColor: 'var(--bg-secondary)' }}
              >
                {/* Section 1: Teaching */}
                <div className="font-label px-2.5 py-1.5 text-[9px]" style={{ color: 'var(--text-muted)' }}>
                  教學與協作
                </div>

                {userRole === 'teacher' && !isEmbed && (
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      setDualTestMode(true);
                    }}
                    className="flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-left text-xs transition hover:bg-white/5"
                    style={{ color: 'var(--text-bright)' }}
                  >
                    <span className="flex items-center gap-2">
                      <Columns2 className="h-3.5 w-3.5 opacity-75" />
                      雙端測試（教師＋學生）
                    </span>
                  </button>
                )}

                <button
                  onClick={() => {
                    handleShareStudentLink();
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-left text-xs transition hover:bg-white/5"
                  style={{ color: 'var(--text-bright)' }}
                >
                  <span className="flex items-center gap-2">
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Share2 className="h-3.5 w-3.5 opacity-75" />}
                    {copied ? '已複製學生邀請連結' : '複製學生邀請連結'}
                  </span>
                </button>

                <div className="my-1 h-px bg-white/8" />

                {/* Section 2: Files & Templates */}
                <div className="font-label px-2.5 py-1.5 text-[9px]" style={{ color: 'var(--text-muted)' }}>
                  檔案與模板
                </div>

                <button
                  onClick={() => {
                    handleApplyTemplate();
                    setMenuOpen(false);
                  }}
                  disabled={isEditorReadOnly}
                  className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-xs transition hover:bg-white/5 disabled:opacity-40"
                  style={{ color: 'var(--text-bright)' }}
                >
                  <FileCode2 className="h-3.5 w-3.5 opacity-75" />
                  套用我的預設模板
                </button>

                {userRole === 'teacher' && !isEmbed && (
                  <button
                    onClick={() => {
                      handleNewRoom();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-xs transition hover:bg-white/5"
                    style={{ color: 'var(--text-bright)' }}
                  >
                    <PlusCircle className="h-3.5 w-3.5 opacity-75" />
                    開新房間（套用我的模板）
                  </button>
                )}

                <div className="my-1 h-px bg-white/8" />

                {/* Section 3: View & Account */}
                <div className="font-label px-2.5 py-1.5 text-[9px]" style={{ color: 'var(--text-muted)' }}>
                  檢視與帳號
                </div>

                <button
                  onClick={() => {
                    updateSettings({ showAnnotations: !settings.showAnnotations });
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-left text-xs transition hover:bg-white/5"
                  style={{ color: 'var(--text-bright)' }}
                >
                  <span className="flex items-center gap-2">
                    {settings.showAnnotations ? <Eye className="h-3.5 w-3.5 opacity-75" /> : <EyeOff className="h-3.5 w-3.5 opacity-75" />}
                    程式碼註解底線
                  </span>
                  <span className="font-label text-[9px]" style={{ color: 'var(--text-muted)' }}>
                    {settings.showAnnotations ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  onClick={() => {
                    setMenuOpen(false);
                    setAccountDraft(accountId);
                    setAccountModalOpen(true);
                  }}
                  className="flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-left text-xs transition hover:bg-white/5"
                  style={{ color: 'var(--text-bright)' }}
                >
                  <span className="flex items-center gap-2">
                    <Code2 className="h-3.5 w-3.5 opacity-75" />
                    切換帳號
                  </span>
                  <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    @{accountId}
                  </span>
                </button>
              </div>
            )}
          </div>

          <button
            onClick={() => setSettingsOpen(true)}
            className="lumen-btn-ghost rounded-[8px] p-1.5"
            title="IDE 設定（主題 / 字型 / 模板）"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="flex min-h-0 flex-1 flex-col gap-2.5 p-2.5 lg:flex-row">
        {/* Left: Multi-file Tabs + C++ Code Editor */}
        <section
          className="lumen-surface relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[14px] lg:flex-none"
          style={{ width: window.innerWidth >= 1024 ? `${leftWidthPct}%` : '100%' }}
        >
          {/* File Tabs Bar + Top-Right Per-File Lock Icon */}
          <div
            className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2"
            style={{ borderColor: 'var(--border-color)' }}
          >
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
              {files.map((file, idx) => {
                const isActive = file.id === activeFileId;
                const isTeacherFile = file.createdByRole === 'teacher';
                const canDelete =
                  files.length > 1 &&
                  !(userRole === 'student' && file.locked) &&
                  !(userRole === 'student' && isTeacherFile);

                return (
                  <div
                    key={file.id}
                    onClick={() => {
                      setActiveFileId(file.id);
                      setActiveAnnotationId(null);
                    }}
                    className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-xs font-medium transition ${
                      isActive ? 'lumen-horizon border border-white/15 bg-white/8' : 'opacity-60 hover:bg-white/5 hover:opacity-95'
                    }`}
                    style={{ color: isActive ? 'var(--text-bright)' : 'var(--text-primary)' }}
                  >
                    {file.locked && <Lock className="h-3 w-3 text-amber-300" />}
                    <span className="font-mono">{file.name}</span>
                    {isTeacherFile && (
                      <span
                        className="font-label rounded border border-white/10 px-1 text-[8px]"
                        style={{ color: 'var(--text-muted)' }}
                        title="教師建立的檔案，學生端不可刪除"
                      >
                        T
                      </span>
                    )}
                    {canDelete && (
                      <button
                        onClick={(e) => handleDeleteFile(file, idx, e)}
                        className="rounded p-0.5 opacity-60 hover:bg-rose-500/20 hover:text-rose-300 hover:opacity-100"
                        title="刪除檔案"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}

              <button
                onClick={() => setNewFileModalOpen(true)}
                className="ml-1 flex shrink-0 items-center gap-1 rounded-[7px] px-2 py-1 text-xs opacity-60 transition hover:bg-white/5 hover:opacity-100"
                style={{ color: 'var(--text-primary)' }}
                title="新增 C++ 檔案分頁"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">新增</span>
              </button>
            </div>

            {/* Per-File Lock Button (Top-Right Corner) */}
            {activeFile && (
              <button
                onClick={() => userRole === 'teacher' && handleToggleFileLock(activeFile.id)}
                disabled={userRole !== 'teacher'}
                className={`flex shrink-0 items-center gap-1.5 rounded-[7px] border px-2.5 py-1 text-xs transition ${
                  activeFile.locked
                    ? 'border-amber-400/35 bg-amber-400/10 text-amber-200'
                    : 'lumen-btn-ghost'
                } ${userRole !== 'teacher' ? 'cursor-default opacity-80' : ''}`}
                title={
                  userRole === 'teacher'
                    ? activeFile.locked
                      ? '目前鎖定（僅教師可編輯），點擊解鎖給學生共用'
                      : '目前開放（師生皆可編輯），點擊鎖定為僅教師可用'
                    : activeFile.locked
                      ? '教師已鎖定此檔案（僅教師可編輯）'
                      : '教師已開放此檔案（師生皆可編輯）'
                }
              >
                {activeFile.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{activeFile.locked ? '僅教師' : '師生共用'}</span>
              </button>
            )}
          </div>

          {isEditorReadOnly && (
            <div className="flex items-center justify-center border-b border-amber-500/20 bg-amber-500/10 py-1 text-[11px] font-medium text-amber-200">
              此檔案已上鎖 · 目前僅教師可編輯
            </div>
          )}

          <div className="relative min-h-0 flex-1">
            <CollabEditor
              ref={editorRef}
              yText={activeFileYText}
              awareness={yjsBundle.provider.awareness}
              theme={settings.theme}
              fontFamily={settings.fontFamily}
              fontSize={settings.fontSize}
              tabSize={settings.tabSize}
              vimMode={settings.vimMode}
              readOnly={isEditorReadOnly}
              isCpp={true}
              annotations={resolvedAnnotations.filter((a) => !a.resolved)}
              questions={resolvedQuestions.filter((q) => !q.resolved)}
              showAnnotations={settings.showAnnotations}
              onSelectionChange={setSelection}
              onRunShortcut={handleRunAllTests}
            />

            {/* Floating "Add Annotation" (Teacher/Unlocked) or "Ask Question" (Student, even when locked!) */}
            {selection.from < selection.to && !annotationDraftOpen && !questionDraftOpen && (
              <div className="absolute right-4 bottom-4 z-20 flex items-center gap-2">
                {userRole === 'student' && (
                  <button
                    onClick={() => setQuestionDraftOpen(true)}
                    className="lumen-btn-primary flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium shadow-xl transition hover:scale-[1.02]"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    <span>針對選取程式碼提問</span>
                  </button>
                )}
                {!isEditorReadOnly && (
                  <button
                    onClick={() => setAnnotationDraftOpen(true)}
                    className="lumen-btn-primary flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium shadow-xl transition hover:scale-[1.02]"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                    <span>針對選取程式碼加註解</span>
                  </button>
                )}
              </div>
            )}

            {/* Inline Question Composer Popover (Student) */}
            {questionDraftOpen && (
              <form
                onSubmit={handleCreateQuestion}
                className="lumen-surface absolute right-4 bottom-4 z-30 w-80 rounded-[12px] p-3.5 shadow-2xl"
              >
                <div className="mb-2 flex items-center justify-between text-xs font-medium">
                  <span style={{ color: 'var(--text-bright)' }}>針對程式碼發起提問</span>
                  <button
                    type="button"
                    onClick={() => setQuestionDraftOpen(false)}
                    className="rounded p-0.5 opacity-65 hover:bg-white/10 hover:opacity-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <textarea
                  rows={3}
                  autoFocus
                  value={questionDraftText}
                  onChange={(e) => setQuestionDraftText(e.target.value)}
                  placeholder="輸入你想問老師的問題..."
                  className="mb-2.5 w-full rounded-[8px] border p-2.5 text-xs outline-none"
                  style={{
                    backgroundColor: 'rgba(0, 0, 0, 0.28)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-bright)'
                  }}
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setQuestionDraftOpen(false)}
                    className="lumen-btn-ghost rounded-[7px] px-2.5 py-1 text-xs"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="lumen-btn-primary rounded-[7px] px-3 py-1 text-xs font-medium"
                  >
                    送出提問
                  </button>
                </div>
              </form>
            )}

            {/* Inline Annotation Composer Popover */}
            {annotationDraftOpen && (
              <form
                onSubmit={handleCreateAnnotation}
                className="lumen-surface absolute right-4 bottom-4 z-30 w-80 rounded-[12px] p-3.5 shadow-2xl"
              >
                <div className="mb-2 flex items-center justify-between text-xs font-medium">
                  <span style={{ color: 'var(--text-bright)' }}>新增程式碼註解留言</span>
                  <button
                    type="button"
                    onClick={() => setAnnotationDraftOpen(false)}
                    className="rounded p-0.5 opacity-65 hover:bg-white/10 hover:opacity-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <textarea
                  rows={3}
                  autoFocus
                  value={annotationDraftText}
                  onChange={(e) => setAnnotationDraftText(e.target.value)}
                  placeholder="輸入要提醒學生的重點或註解..."
                  className="mb-2.5 w-full rounded-[8px] border p-2.5 text-xs outline-none"
                  style={{
                    backgroundColor: 'rgba(0, 0, 0, 0.28)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-bright)'
                  }}
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAnnotationDraftOpen(false)}
                    className="lumen-btn-ghost rounded-[7px] px-2.5 py-1 text-xs"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="lumen-btn-primary rounded-[7px] px-3 py-1 text-xs font-medium"
                  >
                    送出註解
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>

        {/* Resizer (Desktop) */}
        <div
          onMouseDown={() => {
            draggingRef.current = true;
          }}
          className="hidden w-1 shrink-0 cursor-col-resize rounded-full transition hover:bg-white/20 lg:block"
        />

        {/* Right: Test Cases / Custom Input / Annotations / Teaching Notes */}
        <section className="min-h-0 flex-1">
          <RightPanel
            activeTab={rightTab}
            setActiveTab={setRightTab}
            testCases={testCases}
            onAddTestCase={handleAddTestCase}
            onUpdateTestCase={handleUpdateTestCase}
            onDeleteTestCase={handleDeleteTestCase}
            onRunAllTests={handleRunAllTests}
            testResults={testResults}
            isRunningTests={isRunningTests}
            compileResult={compileResult}
            customInput={customInput}
            setCustomInput={setCustomInput}
            onRunCustom={handleRunCustom}
            customResult={customResult}
            isRunningCustom={isRunningCustom}
            notesList={notesList}
            activeNoteId={activeNoteId}
            activeNoteYText={activeNoteYText}
            onSelectNote={setActiveNoteId}
            onAddNote={handleAddNote}
            onDeleteNote={handleDeleteNote}
            onToggleNoteLock={handleToggleNoteLock}
            awareness={yjsBundle.provider.awareness}
            settings={settings}
            onToggleShowAnnotations={() =>
              updateSettings({ showAnnotations: !settings.showAnnotations })
            }
            annotations={resolvedAnnotations}
            activeAnnotationId={activeAnnotationId}
            onJumpToAnnotation={handleJumpToAnnotation}
            onToggleResolveAnnotation={handleToggleResolveAnnotation}
            onDeleteAnnotation={handleDeleteAnnotation}
            questions={resolvedQuestions}
            activeQuestionId={activeQuestionId}
            onJumpToQuestion={handleJumpToQuestion}
            onToggleResolveQuestion={handleToggleResolveQuestion}
            onDeleteQuestion={handleDeleteQuestion}
            onReplyQuestion={handleReplyQuestion}
            accountId={accountId}
            userRole={userRole}
            readOnly={false}
          />
        </section>
      </main>

      {/* New File Modal */}
      {newFileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreateFile}
            className="lumen-surface w-full max-w-sm rounded-[14px] p-5 shadow-2xl"
            style={{ color: 'var(--text-bright)' }}
          >
            <span className="font-label block text-[10px]" style={{ color: 'var(--text-muted)' }}>
              NEW BUFFER
            </span>
            <h3 className="font-display mb-3 text-sm font-bold">新增 C++ 檔案分頁</h3>
            <input
              type="text"
              autoFocus
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              placeholder={`例如：solution.cpp（留空則為 file${files.length + 1}.cpp）`}
              className="mb-4 w-full rounded-[8px] border px-3 py-2 font-mono text-xs outline-none"
              style={{
                backgroundColor: 'rgba(0, 0, 0, 0.28)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-bright)'
              }}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewFileModalOpen(false)}
                className="lumen-btn-ghost rounded-[8px] px-3 py-1.5 text-xs"
              >
                取消
              </button>
              <button
                type="submit"
                className="lumen-btn-primary rounded-[8px] px-4 py-1.5 text-xs font-medium"
              >
                建立檔案
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Account Switcher Modal */}
      {accountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSwitchAccount}
            className="lumen-surface w-full max-w-sm rounded-[14px] p-5 shadow-2xl"
            style={{ color: 'var(--text-bright)' }}
          >
            <span className="font-label block text-[10px]" style={{ color: 'var(--text-muted)' }}>
              ACCOUNT PROFILE
            </span>
            <h3 className="font-display mb-1 text-sm font-bold">登入 / 切換帳號</h3>
            <p className="mb-3 text-xs" style={{ color: 'var(--text-muted)' }}>
              每個帳號都會獨立保存自己的「預設 C++ 模板」與「主題/字型設定」。
            </p>
            <input
              type="text"
              autoFocus
              value={accountDraft}
              onChange={(e) => setAccountDraft(e.target.value)}
              placeholder="輸入帳號 ID（例如：alice、teacher_lin）"
              className="mb-4 w-full rounded-[8px] border px-3 py-2 font-mono text-xs outline-none"
              style={{
                backgroundColor: 'rgba(0, 0, 0, 0.28)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-bright)'
              }}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAccountModalOpen(false)}
                className="lumen-btn-ghost rounded-[8px] px-3 py-1.5 text-xs"
              >
                取消
              </button>
              <button
                type="submit"
                className="lumen-btn-primary rounded-[8px] px-4 py-1.5 text-xs font-medium"
              >
                切換帳號
              </button>
            </div>
          </form>
        </div>
      )}

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        accountId={accountId}
        onOpenAccountModal={() => {
          setAccountDraft(accountId);
          setAccountModalOpen(true);
        }}
        settings={settings}
        onUpdateSettings={updateSettings}
        compilerFlags={compilerFlags}
        onUpdateCompilerFlags={updateCompilerFlags}
        isLocked={isEditorReadOnly || userRole === 'student'}
      />
    </div>
  );
}
