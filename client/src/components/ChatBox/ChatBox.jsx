import { useState, useEffect, useRef, memo, useCallback, useMemo } from "react";
import "./ChatBox.css";
import { API_ENDPOINTS, API_BASE_URL } from "../../config/api";
import SoundWave from "../SoundWave/SoundWave";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import { useVoiceInput } from "../../hooks/useVoiceInput";
import {
  SpeakerIcon,
  FullscreenIcon,
  AttachIcon,
  MicIcon,
  SendIcon,
} from "./icons";
// User text color options
const USER_COLORS = {
  magenta: {
    color: "#ff44dd",
    glow: "rgba(255, 68, 221, 0.4)",
    border: "rgba(255, 68, 221, 0.6)",
  },
  white: {
    color: "#ffffff",
    glow: "rgba(255, 255, 255, 0.3)",
    border: "rgba(255, 255, 255, 0.5)",
  },
  blue: {
    color: "#00d4ff",
    glow: "rgba(0, 212, 255, 0.4)",
    border: "rgba(0, 212, 255, 0.6)",
  },
};

// Speaker icon SVG component
// Memoized message row — only re-renders when its own props change
const MessageRow = memo(function MessageRow({
  msg,
  index,
  playingMessageIndex,
  playMessage,
}) {
  const userStyle =
    msg.sender === "user"
      ? {
          "--user-text-color": USER_COLORS[msg.color || "magenta"].color,
          "--user-glow-color": USER_COLORS[msg.color || "magenta"].glow,
        }
      : undefined;

  const bubbleStyle =
    msg.sender === "user"
      ? {
          "--user-text-color": USER_COLORS[msg.color || "magenta"].color,
          "--user-glow-color": USER_COLORS[msg.color || "magenta"].glow,
          "--user-border-color": USER_COLORS[msg.color || "magenta"].border,
          color: USER_COLORS[msg.color || "magenta"].color,
        }
      : undefined;

  const formattedTime = useMemo(() => {
    if (!msg.timestamp) return "";
    return new Date(msg.timestamp).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  }, [msg.timestamp]);

  const isPlaying = playingMessageIndex === index;
  // Toggle for the persistent "thought process" dropdown on AI messages
  const [showThinking, setShowThinking] = useState(false);

  return (
    <div className={`message-row ${msg.sender}`}>
      <span className={`timestamp-node ${msg.sender}`} style={userStyle}>
        <span className="timestamp-dot"></span>
        <span className="timestamp-text">{formattedTime}</span>
      </span>
      <div
        className={`message-bubble ${msg.sender === "user" ? "user" : "ai"} ${isPlaying ? "speaking" : ""}`}
        style={bubbleStyle}
      >
        {msg.sender === "ai" && <div className="aurora-shader"></div>}
        {msg.imagePreview && (
          <img
            src={msg.imagePreview}
            alt="attached"
            className="message-image-preview"
          />
        )}
        {msg.sender === "ai" ? (
          <>
            {/* Persistent thought-process dropdown — appears once the answer is in
                and there's saved thinking. Collapsed by default; click to read it.
                Stays available during AND after the response, doesn't vanish. */}
            {msg.thinking && msg.text && (
              <div className="thinking-toggle-wrap">
                <button
                  type="button"
                  className="thinking-toggle"
                  onClick={() => setShowThinking((v) => !v)}
                  aria-expanded={showThinking}
                >
                  <span className="tt-tri" aria-hidden="true">
                    ▶
                  </span>
                  {showThinking ? "Hide" : "Show"} thought process
                </button>
                {showThinking && (
                  <div className="message-thinking">{msg.thinking}</div>
                )}
              </div>
            )}
            {msg.streaming && !msg.text ? (
              msg.thinking ? (
                // Extended thinking is streaming — show it live instead of a blank wait
                <div className="message-thinking">
                  <span aria-hidden="true">💭 </span>
                  {msg.thinking}
                </div>
              ) : (
                // Waiting for the first delta — show processing dots, not an empty box
                <span className="thinking-dots" aria-label="Pneuma is thinking">
                  <span></span>
                  <span></span>
                  <span></span>
                  <span></span>
                </span>
              )
            ) : (
              <div className="message-text">
                <ReactMarkdown rehypePlugins={[rehypeHighlight]}>
                  {msg.text}
                </ReactMarkdown>
              </div>
            )}
          </>
        ) : (
          <span className="message-text">{msg.text}</span>
        )}
        {msg.sender === "ai" && (
          <div className="message-audio-controls">
            <SoundWave isPlaying={isPlaying} barCount={5} />
            <button
              className={`speaker-btn ${isPlaying ? "playing" : ""}`}
              onClick={() => playMessage(msg.text, index)}
              title={isPlaying ? "Stop" : "Listen"}
            >
              <SpeakerIcon playing={isPlaying} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

function ChatBox({
  onProcessingChange,
  onMoodLightChange,
  conversationId,
  onNewConversation,
}) {
  // Fullscreen toggle state
  const [isFullscreen, setIsFullscreen] = useState(false);
  /*
    messages: array that stores all chat messages
    setMessages: function to update the messages array
  */
  const [messages, setMessages] = useState([
    {
      sender: "ai",
      text: "Hey Pablo, I'm Pneuma. Talk to me. ",
      timestamp: new Date().toISOString(),
    },
  ]);

  // Track which conversation is currently loaded
  const [loadedConversationId, setLoadedConversationId] = useState(null);

  // Load conversation when conversationId changes
  useEffect(() => {
    const loadConversation = async () => {
      if (!conversationId) return;

      // If same conversation, don't reload
      if (conversationId === loadedConversationId) return;

      // Don't wipe messages while a response is streaming
      if (isStreaming.current) return;

      // Keep the outgoing session id synced to the loaded conversation, so
      // continuing it always sends the right id (never a stale/empty one that
      // would fork a new, context-less session on the server).
      sessionIdRef.current = conversationId;

      // If it's a new conversation (starts with 'conv-'), try to load it
      // If it doesn't exist on server yet, start fresh
      try {
        const res = await fetch(
          `${API_BASE_URL}/conversations/${conversationId}`,
        );
        if (res.ok) {
          const data = await res.json();
          isLoadingConversation.current = true;
          if (data.messages?.length > 0) {
            setMessages(data.messages);
          } else {
            // Conversation exists but has no messages - start fresh
            setMessages([
              { sender: "ai", text: "Hey Pablo, I'm Pneuma. Talk to me. " },
            ]);
          }
        } else {
          // Conversation doesn't exist on server - it's a new one, start fresh
          isLoadingConversation.current = true;
          setMessages([
            { sender: "ai", text: "Hey Pablo, I'm Pneuma. Talk to me. " },
          ]);
        }
        setLoadedConversationId(conversationId);
      } catch (error) {
        console.error("Failed to load conversation:", error);
        // On error, start fresh
        isLoadingConversation.current = true;
        setMessages([
          { sender: "ai", text: "Hey Pablo, I'm Pneuma. Talk to me. " },
        ]);
        setLoadedConversationId(conversationId);
      }
    };
    loadConversation();
  }, [conversationId, loadedConversationId]);

  /*
    input: value of the text box
    setInput: function to update the text box value
  */
  const [input, setInput] = useState("");
  const { isRecording, startRecording, stopRecording, discardVoice } =
    useVoiceInput((transcript) => setInput(transcript));

  /*
    userColor: selected color theme for user messages
  */
  const [userColor, setUserColor] = useState("magenta");

  /*
    attachedImage: { file, previewUrl } — image staged for the next send
  */
  const [attachedImage, setAttachedImage] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const imageInputRef = useRef(null);

  /*
    messagesEndRef: reference to scroll to bottom of messages
  */
  const messagesEndRef = useRef(null);

  /*
    textareaRef: reference for auto-resizing textarea
  */
  const textareaRef = useRef(null);

  /*
    playingMessageIndex: tracks which message is currently being spoken
  */
  const [playingMessageIndex, setPlayingMessageIndex] = useState(null);
  const audioRef = useRef(null);

  /*
    playMessage: sends text to TTS endpoint and plays audio
  */
  const playMessage = useCallback(
    async (text, index) => {
      // If already playing this message, stop it
      if (playingMessageIndex === index && audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
        setPlayingMessageIndex(null);
        return;
      }

      // Stop any currently playing audio
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }

      try {
        setPlayingMessageIndex(index);

        const response = await fetch(API_ENDPOINTS.tts, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });

        if (!response.ok) {
          console.error("TTS request failed");
          setPlayingMessageIndex(null);
          return;
        }

        const audioBlob = await response.blob();
        const audioUrl = URL.createObjectURL(audioBlob);
        const audio = new Audio(audioUrl);
        audioRef.current = audio;

        audio.onended = () => {
          setPlayingMessageIndex(null);
          URL.revokeObjectURL(audioUrl);
          audioRef.current = null;
        };

        audio.onerror = (e) => {
          console.error("Audio playback error:", e);
          setPlayingMessageIndex(null);
          URL.revokeObjectURL(audioUrl);
          audioRef.current = null;
        };

        // Await play() - browsers can reject it
        await audio.play().catch((err) => {
          console.error("Audio play failed:", err);
          setPlayingMessageIndex(null);
          URL.revokeObjectURL(audioUrl);
          audioRef.current = null;
        });
      } catch (error) {
        console.error("TTS error:", error);
        setPlayingMessageIndex(null);
      }
    },
    [playingMessageIndex],
  );

  /*
    autoResizeTextarea: adjusts textarea height based on content
  */
  const autoResizeTextarea = () => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      // Grow with the content up to ~40% of the viewport (roughly the chat area),
      // then stop growing and let it scroll internally.
      const maxHeight = Math.round(window.innerHeight * 0.4);
      textarea.style.height = Math.min(textarea.scrollHeight, maxHeight) + "px";
      textarea.style.overflowY =
        textarea.scrollHeight > maxHeight ? "auto" : "hidden";
    }
  };

  /*
    resetTextareaHeight: resets textarea to single line
  */
  const resetTextareaHeight = () => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      textarea.style.overflowY = "hidden";
    }
  };

  // Resize the textarea whenever the input changes — covers typing, paste, AND
  // live voice transcription (all of them flow through `input`).
  useEffect(() => {
    autoResizeTextarea();
  }, [input]);

  // Track if scroll should be instant (first render or conversation load)
  const isFirstRender = useRef(true);
  const isLoadingConversation = useRef(false);
  // Prevent loadConversation from wiping messages while a stream is active
  const isStreaming = useRef(false);
  const sessionIdRef = useRef(null);
  // Whether the user has scrolled up away from the bottom
  const userScrolledUp = useRef(false);
  const messagesContainerRef = useRef(null);

  /*
    scrollToBottom: scrolls to the bottom of messages
    - instant on first load or conversation switch (no disorienting animation)
    - smooth on new messages
  */
  const scrollToBottom = (instant = false) => {
    messagesEndRef.current?.scrollIntoView({
      behavior: instant ? "instant" : "smooth",
    });
  };

  // Track scroll position and restore it on container resize
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;

    // Distance from bottom, kept up-to-date by the scroll handler
    let distanceFromBottom = 0;

    const handleScroll = () => {
      distanceFromBottom =
        container.scrollHeight - container.scrollTop - container.clientHeight;
      // Consider "at bottom" if within 80px
      userScrolledUp.current = distanceFromBottom > 80;
    };

    // On resize, restore the same distance-from-bottom so the view doesn't jump
    const observer = new ResizeObserver(() => {
      const target =
        container.scrollHeight - container.clientHeight - distanceFromBottom;
      container.scrollTop = Math.max(0, target);
    });

    container.addEventListener("scroll", handleScroll, { passive: true });
    observer.observe(container);
    return () => {
      container.removeEventListener("scroll", handleScroll);
      observer.disconnect();
    };
  }, []);

  /*
    useEffect: scroll to bottom when messages change
    - skips auto-scroll if the user has scrolled up (let them read)
    - always scrolls on first render, conversation load, or when user sends a message
  */
  useEffect(() => {
    if (isFirstRender.current || isLoadingConversation.current) {
      // First render or conversation load: instant, no animation
      scrollToBottom(true);
      isFirstRender.current = false;
      isLoadingConversation.current = false;
    } else if (!userScrolledUp.current) {
      // New chunk or message: only scroll if user is already at the bottom
      scrollToBottom(false);
    }
  }, [messages]);

  // Prevent browser navigating away when file is dropped outside the drop zone
  useEffect(() => {
    const preventNav = (e) => {
      if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
    };
    document.addEventListener("dragover", preventNav);
    return () => document.removeEventListener("dragover", preventNav);
  }, []);

  /*
    handleSend():
    Runs when you click "Send" or press Enter.
    1. Adds user message immediately.
    2. Opens SSE stream to /chat — text appears word-by-word as Claude generates it.
    3. On "done" event, finalizes the message and leaves one mood light lit.
  */
  function attachImageFile(file) {
    if (!file || !file.type.startsWith("image/")) return;
    if (attachedImage?.previewUrl)
      URL.revokeObjectURL(attachedImage.previewUrl);
    setAttachedImage({ file, previewUrl: URL.createObjectURL(file) });
  }

  function clearAttachedImage() {
    // Do NOT revoke here — the blob URL may still be needed by a message bubble
    // in the messages array. It will be GC'd when the page unloads.
    setAttachedImage(null);
    if (imageInputRef.current) imageInputRef.current.value = "";
  }

  function handleImageInputChange(e) {
    attachImageFile(e.target.files?.[0]);
  }

  function handleDragOver(e) {
    e.preventDefault();
    setIsDragOver(true);
  }

  function handleDragLeave() {
    setIsDragOver(false);
  }

  function handleDrop(e) {
    e.preventDefault();
    setIsDragOver(false);
    attachImageFile(e.dataTransfer.files?.[0]);
  }

  async function handleSend() {
    if (!input.trim() && !attachedImage) return;

    const messageText = input.trim();
    const imageToSend = attachedImage;
    setInput("");
    resetTextareaHeight();
    discardVoice(); // stop the mic + drop any pending transcript so it can't re-fill the box
    clearAttachedImage();
    userScrolledUp.current = false;

    setMessages((prev) => [
      ...prev,
      {
        sender: "user",
        text: messageText,
        imagePreview: imageToSend?.previewUrl ?? null,
        timestamp: new Date().toISOString(),
        color: userColor,
      },
    ]);

    onProcessingChange?.(true);
    // CASCADE: while Pneuma is thinking, light the 4 dots in a loop (decorative,
    // every 200ms) so the indicator feels alive. This is cleared on "done" below,
    // where the server's tone picks the ONE dot that stays lit.
    const moodLights = ["memory", "archetype", "reflection", "synthesis"];
    let moodLightIndex = 0;
    const moodLightCycle = setInterval(() => {
      onMoodLightChange?.(moodLights[moodLightIndex % moodLights.length]);
      moodLightIndex++;
    }, 200);

    // Add a placeholder AI message that we'll build up chunk by chunk
    const aiMsgIndex = { current: null };
    setMessages((prev) => {
      aiMsgIndex.current = prev.length;
      return [
        ...prev,
        {
          sender: "ai",
          text: "",
          timestamp: new Date().toISOString(),
          streaming: true,
        },
      ];
    });

    try {
      isStreaming.current = true;
      let fetchOptions;
      // conversationId is the persisted id (survives refreshes/restarts);
      // sessionIdRef is only a fallback for the rare case it isn't set yet.
      const outgoingSessionId = conversationId ?? sessionIdRef.current;
      if (imageToSend) {
        const form = new FormData();
        form.append("message", messageText ?? "");
        if (outgoingSessionId) form.append("sessionId", outgoingSessionId);
        form.append("image", imageToSend.file);
        fetchOptions = { method: "POST", body: form };
      } else {
        fetchOptions = {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: messageText,
            sessionId: outgoingSessionId,
          }),
        };
      }
      const response = await fetch(API_ENDPOINTS.chat, fetchOptions);

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop(); // keep incomplete line in buffer

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          let event;
          try {
            event = JSON.parse(line.slice(6));
          } catch {
            continue;
          }

          if (event.type === "chunk") {
            setMessages((prev) => {
              const next = [...prev];
              const idx = aiMsgIndex.current;
              if (idx !== null && next[idx]) {
                next[idx] = { ...next[idx], text: next[idx].text + event.text };
              }
              return next;
            });
          } else if (event.type === "thinking") {
            // Extended-thinking delta — accumulate in its own field so it can show
            // live while we wait for the answer (see render: streaming && !text).
            setMessages((prev) => {
              const next = [...prev];
              const idx = aiMsgIndex.current;
              if (idx !== null && next[idx]) {
                next[idx] = {
                  ...next[idx],
                  thinking: (next[idx].thinking || "") + event.text,
                };
              }
              return next;
            });
          } else if (event.type === "reset") {
            // Eval triggered regeneration — clear the in-progress message AND the
            // stale thinking, so the retry shows dots, not last attempt's reasoning.
            setMessages((prev) => {
              const next = [...prev];
              const idx = aiMsgIndex.current;
              if (idx !== null && next[idx]) {
                next[idx] = { ...next[idx], text: "", thinking: "" };
              }
              return next;
            });
          } else if (event.type === "done") {
            isStreaming.current = false;
            // FINAL: stop the cascade and leave ONE dot lit — the server's
            // modeToMoodLight table mapped this reply's tone to event.moodLight
            // (casual → null → no dot).
            clearInterval(moodLightCycle);
            onMoodLightChange?.(event.moodLight || null);
            if (event.sessionId) {
              sessionIdRef.current = event.sessionId;
              // Adopt the server's REAL conversation id. Without this, the next
              // message keeps sending the stale frontend id (no suffix) and the
              // server forks a brand-new record — that's the history fragmenting.
              // Mark it loaded so this adoption doesn't trigger a refetch.
              if (event.sessionId !== conversationId) {
                setLoadedConversationId(event.sessionId);
                onNewConversation?.(event.sessionId);
              }
            }
            // Mark streaming complete
            setMessages((prev) => {
              const next = [...prev];
              const idx = aiMsgIndex.current;
              if (idx !== null && next[idx]) {
                next[idx] = { ...next[idx], streaming: false };
              }
              return next;
            });
            setTimeout(() => {
              onMoodLightChange?.(null);
              onProcessingChange?.(false);
            }, 1500);
          } else if (event.type === "error") {
            isStreaming.current = false;
            clearInterval(moodLightCycle);
            setMessages((prev) => {
              const next = [...prev];
              const idx = aiMsgIndex.current;
              if (idx !== null && next[idx]) {
                next[idx] = {
                  ...next[idx],
                  text: event.reply || "Something went sideways.",
                  streaming: false,
                };
              }
              return next;
            });
            onProcessingChange?.(false);
            onMoodLightChange?.(null);
          }
        }
      }
    } catch (error) {
      isStreaming.current = false;
      console.error("Error talking to backend:", error);
      clearInterval(moodLightCycle);
      onProcessingChange?.(false);
      onMoodLightChange?.(null);
      setMessages((prev) => {
        const next = [...prev];
        const idx = aiMsgIndex.current;
        if (idx !== null && next[idx]) {
          next[idx] = {
            ...next[idx],
            text: "Error: Could not reach server.",
            streaming: false,
          };
        }
        return next;
      });
    }
  }

  /*
    handleKeyDown:
    Enter sends message, Shift+Enter adds new line
  */
  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  }

  /*
    handleInputChange:
    Updates input and resizes textarea
  */
  function handleInputChange(event) {
    setInput(event.target.value);
    autoResizeTextarea();
  }

  return (
    <div
      className={`chat-wrapper${isFullscreen ? " fullscreen" : ""}`}
      style={{
        "--user-text-color": USER_COLORS[userColor].color,
        "--user-glow-color": USER_COLORS[userColor].glow,
        "--user-border-color": USER_COLORS[userColor].border,
      }}
    >
      <div className="chat-container">
        {/* FULLSCREEN TOGGLE BUTTON */}
        <button
          className={`fullscreen-toggle${isFullscreen ? " active" : ""}`}
          onClick={() => setIsFullscreen((f) => !f)}
          title={isFullscreen ? "Exit Fullscreen" : "Fullscreen Chat"}
        >
          <FullscreenIcon isFullscreen={isFullscreen} />
        </button>

        {/* COLOR PICKER */}
        <div className="color-picker">
          <span className="color-label">YOUR COLOR</span>
          <div className="color-options">
            <button
              className={`color-btn magenta ${userColor === "magenta" ? "active" : ""}`}
              onClick={() => setUserColor("magenta")}
              title="Magenta"
            />
            <button
              className={`color-btn white ${userColor === "white" ? "active" : ""}`}
              onClick={() => setUserColor("white")}
              title="White"
            />
            <button
              className={`color-btn blue ${userColor === "blue" ? "active" : ""}`}
              onClick={() => setUserColor("blue")}
              title="Electric Blue"
            />
          </div>
        </div>

        {/* MESSAGE LIST */}
        <div className="messages-container" ref={messagesContainerRef}>
          {messages.map((msg, index) => (
            <MessageRow
              key={index}
              msg={msg}
              index={index}
              playingMessageIndex={playingMessageIndex}
              playMessage={playMessage}
            />
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* INPUT AREA WRAPPER — drag handlers live here so drop works on both strip and input */}
        <div
          className="input-area-wrapper"
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {/* Hidden file input */}
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleImageInputChange}
          />
          {/* Image preview strip — sits above input-container, outside clip-path */}
          {attachedImage && (
            <div className="image-preview-strip">
              <img
                src={attachedImage.previewUrl}
                alt="preview"
                className="image-preview-thumb"
              />
              <button
                className="image-preview-remove"
                onClick={clearAttachedImage}
                title="Remove image"
              >
                ✕
              </button>
            </div>
          )}
          {/* INPUT + SEND BUTTON */}
          <div className={`input-container${isDragOver ? " drag-over" : ""}`}>
            {/* Attach image button */}
            <button
              className="attach-btn"
              onClick={() => imageInputRef.current?.click()}
              title="Attach image"
            >
              <AttachIcon />
            </button>
            <button
              className={`mic-btn${isRecording ? " recording" : ""}`}
              onClick={isRecording ? stopRecording : startRecording}
              title={isRecording ? "Stop recording" : "Speak"}
            >
              <MicIcon />
            </button>
            <textarea
              ref={textareaRef}
              className="chat-input"
              placeholder={
                isDragOver ? "Drop image here…" : "Talk to Pneuma..."
              }
              value={input}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              rows={1}
              style={{
                color: USER_COLORS[userColor]?.color,
                textShadow: `0 0 8px ${USER_COLORS[userColor]?.glow}, 0 0 15px ${USER_COLORS[userColor]?.glow}`,
              }}
            />
            <button className="send-button" onClick={handleSend}>
              <SendIcon />
              <span className="btn-scan"></span>
            </button>
          </div>
        </div>
        {/* end input-area-wrapper */}
      </div>
    </div>
  );
}

export default ChatBox;
