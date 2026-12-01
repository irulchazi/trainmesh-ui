import { useEffect, useRef, useState } from "react";
import { dataSource } from "./data-source";
import type { ChatMessage, ChatStatus } from "./types";

export interface DisplayMessage extends ChatMessage { id: string }

// Keep complete pairs so the provider always receives user/assistant/user turns.
export function chatHistory(messages: ChatMessage[]): ChatMessage[] {
  const history = messages.slice(-19).map(({ role, content }) => ({ role, content }));
  while (history.length > 1 && history.reduce((total, message) => total + message.content.length, 0) > 32_000) history.splice(0, 2);
  return history;
}

export function useAiChat(isOpen: boolean, unit: "km" | "mi") {
  const [status, setStatus] = useState<ChatStatus | null>(null);
  const [statusError, setStatusError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const nextId = useRef(0);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    void dataSource.getChatStatus(controller.signal).then((value) => {
      if (!controller.signal.aborted) { setStatus(value); setStatusError(""); }
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setStatusError(failure instanceof Error ? failure.message : "Unable to connect to AI chat.");
    });
    return () => controller.abort();
  }, [isOpen, refresh]);

  useEffect(() => () => request.current?.abort(), []);

  async function send(content = draft) {
    const text = content.trim();
    if (!text || text.length > 4000 || !status?.configured || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const previous = messages;
    const next: DisplayMessage[] = [...previous, { id: String(++nextId.current), role: "user", content: text }];
    setMessages(next);
    setDraft("");
    setError("");
    setPending(true);
    const timeout = window.setTimeout(() => controller.abort("timeout"), 60_000);
    try {
      const reply = await dataSource.sendChatMessage(chatHistory(next), unit, controller.signal);
      if (!controller.signal.aborted) setMessages([...next, { ...reply.message, id: String(++nextId.current) }]);
    } catch (failure) {
      if (!controller.signal.aborted || controller.signal.reason === "timeout") {
        setMessages(previous);
        setDraft(text);
        setError(controller.signal.reason === "timeout" ? "AI took too long to respond. Please try again." : failure instanceof Error ? failure.message : "Unable to send your message. Please try again.");
      }
    } finally {
      window.clearTimeout(timeout);
      if (request.current === controller) { request.current = null; setPending(false); }
    }
  }

  function newChat() {
    if (request.current) return;
    setMessages([]);
    setDraft("");
    setError("");
  }

  function refreshStatus() { setRefresh((value) => value + 1); }

  return { status, statusError, messages, draft, setDraft, pending, error, send, newChat, refreshStatus };
}
