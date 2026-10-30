#!/usr/bin/env bash

# Supprime les dossiers temporaires locaux
rm -rf result/node_modules/
rm -rf worker/bin/ worker/obj/

# Arrate et nettoie la stack Docker Swarm si elle tourne
docker stack rm voting_app 2>/dev/null || true
echo "Nettoyage effectué !"