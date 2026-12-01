import { ArrowUp, Bot, ChartNoAxesCombined, LoaderCircle, MessageCircle, Plus, TrendingUp, X } from "lucide-react";
import { useEffect, useRef, type FormEvent, type KeyboardEvent, type MouseEvent } from "react";
import { useAiChat } from "../lib/use-ai-chat";
import { useDistanceUnit } from "../lib/unit-context";

interface AiChatSidebarProps {
  isOpen: boolean;
  isDocked: boolean;
  onClose: () => void;
}

type ChatState = ReturnType<typeof useAiChat>;

const suggestions = [
  { icon: ChartNoAxesCombined, text: "How has my training changed?" },
  { icon: TrendingUp, text: "Help me understand my progress" },
  { icon: MessageCircle, text: "What should I focus on next?" },
];

function ChatContents({ onClose, chat, isOpen }: Pick<AiChatSidebarProps, "onClose" | "isOpen"> & { chat: ChatState }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const ready = chat.status?.configured === true && !chat.statusError;

  useEffect(() => {
    const body = bodyRef.current;
    if (body && isOpen) body.scrollTop = body.scrollHeight;
  }, [chat.messages, chat.pending, chat.error, isOpen]);

  function submit(event: FormEvent) { event.preventDefault(); void chat.send(); }
  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void chat.send();
    }
  }
  function suggest(event: MouseEvent<HTMLButtonElement>) { void chat.send(event.currentTarget.value); }
  function retry() { void chat.send(); }
  function newChat() { chat.newChat(); inputRef.current?.focus(); }

  return (
    <>
      <header className="ai-chat-header">
        <span className="ai-chat-header-icon"><Bot size={19} aria-hidden="true" /></span>
        <div><h2 id="ai-chat-title">Chat with AI</h2><p>Your training companion</p></div>
        {chat.messages.length > 0 && <button className="icon-button ai-chat-new" type="button" onClick={newChat} disabled={chat.pending} aria-label="New chat" title="New chat"><Plus size={17} aria-hidden="true" /></button>}
        <button className="icon-button ai-chat-close" type="button" onClick={onClose} aria-label="Close AI chat"><X size={18} aria-hidden="true" /></button>
      </header>
      <div ref={bodyRef} className={`ai-chat-body${chat.messages.length ? " ai-chat-body--conversation" : ""}`}>
        {chat.messages.length === 0 ? <>
          <div className="ai-chat-welcome">
            <span className="ai-chat-welcome-icon"><Bot size={27} strokeWidth={1.6} aria-hidden="true" /></span>
            <span className="ai-chat-badge">{ready ? `Powered by ${chat.status?.providerLabel}` : chat.status ? "Ready for setup" : "Connecting…"}</span>
            <h3>A little insight.<br />A clearer next step.</h3>
            <p>Ask about your training, reflect on your progress, and find your next focus.</p>
          </div>
          <div className="ai-chat-suggestions" aria-label="Example questions">
            <p>Start a conversation</p>
            {suggestions.map(({ icon: Icon, text }) => <button key={text} type="button" className="ai-chat-suggestion" value={text} onClick={suggest} disabled={!ready || chat.pending}><Icon size={17} aria-hidden="true" /><span>{text}</span></button>)}
          </div>
        </> : null}
        <div className="ai-chat-messages" role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions text">
          {chat.messages.map((message) => <div key={message.id} className={`ai-chat-message ai-chat-message--${message.role}`}><span className="ai-chat-message-author">{message.role === "user" ? "You" : "TrainMesh AI"}</span><p>{message.content}</p></div>)}
        </div>
        {chat.pending && <p className="ai-chat-pending" role="status"><LoaderCircle size={14} aria-hidden="true" /> Thinking about your training…</p>}
        {chat.error && <div className="ai-chat-error"><p role="alert">{chat.error}</p><button type="button" onClick={retry} disabled={chat.pending || !chat.draft.trim()}>Try again</button></div>}
        {(!ready || chat.statusError) && <div className="ai-chat-setup" role="status"><p>{chat.statusError || chat.status?.message || "Connecting to AI chat…"}</p>{(chat.status || chat.statusError) && <button type="button" onClick={chat.refreshStatus}>Check connection</button>}</div>}
      </div>
      <form className="ai-chat-compose" onSubmit={submit}>
        <div className="ai-chat-input">
          <textarea ref={inputRef} aria-label="Message AI" placeholder="Ask about your training…" rows={3} value={chat.draft} onChange={(event) => chat.setDraft(event.target.value)} onKeyDown={keyDown} maxLength={4000} disabled={!ready} readOnly={chat.pending} aria-describedby="ai-chat-notice" />
          <div className="ai-chat-input-footer"><span><Bot size={12} aria-hidden="true" /> {chat.status?.providerLabel ?? "TrainMesh AI"}</span><button type="submit" aria-label="Send message" disabled={!ready || chat.pending || !chat.draft.trim()}><ArrowUp size={17} aria-hidden="true" /></button></div>
        </div>
        <p id="ai-chat-notice">{ready ? "Messages and requested training data, including location when needed, are sent to " + chat.status?.providerLabel + ". AI can make mistakes. Chat clears on reload." : "API keys are managed securely on the server."}</p>
      </form>
    </>
  );
}

export function AiChatSidebar({ isOpen, isDocked, onClose }: AiChatSidebarProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { unit } = useDistanceUnit();
  const chat = useAiChat(isOpen, unit);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !isDocked && !dialog.open) dialog.showModal();
    else if (!isOpen && dialog.open) dialog.close();
  }, [isOpen, isDocked]);

  const contents = <div className="ai-chat-inner"><ChatContents onClose={onClose} chat={chat} isOpen={isOpen} /></div>;
  if (isDocked) return isOpen ? <aside id="ai-chat-panel" className="ai-chat-sidebar" aria-labelledby="ai-chat-title">{contents}</aside> : null;

  return (
    <dialog ref={dialogRef} id="ai-chat-panel" className="ai-chat-drawer" aria-labelledby="ai-chat-title" onCancel={onClose}>
      {contents}
    </dialog>
  );
}
