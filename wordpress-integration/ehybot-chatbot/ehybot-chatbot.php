<?php
/**
 * Plugin Name: EhyBot Chatbot
 * Plugin URI: https://ehybot.com
 * Description: Integra il chatbot AI di EhyBot nel tuo sito WordPress
 * Version: 1.0.0
 * Author: EhyBot
 * Author URI: https://ehybot.com
 * License: GPL v2 or later
 * Text Domain: ehybot-chatbot
 */

// Prevent direct access
if (!defined('ABSPATH')) {
    exit;
}

class EhyBot_Chatbot {
    
    private $option_name = 'ehybot_chatbot_settings';
    
    public function __construct() {
        // Admin hooks
        add_action('admin_menu', array($this, 'add_admin_menu'));
        add_action('admin_init', array($this, 'register_settings'));
        
        // Frontend hooks
        add_action('wp_enqueue_scripts', array($this, 'enqueue_scripts'));
        add_action('wp_footer', array($this, 'render_chatbot'));
        
        // Shortcode
        add_shortcode('ehybot_chatbot', array($this, 'chatbot_shortcode'));
        
        // Widget
        add_action('widgets_init', array($this, 'register_widget'));
    }
    
    /**
     * Add admin menu
     */
    public function add_admin_menu() {
        add_options_page(
            'EhyBot Chatbot Settings',
            'EhyBot Chatbot',
            'manage_options',
            'ehybot-chatbot',
            array($this, 'settings_page')
        );
    }
    
    /**
     * Register settings
     */
    public function register_settings() {
        register_setting('ehybot_chatbot_group', $this->option_name, array($this, 'sanitize_settings'));
        
        add_settings_section(
            'ehybot_chatbot_auth',
            'Autenticazione',
            array($this, 'auth_section_callback'),
            'ehybot-chatbot'
        );
        
        add_settings_field(
            'email',
            'Email',
            array($this, 'email_callback'),
            'ehybot-chatbot',
            'ehybot_chatbot_auth'
        );
        
        add_settings_field(
            'password',
            'Password',
            array($this, 'password_callback'),
            'ehybot-chatbot',
            'ehybot_chatbot_auth'
        );
        
        add_settings_section(
            'ehybot_chatbot_config',
            'Configurazione Chatbot',
            array($this, 'config_section_callback'),
            'ehybot-chatbot'
        );
        
        add_settings_field(
            'chatbot_id',
            'Seleziona Chatbot',
            array($this, 'chatbot_id_callback'),
            'ehybot-chatbot',
            'ehybot_chatbot_config'
        );
        
        add_settings_field(
            'position',
            'Posizione Chatbot',
            array($this, 'position_callback'),
            'ehybot-chatbot',
            'ehybot_chatbot_config'
        );
        
        add_settings_field(
            'theme_color',
            'Colore Tema',
            array($this, 'theme_color_callback'),
            'ehybot-chatbot',
            'ehybot_chatbot_config'
        );
        
        add_settings_field(
            'auto_open',
            'Apertura Automatica',
            array($this, 'auto_open_callback'),
            'ehybot-chatbot',
            'ehybot_chatbot_config'
        );
    }
    
    /**
     * Sanitize and validate settings
     */
    public function sanitize_settings($input) {
        $sanitized = array();
        
        // Sanitize email
        if (isset($input['email'])) {
            $sanitized['email'] = sanitize_email($input['email']);
        }
        
        // Store password (encrypted)
        if (isset($input['password']) && !empty($input['password'])) {
            $sanitized['password'] = base64_encode($input['password']);
        } else {
            // Keep existing password if not changed
            $options = get_option($this->option_name);
            if (isset($options['password'])) {
                $sanitized['password'] = $options['password'];
            }
        }
        
        // If credentials changed, authenticate and fetch chatbots
        if (isset($sanitized['email']) && isset($sanitized['password'])) {
            $auth_result = $this->authenticate_user($sanitized['email'], base64_decode($sanitized['password']));
            
            if ($auth_result['success']) {
                $sanitized['access_token'] = $auth_result['token'];
                $sanitized['company_id'] = $auth_result['company_id'];
                $sanitized['chatbots'] = $auth_result['chatbots'];
                
                add_settings_error(
                    $this->option_name,
                    'ehybot_auth_success',
                    'Autenticazione riuscita! Seleziona un chatbot.',
                    'success'
                );
            } else {
                add_settings_error(
                    $this->option_name,
                    'ehybot_auth_error',
                    'Errore di autenticazione: ' . $auth_result['message'],
                    'error'
                );
            }
        } else {
            // Keep existing auth data
            $options = get_option($this->option_name);
            if (isset($options['access_token'])) {
                $sanitized['access_token'] = $options['access_token'];
            }
            if (isset($options['company_id'])) {
                $sanitized['company_id'] = $options['company_id'];
            }
            if (isset($options['chatbots'])) {
                $sanitized['chatbots'] = $options['chatbots'];
            }
        }
        
        // Sanitize other fields
        if (isset($input['chatbot_id'])) {
            $sanitized['chatbot_id'] = sanitize_text_field($input['chatbot_id']);
        }
        
        if (isset($input['position'])) {
            $sanitized['position'] = sanitize_text_field($input['position']);
        }
        
        if (isset($input['theme_color'])) {
            $sanitized['theme_color'] = sanitize_hex_color($input['theme_color']);
        }
        
        if (isset($input['auto_open'])) {
            $sanitized['auto_open'] = (bool) $input['auto_open'];
        }
        
        return $sanitized;
    }
    
    /**
     * Authenticate user with EhyBot API
     */
    private function authenticate_user($email, $password) {
        $api_url = 'https://ehybot.com'; // Default API URL
        
        $response = wp_remote_post($api_url . '/api/auth/login', array(
            'headers' => array('Content-Type' => 'application/json'),
            'body' => json_encode(array(
                'email' => $email,
                'password' => $password
            )),
            'timeout' => 15
        ));
        
        if (is_wp_error($response)) {
            return array(
                'success' => false,
                'message' => $response->get_error_message()
            );
        }
        
        $body = json_decode(wp_remote_retrieve_body($response), true);
        $status_code = wp_remote_retrieve_response_code($response);
        
        if ($status_code !== 200) {
            return array(
                'success' => false,
                'message' => isset($body['message']) ? $body['message'] : 'Credenziali non valide'
            );
        }
        
        // Fetch user's chatbots
        $chatbots = $this->fetch_chatbots($body['token'], $body['companyId']);
        
        return array(
            'success' => true,
            'token' => $body['token'],
            'company_id' => $body['companyId'],
            'chatbots' => $chatbots
        );
    }
    
    /**
     * Fetch user's chatbots
     */
    private function fetch_chatbots($token, $company_id) {
        $api_url = 'https://ehybot.com';
        
        $response = wp_remote_get($api_url . '/api/chatbots?companyId=' . $company_id, array(
            'headers' => array(
                'Authorization' => 'Bearer ' . $token,
                'Content-Type' => 'application/json'
            ),
            'timeout' => 15
        ));
        
        if (is_wp_error($response)) {
            return array();
        }
        
        $body = json_decode(wp_remote_retrieve_body($response), true);
        
        return isset($body['chatbots']) ? $body['chatbots'] : array();
    }
    
    /**
     * Section callbacks
     */
    public function auth_section_callback() {
        echo '<p>Inserisci le credenziali del tuo account EhyBot.</p>';
    }
    
    public function config_section_callback() {
        $options = get_option($this->option_name);
        if (isset($options['access_token'])) {
            echo '<p>Configura il chatbot da visualizzare sul tuo sito.</p>';
        } else {
            echo '<p class="description">⚠️ Effettua prima l\'autenticazione nella sezione sopra.</p>';
        }
    }
    
    /**
     * Field callbacks
     */
    public function email_callback() {
        $options = get_option($this->option_name);
        $value = isset($options['email']) ? $options['email'] : '';
        echo '<input type="email" name="' . $this->option_name . '[email]" value="' . esc_attr($value) . '" class="regular-text" required />';
        echo '<p class="description">La tua email di registrazione su EhyBot</p>';
    }
    
    public function password_callback() {
        $options = get_option($this->option_name);
        $has_password = isset($options['password']) && !empty($options['password']);
        echo '<input type="password" name="' . $this->option_name . '[password]" value="" class="regular-text" placeholder="' . ($has_password ? '••••••••' : '') . '" />';
        echo '<p class="description">La tua password EhyBot' . ($has_password ? ' (lascia vuoto per non modificare)' : '') . '</p>';
    }
    
    public function chatbot_id_callback() {
        $options = get_option($this->option_name);
        $value = isset($options['chatbot_id']) ? $options['chatbot_id'] : '';
        $chatbots = isset($options['chatbots']) ? $options['chatbots'] : array();
        
        if (empty($chatbots)) {
            echo '<p class="description">Nessun chatbot disponibile. Effettua l\'autenticazione o crea un chatbot su EhyBot.</p>';
            return;
        }
        
        echo '<select name="' . $this->option_name . '[chatbot_id]" class="regular-text">';
        echo '<option value="">-- Seleziona un chatbot --</option>';
        foreach ($chatbots as $chatbot) {
            $selected = ($value == $chatbot['id']) ? 'selected' : '';
            echo '<option value="' . esc_attr($chatbot['id']) . '" ' . $selected . '>';
            echo esc_html($chatbot['name']) . ' (ID: ' . esc_html($chatbot['id']) . ')';
            echo '</option>';
        }
        echo '</select>';
        echo '<p class="description">Seleziona quale chatbot visualizzare sul sito</p>';
    }
    
    public function position_callback() {
        $options = get_option($this->option_name);
        $value = isset($options['position']) ? $options['position'] : 'bottom-right';
        ?>
        <select name="<?php echo $this->option_name; ?>[position]">
            <option value="bottom-right" <?php selected($value, 'bottom-right'); ?>>Basso a Destra</option>
            <option value="bottom-left" <?php selected($value, 'bottom-left'); ?>>Basso a Sinistra</option>
            <option value="top-right" <?php selected($value, 'top-right'); ?>>Alto a Destra</option>
            <option value="top-left" <?php selected($value, 'top-left'); ?>>Alto a Sinistra</option>
        </select>
        <?php
    }
    
    public function theme_color_callback() {
        $options = get_option($this->option_name);
        $value = isset($options['theme_color']) ? $options['theme_color'] : '#4F46E5';
        echo '<input type="color" name="' . $this->option_name . '[theme_color]" value="' . esc_attr($value) . '" />';
        echo '<p class="description">Colore principale del chatbot</p>';
    }
    
    public function auto_open_callback() {
        $options = get_option($this->option_name);
        $value = isset($options['auto_open']) ? $options['auto_open'] : false;
        echo '<input type="checkbox" name="' . $this->option_name . '[auto_open]" value="1" ' . checked(1, $value, false) . ' />';
        echo '<label>Apri automaticamente il chatbot al caricamento della pagina</label>';
    }
    
    /**
     * Settings page
     */
    public function settings_page() {
        $options = get_option($this->option_name);
        $is_connected = isset($options['access_token']) && !empty($options['access_token']);
        $chatbot_selected = isset($options['chatbot_id']) && !empty($options['chatbot_id']);
        ?>
        <div class="wrap">
            <h1>⚙️ EhyBot Chatbot Settings</h1>
            
            <?php if ($is_connected): ?>
                <div class="notice notice-success inline">
                    <p>✅ <strong>Connesso a EhyBot</strong> - Email: <?php echo esc_html($options['email']); ?></p>
                </div>
            <?php else: ?>
                <div class="notice notice-warning inline">
                    <p>⚠️ <strong>Non connesso</strong> - Inserisci le tue credenziali EhyBot per iniziare.</p>
                    <p>Non hai un account? <a href="https://ehybot.com/register" target="_blank" style="text-decoration: none;"><strong>👉 Registrati gratuitamente su EhyBot.com</strong></a></p>
                </div>
            <?php endif; ?>
            
            <?php if ($is_connected && !$chatbot_selected): ?>
                <div class="notice notice-info inline">
                    <p>ℹ️ Seleziona un chatbot per attivarlo sul tuo sito.</p>
                </div>
            <?php endif; ?>
            
            <?php if ($is_connected && $chatbot_selected): ?>
                <div class="notice notice-success inline">
                    <p>🎉 <strong>Chatbot attivo!</strong> Il chatbot è ora visibile sul tuo sito.</p>
                </div>
            <?php endif; ?>
            
            <form method="post" action="options.php">
                <?php
                settings_fields('ehybot_chatbot_group');
                do_settings_sections('ehybot-chatbot');
                submit_button($is_connected ? 'Salva Modifiche' : 'Connetti a EhyBot');
                ?>
            </form>
            
            <hr>
            
            <h2>📚 Come usare il chatbot</h2>
            
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 20px; margin-top: 20px;">
                <div style="border: 1px solid #ddd; padding: 20px; border-radius: 8px;">
                    <h3>🌐 1. Chatbot Globale</h3>
                    <p>Il chatbot appare automaticamente su tutte le pagine come widget flottante.</p>
                    <p><strong>Nessuna configurazione richiesta!</strong></p>
                </div>
                
                <div style="border: 1px solid #ddd; padding: 20px; border-radius: 8px;">
                    <h3>📝 2. Shortcode</h3>
                    <p>Inserisci in pagine o post specifici:</p>
                    <code style="display: block; background: #f5f5f5; padding: 10px; border-radius: 4px; margin-top: 10px;">[ehybot_chatbot]</code>
                </div>
                
                <div style="border: 1px solid #ddd; padding: 20px; border-radius: 8px;">
                    <h3>🧩 3. Widget</h3>
                    <p>Vai su <strong>Aspetto → Widget</strong> e trascina "EhyBot Chatbot" dove preferisci.</p>
                </div>
                
                <div style="border: 1px solid #ddd; padding: 20px; border-radius: 8px;">
                    <h3>💻 4. Codice PHP</h3>
                    <p>Per sviluppatori, nel tema:</p>
                    <code style="display: block; background: #f5f5f5; padding: 10px; border-radius: 4px; margin-top: 10px; font-size: 11px;">&lt;?php ehybot_render_chatbot(); ?&gt;</code>
                </div>
            </div>
            
            <hr style="margin-top: 30px;">
            
            <h2>🆘 Serve aiuto?</h2>
            <p>
                📖 <a href="https://ehybot.com/docs" target="_blank">Documentazione completa</a> | 
                💬 <a href="https://ehybot.com/support" target="_blank">Supporto</a> | 
                🌐 <a href="https://ehybot.com" target="_blank">Sito EhyBot</a>
            </p>
        </div>
        
        <style>
            .notice.inline {
                margin: 20px 0;
                padding: 12px;
            }
        </style>
        <?php
    }
    
    /**
     * Enqueue scripts
     */
    public function enqueue_scripts() {
        $options = get_option($this->option_name);
        
        if (empty($options['access_token']) || empty($options['chatbot_id'])) {
            return;
        }
        
        wp_enqueue_style(
            'ehybot-chatbot',
            plugins_url('assets/chatbot.css', __FILE__),
            array(),
            '1.0.0'
        );
        
        wp_enqueue_script(
            'ehybot-chatbot',
            plugins_url('assets/chatbot.js', __FILE__),
            array('jquery'),
            '1.0.0',
            true
        );
        
        wp_localize_script('ehybot-chatbot', 'botNexusConfig', array(
            'apiUrl' => 'https://ehybot.com',
            'accessToken' => isset($options['access_token']) ? $options['access_token'] : '',
            'companyId' => isset($options['company_id']) ? $options['company_id'] : '',
            'chatbotId' => isset($options['chatbot_id']) ? $options['chatbot_id'] : '',
            'position' => isset($options['position']) ? $options['position'] : 'bottom-right',
            'themeColor' => isset($options['theme_color']) ? $options['theme_color'] : '#4F46E5',
            'autoOpen' => isset($options['auto_open']) ? $options['auto_open'] : false,
        ));
    }
    
    /**
     * Render chatbot in footer
     */
    public function render_chatbot() {
        $options = get_option($this->option_name);
        
        if (empty($options['access_token']) || empty($options['chatbot_id'])) {
            return;
        }
        
        echo '<div id="ehybot-chatbot-container"></div>';
    }
    
    /**
     * Shortcode
     */
    public function chatbot_shortcode($atts) {
        $options = get_option($this->option_name);
        
        if (empty($options['access_token']) || empty($options['chatbot_id'])) {
            return '<p>⚠️ EhyBot Chatbot non configurato. Vai su <a href="' . admin_url('options-general.php?page=ehybot-chatbot') . '">Impostazioni → EhyBot Chatbot</a>.</p>';
        }
        
        return '<div class="ehybot-chatbot-inline"></div>';
    }
    
    /**
     * Register widget
     */
    public function register_widget() {
        register_widget('EhyBot_Chatbot_Widget');
    }
}

/**
 * Widget class
 */
class EhyBot_Chatbot_Widget extends WP_Widget {
    
    public function __construct() {
        parent::__construct(
            'ehybot_chatbot_widget',
            'EhyBot Chatbot',
            array('description' => 'Mostra il chatbot EhyBot')
        );
    }
    
    public function widget($args, $instance) {
        echo $args['before_widget'];
        
        if (!empty($instance['title'])) {
            echo $args['before_title'] . apply_filters('widget_title', $instance['title']) . $args['after_title'];
        }
        
        echo do_shortcode('[ehybot_chatbot]');
        
        echo $args['after_widget'];
    }
    
    public function form($instance) {
        $title = !empty($instance['title']) ? $instance['title'] : '';
        ?>
        <p>
            <label for="<?php echo $this->get_field_id('title'); ?>">Titolo:</label>
            <input class="widefat" id="<?php echo $this->get_field_id('title'); ?>" 
                   name="<?php echo $this->get_field_name('title'); ?>" type="text" 
                   value="<?php echo esc_attr($title); ?>">
        </p>
        <?php
    }
    
    public function update($new_instance, $old_instance) {
        $instance = array();
        $instance['title'] = (!empty($new_instance['title'])) ? strip_tags($new_instance['title']) : '';
        return $instance;
    }
}

// Initialize plugin
function ehybot_chatbot_init() {
    new EhyBot_Chatbot();
}
add_action('plugins_loaded', 'ehybot_chatbot_init');

// Helper function for theme integration
function ehybot_render_chatbot() {
    $chatbot = new EhyBot_Chatbot();
    $chatbot->render_chatbot();
}
