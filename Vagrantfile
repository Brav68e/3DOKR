# -*- mode: ruby -*-
# vi: set ft=ruby :

Vagrant.configure("2") do |config|
  config.vm.box = "bento/ubuntu-22.04"

  # Configuration des 3 VMs
  nodes = [
    { name: "manager1", ip: "192.168.10.100", role: "manager" },
    { name: "worker1",  ip: "192.168.10.101", role: "worker" },
    { name: "worker2",  ip: "192.168.10.102", role: "worker" }
  ]

  nodes.each do |node|
    config.vm.define node[:name] do |nodeconfig|
      nodeconfig.vm.hostname = node[:name]
      nodeconfig.vm.network "private_network", ip: node[:ip]

      # Configuration du provider VMware (Workstation / Player / Fusion)
      nodeconfig.vm.provider "vmware_desktop" do |v|
        v.gui = false
        v.vmx["memsize"] = "2048"
        v.vmx["numvcpus"] = "2"
      end

      # Provisionnement : Installation de Docker & utilitaires NFS
      nodeconfig.vm.provision "shell", inline: <<-SHELL
        export DEBIAN_FRONTEND=noninteractive

        # 1. Mise à jour des paquets et prérequis
        sudo apt-get update -y
        sudo apt-get install -y ca-certificates curl gnupg lsb-release nfs-common

        # 2. Ajout de la clé GPG et du dépôt officiel Docker
        sudo mkdir -p /etc/apt/keyrings
        curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
        echo \
          "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
          $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

        # 3. Installation du moteur Docker
        sudo apt-get update -y
        sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

        # 4. Autoriser l'utilisateur vagrant à utiliser Docker sans sudo
        sudo usermod -aG docker vagrant
      SHELL

      # Provisionnement spécifique au Manager (Serveur NFS)
      if node[:role] == "manager"
        nodeconfig.vm.provision "shell", inline: <<-SHELL
          export DEBIAN_FRONTEND=noninteractive
          echo "=== Configuration du Serveur NFS sur manager1 ==="
          sudo apt-get install -y nfs-kernel-server

          # Création et configuration du dossier partagé NFS pour PostgreSQL
          sudo mkdir -p /var/nfs/postgres_data
          sudo chown -R nobody:nogroup /var/nfs/postgres_data
          sudo chmod 777 /var/nfs/postgres_data

          # Exportation du dossier pour le sous-réseau 192.168.10.0/24
          if ! grep -q "/var/nfs/postgres_data" /etc/exports; then
            echo "/var/nfs/postgres_data 192.168.10.0/24(rw,sync,no_subtree_check,no_root_squash)" | sudo tee -a /etc/exports
          fi

          sudo exportfs -a
          sudo systemctl restart nfs-kernel-server
        SHELL
      end
    end
  end
end