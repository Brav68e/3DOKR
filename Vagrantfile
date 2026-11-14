# -*- mode: ruby -*-
# vi: set ft=ruby :

Vagrant.configure("2") do |config|
  config.vm.box = "bento/ubuntu-22.04"

  # Configuration des 3 VMs du cluster Swarm
  nodes = [
    { name: "manager1", ip: "192.168.10.100" },
    { name: "worker1",  ip: "192.168.10.101" },
    { name: "worker2",  ip: "192.168.10.102" }
  ]

  # 1. VM Dédiée au Serveur NFS (192.168.10.103)
  config.vm.define "nfs" do |nfs|
    nfs.vm.hostname = "nfs"
    nfs.vm.network "private_network", ip: "192.168.10.103"

    nfs.vm.provider "vmware_desktop" do |v|
      v.gui = false
      v.vmx["memsize"] = "1024"
      v.vmx["numvcpus"] = "1"
    end

    nfs.vm.provision "shell", inline: <<-SHELL
      export DEBIAN_FRONTEND=noninteractive
      apt-get update -y
      apt-get install -y nfs-kernel-server

      mkdir -p /var/nfs/postgres_data
      chmod 777 /var/nfs/postgres_data

      if ! grep -q "/var/nfs/postgres_data" /etc/exports; then
        echo "/var/nfs/postgres_data 192.168.10.0/24(rw,sync,no_subtree_check,no_root_squash)" >> /etc/exports
      fi

      exportfs -a
      systemctl restart nfs-kernel-server
    SHELL
  end

  # 2. VMs du Cluster Docker Swarm (Manager & Workers)
  nodes.each do |node|
    config.vm.define node[:name] do |nodeconfig|
      nodeconfig.vm.hostname = node[:name]
      nodeconfig.vm.network "private_network", ip: node[:ip]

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
    end
  end
end