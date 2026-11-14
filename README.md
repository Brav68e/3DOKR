# Voting App — conteneurisation Docker / Compose / Swarm

Application de vote distribuée (Cats vs Dogs) :

| Module | Techno | Rôle | Port interne |
|---|---|---|---|
| `vote` | Python 3.11 / Flask / gunicorn | Page de vote (un vote par navigateur via cookie, vote modifiable) ; pousse le vote dans Redis | 8080 |
| `worker` | .NET 7 | Dépile les votes de Redis et les écrit (INSERT, sinon UPDATE) dans PostgreSQL | – |
| `api` | Node 18 / Express | Petite API interne `GET /votes` qui lit PostgreSQL (permet d'isoler `result` de la base) | 3000 |
| `result` | Node 18 / Socket.IO | Page de résultats, mise à jour en temps réel (interroge `api` chaque seconde et diffuse) | 8888 |
| `redis` / `db` | Redis 7 / PostgreSQL 15 | File des votes / stockage | 6379 / 5432 |

```
 navigateur ──► vote ──► redis ──► worker ──► db ◄── api ◄── result ◄── navigateur
```

## 1. Lancer en local (Docker Compose)

Prérequis : Docker + Docker Compose v2. Plus besoin de Python/Node/.NET ni des scripts `run/` (supprimés).

```bash
cp .env.example .env          # optionnel : valeurs par défaut identiques
docker compose up -d --build
docker compose ps             # tous les services doivent passer "healthy"
```

- Vote : http://localhost:8080
- Résultats : http://localhost:8081
- Arrêt : `docker compose down` (données conservées) — `docker compose down -v` efface aussi les volumes.

### Fonctionnement du Compose

- **Dépendances et santé** : chaque service a un `healthcheck` (Redis : `redis-cli ping`, PostgreSQL : `pg_isready`, vote : `/healthz` qui pingue Redis, api : `/health` qui fait `SELECT 1`, result : `/healthz`, worker : fichier `/tmp/healthy` touché à chaque tour de boucle, testé par `find -mmin -1`). `depends_on: condition: service_healthy` n'ordonne le démarrage qu'après que les dépendances sont saines (vote→redis ; worker→redis+db ; api→db ; result→api).
- **Conteneurs qui plantent / démarrent mal** : `restart: unless-stopped`; le worker retente aussi tout seul la connexion à Redis/PostgreSQL ; le worker quitte en erreur (code 1) si la connexion est perdue en cours de route, Docker le relance.
- **Persistance** : volumes nommés `db-data` (PostgreSQL) et `redis-data` (Redis en mode AOF). Les votes survivent à `down` / `up` (testé).
- **Réseaux** (isolation par moindre privilège), `internal: true` = pas d'accès Internet :
  - `frontend` : `vote` et `result` (seuls ports publiés)
  - `redis-net` : `vote`, `worker`, `redis`
  - `db-net` : `worker`, `api`, `db`
  - `api-net` : `api`, `result`

  Conséquence : `vote` ne peut pas joindre PostgreSQL, `result` ne peut joindre ni Redis ni PostgreSQL, et aucun port de base n'est exposé sur l'hôte.

### Bonnes pratiques des Dockerfiles

Images `slim`/`alpine` à version fixée ; **multi-stage** pour worker (SDK → runtime) et Node (deps → image finale, `--omit=dev`) ; copie des fichiers de dépendances avant le code (cache de couches) ; `.dockerignore` par module ; **utilisateur non root** ; `HEALTHCHECK` ; processus lancé directement (pas `npm start`) pour recevoir SIGTERM ; serveur de prod gunicorn au lieu du serveur Flask en debug ; dépendances Python épinglées ; configuration par variables d'environnement.

## 2. Modifications du code source (hors Docker)

| Fichier | Changement | Raison |
|---|---|---|
| `vote/app.py` | hôte Redis via `REDIS_HOST`, route `/healthz`, `debug` désactivé par défaut (`FLASK_DEBUG=1` pour l'activer) | Docker/hôtes configurables, sonde de santé, sécurité |
| `vote/requirements.txt` | versions épinglées + gunicorn | reproductibilité, serveur de prod |
| `worker/Program.cs` | hôtes/identifiants lus dans l'environnement (`REDIS_HOST`, `POSTGRES_*`) ; battement de cœur `/tmp/healthy` ; **correction d'un bug** : le vote lu juste avant une reconnexion à PostgreSQL était perdu, il est maintenant enregistré | configuration, healthcheck, fiabilité |
| `result/server.js`, `result/views/app.js` | port via `PORT` ; route `/healthz` ; transport Socket.IO **WebSocket uniquement** (au lieu de polling) | le polling HTTP nécessite des sessions collantes dès qu'il y a plusieurs replicas derrière le routing mesh Swarm |
| `api/` (service ajouté) | `result` n'accède plus à PostgreSQL directement mais via `api` | isoler `result` de la base |
| `run/*` | supprimé | remplacé par Docker Compose |
| `.gitattributes`, `.dockerignore`, `.env.example` | ajoutés | fins de ligne LF, contexte de build réduit, configuration |

## 3. Cluster Docker Swarm (1 manager + 2 workers)

Le cluster est décrit par le `Vagrantfile` (Ubuntu 22.04, provider VMware) : `manager1` 192.168.10.100, `worker1` .101, `worker2` .102, plus une VM `nfs` 192.168.10.103 qui exporte `/var/nfs/postgres_data` : c'est le stockage partagé de PostgreSQL, pour que la base puisse être replanifiée sur n'importe quel nœud sans perdre ses données. Docker est installé automatiquement sur les 3 nœuds. (Sans Vagrant : 4 machines Ubuntu avec Docker, et NFS sur la 4e ; adapter l'adresse NFS dans `docker-stack.yml`.)

```bash
# 1. Créer les VM
vagrant up

# 2. Initialiser le cluster sur le manager
vagrant ssh manager1
docker swarm init --advertise-addr 192.168.10.100
# → affiche une commande "docker swarm join --token ... 192.168.10.100:2377"

# 3. Joindre les workers (token ci-dessus ; retrouvable via : docker swarm join-token worker)
vagrant ssh worker1   # puis :
docker swarm join --token <TOKEN> 192.168.10.100:2377
vagrant ssh worker2   # idem
# Vérification (sur manager1) : docker node ls  → 1 Leader + 2 Ready

# 4. Registre privé du cluster (sur manager1). Publié via le routing mesh :
#    127.0.0.1:5000 fonctionne sur chaque nœud (localhost est autorisé en HTTP sans configuration)
docker service create --name registry --publish published=5000,target=5000 registry:2

# 5. Construire et pousser les images (sur manager1, depuis le dossier du projet,
#    accessible dans la VM par scp / git clone / dossier synchronisé Vagrant /vagrant)
cd /vagrant
for s in vote worker result api; do
  docker build -t 127.0.0.1:5000/$s:latest ./$s
  docker push 127.0.0.1:5000/$s:latest
done

# 6. Déployer la stack
docker stack deploy -c docker-stack.yml voting_app
docker stack services voting_app      # REPLICAS doit atteindre 2/2 (1/1 pour redis et db)
docker stack ps voting_app
```

Accès : `http://192.168.10.100:8080` (vote) et `:8081` (résultats) — ou l'IP de n'importe quel nœud.

### `docker-stack.yml` (dupliqué depuis `docker-compose.yml` et adapté)

- `build:` remplacé par des images du registre du cluster ; `depends_on`/`restart` (ignorés par Swarm) remplacés par `deploy.restart_policy` et par les `healthcheck` (Swarm ne route le trafic que vers les tâches saines).
- Réseaux en `overlay` (mêmes 4 réseaux et mêmes isolations que Compose).
- **2 replicas** pour vote, result, api, worker ; mises à jour progressives `start-first` avec rollback automatique en cas d'échec (`stop-first` pour redis/db qui n'ont qu'une instance).
- Volume PostgreSQL de type NFS ; Redis sur volume local.
- Le port 5432 n'est plus publié.

### Test de tolérance à la panne d'un nœud

```bash
# Sur manager1 : ouvrir les deux pages, voter, puis éteindre un worker
vagrant halt worker1            # depuis l'hôte
docker node ls                  # worker1 passe "Down"
docker stack ps voting_app      # les tâches sont replanifiées ; vote/result restent à 1+ replica
curl -I http://192.168.10.100:8080 ; curl -I http://192.168.10.100:8081   # toujours 200
# ou en quittant proprement : (sur worker2) docker swarm leave
```

Les replicas de `vote` et `result` sont répartis sur plusieurs nœuds, et le routing mesh répond sur tous les nœuds restants. Si le nœud perdu hébergeait `db`, Swarm relance PostgreSQL ailleurs sur le même dossier NFS (quelques secondes d'indisponibilité de la base ; les pages web continuent de répondre, et `worker` / `api` se reconnectent seuls).

Nettoyage : `docker stack rm voting_app`.

### Limites connues

- Les identifiants PostgreSQL sont en clair dans les variables d'environnement (démo) ; en production : Docker secrets.
- PostgreSQL et Redis sont mono-instance (point unique de défaillance de courte durée, pas de réplication).
- Le manager est unique : sa perte empêche d'administrer le cluster (les services déjà lancés continuent).
- La procédure Swarm ci-dessus n'a pas pu être exécutée sur ce poste (pas de VMware/Vagrant) ; la syntaxe du stack est validée par `docker stack config`, et la version Compose est testée en réel.
