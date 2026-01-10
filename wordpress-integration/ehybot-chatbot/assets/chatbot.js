(function ($) {
    'use strict';

    class EhyBotChatbot {
        constructor(config) {
            this.config = config;
            this.isOpen = false;
            this.messages = [];
            this.sessionId = this.generateSessionId();
            this.init();
        }

        generateSessionId() {
            return 'wp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        }

        init() {
            this.createChatbotUI();
            this.attachEventListeners();

            if (this.config.autoOpen) {
                setTimeout(() => this.toggleChatbot(), 1000);
            }
        }

        createChatbotUI() {
            const position = this.config.position || 'bottom-right';
            const themeColor = this.config.themeColor || '#4F46E5';

            const html = `
                <div class="ehybot-chatbot-wrapper ehybot-${position}">
                    <!-- Chat Window -->
                    <div class="ehybot-chat-window" style="display: none;">
                        <div class="ehybot-chat-header" style="background-color: ${themeColor};">
                            <div class="ehybot-header-content">
                                <div class="ehybot-bot-avatar">
                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white" width="24" height="24">
                                        <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"/>
                                    </svg>
                                </div>
                                <div class="ehybot-header-text">
                                    <h3>Assistente AI</h3>
                                    <span class="ehybot-status">Online</span>
                                </div>
                            </div>
                            <button class="ehybot-close-btn" aria-label="Chiudi chat">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white" width="24" height="24">
                                    <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                                </svg>
                            </button>
                        </div>
                        
                        <div class="ehybot-chat-messages">
                            <div class="ehybot-welcome-message">
                                <div class="ehybot-message ehybot-bot-message">
                                    <div class="ehybot-message-content">
                                        Ciao! 👋 Sono il tuo assistente AI. Come posso aiutarti oggi?
                                    </div>
                                </div>
                            </div>
                        </div>
                        
                        <div class="ehybot-chat-input-wrapper">
                            <div class="ehybot-typing-indicator" style="display: none;">
                                <span></span>
                                <span></span>
                                <span></span>
                            </div>
                            <form class="ehybot-chat-form">
                                <input 
                                    type="text" 
                                    class="ehybot-chat-input" 
                                    placeholder="Scrivi un messaggio..."
                                    autocomplete="off"
                                />
                                <button type="submit" class="ehybot-send-btn" style="background-color: ${themeColor};" aria-label="Invia messaggio">
                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white" width="20" height="20">
                                        <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
                                    </svg>
                                </button>
                            </form>
                        </div>
                    </div>
                    
                    <!-- Toggle Button -->
                    <button class="ehybot-toggle-btn" style="background-color: ${themeColor};" aria-label="Apri chat">
                        <svg class="ehybot-chat-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white" width="28" height="28">
                            <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z"/>
                        </svg>
                        <svg class="ehybot-close-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white" width="28" height="28" style="display: none;">
                            <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                        </svg>
                        <span class="ehybot-notification-badge" style="display: none;">1</span>
                    </button>
                </div>
            `;

            $('#ehybot-chatbot-container').html(html);
        }

        attachEventListeners() {
            const $wrapper = $('.ehybot-chatbot-wrapper');

            // Toggle chatbot
            $wrapper.find('.ehybot-toggle-btn').on('click', () => this.toggleChatbot());
            $wrapper.find('.ehybot-close-btn').on('click', () => this.toggleChatbot());

            // Send message
            $wrapper.find('.ehybot-chat-form').on('submit', (e) => {
                e.preventDefault();
                this.sendMessage();
            });

            // Auto-resize input
            $wrapper.find('.ehybot-chat-input').on('input', function () {
                this.style.height = 'auto';
                this.style.height = (this.scrollHeight) + 'px';
            });
        }

        toggleChatbot() {
            const $window = $('.ehybot-chat-window');
            const $chatIcon = $('.ehybot-chat-icon');
            const $closeIcon = $('.ehybot-close-icon');
            const $badge = $('.ehybot-notification-badge');

            this.isOpen = !this.isOpen;

            if (this.isOpen) {
                $window.slideDown(300);
                $chatIcon.hide();
                $closeIcon.show();
                $badge.hide();
                $('.ehybot-chat-input').focus();
            } else {
                $window.slideUp(300);
                $chatIcon.show();
                $closeIcon.hide();
            }
        }

        async sendMessage() {
            const $input = $('.ehybot-chat-input');
            const message = $input.val().trim();

            if (!message) return;

            // Add user message to UI
            this.addMessage(message, 'user');
            $input.val('').css('height', 'auto');

            // Show typing indicator
            this.showTypingIndicator();

            try {
                // Send to EhyBot API
                const response = await this.callEhyBotAPI(message);

                // Hide typing indicator
                this.hideTypingIndicator();

                // Add bot response
                this.addMessage(response, 'bot');

            } catch (error) {
                console.error('EhyBot API Error:', error);
                this.hideTypingIndicator();
                this.addMessage('Mi dispiace, si è verificato un errore. Riprova più tardi.', 'bot');
            }
        }

        async callEhyBotAPI(message) {
            const apiUrl = this.config.apiUrl;
            const accessToken = this.config.accessToken;
            const companyId = this.config.companyId;
            const chatbotId = this.config.chatbotId;

            const response = await fetch(`${apiUrl}/api/chat`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${accessToken}`
                },
                body: JSON.stringify({
                    message: message,
                    companyId: companyId,
                    chatbotId: chatbotId,
                    sessionId: this.sessionId,
                    source: 'wordpress'
                })
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.message || 'API request failed');
            }

            const data = await response.json();
            return data.response || data.message || 'Risposta non disponibile';
        }

        addMessage(text, type) {
            const $messages = $('.ehybot-chat-messages');
            const messageClass = type === 'user' ? 'ehybot-user-message' : 'ehybot-bot-message';

            // Start with escaped HTML for security
            let displayContent = this.escapeHtml(text);

            if (type === 'bot') {
                // 1. Support Markdown Bold: **text** -> <strong>text</strong>
                displayContent = displayContent.replace(/\*\*([^\*]+)\*\*/g, '<strong>$1</strong>');

                // 2. Support Markdown Italic: *text* -> <em>text</em>
                displayContent = displayContent.replace(/\*([^\*]+)\*/g, '<em>$1</em>');

                // 3. Support Markdown Images: ![alt](url) -> <img>
                displayContent = displayContent.replace(
                    /!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g,
                    '<div class="ehybot-image-container"><img src="$2" alt="$1" class="ehybot-product-image" loading="lazy" onerror="this.parentElement.style.display=\'none\'" /></div>'
                );

                // 4. Support Markdown Links: [text](url) -> <a href="url">text</a>
                displayContent = displayContent.replace(
                    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
                    '<a href="$2" target="_blank" rel="noopener noreferrer" class="ehybot-link">$1</a>'
                );

                // 5. Autolink raw URLs (that are not already inside an <a> or <img> tag)
                const urlRegex = /(?<!=")(https?:\/\/[^\s<]+)/g;
                displayContent = displayContent.replace(urlRegex, (url) => {
                    return `<a href="${url}" target="_blank" rel="noopener noreferrer" class="ehybot-link">${url}</a>`;
                });

                // 6. Convert newlines to <br>
                displayContent = displayContent.replace(/\n/g, '<br>');
            }

            const messageHtml = `
                <div class="ehybot-message ${messageClass}">
                    <div class="ehybot-message-content">
                        ${displayContent}
                    </div>
                    <div class="ehybot-message-time">
                        ${this.formatTime(new Date())}
                    </div>
                </div>
            `;

            $messages.append(messageHtml);
            this.scrollToBottom();

            // Store message
            this.messages.push({ text, type, timestamp: new Date() });
        }

        showTypingIndicator() {
            $('.ehybot-typing-indicator').fadeIn(200);
            this.scrollToBottom();
        }

        hideTypingIndicator() {
            $('.ehybot-typing-indicator').fadeOut(200);
        }

        scrollToBottom() {
            const $messages = $('.ehybot-chat-messages');
            $messages.animate({ scrollTop: $messages[0].scrollHeight }, 300);
        }

        formatTime(date) {
            return date.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
        }

        escapeHtml(text) {
            const div = document.createElement('div');
            div.textContent = text;
            return div.innerHTML;
        }
    }

    // Initialize when DOM is ready
    $(document).ready(function () {
        if (typeof botNexusConfig !== 'undefined') {
            new EhyBotChatbot(botNexusConfig);
        }
    });

})(jQuery);
