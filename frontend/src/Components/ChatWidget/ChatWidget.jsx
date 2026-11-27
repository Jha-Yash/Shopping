import React, { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import "./ChatWidget.css";
import { API_URL } from "../../api";

// Floating AI shopping assistant (bottom-right corner on every page).
const ChatWidget = () => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Hi! I'm your shopping assistant. Tell me what you're looking for, e.g. \"a men's jacket under $50\".",
      products: [],
    },
  ]);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;

    const history = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, { role: "user", text, products: [] }]);
    setInput("");
    setSending(true);

    try {
      const resp = await fetch(`${API_URL}/api/ai/assistant`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history }),
      });
      const data = await resp.json();
      const reply = data.success ? data.reply : data.error || "Sorry, something went wrong.";
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: reply, products: data.success ? data.products : [] },
      ]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: "I couldn't reach the server. Please try again.", products: [] },
      ]);
    }
    setSending(false);
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter") send();
  };

  return (
    <>
      {!open && (
        <button className="chat-fab" onClick={() => setOpen(true)} aria-label="Open shopping assistant">
          💬
        </button>
      )}

      {open && (
        <div className="chat-window">
          <div className="chat-header">
            <span>Shopping Assistant</span>
            <button onClick={() => setOpen(false)} aria-label="Close chat">
              ×
            </button>
          </div>

          <div className="chat-body">
            {messages.map((m, i) => (
              <div key={i} className={`chat-msg chat-${m.role}`}>
                <div className="chat-bubble">{m.text}</div>
                {m.products.length > 0 && (
                  <div className="chat-products">
                    {m.products.map((p) => (
                      <Link
                        key={p.id}
                        to={`/product/${p.id}`}
                        className="chat-product"
                        onClick={() => window.scrollTo(0, 0)}
                      >
                        <img src={p.image} alt="" />
                        <div>
                          <p>{p.name}</p>
                          <span>${p.new_price}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="chat-msg chat-assistant">
                <div className="chat-bubble chat-typing">Thinking...</div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="chat-input">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Ask about products..."
              maxLength={500}
            />
            <button onClick={send} disabled={sending || !input.trim()}>
              Send
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default ChatWidget;
