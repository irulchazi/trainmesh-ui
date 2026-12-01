import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiChatSidebar } from "../app/components/ai-chat-sidebar";
import { dataSource } from "../app/lib/data-source";
import { chatHistory } from "../app/lib/use-ai-chat";
import type { ChatMessage, ChatReply } from "../app/lib/types";

vi.mock("../app/lib/data-source", () => ({ dataSource: { getChatStatus: vi.fn(), sendChatMessage: vi.fn() } }));
const ready = { configured: true, provider: "gemini", providerLabel: "Gemini", model: "test-model", message: "Ask about your training." };
const answer: ChatReply = { message: { role: "assistant", content: "Your consistency has improved.\nKeep recovery days in your week." }, provider: "gemini", model: "test-model" };

beforeEach(() => { vi.mocked(dataSource.getChatStatus).mockResolvedValue(ready); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });

async function renderChat() {
  const view = render(<AiChatSidebar isOpen isDocked onClose={vi.fn()} />);
  await screen.findByText("Powered by Gemini");
  return view;
}

describe("AI chat", () => {
  it("sends suggestions and follow-ups, prevents duplicate sends, and retains chat when reopened", async () => {
    let resolve!: (reply: ChatReply) => void;
    vi.mocked(dataSource.sendChatMessage).mockReturnValueOnce(new Promise((done) => { resolve = done; })).mockResolvedValue(answer);
    const view = await renderChat();
    fireEvent.click(screen.getByRole("button", { name: "How has my training changed?" }));
    expect(screen.getByRole("status")).toHaveTextContent("Thinking about your training");
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
    expect(dataSource.sendChatMessage).toHaveBeenCalledTimes(1);
    await act(async () => { resolve(answer); });
    expect(within(screen.getByRole("log")).getByText(/Your consistency has improved/)).toBeInTheDocument();
    const input = screen.getByRole("textbox", { name: "Message AI" });
    fireEvent.change(input, { target: { value: "What about next week?" } });
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
    expect(dataSource.sendChatMessage).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(dataSource.sendChatMessage).toHaveBeenCalledTimes(2));
    expect(vi.mocked(dataSource.sendChatMessage).mock.calls[1][0]).toEqual([
      { role: "user", content: "How has my training changed?" }, answer.message, { role: "user", content: "What about next week?" },
    ]);
    await waitFor(() => expect(screen.getByRole("button", { name: "New chat" })).toBeEnabled());
    view.rerender(<AiChatSidebar isOpen={false} isDocked onClose={vi.fn()} />);
    view.rerender(<AiChatSidebar isOpen isDocked onClose={vi.fn()} />);
    expect(screen.getByText("What about next week?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "New chat" }));
    expect(within(screen.getByRole("log")).queryByText("What about next week?")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveFocus();
  });

  it("restores failed messages for editing and retry without duplicating history", async () => {
    vi.mocked(dataSource.sendChatMessage).mockRejectedValueOnce(new Error("AI quota reached.")).mockResolvedValueOnce(answer);
    await renderChat();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "How am I doing?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("AI quota reached.");
    expect(screen.getByRole("textbox")).toHaveValue("How am I doing?");
    expect(screen.getByRole("log")).toBeEmptyDOMElement();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText(/Your consistency has improved/);
    expect(vi.mocked(dataSource.sendChatMessage).mock.calls[1][0]).toEqual([{ role: "user", content: "How am I doing?" }]);
  });

  it("disables sending until configured, and can recover from a status failure", async () => {
    vi.mocked(dataSource.getChatStatus).mockRejectedValueOnce(new Error("Connection unavailable."));
    render(<AiChatSidebar isOpen isDocked onClose={vi.fn()} />);
    await screen.findByText("Connection unavailable.");
    expect(screen.getByRole("textbox")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Check connection" }));
    await waitFor(() => expect(screen.getByRole("textbox")).toBeEnabled());
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "   " } });
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
  });

  it("bounds context by full conversation pairs and strips display metadata", () => {
    const messages: ChatMessage[] = Array.from({ length: 25 }, (_, index) => ({ role: index % 2 ? "assistant" : "user", content: "x".repeat(3000) }));
    const bounded = chatHistory(messages);
    expect(bounded[0].role).toBe("user");
    expect(bounded.at(-1)?.role).toBe("user");
    expect(bounded.length % 2).toBe(1);
    expect(bounded.reduce((total, message) => total + message.content.length, 0)).toBeLessThanOrEqual(32_000);
  });
});
