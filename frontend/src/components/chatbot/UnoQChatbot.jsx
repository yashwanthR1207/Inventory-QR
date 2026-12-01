import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cpu, RefreshCw, RotateCcw, Send, Settings, Trash2, X } from 'lucide-react';
import { UnoQMascot } from './UnoQMascot';
import {
  fetchLiveInventorySnapshot,
  fetchUnoQStatus,
  getSavedUnoQBoardConfig,
  saveUnoQBoardConfig,
  sendUnoQMessage,
} from '../../services/unoQAssistant';

const POS_STORAGE_KEY = 'unoq_mascot_pos_v1';
const VIEWPORT_MARGIN = 14;
const DRAG_THRESHOLD_PX = 6;

const QUICK_PROMPTS = [
  'Stock summary',
  'Low stock alerts',
  'Expiring soon',
  'Recent activity',
];

const INITIAL_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  content:
    "Hi! I'm **Uno Q AI**, connected to your **Arduino UNO Q Edge AI** board & live StockQR inventory. Drag me anywhere on screen or click to chat!",
  source: 'uno-q-edge-ai',
};

const QR_ID_REGEX = /(INV-\d{4}-\d{6})/g;
const BOLD_REGEX = /(\*\*[^*]+\*\*)/g;

function getMascotDimensions() {
  const isSmallScreen = typeof window !== 'undefined' && window.innerWidth <= 768;
  const size = isSmallScreen ? 90 : 114;
  return {
    size,
    width: size + 8,
    height: Math.round((size * 134) / 120) + 8,
  };
}

function clampPosition(x, y, dims) {
  if (typeof window === 'undefined') return { x: 24, y: 24 };
  const maxX = Math.max(VIEWPORT_MARGIN, window.innerWidth - dims.width - VIEWPORT_MARGIN);
  const maxY = Math.max(VIEWPORT_MARGIN, window.innerHeight - dims.height - VIEWPORT_MARGIN);
  return {
    x: Math.min(Math.max(VIEWPORT_MARGIN, x), maxX),
    y: Math.min(Math.max(VIEWPORT_MARGIN, y), maxY),
  };
}

function getInitialPosition(dims) {
  if (typeof window === 'undefined') return { x: 24, y: 24 };
  try {
    const saved = localStorage.getItem(POS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        return clampPosition(parsed.x, parsed.y, dims);
      }
    }
  } catch {
    // Fallback to default corner
  }
  return clampPosition(
    window.innerWidth - dims.width - 22,
    window.innerHeight - dims.height - 20,
    dims
  );
}

function renderInlineFormatting(text, onOpenQr) {
  return text.split(BOLD_REGEX).map((segment, idx) => {
    if (segment.startsWith('**') && segment.endsWith('**')) {
      return <strong key={idx}>{segment.slice(2, -2)}</strong>;
    }

    return segment.split(QR_ID_REGEX).map((part, subIdx) => {
      if (/^INV-\d{4}-\d{6}$/.test(part)) {
        return (
          <button
            key={`${idx}-${subIdx}`}
            type="button"
            className="unoq-qr-link"
            onClick={() => onOpenQr(part)}
          >
            {part}
          </button>
        );
      }
      return <Fragment key={`${idx}-${subIdx}`}>{part}</Fragment>;
    });
  });
}

export const UnoQChatbot = () => {
  const navigate = useNavigate();
  const [dims, setDims] = useState(getMascotDimensions);
  const [position, setPosition] = useState(() => getInitialPosition(getMascotDimensions()));
  const [isDragging, setIsDragging] = useState(false);

  const [isOpen, setIsOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);

  const savedBoard = getSavedUnoQBoardConfig();
  const [boardUrl, setBoardUrl] = useState(savedBoard?.url || '');
  const [boardModel, setBoardModel] = useState(savedBoard?.model || 'qwen3.5:0.8b');
  const [isSavingBoard, setIsSavingBoard] = useState(false);

  const [unoQStatus, setUnoQStatus] = useState({
    configured: false,
    reachable: false,
    mode: 'smart-fallback',
    model: 'qwen3.5:0.8b',
  });
  const [snapshot, setSnapshot] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const dragStateRef = useRef(null);

  const refreshContext = useCallback(async () => {
    setIsRefreshing(true);
    const [statusData, inventoryData] = await Promise.all([
      fetchUnoQStatus(),
      fetchLiveInventorySnapshot(),
    ]);
    setUnoQStatus(statusData);
    if (statusData.boardUrl && !boardUrl) {
      setBoardUrl(statusData.boardUrl);
    }
    if (statusData.model) {
      setBoardModel(statusData.model);
    }
    setSnapshot(inventoryData);
    setIsRefreshing(false);
    return inventoryData;
  }, [boardUrl]);

  // Sync saved board config once on mount if user saved a custom UNO Q URL earlier
  useEffect(() => {
    const saved = getSavedUnoQBoardConfig();
    if (saved?.url) {
      saveUnoQBoardConfig(saved).then((status) => {
        setUnoQStatus(status);
      });
    } else {
      fetchUnoQStatus().then((status) => setUnoQStatus(status));
    }
  }, []);

  // Keep mascot inside viewport on resize
  useEffect(() => {
    const onResize = () => {
      const nextDims = getMascotDimensions();
      setDims(nextDims);
      setPosition((prev) => clampPosition(prev.x, prev.y, nextDims));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (isOpen) {
      refreshContext();
      setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [isOpen, refreshContext]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  // Drag handlers for movable clay mascot
  const handlePointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();

    const startX = e.clientX;
    const startY = e.clientY;
    const originX = position.x;
    const originY = position.y;
    let moved = false;

    dragStateRef.current = { moved: false };

    const handlePointerMove = (moveEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
        moved = true;
        dragStateRef.current.moved = true;
        setIsDragging(true);
      }
      if (moved) {
        const nextPos = clampPosition(originX + dx, originY + dy, dims);
        setPosition(nextPos);
      }
    };

    const handlePointerUp = (upEvent) => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      setIsDragging(false);

      if (moved) {
        const finalPos = clampPosition(
          originX + (upEvent.clientX - startX),
          originY + (upEvent.clientY - startY),
          dims
        );
        setPosition(finalPos);
        try {
          localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(finalPos));
        } catch {
          // Ignore storage failures
        }
      } else {
        setIsOpen((prev) => !prev);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
  };

  const resetMascotPosition = () => {
    const defaultPos = clampPosition(
      window.innerWidth - dims.width - 22,
      window.innerHeight - dims.height - 20,
      dims
    );
    setPosition(defaultPos);
    try {
      localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(defaultPos));
    } catch {
      // Ignore storage failures
    }
  };

  const handleSaveBoardConfig = async (e) => {
    e.preventDefault();
    setIsSavingBoard(true);
    const status = await saveUnoQBoardConfig({
      url: boardUrl.trim(),
      model: boardModel.trim() || 'qwen3.5:0.8b',
    });
    setUnoQStatus(status);
    setIsSavingBoard(false);
    if (status.reachable) {
      setShowSettings(false);
    }
  };

  const handleSend = async (promptText) => {
    const text = (promptText ?? input).trim();
    if (!text || isSending) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (promptText == null) setInput('');
    setIsSending(true);

    try {
      const latestSnapshot = snapshot || (await refreshContext());
      const history = nextMessages
        .filter((m) => m.id !== 'welcome')
        .slice(-8)
        .map(({ role, content }) => ({ role, content }));

      const result = await sendUnoQMessage({
        message: text,
        history,
        inventoryContext: latestSnapshot,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: 'assistant',
          content: result.reply || 'No response received from Uno Q AI.',
          source: result.source,
          note: result.note,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleOpenQr = (qrId) => {
    navigate(`/product/${qrId}`);
  };

  const openUpward =
    typeof window === 'undefined' ? true : position.y > window.innerHeight * 0.45;
  const alignRight =
    typeof window === 'undefined' ? true : position.x > window.innerWidth * 0.5;

  const statusText = unoQStatus.reachable
    ? 'Arduino UNO Q Connected'
    : unoQStatus.configured
      ? 'UNO Q Offline (Fallback)'
      : 'Smart Fallback';

  return (
    <div
      className="unoq-widget"
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        width: `${dims.width}px`,
        height: `${dims.height}px`,
      }}
    >
      {isOpen && (
        <section
          className={[
            'unoq-panel',
            openUpward ? 'open-up' : 'open-down',
            alignRight ? 'align-right' : 'align-left',
          ].join(' ')}
          aria-label="Uno Q AI Chatbot"
        >
          <header className="unoq-panel-header">
            <div className="unoq-panel-identity">
              <div className="unoq-header-avatar">
                <UnoQMascot size={34} isThinking={isSending} showShadow={false} />
              </div>
              <div>
                <div className="unoq-panel-title">Uno Q AI</div>
                <div className="unoq-panel-subtitle">
                  <span
                    className={`unoq-status-dot ${
                      unoQStatus.reachable
                        ? 'is-live'
                        : unoQStatus.configured
                          ? 'is-offline'
                          : 'is-fallback'
                    }`}
                  />
                  <span>{statusText}</span>
                  {snapshot?.summary && (
                    <span>• {snapshot.summary.totalProducts} items</span>
                  )}
                </div>
              </div>
            </div>

            <div className="unoq-panel-actions">
              <button
                type="button"
                className={`unoq-icon-btn ${showSettings ? 'is-active' : ''}`}
                onClick={() => setShowSettings((prev) => !prev)}
                title="Arduino UNO Q Edge AI board settings"
                aria-label="Board settings"
              >
                <Settings size={14} />
              </button>
              <button
                type="button"
                className="unoq-icon-btn"
                onClick={resetMascotPosition}
                title="Reset mascot to bottom-right"
                aria-label="Reset mascot position"
              >
                <RotateCcw size={14} />
              </button>
              <button
                type="button"
                className="unoq-icon-btn"
                onClick={refreshContext}
                title="Refresh live Supabase inventory & board status"
                aria-label="Refresh context"
                disabled={isRefreshing}
              >
                <RefreshCw size={14} className={isRefreshing ? 'unoq-spin' : ''} />
              </button>
              <button
                type="button"
                className="unoq-icon-btn"
                onClick={() => setMessages([INITIAL_MESSAGE])}
                title="Clear chat"
                aria-label="Clear chat"
              >
                <Trash2 size={14} />
              </button>
              <button
                type="button"
                className="unoq-icon-btn"
                onClick={() => setIsOpen(false)}
                title="Minimize"
                aria-label="Close Uno Q AI chat"
              >
                <X size={15} />
              </button>
            </div>
          </header>

          {showSettings && (
            <form className="unoq-board-settings" onSubmit={handleSaveBoardConfig}>
              <div className="unoq-board-heading">
                <Cpu size={14} />
                <span>Arduino UNO Q Edge AI Connection</span>
              </div>
              <div className="unoq-board-fields">
                <input
                  type="url"
                  className="form-control unoq-input"
                  value={boardUrl}
                  onChange={(e) => setBoardUrl(e.target.value)}
                  placeholder="http://uno-q.local:5000/api/chat"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    className="form-control unoq-input"
                    value={boardModel}
                    onChange={(e) => setBoardModel(e.target.value)}
                    placeholder="qwen3.5:0.8b"
                  />
                  <button
                    type="submit"
                    className="btn btn-primary"
                    style={{ padding: '0.4rem 0.75rem', fontSize: '0.76rem', whiteSpace: 'nowrap' }}
                    disabled={isSavingBoard}
                  >
                    {isSavingBoard ? 'Testing...' : 'Connect'}
                  </button>
                </div>
              </div>
              {unoQStatus.error && (
                <div className="unoq-board-error">{unoQStatus.error}</div>
              )}
            </form>
          )}

          <div className="unoq-messages">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`unoq-msg ${msg.role === 'user' ? 'unoq-msg-user' : 'unoq-msg-bot'}`}
              >
                <div className="unoq-msg-bubble">
                  {msg.content.split('\n').map((line, i) => (
                    <p key={i}>{renderInlineFormatting(line, handleOpenQr)}</p>
                  ))}
                  {msg.note && <div className="unoq-msg-note">{msg.note}</div>}
                </div>
              </div>
            ))}

            {isSending && (
              <div className="unoq-msg unoq-msg-bot">
                <div className="unoq-msg-bubble unoq-typing">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="unoq-quick-prompts">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="unoq-chip"
                onClick={() => handleSend(prompt)}
                disabled={isSending}
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            className="unoq-input-row"
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
          >
            <input
              ref={inputRef}
              type="text"
              className="form-control unoq-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Uno Q AI about inventory..."
              disabled={isSending}
            />
            <button
              type="submit"
              className="btn btn-primary unoq-send-btn"
              disabled={isSending || !input.trim()}
              aria-label="Send message"
            >
              <Send size={15} />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className={`unoq-launcher ${isOpen ? 'is-open' : ''} ${isDragging ? 'is-dragging' : ''}`}
        onPointerDown={handlePointerDown}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen((prev) => !prev);
          }
        }}
        aria-label={isOpen ? 'Close Uno Q AI Assistant' : 'Open Uno Q AI Assistant (drag to move)'}
        title="Drag to move • Click to chat with Uno Q AI"
      >
        <span className="unoq-launcher-badge">
          <span
            className={`unoq-status-dot ${
              unoQStatus.reachable
                ? 'is-live'
                : unoQStatus.configured
                  ? 'is-offline'
                  : 'is-fallback'
            }`}
          />
          Uno Q Edge AI
        </span>
        <UnoQMascot
          size={dims.size}
          isThinking={isSending}
          isDragging={isDragging}
          showShadow={true}
        />
      </button>
    </div>
  );
};
