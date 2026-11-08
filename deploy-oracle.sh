#!/usr/bin/env bash
# ==============================================================================
# Oracle Cloud Infrastructure (OCI) 24/7 WhatsApp Bot Setup Script
# Works on: Ubuntu 22.04/24.04 and Oracle Linux 8/9
# ==============================================================================

set -e

echo "========================================================"
echo " Starting WhatsApp Bot Setup on Oracle Cloud VM"
echo "========================================================"

# 1. Update OS packages
if [ -f /etc/debian_version ]; then
    echo " Detected Debian/Ubuntu environment"
    sudo apt-get update -y && sudo apt-get upgrade -y
    sudo apt-get install -y curl git ufw iptables-persistent

    # 2. Open internal OS firewall for ports 80 & 443 (OCI Ubuntu default blocks these)
    echo " Configuring firewall rules for HTTP/HTTPS..."
    sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
    sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
    sudo netfilter-persistent save

    # Install Docker if not present
    if ! command -v docker &> /dev/null; then
        echo " Installing Docker..."
        curl -fsSL https://get.docker.com -o get-docker.sh
        sudo sh get-docker.sh
        sudo usermod -aG docker "$USER"
    fi

elif [ -f /etc/oracle-release ] || [ -f /etc/redhat-release ]; then
    echo " Detected Oracle Linux / RHEL environment"
    sudo dnf update -y
    sudo dnf install -y curl git firewalld

    # Open firewalld
    sudo systemctl enable --now firewalld
    sudo firewall-cmd --permanent --add-port=80/tcp
    sudo firewall-cmd --permanent --add-port=443/tcp
    sudo firewall-cmd --reload

    # Install Docker
    if ! command -v docker &> /dev/null; then
        echo " Installing Docker..."
        sudo dnf config-manager --add-repo https://download.docker.com/linux/centos/docker-ce.repo
        sudo dnf install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
        sudo systemctl enable --now docker
        sudo usermod -aG docker "$USER"
    fi
fi

echo "========================================================"
echo " OS Setup & Firewall Rules configured successfully!"
echo " Next steps:"
echo " 1. Copy your .env configuration file (cp .env.example .env)"
echo " 2. Fill in your WHATSAPP_TOKEN, PHONE_NUMBER_ID, and DOMAIN_NAME"
echo " 3. Run: docker compose up -d --build"
echo "========================================================"
