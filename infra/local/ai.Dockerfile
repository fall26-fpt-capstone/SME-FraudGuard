FROM python:3.11-slim
WORKDIR /app
COPY ai-service/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt --index-url https://download.pytorch.org/whl/cpu
COPY ai-service/*.py ai-service/model-spec.json ./
EXPOSE 8090
CMD ["python", "server.py", "--host", "0.0.0.0"]

