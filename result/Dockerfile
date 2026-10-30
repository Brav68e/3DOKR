FROM node:18-slim

WORKDIR /app

# Installation des dépendances (script Étape 5)
COPY package*.json ./
RUN npm ci

COPY . .

EXPOSE 80
CMD ["npm", "start"]