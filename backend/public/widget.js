/**
 * EhyBot Widget - Embeddable Chat Widget
 * Usage: <script src="https://yourdomain.com/widget.js" data-bot-key="pk_xxx"></script>
 */
(function () {
  'use strict';

  const SCRIPT_TAG = document.currentScript;
  const BOT_KEY = SCRIPT_TAG?.getAttribute('data-bot-key') || SCRIPT_TAG?.getAttribute('data-bot-id');
  const API_BASE = SCRIPT_TAG?.getAttribute('data-api-url') || 'http://localhost:3000';
  const API_URL = API_BASE.replace(/\/api\/chat\/?$/, '') + '/api/chat'; // Normalizza URL
  const CONFIG_URL = API_BASE.replace(/\/api\/chat\/?$/, '') + '/api/widget/config';
  let THEME_COLOR = SCRIPT_TAG?.getAttribute('data-theme-color') || '#2563eb';
  const ENABLE_PAGE_CONTEXT = SCRIPT_TAG?.getAttribute('data-page-context') !== 'false'; // default: true

  // Bot config (caricata dinamicamente)
  let botConfig = {
    name: 'Chat Support',
    greeting: 'Ciao! Come posso aiutarti?',
    themeColor: THEME_COLOR
  };

  if (!BOT_KEY) {
    console.error('EhyBot: data-bot-key attribute is required');
    return;
  }

  // Carica configurazione bot
  async function loadBotConfig() {
    try {
      const response = await fetch(`${CONFIG_URL}/${BOT_KEY}`);
      if (response.ok) {
        const config = await response.json();
        botConfig = { ...botConfig, ...config };
        // Aggiorna UI con config reale
        if (config.themeColor && !SCRIPT_TAG?.getAttribute('data-theme-color')) {
          THEME_COLOR = config.themeColor;
          updateThemeColors();
        }
        if (headerTitle) headerTitle.textContent = botConfig.name;
      }
    } catch (e) {
      console.warn('EhyBot: Could not load bot config, using defaults');
    }
  }

  function updateThemeColors() {
    if (button) {
      button.style.backgroundColor = THEME_COLOR;
    }
    if (header) {
      header.style.backgroundColor = THEME_COLOR;
    }
    if (sendBtn) {
      sendBtn.style.backgroundColor = THEME_COLOR;
    }
  }

  // Generate session ID
  function getSessionId() {
    let sessionId = sessionStorage.getItem('ehybot_session');
    if (!sessionId) {
      sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
      sessionStorage.setItem('ehybot_session', sessionId);
    }
    return sessionId;
  }

  // Extract structured data (JSON-LD schema.org)
  function extractStructuredData() {
    const jsonLdScripts = document.querySelectorAll('script[type="application/ld+json"]');
    const structuredData = [];

    jsonLdScripts.forEach(script => {
      try {
        const data = JSON.parse(script.textContent || '');
        structuredData.push(data);
      } catch (e) {
        // Invalid JSON, skip
      }
    });

    return structuredData;
  }

  // Extract page context for the bot
  function extractPageContext() {
    if (!ENABLE_PAGE_CONTEXT) return null;

    const context = {
      url: window.location.href,
      title: document.title,
      meta: {},
      structuredData: extractStructuredData(),
      content: ''
    };

    // Extract meta tags
    const metaTags = document.querySelectorAll('meta[name], meta[property]');
    metaTags.forEach(meta => {
      const key = meta.getAttribute('name') || meta.getAttribute('property');
      const value = meta.getAttribute('content');
      if (key && value) {
        context.meta[key] = value;
      }
    });

    // Extract main content (prioritize semantic elements)
    const mainContent = document.querySelector('main, article, [role="main"], .product, .product-detail, #content');
    if (mainContent) {
      context.content = mainContent.innerText.substring(0, 8000);
    } else {
      // Fallback: get body text, excluding scripts/styles/nav/footer
      const clone = document.body.cloneNode(true);
      const removeElements = clone.querySelectorAll('script, style, nav, footer, header, aside, .ehybot-widget, #ehybot-widget');
      removeElements.forEach(el => el.remove());
      context.content = clone.innerText.substring(0, 8000);
    }

    // Parse product info from structured data if available
    const productData = context.structuredData.find(d =>
      d['@type'] === 'Product' ||
      (Array.isArray(d['@graph']) && d['@graph'].some(item => item['@type'] === 'Product'))
    );

    if (productData) {
      context.product = productData['@type'] === 'Product'
        ? productData
        : productData['@graph']?.find(item => item['@type'] === 'Product');
    }

    return context;
  }

  const SESSION_ID = getSessionId();
  let messageHistory = [];
  let currentPageContext = null;

  // Riferimenti DOM (dichiarati qui per updateThemeColors)
  let button, header, headerTitle, sendBtn;

  // Extract context on load and on navigation
  function updatePageContext() {
    currentPageContext = extractPageContext();
  }

  updatePageContext();

  // Listen for SPA navigation
  window.addEventListener('popstate', updatePageContext);
  if (typeof window.navigation !== 'undefined') {
    window.navigation.addEventListener('navigate', updatePageContext);
  }

  // Create container
  const container = document.createElement('div');
  container.id = 'ehybot-widget';
  container.style.position = 'fixed';
  container.style.bottom = '20px';
  container.style.right = '20px';
  container.style.zIndex = '999999';
  container.style.fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  document.body.appendChild(container);

  // Create toggle button
  button = document.createElement('button');
  button.innerHTML = '💬';
  button.setAttribute('aria-label', 'Open chat');
  button.style.width = '60px';
  button.style.height = '60px';
  button.style.borderRadius = '50%';
  button.style.backgroundColor = THEME_COLOR;
  button.style.color = 'white';
  button.style.border = 'none';
  button.style.fontSize = '28px';
  button.style.cursor = 'pointer';
  button.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)';
  button.style.transition = 'transform 0.2s';
  button.onmouseenter = () => button.style.transform = 'scale(1.1)';
  button.onmouseleave = () => button.style.transform = 'scale(1)';
  container.appendChild(button);

  // Create chat window
  const chatWindow = document.createElement('div');
  chatWindow.style.display = 'none';
  chatWindow.style.position = 'absolute';
  chatWindow.style.bottom = '80px';
  chatWindow.style.right = '0';
  chatWindow.style.width = '380px';
  chatWindow.style.maxHeight = '600px';
  chatWindow.style.backgroundColor = 'white';
  chatWindow.style.borderRadius = '16px';
  chatWindow.style.boxShadow = '0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)';
  chatWindow.style.flexDirection = 'column';
  chatWindow.style.overflow = 'hidden';
  chatWindow.style.border = '1px solid #e5e7eb';

  // Header
  header = document.createElement('div');
  header.style.padding = '16px 20px';
  header.style.backgroundColor = THEME_COLOR;
  header.style.color = 'white';
  header.style.display = 'flex';
  header.style.justifyContent = 'space-between';
  header.style.alignItems = 'center';

  headerTitle = document.createElement('div');
  headerTitle.textContent = botConfig.name;
  headerTitle.style.fontWeight = '600';
  headerTitle.style.fontSize = '16px';
  header.appendChild(headerTitle);

  const closeBtn = document.createElement('button');
  closeBtn.innerHTML = '×';
  closeBtn.style.background = 'none';
  closeBtn.style.border = 'none';
  closeBtn.style.color = 'white';
  closeBtn.style.fontSize = '24px';
  closeBtn.style.cursor = 'pointer';
  closeBtn.style.width = '32px';
  closeBtn.style.height = '32px';
  closeBtn.style.borderRadius = '4px';
  closeBtn.onmouseenter = () => closeBtn.style.backgroundColor = 'rgba(255,255,255,0.2)';
  closeBtn.onmouseleave = () => closeBtn.style.backgroundColor = 'transparent';
  header.appendChild(closeBtn);

  chatWindow.appendChild(header);

  // Messages container
  const messagesContainer = document.createElement('div');
  messagesContainer.id = 'ehybot-messages';
  messagesContainer.style.flex = '1';
  messagesContainer.style.overflowY = 'auto';
  messagesContainer.style.padding = '20px';
  messagesContainer.style.display = 'flex';
  messagesContainer.style.flexDirection = 'column';
  messagesContainer.style.gap = '12px';
  messagesContainer.style.maxHeight = '400px';
  chatWindow.appendChild(messagesContainer);

  // Input area
  const inputArea = document.createElement('div');
  inputArea.style.padding = '16px';
  inputArea.style.borderTop = '1px solid #e5e7eb';
  inputArea.style.display = 'flex';
  inputArea.style.gap = '8px';

  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = 'Type your message...';
  input.style.flex = '1';
  input.style.padding = '10px 14px';
  input.style.border = '1px solid #d1d5db';
  input.style.borderRadius = '8px';
  input.style.fontSize = '14px';
  input.style.outline = 'none';
  input.onfocus = () => input.style.borderColor = THEME_COLOR;
  input.onblur = () => input.style.borderColor = '#d1d5db';

  sendBtn = document.createElement('button');
  sendBtn.innerHTML = '→';
  sendBtn.style.width = '40px';
  sendBtn.style.height = '40px';
  sendBtn.style.borderRadius = '8px';
  sendBtn.style.backgroundColor = THEME_COLOR;
  sendBtn.style.color = 'white';
  sendBtn.style.border = 'none';
  sendBtn.style.cursor = 'pointer';
  sendBtn.style.fontSize = '18px';
  sendBtn.style.fontWeight = 'bold';

  inputArea.appendChild(input);
  inputArea.appendChild(sendBtn);
  chatWindow.appendChild(inputArea);

  container.appendChild(chatWindow);

  // Converti markdown link a HTML
  function parseMarkdownLinks(text, isUserMessage = false) {
    // Pattern per link markdown: [testo](URL)
    const linkPattern = /\[([^\]]+)\]\(([^)]+)\)/g;
    const parts = [];
    let lastIndex = 0;
    let match;

    while ((match = linkPattern.exec(text)) !== null) {
      // Aggiungi testo prima del link
      if (match.index > lastIndex) {
        parts.push(document.createTextNode(text.substring(lastIndex, match.index)));
      }

      // Crea link HTML
      const link = document.createElement('a');
      link.href = match[2];
      link.textContent = match[1];
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.style.color = isUserMessage ? '#ffffff' : THEME_COLOR;
      link.style.textDecoration = 'underline';
      link.style.cursor = 'pointer';
      link.style.fontWeight = '500';
      parts.push(link);

      lastIndex = match.index + match[0].length;
    }

    // Aggiungi testo rimanente
    if (lastIndex < text.length) {
      parts.push(document.createTextNode(text.substring(lastIndex)));
    }

    return parts.length > 0 ? parts : [document.createTextNode(text)];
  }

  // Add message to UI
  function addMessage(text, isUser) {
    const messageDiv = document.createElement('div');
    messageDiv.style.display = 'flex';
    messageDiv.style.justifyContent = isUser ? 'flex-end' : 'flex-start';
    messageDiv.style.marginBottom = '8px';

    const bubble = document.createElement('div');
    bubble.style.padding = '10px 14px';
    bubble.style.borderRadius = '12px';
    bubble.style.maxWidth = '75%';
    bubble.style.fontSize = '14px';
    bubble.style.lineHeight = '1.5';
    bubble.style.wordWrap = 'break-word';

    if (isUser) {
      bubble.style.backgroundColor = THEME_COLOR;
      bubble.style.color = 'white';
      bubble.style.borderBottomRightRadius = '4px';
      // Per messaggi utente, usa testo semplice
      bubble.textContent = text;
    } else {
      bubble.style.backgroundColor = '#f3f4f6';
      bubble.style.color = '#1f2937';
      bubble.style.borderBottomLeftRadius = '4px';
      // Per messaggi bot, renderizza link markdown come HTML cliccabili
      const content = parseMarkdownLinks(text, false);
      content.forEach(node => bubble.appendChild(node));
    }

    messageDiv.appendChild(bubble);
    messagesContainer.appendChild(messageDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  }

  // Send message
  async function sendMessage() {
    const message = input.value.trim();
    if (!message) return;

    input.value = '';
    sendBtn.disabled = true;
    sendBtn.style.opacity = '0.5';

    addMessage(message, true);
    messageHistory.push({ role: 'user', content: message });

    // Show typing indicator
    const typingDiv = document.createElement('div');
    typingDiv.id = 'ehybot-typing';
    typingDiv.textContent = '...';
    typingDiv.style.padding = '10px 14px';
    typingDiv.style.borderRadius = '12px';
    typingDiv.style.backgroundColor = '#f3f4f6';
    typingDiv.style.color = '#6b7280';
    typingDiv.style.fontSize = '14px';
    typingDiv.style.maxWidth = '75%';
    messagesContainer.appendChild(typingDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;

    try {
      // Refresh page context before each message (in case of SPA navigation)
      updatePageContext();

      const response = await fetch(`${API_URL}/${BOT_KEY}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message,
          history: messageHistory.slice(-10), // Last 10 messages
          publicKey: BOT_KEY,
          pageContext: currentPageContext, // Include current page context
        }),
      });

      const data = await response.json();

      // Remove typing indicator
      typingDiv.remove();

      if (data.error) {
        addMessage('Sorry, I encountered an error. Please try again.', false);
      } else {
        addMessage(data.response || 'No response received', false);
        messageHistory.push({ role: 'assistant', content: data.response });
      }
    } catch (error) {
      typingDiv.remove();
      addMessage('Connection error. Please check your internet connection.', false);
      console.error('EhyBot error:', error);
    } finally {
      sendBtn.disabled = false;
      sendBtn.style.opacity = '1';
    }
  }

  // Event listeners
  button.onclick = () => {
    const isOpen = chatWindow.style.display === 'flex';
    chatWindow.style.display = isOpen ? 'none' : 'flex';
    if (!isOpen) {
      input.focus();
    }
  };

  closeBtn.onclick = () => {
    chatWindow.style.display = 'none';
  };

  sendBtn.onclick = sendMessage;
  input.onkeypress = (e) => {
    if (e.key === 'Enter') {
      sendMessage();
    }
  };

  // Carica config e mostra greeting
  loadBotConfig().then(() => {
    setTimeout(() => {
      addMessage(botConfig.greeting, false);
    }, 500);
  });
})();


