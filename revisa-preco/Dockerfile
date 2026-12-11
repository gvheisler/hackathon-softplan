# Serviço HTTP do agente Revisa Preço (api.py), para Render, Railway, Fly.io, Cloud Run etc.
#   docker build -t revisa-preco .
#   docker run -p 8000:8000 -e LLM_API_KEY=... -e LLM_MODEL=claude-sonnet-5-5 revisa-preco
FROM python:3.12-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000
CMD ["sh", "-c", "uvicorn api:app --host 0.0.0.0 --port ${PORT:-8000}"]
