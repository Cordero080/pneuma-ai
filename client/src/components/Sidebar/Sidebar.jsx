import { useState, useRef, useEffect } from "react";
import "./Sidebar.css";
import ApiReference from "../ArchitectureDiagram/ApiReference/ApiReference";
import LearningCenter from "../ArchitectureDiagram/LearningCenter/LearningCenter";

function Sidebar({
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onDelete,
  onShowArchitecture,
  isArchitectureView,
  onBackToChat,
}) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [deletePopover, setDeletePopover] = useState(null); // { top, right } or null
  const lastClickedIndex = useRef(null);
  const sidebarRef = useRef(null);
  const popoverRef = useRef(null);

  // Drag-to-resize the sidebar. Updates the --sidebar-width CSS variable live;
  // the chat area re-flows automatically because it reads the same variable.
  const startResize = (e) => {
    e.preventDefault();
    const onMove = (ev) => {
      const w = Math.min(Math.max(ev.clientX, 180), 460); // clamp 180–460px
      document.documentElement.style.setProperty("--sidebar-width", `${w}px`);
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.body.style.userSelect = "";
    };
    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  };

  // Reset scroll position on resize to prevent header overflow
  useEffect(() => {
    const handleResize = () => {
      if (sidebarRef.current) {
        sidebarRef.current.scrollTop = 0;
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Close popover when clicking outside
  useEffect(() => {
    if (!deletePopover) return;
    const handleClickOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setDeletePopover(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [deletePopover]);

  // Sort conversations by ID (contains timestamp), most recent first
  const sortedConversations = [...conversations].sort((a, b) => {
    // Extract timestamp from ID format: conv-TIMESTAMP-random
    const getTimestamp = (id) => {
      const match = id?.match(/conv-(\d+)/);
      return match ? parseInt(match[1], 10) : 0;
    };
    return getTimestamp(b.id) - getTimestamp(a.id);
  });

  // Handle click with shift for multi-select
  const handleItemClick = (e, convId, index) => {
    if (e.shiftKey && lastClickedIndex.current !== null) {
      // Shift+click: select range
      const start = Math.min(lastClickedIndex.current, index);
      const end = Math.max(lastClickedIndex.current, index);
      const newSelected = new Set(selectedIds);
      for (let i = start; i <= end; i++) {
        newSelected.add(sortedConversations[i].id);
      }
      setSelectedIds(newSelected);
    } else if (e.ctrlKey || e.metaKey) {
      // Ctrl/Cmd+click: toggle single selection
      const newSelected = new Set(selectedIds);
      if (newSelected.has(convId)) {
        newSelected.delete(convId);
      } else {
        newSelected.add(convId);
      }
      setSelectedIds(newSelected);
      lastClickedIndex.current = index;
    } else {
      // Regular click: clear selection and select conversation
      setSelectedIds(new Set());
      lastClickedIndex.current = index;
      onSelect(convId);

      // Auto-close sidebar on mobile when conversation is selected
      if (window.innerWidth <= 768) {
        setIsCollapsed(true);
      }
    }
  };

  // Handle right-click for delete
  const handleContextMenu = (e, convId) => {
    e.preventDefault();
    e.stopPropagation();

    // If right-clicked item is not in selection, select only that one
    if (!selectedIds.has(convId)) {
      setSelectedIds(new Set([convId]));
    }

    // Anchor to the sidebar's left edge (not the click X) so the popover stays
    // INSIDE the sidebar width instead of floating out over the chat.
    setDeletePopover({ top: e.clientY, left: 12 });
  };

  // Confirm delete
  const confirmDelete = () => {
    if (onDelete) {
      selectedIds.forEach((id) => onDelete(id));
    }
    setSelectedIds(new Set());
    setDeletePopover(null);
  };

  // Cancel delete
  const cancelDelete = () => {
    setDeletePopover(null);
  };

  // Clear selection when clicking elsewhere
  const handleListClick = (e) => {
    if (e.target === e.currentTarget) {
      setSelectedIds(new Set());
    }
  };

  return (
    <>
      {/* Collapsed only: a small arrow tab on the edge to re-open the menu.
          When the menu is open, the close control lives at the top of the panel
          header instead (see .sidebar-close-arrow) — no obstructive mid-strip. */}
      {isCollapsed && (
        <button
          className="sidebar-toggle collapsed"
          onClick={() => setIsCollapsed(false)}
          aria-label="Expand sidebar"
        >
          ›
        </button>
      )}

      <div
        ref={sidebarRef}
        className={`sidebar ${isCollapsed ? "collapsed" : ""}`}
      >
        {!isCollapsed && (
          <div
            className="sidebar-resize-handle"
            onMouseDown={startResize}
            title="Drag to resize"
          />
        )}
        {!isCollapsed && (
          <>
            {/* Panel Header - Status Section */}
            <div className="panel-header">
              {/* Close arrow — top of the menu, replaces the old right-side strip */}
              <button
                className="sidebar-close-arrow"
                onClick={() => setIsCollapsed(true)}
                aria-label="Collapse sidebar"
                title="Collapse menu"
              >
                ‹
              </button>
              <div className="status-row">
                <span className="status-light"></span>
                <span className="status-text">Pneuma</span>
              </div>

              {/* New chat button OR Back to Chat button */}
              {isArchitectureView ? (
                <button
                  className="new-chat-btn back-to-chat"
                  onClick={() => {
                    onBackToChat();
                    if (window.innerWidth <= 768) setIsCollapsed(true);
                  }}
                  title="Back to Chat"
                >
                  <svg
                    className="plus-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M19 12H5"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M12 5L5 12L12 19"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>Back to Chat</span>
                </button>
              ) : (
                <button
                  className="new-chat-btn"
                  onClick={() => {
                    onNewChat();
                    if (window.innerWidth <= 768) setIsCollapsed(true);
                  }}
                  title="New Session"
                >
                  <svg
                    className="plus-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M12 5V19"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M5 12H19"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span>New Session</span>
                </button>
              )}
            </div>

            {/* Content area - shows conversation list OR API reference */}
            {isArchitectureView ? (
              <div className="architecture-sidebar-content">
                <div className="list-header">API Reference</div>
                <ApiReference />
                <LearningCenter />
              </div>
            ) : (
              <div className="conversation-list" onClick={handleListClick}>
                <div className="list-header">
                  Session Log
                  {selectedIds.size > 0 && (
                    <span className="selection-count">
                      ({selectedIds.size} selected)
                    </span>
                  )}
                </div>
                {sortedConversations.length === 0 ? (
                  <div className="empty-state">// awaiting input</div>
                ) : (
                  sortedConversations.map((conv, index) => (
                    <button
                      key={conv.id}
                      className={`conversation-item ${activeId === conv.id ? "active" : ""} ${selectedIds.has(conv.id) ? "selected" : ""}`}
                      onClick={(e) => handleItemClick(e, conv.id, index)}
                      onContextMenu={(e) => handleContextMenu(e, conv.id)}
                    >
                      <span className="conv-title">
                        {conv.title || "Untitled Session"}
                      </span>
                      <span className="conv-date">{conv.date}</span>
                    </button>
                  ))
                )}

                {/* Delete Confirmation Popover - small, positioned near click */}
                {deletePopover && (
                  <div
                    ref={popoverRef}
                    className="delete-popover"
                    style={{
                      top: `${deletePopover.top}px`,
                      left: `${deletePopover.left}px`,
                    }}
                  >
                    <span className="delete-popover-text">
                      Delete{" "}
                      {selectedIds.size === 1
                        ? "session"
                        : `${selectedIds.size} sessions`}
                      ?
                    </span>
                    <div className="delete-popover-buttons">
                      <button
                        className="delete-btn cancel"
                        onClick={cancelDelete}
                      >
                        No
                      </button>
                      <button
                        className="delete-btn confirm"
                        onClick={confirmDelete}
                      >
                        Yes
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Panel Footer - System Info */}
            <div className="panel-footer">
              <div className="footer-actions">
                <button
                  className="architecture-btn"
                  onClick={onShowArchitecture}
                  title="View Architecture Diagram"
                >
                  ◈ Architecture
                </button>
                <button
                  className="documentation-btn"
                  onClick={() => {
                    if (
                      typeof window !== "undefined" &&
                      window.history &&
                      window.history.pushState
                    ) {
                      window.history.pushState(
                        {},
                        "",
                        "/docs/rag-llm-explanation",
                      );
                      window.dispatchEvent(new PopStateEvent("popstate"));
                    }
                  }}
                  title="Docs"
                >
                  ◈ Docs
                </button>
                <button
                  className="study-btn"
                  onClick={() => {
                    if (
                      typeof window !== "undefined" &&
                      window.history &&
                      window.history.pushState
                    ) {
                      window.history.pushState(
                        {},
                        "",
                        "/docs/how-pneuma-works",
                      );
                      window.dispatchEvent(new PopStateEvent("popstate"));
                    }
                  }}
                  title="How Pneuma Works"
                >
                  ◈ How It Works
                </button>
              </div>
              <div className="footer-meta">
                <span className="system-version">PNEUMA v2.0</span>
                <span className="system-status">
                  <span className="status-dot"></span>
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}

export default Sidebar;
