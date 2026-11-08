# 📱 WhatsApp Business 24/7 Suite & Dashboard (Oracle Cloud Ready)

A full-stack, 24/7 automated WhatsApp Business API suite with a **Dark Mode Web Dashboard**, **Live Interactive Simulator**, **Customer Inbox**, **Dynamic FAQ/Rule Builder**, and **System Health Analytics**.

Built for Oracle Cloud Infrastructure (OCI) Always Free tier or any Docker / Node.js host.

---

## 🌟 What's Included

### 1. 🖥️ Interactive Web Management Dashboard (`http://localhost:3000`)
- **📱 Live WhatsApp Chat Simulator**: Test your bot directly from the browser inside a realistic WhatsApp mobile frame without needing a test phone. Test button clicks, keyword prompts, and triage logic.
- **📥 Customer Inbox & Agent Takeover**: View all client conversations, customer phone numbers, message history, and respond directly as a live human agent with one click.
- **⚡ Dynamic Bot Rules & FAQ Builder**: Customize your Business Name, Greeting Message, Working Hours, Services description, and custom keyword triggers (e.g. `refund`, `pricing`, `location`) in real time without restarting the server.
- **📊 24/7 Analytics & Real-Time Ingress Stream**: Live uptime ticker, messages received/sent counters, human escalation alerts, and a live server event log console via Server-Sent Events (SSE).
- **🔑 Meta API & Oracle Cloud Settings**: Verify your permanent tokens, test your Meta Graph API connection live, copy your Webhook callback URL, and view deployment configurations.

---

## 📁 Architecture Overview

```
├── public/
│   ├── index.html        # Dashboard SPA interface
│   ├── style.css         # Dark theme styled with WhatsApp & modern SaaS design
│   └── app.js            # Real-time state, SSE, simulator, & inbox logic
├── src/
│   ├── index.js          # Express server with Webhook & REST API routes
│   ├── botEngine.js      # Dynamic rule processor, keyword triage & interactive buttons
│   ├── whatsapp.js       # Meta Graph API caller (text, buttons, read receipts)
│   ├── storage.js        # Persistent JSON database (conversations, rules, logs)
│   ├── messageStore.js   # Deduplication cache for Meta retries
│   └── config.js         # Environment config & validator
├── data/
│   ├── db.json           # Persistent conversations & analytics store
│   └── settings.json     # Custom bot responses & keyword triggers
├── Caddyfile             # Automated HTTPS reverse proxy
├── Dockerfile            # Lightweight Node.js 22 alpine container
├── docker-compose.yml    # Bot + Caddy deployment
├── deploy-oracle.sh      # 1-click VM setup & OS firewall unblocker for OCI
├── whatsapp-bot.service  # Linux systemd service unit
└── .env.example          # Environment variables template
```

---

## 🚀 Running Locally

The server is currently running on your machine:
- **Web UI & Simulator**: [http://localhost:3000](http://localhost:3000)
- **Health Check**: [http://localhost:3000/health](http://localhost:3000/health)
- **Webhook Endpoint**: `http://localhost:3000/webhook`

---

## ☁️ 24/7 Deployment on Oracle Cloud Infrastructure (OCI)

1. **Launch an Always Free Instance**:
   - Ubuntu 22.04 or Oracle Linux on an **Ampere A1 (ARM)** or **AMD Micro** shape.
2. **Open VCN Ingress Ports**:
   - In your Oracle Console VCN Security List, allow Ingress for TCP ports **80** and **443**.
3. **Run Setup**:
   ```bash
   git clone <YOUR_REPO> whatsapp-bot
   cd whatsapp-bot
   chmod +x deploy-oracle.sh
   ./deploy-oracle.sh
   ```
4. **Start the Bot with Automated SSL**:
   ```bash
   cp .env.example .env
   # Add your Meta WHATSAPP_TOKEN, PHONE_NUMBER_ID, and DOMAIN_NAME in .env
   docker compose up -d --build
   ```
5. **Connect Webhook in Meta Developers Portal**:
   - URL: `https://<YOUR_DOMAIN>/webhook`
   - Verify Token: The same token defined in `.env` (`WEBHOOK_VERIFY_TOKEN`).
   - Field: Subscribe to **`messages`**.
