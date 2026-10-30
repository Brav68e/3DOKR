FROM python:3.11-slim

WORKDIR /app

# Installation des dépendances (script Étape 2)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 80
CMD ["python", "app.py"]