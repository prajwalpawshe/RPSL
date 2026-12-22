
import { useState } from "react";
import { supabase } from "../lib/supabase";
import "./RPSLChatbot.css";

export default function RPSLChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [language, setLanguage] = useState("English");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const supportsSpeech =
    typeof window !== "undefined" && "speechSynthesis" in window;

  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Hello! I’m Bhavna, RPSL’s virtual assistant. How can I help you today?",
    },
  ]);

  const translations = {
    English: {
      title: "Bhavna",
      subtitle: "RPSL assistant",
      placeholder: "Ask about vacancies, courses...",
      send: "Send",
      listen: "Listen",
      suggestions: [
        "Available vacancies",
        "GP Rating course",
        "Required documents",
      ],
      error: "Unable to connect. Please try again.",
      disclaimer: "AI-generated information. Confirm important details with the RPSL team.",
    },
    Hindi: {
      title: "भावना",
      subtitle: "RPSL सहायक",
      placeholder: "नौकरी या कोर्स के बारे में पूछें...",
      send: "भेजें",
      listen: "सुनें",
      suggestions: [
        "उपलब्ध नौकरियां",
        "GP Rating कोर्स",
        "जरूरी दस्तावेज",
      ],
      error: "कनेक्शन नहीं हो पाया। कृपया दोबारा कोशिश करें।",
      disclaimer: "AI द्वारा दी गई जानकारी। महत्वपूर्ण विवरणों की RPSL टीम से पुष्टि करें।",
    },
  };

  const t = translations[language];

  const sendMessage = async (customMessage) => {
    const text = (customMessage ?? message).trim();

    if (!text || loading) return;

    setMessages((prev) => [
      ...prev,
      { role: "user", text },
    ]);

    setMessage("");
    setLoading(true);

    try {
      if (!supabase) {
        throw new Error("Supabase is not configured.");
      }

      const { data, error } =
        await supabase.functions.invoke("rpsl-chat", {
          body: {
            message: text,
            language,
          },
        });

      if (error) throw error;

      if (!data?.reply) {
        throw new Error("Empty AI response");
      }

      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: data.reply },
      ]);

    } catch (error) {
      console.error("Chatbot error:", error);

      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: t.error },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const speakMessage = (text) => {
    if (!supportsSpeech) return;

    const locale = language === "Hindi" ? "hi-IN" : "en-IN";
    const voices = window.speechSynthesis.getVoices();
    const languageVoices = voices.filter((voice) =>
      voice.lang.toLowerCase().startsWith(language === "Hindi" ? "hi" : "en")
    );
    const feminineVoice = languageVoices.find((voice) =>
      /female|woman|zira|samantha|veena|heera/i.test(voice.name)
    );
    const utterance = new SpeechSynthesisUtterance(text);

    utterance.lang = locale;
    utterance.rate = 0.96;
    utterance.pitch = 1.05;
    utterance.voice = feminineVoice || languageVoices[0] || null;

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="rpsl-chatbot">

      {!isOpen && (
        <button
          className="chat-launcher"
          onClick={() => setIsOpen(true)}
          aria-label="Chat with Bhavna, RPSL virtual assistant"
        >
          <span className="launcher-avatar" aria-hidden="true">B</span>
          <span className="launcher-label">Chat</span>
        </button>
      )}

      {isOpen && (
        <section className="chat-window" aria-label="Chat with Bhavna">

          <div className="chat-header">
            <div className="chat-identity">
              <span className="chat-avatar" aria-hidden="true">B</span>
              <div>
                <h3>{t.title}</h3>
                <span>{t.subtitle} · Online</span>
              </div>
            </div>

            <div className="chat-header-actions">
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                aria-label="Select chatbot language"
              >
                <option value="English">English</option>
                <option value="Hindi">हिन्दी</option>
              </select>

              <button
                onClick={() => setIsOpen(false)}
                aria-label="Close chatbot"
                type="button"
              >
                ×
              </button>
            </div>
          </div>

          <div className="chat-messages">
            {messages.map((item, index) => (
              <div
                key={index}
                className={`chat-message ${item.role}`}
              >
                <span>{item.text}</span>
                {item.role === "assistant" && supportsSpeech && (
                  <button
                    className="chat-message-listen"
                    type="button"
                    onClick={() => speakMessage(item.text)}
                    aria-label={`${t.listen} to Bhavna`}
                  >
                    {t.listen}
                  </button>
                )}
              </div>
            ))}

            {loading && (
              <div className="chat-message assistant" role="status">
                {language === "Hindi"
                  ? "भावना जवाब तैयार कर रही हैं..."
                  : "Bhavna is preparing a reply..."}
              </div>
            )}
          </div>

          <div className="chat-suggestions">
            {t.suggestions.map((item) => (
              <button
                key={item}
                disabled={loading}
                onClick={() => sendMessage(item)}
              >
                {item}
              </button>
            ))}
          </div>

          <form
            className="chat-input-area"
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
          >
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t.placeholder}
              maxLength={1500}
              disabled={loading}
              aria-label={t.placeholder}
            />

            <button type="submit" disabled={loading || !message.trim()}>
              {t.send}
            </button>
          </form>

          <div className="chat-disclaimer">
            {t.disclaimer}
          </div>

        </section>
      )}
    </div>
  );
}
